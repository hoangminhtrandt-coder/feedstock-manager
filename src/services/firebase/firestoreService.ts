import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  runTransaction,
  setDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { FIRESTORE_COLLECTIONS } from '@/constants';
import {
  mergeRemoteIngredientsLocal,
  mergeRemoteProposalsLocal,
  mergeRemoteReceiptsLocal,
  upsertUserProfileLocal,
} from '@/database/sqlite/repositories';
import { calculateProposalStatus, calculateTotalReceived } from '@/models/calculations';
import { getFirebaseFirestore, isFirebaseConfigured } from '@/services/firebase/config';
import type {
  Ingredient,
  Proposal,
  ProposalItem,
  Receipt,
  SyncQueueItem,
  UserProfile,
} from '@/types';
import { getCurrentIsoTimestamp } from '@/utils/date';
import { roundQuantity } from '@/utils/number';

// ---------------------------------------------------------------------------
// Strict UID-Scoped Document References
// ---------------------------------------------------------------------------

function userRootRef(uid: string) {
  return doc(getFirebaseFirestore(), FIRESTORE_COLLECTIONS.USERS, uid);
}

function userProfileRef(uid: string) {
  return doc(
    getFirebaseFirestore(),
    FIRESTORE_COLLECTIONS.USERS,
    uid,
    FIRESTORE_COLLECTIONS.PROFILE,
    'main'
  );
}

function ingredientsColRef(uid: string) {
  return collection(
    getFirebaseFirestore(),
    FIRESTORE_COLLECTIONS.USERS,
    uid,
    FIRESTORE_COLLECTIONS.INGREDIENTS
  );
}

function ingredientDocRef(uid: string, ingredientId: string) {
  return doc(ingredientsColRef(uid), ingredientId);
}

function proposalsColRef(uid: string) {
  return collection(
    getFirebaseFirestore(),
    FIRESTORE_COLLECTIONS.USERS,
    uid,
    FIRESTORE_COLLECTIONS.PROPOSALS
  );
}

function proposalDocRef(uid: string, proposalId: string) {
  return doc(proposalsColRef(uid), proposalId);
}

function proposalItemsColRef(uid: string, proposalId: string) {
  return collection(
    getFirebaseFirestore(),
    FIRESTORE_COLLECTIONS.USERS,
    uid,
    FIRESTORE_COLLECTIONS.PROPOSALS,
    proposalId,
    FIRESTORE_COLLECTIONS.ITEMS
  );
}

function proposalReceiptsColRef(uid: string, proposalId: string) {
  return collection(
    getFirebaseFirestore(),
    FIRESTORE_COLLECTIONS.USERS,
    uid,
    FIRESTORE_COLLECTIONS.PROPOSALS,
    proposalId,
    FIRESTORE_COLLECTIONS.RECEIPTS
  );
}

function proposalReceiptDocRef(uid: string, proposalId: string, receiptId: string) {
  return doc(proposalReceiptsColRef(uid, proposalId), receiptId);
}

// ---------------------------------------------------------------------------
// Profile Sync
// ---------------------------------------------------------------------------

export async function ensureUserProfileRemote(profile: UserProfile): Promise<void> {
  if (!isFirebaseConfigured()) return;
  const db = getFirebaseFirestore();
  await setDoc(
    userRootRef(profile.uid),
    { uid: profile.uid, updatedAt: getCurrentIsoTimestamp() },
    { merge: true }
  );

  const pRef = userProfileRef(profile.uid);
  const existing = await getDoc(pRef);
  if (!existing.exists()) {
    await setDoc(pRef, profile);
    await upsertUserProfileLocal(profile, false);
  } else {
    const existingData = existing.data() as Partial<UserProfile>;
    const merged: UserProfile = {
      uid: profile.uid,
      displayName: profile.displayName,
      email: profile.email,
      photoURL: profile.photoURL,
      createdAt: existingData.createdAt ?? profile.createdAt,
      updatedAt: getCurrentIsoTimestamp(),
    };
    await setDoc(pRef, merged, { merge: true });
    await upsertUserProfileLocal(merged, false);
  }
  void db;
}

// ---------------------------------------------------------------------------
// Queue Push Operations (Idempotent & Conflict-Aware)
// ---------------------------------------------------------------------------

