import * as Network from 'expo-network';
import {
  getSyncCountsLocal,
  listSyncQueueLocal,
  markSyncQueueItemResult,
  retryFailedSyncItemsLocal,
} from '@/database/sqlite/repositories';
import { isFirebaseConfigured } from '@/services/firebase/config';
import { pushSyncQueueItemRemote } from '@/services/firebase/firestoreService';

export interface SyncStatusSnapshot {
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  failedCount: number;
  syncedCount: number;
  lastSyncedAt: string | null;
  lastError: string | null;
}

type SyncListener = (snapshot: SyncStatusSnapshot) => void;

class SyncCoordinator {
  private activeUid: string | null = null;
  private isSyncing = false;
  private isOnline = true;
  private lastError: string | null = null;
  private listeners = new Set<SyncListener>();
  private networkSub: { remove: () => void } | null = null;
  private inflightFlush: Promise<SyncStatusSnapshot> | null = null;
  private pendingReschedule = false;
  private pendingRetryFailed = false;
  private scheduledTimer: ReturnType<typeof setTimeout> | null = null;

  public subscribe(listener: SyncListener): () => void {
    this.listeners.add(listener);
    void this.emitStatus();
    return () => {
      this.listeners.delete(listener);
    };
  }

  public async startForUser(uid: string): Promise<void> {
    this.activeUid = uid;
    this.lastError = null;

    const state = await Network.getNetworkStateAsync();
    this.isOnline = Boolean(state.isConnected && state.isInternetReachable !== false);

    if (!this.networkSub) {
      this.networkSub = Network.addNetworkStateListener((event) => {
        const nextOnline = Boolean(event.isConnected && event.isInternetReachable !== false);
        const transitionedOnline = !this.isOnline && nextOnline;
        this.isOnline = nextOnline;
        void this.emitStatus();
        if (transitionedOnline && this.activeUid) {
          void this.flushQueue({ retryFailed: true });
        }
      });
    }

    await this.emitStatus();
    if (this.isOnline) {
      await this.flushQueue({ retryFailed: true });
    }
  }

  public reportExternalError(message: string | null): void {
    this.lastError = message;
    void this.emitStatus();
  }

  public stop(): void {
    this.activeUid = null;
    this.isSyncing = false;
    this.lastError = null;
    this.pendingReschedule = false;
    this.pendingRetryFailed = false;
    if (this.scheduledTimer) {
      clearTimeout(this.scheduledTimer);
      this.scheduledTimer = null;
    }
    if (this.networkSub) {
      this.networkSub.remove();
      this.networkSub = null;
    }
    void this.emitStatus();
  }

  public scheduleFlush(delayMs = 300): void {
    if (!this.activeUid) return;
    if (this.scheduledTimer) {
      clearTimeout(this.scheduledTimer);
    }
    this.scheduledTimer = setTimeout(() => {
      this.scheduledTimer = null;
      if (this.activeUid) {
        void this.flushQueue({ retryFailed: false });
      }
    }, delayMs);
  }

  public async getSnapshot(): Promise<SyncStatusSnapshot> {
    if (!this.activeUid) {
      return {
        isOnline: this.isOnline,
        isSyncing: false,
        pendingCount: 0,
        failedCount: 0,
        syncedCount: 0,
        lastSyncedAt: null,
        lastError: this.lastError,
      };
    }

    const counts = await getSyncCountsLocal(this.activeUid);
    return {
      isOnline: this.isOnline,
      isSyncing: this.isSyncing,
      pendingCount: counts.pending,
      failedCount: counts.failed,
      syncedCount: counts.synced,
      lastSyncedAt: counts.lastSyncedAt,
      lastError: this.lastError,
    };
  }

  public async emitStatus(): Promise<void> {
    const snap = await this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  public async flushQueue(options?: { retryFailed?: boolean }): Promise<SyncStatusSnapshot> {
    if (this.inflightFlush) {
      this.pendingReschedule = true;
      if (options?.retryFailed) {
        this.pendingRetryFailed = true;
      }
      return this.inflightFlush;
    }

    this.inflightFlush = this.runFlush(options?.retryFailed ?? false).finally(() => {
      this.inflightFlush = null;
    });
    return this.inflightFlush;
  }

  private async runFlush(initialRetryFailed: boolean): Promise<SyncStatusSnapshot> {
    const uid = this.activeUid;
    if (!uid) {
      return this.getSnapshot();
    }

    const net = await Network.getNetworkStateAsync();
    this.isOnline = Boolean(net.isConnected && net.isInternetReachable !== false);

    if (!this.isOnline || !isFirebaseConfigured()) {
      await this.emitStatus();
      return this.getSnapshot();
    }

    this.isSyncing = true;
    this.lastError = null;
    await this.emitStatus();

    try {
      let retryFailed = initialRetryFailed;
      // Keep draining while mutations added mid-flight are waiting in the queue
      for (let pass = 0; pass < 10; pass += 1) {
        this.pendingReschedule = false;
        const shouldRetry = retryFailed || this.pendingRetryFailed;
        this.pendingRetryFailed = false;
        retryFailed = false;

        if (shouldRetry) {
          await retryFailedSyncItemsLocal(uid);
        }

        const pendingItems = await listSyncQueueLocal(uid, ['pending']);
        if (pendingItems.length === 0) {
          if (!this.pendingReschedule) {
            break;
          }
          continue;
        }

        for (const queueItem of pendingItems) {
          if (this.activeUid !== uid) {
            break;
          }
          try {
            await pushSyncQueueItemRemote(uid, queueItem);
            await markSyncQueueItemResult(uid, queueItem, { ok: true });
          } catch (err) {
            const message = err instanceof Error ? err.message : 'Lỗi đồng bộ dữ liệu';
            this.lastError = message;
            await markSyncQueueItemResult(uid, queueItem, { ok: false, error: message });
          }
        }

        const remainingPending = await listSyncQueueLocal(uid, ['pending']);
        if (remainingPending.length === 0 && !this.pendingReschedule) {
          break;
        }
      }
    } finally {
      this.isSyncing = false;
      await this.emitStatus();
    }

    return this.getSnapshot();
  }
}

export const syncCoordinator = new SyncCoordinator();
