export interface DesktopSqliteBridge {
  exec(sql: string): Promise<{ ok: boolean }>;
  run(sql: string, params?: unknown[]): Promise<{ changes: number; lastInsertRowId: number }>;
  getFirst<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | null>;
  getAll<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
}

export interface DesktopAuthConfigPayload {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
}

export interface DesktopGoogleCredentialResult {
  idToken: string | null;
  accessToken: string | null;
}

export interface DesktopSaveFileResult {
  canceled: boolean;
  filePath: string | null;
}

export interface FeedstockDesktopBridge {
  isDesktop: boolean;
  platform: string;
  sqlite: DesktopSqliteBridge;
  auth: {
    startGoogleSignIn(config: DesktopAuthConfigPayload): Promise<DesktopGoogleCredentialResult>;
  };
  exportPdf(payload: {
    html: string;
    suggestedFilename: string;
    landscape: boolean;
  }): Promise<DesktopSaveFileResult>;
  exportExcel(payload: {
    data: Uint8Array;
    suggestedFilename: string;
  }): Promise<DesktopSaveFileResult>;
}

declare global {
  interface Window {
    feedstockDesktop?: FeedstockDesktopBridge;
  }
}

export {};