async function pushIngredientMutation(uid: string, item: SyncQueueItem): Promise<void> {
  const db = getFirebaseFirestore();
  const payload = JSON.parse(item.payloadJson) as Ingredient;
  if (payload.ownerUid !== uid) {
    throw new Error('Từ chối đồng bộ dữ liệu không thuộc tài khoản hiện tại');
  }

  const ref = ingredientDocRef(uid, item.entityId);

  await runTransaction(db, async (txn) => {
    const snap = await txn.get(ref);
    if (snap.exists()) {
      const remote = snap.data() as Partial<Ingredient>;
      // Conflict resolution: preserve newer remote edit unless local timestamp is newer
      if (
        remote.updatedAt &&
        payload.updatedAt &&
        remote.updatedAt > payload.updatedAt &&
        (remote.version ?? 0) >= payload.version
      ) {
        return;
      }
    }

    if (item.operation === 'DELETE') {
      txn.set(
        ref,
        {
          isDeleted: true,
          isActive: false,
          updatedAt: payload.updatedAt,
          version: payload.version,
        },
        { merge: true }
      );
    } else {
      txn.set(
        ref,
        {
          id: payload.id,
          ownerUid: uid,
          name: payload.name,
          unit: payload.unit,
          isActive: payload.isActive,
          isDeleted: payload.isDeleted,
          createdAt: payload.createdAt,
          updatedAt: payload.updatedAt,
          version: payload.version,
        },
        { merge: true }
      );
    }
  });
}

async function pushProposalMutation(uid: string, item: SyncQueueItem): Promise<void> {
  const db = getFirebaseFirestore();

  if (item.operation === 'DELETE') {
    const payload = JSON.parse(item.payloadJson) as {
      id: string;
      ownerUid: string;
      updatedAt: string;
      version: number;
    };
    if (payload.ownerUid !== uid) {
      throw new Error('Từ chối xóa phiếu không thuộc tài khoản hiện tại');
    }
    await setDoc(
      proposalDocRef(uid, payload.id),
      {
        isDeleted: true,
        updatedAt: payload.updatedAt,
        version: payload.version,
      },
      { merge: true }
    );
    return;
  }

  const payload = JSON.parse(item.payloadJson) as {
    proposal: Proposal;
    items: ProposalItem[];
  };

  if (payload.proposal.ownerUid !== uid) {
    throw new Error('Từ chối đồng bộ phiếu không thuộc tài khoản hiện tại');
  }

  const pRef = proposalDocRef(uid, payload.proposal.id);
  const itemsCol = proposalItemsColRef(uid, payload.proposal.id);

  // Check remote conflict first
  const snap = await getDoc(pRef);
  if (snap.exists()) {
    const remote = snap.data() as Partial<Proposal>;
    if (
      remote.updatedAt &&
      remote.updatedAt > payload.proposal.updatedAt &&
      (remote.version ?? 0) >= payload.proposal.version
    ) {
      return;
    }
  }

  const existingItemsSnap = await getDocs(itemsCol);
  const nextItemIds = new Set(payload.items.map((x) => x.id));

  const batch = writeBatch(db);
  batch.set(
    pRef,
    {
      id: payload.proposal.id,
      ownerUid: uid,
      code: payload.proposal.code,
      title: payload.proposal.title,
      startDate: payload.proposal.startDate,
      endDate: payload.proposal.endDate,
      notes: payload.proposal.notes,
      createdByUid: uid,
      createdByName: payload.proposal.createdByName,
      status: payload.proposal.status,
      sharedWithUids: payload.proposal.sharedWithUids ?? [],
      isDeleted: payload.proposal.isDeleted,
      createdAt: payload.proposal.createdAt,
      updatedAt: payload.proposal.updatedAt,
      version: payload.proposal.version,
    },
    { merge: true }
  );

  for (const existingDoc of existingItemsSnap.docs) {
    if (!nextItemIds.has(existingDoc.id)) {
      batch.delete(existingDoc.ref);
    }
  }

  for (const line of payload.items) {
    batch.set(doc(itemsCol, line.id), {
      id: line.id,
      proposalId: payload.proposal.id,
      ownerUid: uid,
      ingredientId: line.ingredientId,
      ingredientNameSnapshot: line.ingredientNameSnapshot,
      unitSnapshot: line.unitSnapshot,
      proposedQuantity: roundQuantity(line.proposedQuantity),
      notes: line.notes,
      sortOrder: line.sortOrder,
      createdAt: line.createdAt,
      updatedAt: line.updatedAt,
    });
  }

  await batch.commit();
}

