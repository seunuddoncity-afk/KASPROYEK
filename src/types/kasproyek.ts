export type TransactionType = 'income' | 'expense';
export type PeriodFilter = 'all' | 'thisMonth' | 'last30' | 'last7' | 'custom';
export type TableTypeFilter = 'all' | TransactionType;

export interface CustomDateRange {
  startDate: string;
  endDate: string;
}

export interface Transaction {
  id: string;
  receiptNo: string;
  code: string;
  project: string;
  type: TransactionType;
  amount: number;
  volume: number;
  unit: string;
  unitPrice: number;
  category: string;
  date: string;
  party: string;
  note: string;
  receiptUrl?: string;
  fingerprint: string;
}

export interface WaConfig {
  phone: string;
  webhook: string;
  auto: boolean;
}

export interface WaInboxItem {
  id: string;
  senderPhone: string;
  senderName: string;
  receivedAt: string;
  caption: string;
  source: 'webhook' | 'manual';
  parsed: {
    type: TransactionType;
    amount: number;
    category: string;
    date: string;
    party: string;
    code: string;
    note: string;
  };
}

export interface AdminAccessConfig {
  extraAdminEmails: string[];
  lockTransactions: boolean;
  lockProjectsAndImport: boolean;
  lockSettings: boolean;
}

export interface ParsedSheetPreviewRow {
  rowIndex: number;
  tx: Transaction;
  isDuplicate: boolean;
}

export interface WorkbookSheetInfo {
  name: string;
  matrix: unknown[][];
  detectedHeaderRow: number;
  detectedScore: number;
}

export const KEY_TX = 'kasproyek_tx_v1';
export const KEY_PRJ = 'kasproyek_prj_v1';
export const KEY_WA = 'kasproyek_wa_v1';
export const KEY_ADMIN = 'kasproyek_admin_v1';

export const OWNER_ADMIN_EMAIL = 'seunuddoncity@gmail.com';
export const DEFAULT_PROJECT = 'PROYEK UTAMA';

export const DEFAULT_CATEGORIES = [
  'TERMIN / DP PROYEK',
  'BON MATERIAL / TOKO BANGUNAN',
  'UPAH TUKANG',
  'SEWA ALAT BERAT',
  'BBM & MOBILISASI',
  'MAKAN & MINUM',
  'LAINNYA',
] as const;

export const DEFAULT_WA_CONFIG: WaConfig = {
  phone: '',
  webhook: '',
  auto: false,
};

export const DEFAULT_ADMIN_CONFIG: AdminAccessConfig = {
  extraAdminEmails: [],
  lockTransactions: false,
  lockProjectsAndImport: false,
  lockSettings: false,
};
