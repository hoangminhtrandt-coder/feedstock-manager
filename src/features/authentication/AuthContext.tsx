import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import {
  getUserProfileLocal,
  seedDefaultIngredientsLocal,
  upsertUserProfileLocal,
} from '@/database/sqlite/repositories';
import {
  mapAuthUserToProfile,
  signInWithGoogleAccount,
  signOutAccount,
  subscribeAuthState,
  translateAuthError,
  verifySessionValidity,
} from '@/services/firebase/authService';
import {
  getFirebaseConfigurationIssues,
  isFirebaseConfigured,
} from '@/services/firebase/config';
import {
  pullRemoteWorkspace,
  subscribeToUserWorkspace,
} from '@/services/firebase/firestoreService';
import { setLastSignedInUid } from '@/services/storage/preferences';
import { syncCoordinator, type SyncStatusSnapshot } from '@/services/sync/syncEngine';
import type { UserProfile } from '@/types';

interface AuthContextValue {
  user: UserProfile | null;
  isLoading: boolean;
  isSigningIn: boolean;
  authError: string | null;
  firebaseReady: boolean;
  firebaseIssues: string[];
  syncStatus: SyncStatusSnapshot;
  dataRevision: number;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  triggerManualSync: () => Promise<SyncStatusSnapshot>;
  notifyLocalDataChanged: () => void;
  clearAuthError: () => void;
}

const DEFAULT_SYNC_STATUS: SyncStatusSnapshot = {
  isOnline: true,
  isSyncing: false,
  pendingCount: 0,
  failedCount: 0,
  syncedCount: 0,
  lastSyncedAt: null,
  lastError: null,
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatusSnapshot>(DEFAULT_SYNC_STATUS);
  const [dataRevision, setDataRevision] = useState(0);

  const firebaseReady = useMemo(() => isFirebaseConfigured(), []);
  const firebaseIssues = useMemo(() => getFirebaseConfigurationIssues(), []);
  const workspaceUnsubRef = useRef<(() => void) | null>(null);
  const currentUidRef = useRef<string | null>(null);
  const lastPullAtRef = useRef<number>(0);

  const bumpRevision = useCallback(() => {
    setDataRevision((prev) => prev + 1);
  }, []);

  useEffect(() => {
    const unsubSync = syncCoordinator.subscribe((snapshot) => {
      setSyncStatus(snapshot);
    });
    return unsubSync;
  }, []);

  useEffect(() => {
    const unsubAuth = subscribeAuthState(
      async (firebaseUser) => {
        if (workspaceUnsubRef.current) {
          workspaceUnsubRef.current();
          workspaceUnsubRef.current = null;
        }

        if (!firebaseUser) {
          currentUidRef.current = null;
          syncCoordinator.stop();
          await setLastSignedInUid(null);
          setUser(null);
          setIsLoading(false);
          return;
        }

        const stillValid = await verifySessionValidity(firebaseUser);
        if (!stillValid) {
          await signOutAccount();
          currentUidRef.current = null;
          syncCoordinator.stop();
          setUser(null);
          setAuthError('Phiên đăng nhập đã bị thu hồi hoặc hết hạn. Vui lòng đăng nhập lại.');
          setIsLoading(false);
          return;
        }

        currentUidRef.current = firebaseUser.uid;
        await setLastSignedInUid(firebaseUser.uid);

        const mapped = mapAuthUserToProfile(firebaseUser);
        const existingLocal = await getUserProfileLocal(mapped.uid);
        const profileToSave: UserProfile = {
          ...mapped,
          createdAt: existingLocal?.createdAt ?? mapped.createdAt,
        };
        await upsertUserProfileLocal(profileToSave, true);
        await seedDefaultIngredientsLocal(profileToSave.uid);

        setUser(profileToSave);
        setAuthError(null);
        setIsLoading(false);
        bumpRevision();

        await syncCoordinator.startForUser(profileToSave.uid);

        workspaceUnsubRef.current = subscribeToUserWorkspace(
          profileToSave.uid,
          () => {
            bumpRevision();
            void syncCoordinator.emitStatus();
          },
          (err) => {
            if (err.message.toLowerCase().includes('permission')) {
              setAuthError('Không có quyền truy cập dữ liệu hoặc phiên đã hết hạn.');
            }
            syncCoordinator.reportExternalError(err.message);
          }
        );

        try {
          const pulledChanged = await pullRemoteWorkspace(profileToSave.uid);
          lastPullAtRef.current = Date.now();
          if (pulledChanged) {
            bumpRevision();
            void syncCoordinator.emitStatus();
          }
        } catch {
          // Listener / manual refresh will retry when network recovers
        }
      },
      (err) => {
        setAuthError(translateAuthError(err));
        setIsLoading(false);
      }
    );

    return () => {
      unsubAuth();
      if (workspaceUnsubRef.current) {
        workspaceUnsubRef.current();
        workspaceUnsubRef.current = null;
      }
      syncCoordinator.stop();
    };
  }, [bumpRevision]);

  // Two-way sync when app returns to foreground (reconciles suspended mobile listeners)
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      const uid = currentUidRef.current;
      if (nextState === 'active' && uid) {
        void (async () => {
          await syncCoordinator.flushQueue({ retryFailed: true });
          const now = Date.now();
          if (now - lastPullAtRef.current >= 5000) {
            lastPullAtRef.current = now;
            try {
              const pulledChanged = await pullRemoteWorkspace(uid);
              if (pulledChanged) {
                bumpRevision();
                await syncCoordinator.emitStatus();
              }
            } catch {
              // Non-fatal while offline
            }
          }
        })();
      }
    });
    return () => sub.remove();
  }, [bumpRevision]);

  const signInWithGoogle = useCallback(async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogleAccount();
    } catch (err) {
      setAuthError(translateAuthError(err));
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    setAuthError(null);
    try {
      if (workspaceUnsubRef.current) {
        workspaceUnsubRef.current();
        workspaceUnsubRef.current = null;
      }
      syncCoordinator.stop();
      await signOutAccount();
      setUser(null);
    } catch (err) {
      setAuthError(translateAuthError(err));
    }
  }, []);

  const triggerManualSync = useCallback(async () => {
    const pushSnap = await syncCoordinator.flushQueue({ retryFailed: true });
    const uid = currentUidRef.current;
    if (uid && pushSnap.isOnline) {
      try {
        await pullRemoteWorkspace(uid);
        lastPullAtRef.current = Date.now();
      } catch (err) {
        syncCoordinator.reportExternalError(
          err instanceof Error ? err.message : 'Không thể tải dữ liệu mới từ Firebase'
        );
      }
    }
    bumpRevision();
    return syncCoordinator.getSnapshot();
  }, [bumpRevision]);

  const notifyLocalDataChanged = useCallback(() => {
    bumpRevision();
    syncCoordinator.scheduleFlush(250);
  }, [bumpRevision]);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      isSigningIn,
      authError,
      firebaseReady,
      firebaseIssues,
      syncStatus,
      dataRevision,
      signInWithGoogle,
      signOut,
      triggerManualSync,
      notifyLocalDataChanged,
      clearAuthError,
    }),
    [
      user,
      isLoading,
      isSigningIn,
      authError,
      firebaseReady,
      firebaseIssues,
      syncStatus,
      dataRevision,
      signInWithGoogle,
      signOut,
      triggerManualSync,
      notifyLocalDataChanged,
      clearAuthError,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuthSession(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuthSession must be used inside AuthProvider');
  }
  return ctx;
}
