import * as Network from 'expo-network';
import type { SQLiteDatabase } from 'expo-sqlite';
import {
  createIngredientLocal,
  getSyncCountsLocal,
  listSyncQueueLocal,
  seedDefaultIngredientsLocal,
} from '@/database/sqlite/repositories';
import { isFirebaseConfigured } from '@/services/firebase/config';
import { pushSyncQueueItemRemote } from '@/services/firebase/firestoreService';
import { syncCoordinator } from '@/services/sync/syncEngine';
import { createInMemoryTestDatabase } from './helpers/inMemorySqliteAdapter';

let mockActiveTestDb: SQLiteDatabase;

jest.mock('@/database/sqlite/client', () => ({
  getDatabase: jest.fn(async () => mockActiveTestDb),
}));

jest.mock('expo-network', () => ({
  getNetworkStateAsync: jest.fn(),
  addNetworkStateListener: jest.fn(),
}));

jest.mock('@/services/firebase/config', () => ({
  isFirebaseConfigured: jest.fn(() => true),
}));

jest.mock('@/services/firebase/firestoreService', () => ({
  pushSyncQueueItemRemote: jest.fn(),
}));

describe('SyncCoordinator Offline Queue, Auto-Reconnect & Deduplication (Tests 12, 13, 15)', () => {
  let closeDb: () => void;
  let networkListener: ((ev: { isConnected: boolean; isInternetReachable: boolean }) => void) | null =
    null;

  beforeEach(async () => {
    const setup = await createInMemoryTestDatabase();
    mockActiveTestDb = setup.db;
    closeDb = setup.close;
    networkListener = null;

    jest.clearAllMocks();
    (isFirebaseConfigured as jest.Mock).mockReturnValue(true);
    (Network.addNetworkStateListener as jest.Mock).mockImplementation((cb) => {
      networkListener = cb;
      return {
        remove: () => {
          networkListener = null;
        },
      };
    });
  });

  afterEach(() => {
    syncCoordinator.stop();
    closeDb();
  });

  it('retains local mutations while offline and flushes idempotently on reconnect', async () => {
    const uid = 'uid-offline-test';
    (Network.getNetworkStateAsync as jest.Mock).mockResolvedValue({
      isConnected: false,
      isInternetReachable: false,
    });

    await syncCoordinator.startForUser(uid);
    await seedDefaultIngredientsLocal(uid, mockActiveTestDb);
    const created = await createIngredientLocal(
      uid,
      { name: 'Cám Gạo Lứt', unit: 'Kg' },
      mockActiveTestDb
    );

    // Offline flush does not call Firestore and keeps pending queue intact
    const offlineSnap = await syncCoordinator.flushQueue();
    expect(offlineSnap.isOnline).toBe(false);
    expect(offlineSnap.pendingCount).toBe(8);
    expect(pushSyncQueueItemRemote).not.toHaveBeenCalled();

    // Simulate network recovery -> automatic flush
    (Network.getNetworkStateAsync as jest.Mock).mockResolvedValue({
      isConnected: true,
      isInternetReachable: true,
    });
    (pushSyncQueueItemRemote as jest.Mock).mockResolvedValue(undefined);

    networkListener?.({ isConnected: true, isInternetReachable: true });

    // Wait a tick for async flush triggered by listener
    await new Promise((r) => setTimeout(r, 40));

    const onlineSnap = await syncCoordinator.getSnapshot();
    expect(onlineSnap.isOnline).toBe(true);
    expect(onlineSnap.pendingCount).toBe(0);
    expect(onlineSnap.failedCount).toBe(0);
    expect(onlineSnap.syncedCount).toBe(8);
    expect(onlineSnap.lastSyncedAt).not.toBeNull();

    // Re-running flush must NOT duplicate push calls for already synced items
    const callCountBefore = (pushSyncQueueItemRemote as jest.Mock).mock.calls.length;
    expect(callCountBefore).toBe(8);
    await syncCoordinator.flushQueue();
    expect((pushSyncQueueItemRemote as jest.Mock).mock.calls.length).toBe(8);

    // Failure case keeps item in queue until manual retry succeeds
    const extra = await createIngredientLocal(
      uid,
      { name: 'Men Tiêu Hóa', unit: 'Kg' },
      mockActiveTestDb
    );
    (pushSyncQueueItemRemote as jest.Mock).mockRejectedValueOnce(new Error('503 Unavailable'));

    const failedSnap = await syncCoordinator.flushQueue();
    expect(failedSnap.failedCount).toBe(1);
    const counts = await getSyncCountsLocal(uid, mockActiveTestDb);
    expect(counts.failed).toBe(1);

    // Retry manually -> succeeds
    (pushSyncQueueItemRemote as jest.Mock).mockResolvedValueOnce(undefined);
    const retriedSnap = await syncCoordinator.flushQueue({ retryFailed: true });
    expect(retriedSnap.failedCount).toBe(0);
    expect(retriedSnap.pendingCount).toBe(0);

    const queueRows = await listSyncQueueLocal(uid, ['synced'], mockActiveTestDb);
    expect(queueRows.some((q) => q.entityId === created.id)).toBe(true);
    expect(queueRows.some((q) => q.entityId === extra.id)).toBe(true);
  });

  it('drains new mutations queued while an earlier flush is in progress without stranding them', async () => {
    const uid = 'uid-concurrent-flush';
    (Network.getNetworkStateAsync as jest.Mock).mockResolvedValue({
      isConnected: true,
      isInternetReachable: true,
    });

    await syncCoordinator.startForUser(uid);
    const first = await createIngredientLocal(
      uid,
      { name: 'Bột xương thịt', unit: 'Kg' },
      mockActiveTestDb
    );

    let releaseFirstPush!: () => void;
    const firstPushGate = new Promise<void>((resolve) => {
      releaseFirstPush = resolve;
    });

    (pushSyncQueueItemRemote as jest.Mock)
      .mockImplementationOnce(async () => {
        await firstPushGate;
      })
      .mockResolvedValue(undefined);

    const flushPromise = syncCoordinator.flushQueue();
    await new Promise((r) => setTimeout(r, 10));

    // Enqueue second item while first item is still mid-upload and trigger another flush
    const second = await createIngredientLocal(
      uid,
      { name: 'Dầu cá biển', unit: 'Kg' },
      mockActiveTestDb
    );
    void syncCoordinator.flushQueue();

    releaseFirstPush();
    const finalSnap = await flushPromise;

    expect(finalSnap.pendingCount).toBe(0);
    expect(finalSnap.failedCount).toBe(0);

    const syncedRows = await listSyncQueueLocal(uid, ['synced'], mockActiveTestDb);
    expect(syncedRows.some((q) => q.entityId === first.id)).toBe(true);
    expect(syncedRows.some((q) => q.entityId === second.id)).toBe(true);
  });
});