async function pushReceiptMutation(uid: string, item: SyncQueueItem): Promise<void> {
  const db = getFirebaseFirestore();
  const payload = JSON.parse(item.payloadJson) as Receipt & { proposalId: string };
  if (payload.ownerUid !== uid) {
    throw new Error('Từ chối đồng bộ giao dịch không thuộc tài khoản hiện tại');
  }

  const proposalId = item.parentId ?? payload.proposalId;
  const rRef = proposalReceiptDocRef(uid, proposalId, item.entityId);
  const pRef = proposalDocRef(uid, proposalId);

  const itemsSnap = await getDocs(proposalItemsColRef(uid, proposalId));
  const receiptsSnap = await getDocs(proposalReceiptsColRef(uid, proposalId));

  await runTransaction(db, async (txn) => {
    const remoteReceiptSnap = await txn.get(rRef);
    if (remoteReceiptSnap.exists()) {
      const remote = remoteReceiptSnap.data() as Partial<Receipt>;
      if (
        remote.updatedAt &&
        payload.updatedAt &&
        remote.updatedAt > payload.updatedAt &&
        (remote.version ?? 0) >= payload.version
      ) {
        return;
      }
    }

    if (item.operation === 'DELETE') {
      txn.set(
        rRef,
        {
          isDeleted: true,
          updatedByUid: uid,
          updatedAt: payload.updatedAt,
          version: payload.version,
        },
        { merge: true }
      );
    } else {
      txn.set(
        rRef,
        {
          id: payload.id,
          proposalId,
          ownerUid: uid,
          ingredientId: payload.ingredientId,
          ingredientNameSnapshot: payload.ingredientNameSnapshot,
          unitSnapshot: payload.unitSnapshot,
          receiptDate: payload.receiptDate,
          receivedAt: payload.receivedAt,
          quantity: roundQuantity(payload.quantity),
          notes: payload.notes,
          createdByUid: payload.createdByUid || uid,
          createdByName: payload.createdByName,
          updatedByUid: uid,
          isDeleted: payload.isDeleted,
          createdAt: payload.createdAt,
          updatedAt: payload.updatedAt,
          version: payload.version,
        },
        { merge: true }
      );
    }

    // Recompute parent proposal status transactionally using current items + merged receipt state
    const items = itemsSnap.docs.map((d) => d.data() as ProposalItem);
    const receiptMap = new Map<string, Receipt>();
    for (const d of receiptsSnap.docs) {
      receiptMap.set(d.id, d.data() as Receipt);
    }

    if (item.operation === 'DELETE') {
      const existing = receiptMap.get(item.entityId);
      if (existing) {
        receiptMap.set(item.entityId, { ...existing, isDeleted: true });
      }
    } else {
      receiptMap.set(item.entityId, payload);
    }

    const byIng = new Map<string, Receipt[]>();
    for (const r of receiptMap.values()) {
      if (r.isDeleted) continue;
      const arr = byIng.get(r.ingredientId) ?? [];
      arr.push(r);
      byIng.set(r.ingredientId, arr);
    }

    const computedStatus = calculateProposalStatus(
      items.map((line) => ({
        proposedQuantity: line.proposedQuantity,
        totalReceived: calculateTotalReceived(byIng.get(line.ingredientId) ?? []),
      }))
    );

    txn.set(
      pRef,
      {
        status: computedStatus,
        updatedAt: getCurrentIsoTimestamp(),
      },
      { merge: true }
    );
  });
}

export async function pushSyncQueueItemRemote(
  uid: string,
  item: SyncQueueItem
): Promise<void> {
  if (!isFirebaseConfigured()) {
    throw new Error('Firebase chưa được cấu hình');
  }

  switch (item.entityType) {
    case 'profile': {
      const profile = JSON.parse(item.payloadJson) as UserProfile;
      await ensureUserProfileRemote(profile);
      return;
    }
    case 'ingredient':
      await pushIngredientMutation(uid, item);
      return;
    case 'proposal':
      await pushProposalMutation(uid, item);
      return;
    case 'receipt':
      await pushReceiptMutation(uid, item);
      return;
  }
}

// ---------------------------------------------------------------------------
// Real-time Pull Subscriptions
// ---------------------------------------------------------------------------

