import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  setDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { DEFAULT_UNIT, FIRESTORE_COLLECTIONS } from '@/constants';
import {
  mergeRemoteIngredientsLocal,
  mergeRemoteProposalsLocal,
  mergeRemoteReceiptsLocal,
  upsertUserProfileLocal,
} from '@/database/sqlite/repositories';
import {
  calculateProposalStatus,
  calculateTotalReceived,
  groupReceiptsForProposalItems,
} from '@/models/calculations';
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

function mapRemoteIngredientDoc(id: string, data: Partial<Ingredient>, uid: string): Ingredient {
  return {
    id,
    ownerUid: uid,
    name: data.name ?? '',
    unit: data.unit ?? DEFAULT_UNIT,
    isActive: data.isActive ?? true,
    isDeleted: data.isDeleted ?? false,
    createdAt: data.createdAt ?? getCurrentIsoTimestamp(),
    updatedAt: data.updatedAt ?? data.createdAt ?? getCurrentIsoTimestamp(),
    syncStatus: 'synced',
    version: data.version ?? 1,
  };
}

function mapRemoteProposalDoc(id: string, data: Partial<Proposal>, uid: string): Proposal {
  const now = getCurrentIsoTimestamp();
  return {
    id,
    ownerUid: uid,
    code: data.code ?? '',
    title: data.title ?? '',
    startDate: data.startDate ?? '',
    endDate: data.endDate ?? '',
    notes: data.notes ?? '',
    createdByUid: data.createdByUid ?? uid,
    createdByName: data.createdByName ?? 'Người dùng',
    status: data.status ?? 'in_progress',
    sharedWithUids: Array.isArray(data.sharedWithUids) ? data.sharedWithUids : [],
    isDeleted: data.isDeleted ?? false,
    createdAt: data.createdAt ?? now,
    updatedAt: data.updatedAt ?? data.createdAt ?? now,
    syncStatus: 'synced',
    version: data.version ?? 1,
  };
}

function mapRemoteReceiptDoc(
  id: string,
  data: Partial<Receipt>,
  uid: string,
  proposalId: string
): Receipt {
  const createdAt = data.createdAt ?? getCurrentIsoTimestamp();
  return {
    id,
    proposalId,
    ownerUid: uid,
    ingredientId: data.ingredientId ?? '',
    ingredientNameSnapshot: data.ingredientNameSnapshot ?? '',
    unitSnapshot: data.unitSnapshot ?? DEFAULT_UNIT,
    receiptDate: data.receiptDate ?? '',
    receivedAt: data.receivedAt ?? createdAt,
    quantity: roundQuantity(Number(data.quantity ?? 0)),
    notes: data.notes ?? '',
    createdByUid: data.createdByUid ?? uid,
    createdByName: data.createdByName ?? 'Người dùng',
    updatedByUid: data.updatedByUid ?? data.createdByUid ?? uid,
    isDeleted: data.isDeleted ?? false,
    createdAt,
    updatedAt: data.updatedAt ?? createdAt,
    syncStatus: 'synced',
    version: data.version ?? 1,
  };
}

// ---------------------------------------------------------------------------
// Profile Sync
// ---------------------------------------------------------------------------

export async function ensureUserProfileRemote(profile: UserProfile): Promise<void> {
  if (!isFirebaseConfigured()) return;
  getFirebaseFirestore();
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
}

// ---------------------------------------------------------------------------
// Queue Push Operations (Idempotent, Non-Brittle & Conflict-Aware)
// ---------------------------------------------------------------------------

