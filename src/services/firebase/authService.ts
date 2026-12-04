import {
  GoogleSignin,
  isCancelledResponse,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import {
  GoogleAuthProvider,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  type Unsubscribe,
  type User,
} from 'firebase/auth';
import { Platform } from 'react-native';
import { upsertUserProfileLocal } from '@/database/sqlite/repositories';
import {
  getFirebaseAuth,
  getFirebaseEnvConfig,
  getGoogleOAuthConfig,
  isFirebaseConfigured,
} from '@/services/firebase/config';
import { ensureUserProfileRemote } from '@/services/firebase/firestoreService';
import type { UserProfile } from '@/types';
import { getCurrentIsoTimestamp } from '@/utils/date';

let googleConfigured = false;

export function configureGoogleSignIn(): void {
  if (Platform.OS === 'web' || googleConfigured) {
    return;
  }
  const { webClientId, iosClientId } = getGoogleOAuthConfig();
  if (!webClientId) {
    return;
  }
  GoogleSignin.configure({
    webClientId,
    iosClientId: iosClientId || undefined,
    offlineAccess: false,
    profileImageSize: 160,
  });
  googleConfigured = true;
}

export function mapAuthUserToProfile(user: User): UserProfile {
  const now = getCurrentIsoTimestamp();
  return {
    uid: user.uid,
    displayName: user.displayName?.trim() || user.email?.split('@')[0] || 'Người dùng',
    email: user.email || '',
    photoURL: user.photoURL || null,
    createdAt: user.metadata.creationTime
      ? new Date(user.metadata.creationTime).toISOString()
      : now,
    updatedAt: now,
  };
}

export function translateAuthError(error: unknown): string {
  if (isErrorWithCode(error)) {
    switch (error.code) {
      case statusCodes.SIGN_IN_CANCELLED:
        return 'Bạn đã hủy đăng nhập Google.';
      case statusCodes.IN_PROGRESS:
        return 'Quá trình đăng nhập đang diễn ra, vui lòng đợi.';
      case statusCodes.PLAY_SERVICES_NOT_AVAILABLE:
        return 'Thiết bị chưa cài đặt hoặc cần cập nhật Google Play Services.';
      case statusCodes.SIGN_IN_REQUIRED:
        return 'Phiên đăng nhập Google đã hết hạn. Vui lòng đăng nhập lại.';
    }
  }

  if (error && typeof error === 'object' && 'code' in error) {
    const code = String((error as { code: unknown }).code);
    switch (code) {
      case 'auth/user-disabled':
        return 'Tài khoản Google này đã bị vô hiệu hóa trên hệ thống.';
      case 'auth/user-token-expired':
      case 'auth/invalid-user-token':
      case 'auth/requires-recent-login':
        return 'Phiên xác thực đã bị thu hồi hoặc hết hạn. Vui lòng đăng nhập lại.';
      case 'auth/network-request-failed':
        return 'Không có kết nối mạng để xác thực với Firebase.';
      case 'auth/popup-closed-by-user':
        return 'Bạn đã đóng cửa sổ đăng nhập Google.';
      case 'auth/account-exists-with-different-credential':
        return 'Email này đã liên kết với phương thức đăng nhập khác.';
    }
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }
  return 'Đăng nhập thất bại. Vui lòng thử lại.';
}

export async function signInWithGoogleAccount(): Promise<UserProfile> {
  if (!isFirebaseConfigured()) {
    throw new Error(
      'Ứng dụng chưa được cấu hình Firebase & Google Client ID trong file .env. Xem hướng dẫn cấu hình môi trường.'
    );
  }

  const auth = getFirebaseAuth();

  if (Platform.OS === 'web') {
    const desktopBridge =
      typeof window !== 'undefined' ? window.feedstockDesktop : undefined;

    let result;
    if (desktopBridge?.isDesktop) {
      const envConfig = getFirebaseEnvConfig();
      const tokens = await desktopBridge.auth.startGoogleSignIn({
        apiKey: envConfig.apiKey,
        authDomain: envConfig.authDomain,
        projectId: envConfig.projectId,
        storageBucket: envConfig.storageBucket || undefined,
        messagingSenderId: envConfig.messagingSenderId || undefined,
        appId: envConfig.appId || undefined,
      });
      const credential = GoogleAuthProvider.credential(
        tokens.idToken ?? null,
        tokens.accessToken ?? null
      );
      result = await signInWithCredential(auth, credential);
    } else {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      result = await signInWithPopup(auth, provider);
    }

    const profile = mapAuthUserToProfile(result.user);
    await upsertUserProfileLocal(profile, false);
    await ensureUserProfileRemote(profile);
    return profile;
  }

  configureGoogleSignIn();
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });

  const response = await GoogleSignin.signIn();
  if (isCancelledResponse(response)) {
    throw new Error('Bạn đã hủy đăng nhập Google.');
  }
  if (!isSuccessResponse(response)) {
    throw new Error('Không thể nhận thông tin đăng nhập từ Google.');
  }

  const idToken = response.data.idToken;
  if (!idToken) {
    throw new Error(
      'Không nhận được Google ID Token. Kiểm tra EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID trong .env.'
    );
  }

  const credential = GoogleAuthProvider.credential(idToken);
  const firebaseResult = await signInWithCredential(auth, credential);
  const profile = mapAuthUserToProfile(firebaseResult.user);

  await upsertUserProfileLocal(profile, false);
  await ensureUserProfileRemote(profile).catch(() => {
    // Profile will be synced via queue if device goes offline right after login
  });

  return profile;
}

export async function signOutAccount(): Promise<void> {
  if (!isFirebaseConfigured()) return;
  const auth = getFirebaseAuth();

  if (Platform.OS !== 'web') {
    try {
      configureGoogleSignIn();
      await GoogleSignin.signOut();
    } catch {
      // Ignore if Google session already revoked or cleared
    }
  }

  await firebaseSignOut(auth);
}

export function subscribeAuthState(
  onUser: (user: User | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!isFirebaseConfigured()) {
    onUser(null);
    return () => {};
  }
  const auth = getFirebaseAuth();
  return onAuthStateChanged(auth, onUser, onError);
}

export async function verifySessionValidity(user: User): Promise<boolean> {
  try {
    await user.reload();
    return true;
  } catch (err) {
    if (err && typeof err === 'object' && 'code' in err) {
      const code = String((err as { code: unknown }).code);
      if (
        code === 'auth/user-disabled' ||
        code === 'auth/user-token-expired' ||
        code === 'auth/user-not-found' ||
        code === 'auth/invalid-user-token'
      ) {
        return false;
      }
    }
    // Network errors offline should NOT invalidate cached Firebase session
    return true;
  }
}