export function subscribeToUserWorkspace(
  uid: string,
  onRemoteMerged: () => void,
  onSyncError?: (error: Error) => void
): Unsubscribe {
  if (!isFirebaseConfigured()) {
    return () => {};
  }

  const proposalSubUnsubs = new Map<string, { items: Unsubscribe; receipts: Unsubscribe }>();

  const unsubIngredients = onSnapshot(
    ingredientsColRef(uid),
    async (snapshot) => {
      try {
        const changedDocs = snapshot
          .docChanges()
          .filter((c) => c.type !== 'removed')
          .map((c) => c.doc);
        if (changedDocs.length === 0) return;

        const list = changedDocs.map((d) => ({
          ...(d.data() as Ingredient),
          id: d.id,
          ownerUid: uid,
          syncStatus: 'synced' as const,
        }));
        const didChange = await mergeRemoteIngredientsLocal(uid, list);
        if (didChange) {
          onRemoteMerged();
        }
      } catch (err) {
        onSyncError?.(err instanceof Error ? err : new Error(String(err)));
      }
    },
    (err) => onSyncError?.(err)
  );

  const unsubProposals = onSnapshot(
    proposalsColRef(uid),
    async (snapshot) => {
      try {
        const changes = snapshot.docChanges();
        if (changes.length === 0) return;

        const mergedBundle: Array<{ proposal: Proposal; items: ProposalItem[] }> = [];
        let anyChanged = false;

        for (const change of changes) {
          const proposalId = change.doc.id;
          if (change.type === 'removed') {
            const existingSubs = proposalSubUnsubs.get(proposalId);
            if (existingSubs) {
              existingSubs.items();
              existingSubs.receipts();
              proposalSubUnsubs.delete(proposalId);
            }
            continue;
          }

          const pData = change.doc.data() as Proposal;
          const isNewListener = !proposalSubUnsubs.has(proposalId);

          if (isNewListener) {
            const itemsSnap = await getDocs(proposalItemsColRef(uid, proposalId));
            const items = itemsSnap.docs.map((it) => ({
              ...(it.data() as ProposalItem),
              id: it.id,
              proposalId,
              ownerUid: uid,
            }));

            mergedBundle.push({
              proposal: {
                ...pData,
                id: proposalId,
                ownerUid: uid,
                syncStatus: 'synced',
              },
              items,
            });

            const unsubItems = onSnapshot(
              proposalItemsColRef(uid, proposalId),
              async (iSnap) => {
                try {
                  if (iSnap.docChanges().length === 0) return;
                  const latestProposalSnap = await getDoc(proposalDocRef(uid, proposalId));
                  if (!latestProposalSnap.exists()) return;
                  const latestProposal = {
                    ...(latestProposalSnap.data() as Proposal),
                    id: proposalId,
                    ownerUid: uid,
                    syncStatus: 'synced' as const,
                  };
                  const latestItems = iSnap.docs.map((it) => ({
                    ...(it.data() as ProposalItem),
                    id: it.id,
                    proposalId,
                    ownerUid: uid,
                  }));
                  const changed = await mergeRemoteProposalsLocal(uid, [
                    { proposal: latestProposal, items: latestItems },
                  ]);
                  if (changed) {
                    onRemoteMerged();
                  }
                } catch (err) {
                  onSyncError?.(err instanceof Error ? err : new Error(String(err)));
                }
              },
              (err) => onSyncError?.(err)
            );

            const unsubReceipts = onSnapshot(
              proposalReceiptsColRef(uid, proposalId),
              async (rSnap) => {
                try {
                  const rChanged = rSnap
                    .docChanges()
                    .filter((c) => c.type !== 'removed')
                    .map((c) => ({
                      ...(c.doc.data() as Receipt),
                      id: c.doc.id,
                      proposalId,
                      ownerUid: uid,
                      syncStatus: 'synced' as const,
                    }));
                  if (rChanged.length === 0) return;
                  const changed = await mergeRemoteReceiptsLocal(uid, proposalId, rChanged);
                  if (changed) {
                    onRemoteMerged();
                  }
                } catch (err) {
                  onSyncError?.(err instanceof Error ? err : new Error(String(err)));
                }
              },
              (err) => onSyncError?.(err)
            );

            proposalSubUnsubs.set(proposalId, { items: unsubItems, receipts: unsubReceipts });
          } else {
            // Existing proposal modified remotely; update metadata without re-fetching all receipts
            const itemsSnap = await getDocs(proposalItemsColRef(uid, proposalId));
            const items = itemsSnap.docs.map((it) => ({
              ...(it.data() as ProposalItem),
              id: it.id,
              proposalId,
              ownerUid: uid,
            }));
            mergedBundle.push({
              proposal: {
                ...pData,
                id: proposalId,
                ownerUid: uid,
                syncStatus: 'synced',
              },
              items,
            });
          }
        }

        if (mergedBundle.length > 0) {
          const changed = await mergeRemoteProposalsLocal(uid, mergedBundle);
          if (changed) {
            anyChanged = true;
          }
        }
        if (anyChanged) {
          onRemoteMerged();
        }
      } catch (err) {
        onSyncError?.(err instanceof Error ? err : new Error(String(err)));
      }
    },
    (err) => onSyncError?.(err)
  );

  return () => {
    unsubIngredients();
    unsubProposals();
    for (const subs of proposalSubUnsubs.values()) {
      subs.items();
      subs.receipts();
    }
    proposalSubUnsubs.clear();
  };
}