async function pushIngredientMutation(uid: string, item: SyncQueueItem): Promise<void> {
  const payload = JSON.parse(item.payloadJson) as Ingredient;
  if (payload.ownerUid !== uid) {
    throw new Error('Từ chối đồng bộ dữ liệu không thuộc tài khoản hiện tại');
  }

  const ref = ingredientDocRef(uid, item.entityId);
  const snap = await getDoc(ref);

  if (snap.exists()) {
    const remote = snap.data() as Partial<Ingredient>;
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
    if (!snap.exists()) {
      return;
    }
    await setDoc(
      ref,
      {
        isDeleted: true,
        isActive: false,
        updatedAt: payload.updatedAt,
        version: payload.version,
      },
      { merge: true }
    );
    return;
  }

  await setDoc(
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
    const pRef = proposalDocRef(uid, payload.id);
    const snap = await getDoc(pRef);
    if (!snap.exists()) {
      return;
    }
    await setDoc(
      pRef,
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
  const payload = JSON.parse(item.payloadJson) as Receipt & { proposalId: string };
  if (payload.ownerUid !== uid) {
    throw new Error('Từ chối đồng bộ giao dịch không thuộc tài khoản hiện tại');
  }

  const proposalId = item.parentId ?? payload.proposalId;
  const rRef = proposalReceiptDocRef(uid, proposalId, item.entityId);
  const pRef = proposalDocRef(uid, proposalId);

  const remoteReceiptSnap = await getDoc(rRef);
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
    if (!remoteReceiptSnap.exists()) {
      return;
    }
    await setDoc(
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
    await setDoc(
      rRef,
      {
        id: payload.id,
        proposalId,
        ownerUid: uid,
        ingredientId: payload.ingredientId,
        ingredientNameSnapshot: payload.ingredientNameSnapshot,
        unitSnapshot: payload.unitSnapshot || DEFAULT_UNIT,
        receiptDate: payload.receiptDate,
        receivedAt: payload.receivedAt || payload.createdAt,
        quantity: roundQuantity(payload.quantity),
        notes: payload.notes ?? '',
        createdByUid: payload.createdByUid || uid,
        createdByName: payload.createdByName || 'Người dùng',
        updatedByUid: uid,
        isDeleted: Boolean(payload.isDeleted),
        createdAt: payload.createdAt,
        updatedAt: payload.updatedAt,
        version: payload.version ?? 1,
      },
      { merge: true }
    );
  }

  // Refresh remote proposal status best-effort without letting parent contention abort the receipt push
  try {
    const pSnap = await getDoc(pRef);
    if (!pSnap.exists()) return;

    const [itemsSnap, receiptsSnap] = await Promise.all([
      getDocs(proposalItemsColRef(uid, proposalId)),
      getDocs(proposalReceiptsColRef(uid, proposalId)),
    ]);

    const items = itemsSnap.docs.map((d) => d.data() as ProposalItem);
    const receipts = receiptsSnap.docs.map((d) =>
      mapRemoteReceiptDoc(d.id, d.data() as Partial<Receipt>, uid, proposalId)
    );
    const byIng = groupReceiptsForProposalItems(items, receipts);

    const computedStatus = calculateProposalStatus(
      items.map((line) => ({
        proposedQuantity: line.proposedQuantity,
        totalReceived: calculateTotalReceived(byIng.get(line.ingredientId) ?? []),
      }))
    );

    await setDoc(
      pRef,
      {
        status: computedStatus,
        updatedAt: getCurrentIsoTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // Non-fatal: each device derives live proposal status locally and onSnapshot reconciles
  }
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
// Explicit Full Two-Way Pull (Catch-up on Startup, Foreground & Refresh)
// ---------------------------------------------------------------------------

export async function pullRemoteWorkspace(uid: string): Promise<boolean> {
  if (!isFirebaseConfigured()) {
    return false;
  }

  let anyChanged = false;

  // 1. Pull & merge ingredients first
  const ingSnap = await getDocs(ingredientsColRef(uid));
  const remoteIngredients = ingSnap.docs.map((d) =>
    mapRemoteIngredientDoc(d.id, d.data() as Partial<Ingredient>, uid)
  );
  if (remoteIngredients.length > 0) {
    const ingChanged = await mergeRemoteIngredientsLocal(uid, remoteIngredients);
    if (ingChanged) anyChanged = true;
  }

  // 2. Pull proposals and their items + receipts in parallel
  const propSnap = await getDocs(proposalsColRef(uid));
  const fetchedDetails = await Promise.all(
    propSnap.docs.map(async (pDoc) => {
      const proposalId = pDoc.id;
      const proposal = mapRemoteProposalDoc(proposalId, pDoc.data() as Partial<Proposal>, uid);
      const [itemsSnap, receiptsSnap] = await Promise.all([
        getDocs(proposalItemsColRef(uid, proposalId)),
        getDocs(proposalReceiptsColRef(uid, proposalId)),
      ]);
      const items = itemsSnap.docs.map((it) => ({
        ...(it.data() as ProposalItem),
        id: it.id,
        proposalId,
        ownerUid: uid,
      }));
      const receipts = receiptsSnap.docs.map((rDoc) =>
        mapRemoteReceiptDoc(rDoc.id, rDoc.data() as Partial<Receipt>, uid, proposalId)
      );
      return { proposal, items, receipts };
    })
  );

  // 3. Persist proposals + items FIRST so foreign keys / proposal existence ALWAYS hold for receipts
  if (fetchedDetails.length > 0) {
    const propChanged = await mergeRemoteProposalsLocal(
      uid,
      fetchedDetails.map((d) => ({ proposal: d.proposal, items: d.items }))
    );
    if (propChanged) anyChanged = true;

    for (const detail of fetchedDetails) {
      if (detail.receipts.length > 0) {
        const recChanged = await mergeRemoteReceiptsLocal(
          uid,
          detail.proposal.id,
          detail.receipts
        );
        if (recChanged) anyChanged = true;
      }
    }
  }

  return anyChanged;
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

  let disposed = false;
  const proposalSubUnsubs = new Map<string, { items: Unsubscribe; receipts: Unsubscribe }>();

  const attachProposalSubListeners = (proposalId: string) => {
    if (disposed || proposalSubUnsubs.has(proposalId)) return;

    const unsubItems = onSnapshot(
      proposalItemsColRef(uid, proposalId),
      async (iSnap) => {
        try {
          if (disposed || iSnap.docChanges().length === 0) return;
          const latestProposalSnap = await getDoc(proposalDocRef(uid, proposalId));
          if (!latestProposalSnap.exists()) return;
          const latestProposal = mapRemoteProposalDoc(
            proposalId,
            latestProposalSnap.data() as Partial<Proposal>,
            uid
          );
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
          if (disposed || rSnap.docChanges().length === 0) return;
          // Use full rSnap.docs so any earlier raced/missed receipt self-heals idempotently
          const receipts = rSnap.docs.map((d) =>
            mapRemoteReceiptDoc(d.id, d.data() as Partial<Receipt>, uid, proposalId)
          );
          const changed = await mergeRemoteReceiptsLocal(uid, proposalId, receipts);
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
  };

  const unsubIngredients = onSnapshot(
    ingredientsColRef(uid),
    async (snapshot) => {
      try {
        if (disposed || snapshot.docChanges().length === 0) return;
        const list = snapshot.docs.map((d) =>
          mapRemoteIngredientDoc(d.id, d.data() as Partial<Ingredient>, uid)
        );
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
        if (disposed) return;
        const changes = snapshot.docChanges();
        if (changes.length === 0) return;

        const mergedBundle: Array<{ proposal: Proposal; items: ProposalItem[] }> = [];
        const newProposalIds: string[] = [];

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

          const proposal = mapRemoteProposalDoc(
            proposalId,
            change.doc.data() as Partial<Proposal>,
            uid
          );
          const itemsSnap = await getDocs(proposalItemsColRef(uid, proposalId));
          const items = itemsSnap.docs.map((it) => ({
            ...(it.data() as ProposalItem),
            id: it.id,
            proposalId,
            ownerUid: uid,
          }));

          mergedBundle.push({ proposal, items });
          if (!proposalSubUnsubs.has(proposalId)) {
            newProposalIds.push(proposalId);
          }
        }

        // CRITICAL: persist proposals into SQLite BEFORE subscribing to receipts
        let anyChanged = false;
        if (mergedBundle.length > 0) {
          anyChanged = await mergeRemoteProposalsLocal(uid, mergedBundle);
        }

        for (const proposalId of newProposalIds) {
          attachProposalSubListeners(proposalId);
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
    disposed = true;
    unsubIngredients();
    unsubProposals();
    for (const subs of proposalSubUnsubs.values()) {
      subs.items();
      subs.receipts();
    }
    proposalSubUnsubs.clear();
  };
}
