export type SyncStatus = 'pending' | 'synced' | 'failed';

export type SyncOperation = 'UPSERT' | 'DELETE';

export type SyncEntityType = 'profile' | 'ingredient' | 'proposal' | 'receipt';

export type IngredientTrackingStatus = 'not_received' | 'in_progress' | 'sufficient' | 'surplus';

export type ProposalStatus = 'in_progress' | 'completed';

export type PeriodFilterPreset =
  | 'today'
  | 'last_7_days'
  | 'current_month'
  | 'previous_month'
  | 'current_year'
  | 'custom';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Ingredient {
  id: string;
  ownerUid: string;
  name: string;
  unit: string;
  isActive: boolean;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
  syncStatus: SyncStatus;
  version: number;
}

export interface ProposalItem {
  id: string;
  proposalId: string;
  ownerUid: string;
  ingredientId: string;
  ingredientNameSnapshot: string;
  unitSnapshot: string;
  proposedQuantity: number;
  notes: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface Proposal {
  id: string;
  ownerUid: string;
  code: string;
  title: string;
  startDate: string; // YYYY-MM-DD in Asia/Ho_Chi_Minh
  endDate: string; // YYYY-MM-DD in Asia/Ho_Chi_Minh
  notes: string;
  createdByUid: string;
  createdByName: string;
  status: ProposalStatus;
  /** Reserved for future multi-account proposal sharing */
  sharedWithUids?: string[];
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
  syncStatus: SyncStatus;
  version: number;
}

export interface Receipt {
  id: string;
  proposalId: string;
  ownerUid: string;
  ingredientId: string;
  ingredientNameSnapshot: string;
  unitSnapshot: string;
  receiptDate: string; // YYYY-MM-DD in Asia/Ho_Chi_Minh
  receivedAt: string; // ISO UTC timestamp
  quantity: number;
  notes: string;
  createdByUid: string;
  createdByName: string;
  updatedByUid: string;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
  syncStatus: SyncStatus;
  version: number;
}

export interface SyncQueueItem {
  id: string;
  ownerUid: string;
  entityType: SyncEntityType;
  entityId: string;
  parentId: string | null;
  operation: SyncOperation;
  payloadJson: string;
  status: SyncStatus;
  retryCount: number;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
  syncedAt: string | null;
}

export interface TrackingMatrixRow {
  itemId: string;
  ingredientId: string;
  ingredientName: string;
  unit: string;
  proposedQuantity: number;
  dailyTotals: Record<string, number>;
  totalReceived: number;
  difference: number;
  shortage: number;
  surplus: number;
  status: IngredientTrackingStatus;
  statusNote: string;
  itemNotes: string;
  sortOrder: number;
}

export interface TrackingMatrixSummary {
  totalProposed: number;
  totalReceived: number;
  totalShortage: number;
  totalSurplus: number;
  overallStatus: ProposalStatus;
}

export interface TrackingMatrix {
  proposal: Proposal;
  dateColumns: string[];
  rows: TrackingMatrixRow[];
  summary: TrackingMatrixSummary;
}

export interface ProposalWithSummary extends Proposal {
  items: ProposalItem[];
  receipts: Receipt[];
  computedStatus: ProposalStatus;
  totalProposed: number;
  totalReceived: number;
  totalShortage: number;
  totalSurplus: number;
}
