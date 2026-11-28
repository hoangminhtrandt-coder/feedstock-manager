import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import * as FirebaseAuth from 'firebase/auth';
import { getAuth, initializeAuth, type Auth, type Persistence } from 'firebase/auth';
import { getFirestore, initializeFirestore, type Firestore } from 'firebase/firestore';
import { Platform } from 'react-native';

export interface FirebaseEnvConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId?: string;
}

export function getFirebaseEnvConfig(): FirebaseEnvConfig {
  const measurementId = process.env.EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID;
  return {
    apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? '',
    authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ?? '',
    projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? '',
    storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET ?? '',
    messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? '',
    appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID ?? '',
    ...(measurementId ? { measurementId } : {}),
  };
}

export function getGoogleOAuthConfig(): {
  webClientId: string;
  iosClientId: string;
  iosUrlScheme: string;
} {
  return {
    webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '',
    iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '',
    iosUrlScheme: process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME ?? '',
  };
}

export function getFirebaseConfigurationIssues(): string[] {
  const cfg = getFirebaseEnvConfig();
  const google = getGoogleOAuthConfig();
  const issues: string[] = [];

  if (!cfg.apiKey || cfg.apiKey.startsWith('your_')) {
    issues.push('Thiếu EXPO_PUBLIC_FIREBASE_API_KEY');
  }
  if (!cfg.authDomain || cfg.authDomain.includes('your-project-id')) {
    issues.push('Thiếu EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN');
  }
  if (!cfg.projectId || cfg.projectId === 'your-project-id') {
    issues.push('Thiếu EXPO_PUBLIC_FIREBASE_PROJECT_ID');
  }
  if (!cfg.appId || cfg.appId.includes('abcdef123456')) {
    issues.push('Thiếu EXPO_PUBLIC_FIREBASE_APP_ID');
  }
  if (Platform.OS !== 'web' && (!google.webClientId || google.webClientId.includes('xxxx'))) {
    issues.push('Thiếu EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID cho Google Sign-In');
  }

  return issues;
}

export function isFirebaseConfigured(): boolean {
  return getFirebaseConfigurationIssues().length === 0;
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;

export function getFirebaseApp(): FirebaseApp {
  if (cachedApp) return cachedApp;

  const issues = getFirebaseConfigurationIssues();
  if (issues.length > 0) {
    throw new Error(`Chưa cấu hình Firebase/Google Sign-In hợp lệ: ${issues.join(', ')}`);
  }

  if (getApps().length > 0) {
    cachedApp = getApp();
    return cachedApp;
  }

  cachedApp = initializeApp(getFirebaseEnvConfig());
  return cachedApp;
}

export function getFirebaseAuth(): Auth {
  if (cachedAuth) return cachedAuth;
  const app = getFirebaseApp();

  if (Platform.OS === 'web') {
    cachedAuth = getAuth(app);
    return cachedAuth;
  }

  try {
    const rnPersistenceFn = (
      FirebaseAuth as unknown as {
        getReactNativePersistence?: (storage: typeof AsyncStorage) => Persistence;
      }
    ).getReactNativePersistence;
    cachedAuth = rnPersistenceFn
      ? initializeAuth(app, { persistence: rnPersistenceFn(AsyncStorage) })
      : getAuth(app);
  } catch {
    // Already initialized (e.g., Fast Refresh)
    cachedAuth = getAuth(app);
  }
  return cachedAuth;
}

export function getFirebaseFirestore(): Firestore {
  if (cachedDb) return cachedDb;
  const app = getFirebaseApp();

  try {
    cachedDb = initializeFirestore(app, {
      experimentalAutoDetectLongPolling: true,
    });
  } catch {
    cachedDb = getFirestore(app);
  }
  return cachedDb;
}
