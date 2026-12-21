export const APP_VERSION = 1;
export const SCHEMA_VERSION = 1;

export type UserRole = 'admin' | 'teacher' | 'student';

export interface UserDoc {
  id: string; // uid
  name: string;
  email?: string;
  role: UserRole;
  active: boolean;
  classIds: string[];
  studentId?: string;
  createdAt?: unknown;
  schemaVersion: number;
  hasPendingWrites?: boolean;
}

export interface ClassDoc {
  id: string;
  name: string;
  defaultMonthlyFee: number;
  active: boolean;
  studentCount: number;
  totalDues: number;
  noFeeMonths?: string[]; // YYYY-MM strings where no monthly fee is generated
  feesEndMonth?: string; // YYYY-MM last month fees are charged; missing = no end
  feesEndedAt?: number; // epoch ms timestamp when fee collection was ended
  createdAt?: unknown;
  schemaVersion: number;
  hasPendingWrites?: boolean;
}

export interface StudentDoc {
  id: string;
  name: string;
  guardianName: string;
  phone: string;
  classId: string;
  roll: string;
  monthlyFee: number;
  balance: number;
  active: boolean;
  joinDate: string; // YYYY-MM-DD
  importBatchId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  schemaVersion: number;
  hasPendingWrites?: boolean;
}

export type ChargeType = 'opening' | 'monthly' | 'discount' | 'adjustment';

export interface ChargeDoc {
  id: string;
  studentId: string;
  classId: string;
  type: ChargeType;
  month?: string; // YYYY-MM (monthly only)
  amount: number; // integer rupees (discount is negative)
  note: string;
  voided: boolean;
  voidReason: string;
  importBatchId?: string;
  createdBy: string;
  createdAt?: unknown;
  schemaVersion: number;
  hasPendingWrites?: boolean;
}

export type PaymentMethod = 'cash' | 'upi' | 'other';

export interface PaymentDoc {
  id: string; // R-YYMMDD-XXXX
  studentId: string;
  classId: string;
  amount: number;
  method: PaymentMethod;
  paidOn: string; // YYYY-MM-DD
  note: string;
  voided: boolean;
  voidReason: string;
  createdBy: string;
  createdAt?: unknown;
  schemaVersion: number;
  hasPendingWrites?: boolean;
}

export interface AppConfigDoc {
  instituteName: string;
  address: string;
  phone: string;
  minVersion: number;
  lockedUntilMonth: string; // YYYY-MM
  whatsappReceiptTemplateEn?: string;
  whatsappReceiptTemplateBn?: string;
  dueReminderTemplateEn?: string;
  dueReminderTemplateBn?: string;
  lastBackupAt?: unknown;
  schemaVersion: number;
  hasPendingWrites?: boolean;
}

export type TeacherPayMode = 'per_class' | 'monthly' | 'both';

export interface TeacherDoc {
  id: string;
  name: string;
  phone: string;
  userId: string; // login uid or ""
  active: boolean;
  payMode: TeacherPayMode;
  ratePerClass: number; // integer rupees
  monthlySalary: number; // integer rupees
  createdAt?: unknown;
  schemaVersion: number;
  hasPendingWrites?: boolean;
}

export interface ClassLogDoc {
  id: string; // L-YYMMDD-XXXX
  date: string; // YYYY-MM-DD
  classId: string;
  teacherId: string; // teachers doc id
  teacherUserId: string; // login uid or ""
  subject: string;
  periods: number; // integer 1-5, default 1
  note: string;
  voided: boolean;
  voidReason: string;
  createdBy: string;
  createdAt?: unknown;
  schemaVersion: number;
  hasPendingWrites?: boolean;
}

export interface MonthSkipDoc {
  id: string;
  classId: string; // classId or "ALL"
  month: string; // YYYY-MM or "ALL"
  active: boolean;
  reason?: string;
  createdBy?: string;
  createdAt?: unknown;
  schemaVersion: number;
  hasPendingWrites?: boolean;
}

export interface TeacherPayrollDoc {
  id: string; // `${teacherId}_${month}`
  teacherId: string;
  month: string; // YYYY-MM
  payMode: TeacherPayMode;
  perClassCount: number;
  logCount: number;
  ratePerClass: number;
  monthlySalary: number;
  totalAmount: number;
  voided: boolean;
  voidReason: string;
  createdBy: string;
  createdAt?: unknown;
  schemaVersion: number;
  hasPendingWrites?: boolean;
}

export interface AuditLogDoc {
  id: string;
  action: string;
  entity: string;
  entityId: string;
  summary: string;
  by: string;
  at?: unknown;
  schemaVersion: number;
  hasPendingWrites?: boolean;
}

export interface StudentBalanceDiff {
  studentId: string;
  name: string;
  roll: string;
  className: string;
  oldBalance: number;
  newBalance: number;
}

export interface ClassDuesDiff {
  classId: string;
  name: string;
  oldTotalDues: number;
  newTotalDues: number;
  oldStudentCount: number;
  newStudentCount: number;
}

export interface RecalculatePreviewResult {
  studentDiffs: StudentBalanceDiff[];
  classDiffs: ClassDuesDiff[];
  totalStudentsChecked: number;
  totalClassesChecked: number;
}

export type MonthlyFeeSkipReason =
  | 'already_generated'
  | 'zero_fee'
  | 'inactive'
  | 'joined_after_month'
  | 'no_fee_month'
  | 'class_ended';

export interface MonthlyFeeBillableStudent {
  studentId: string;
  name: string;
  roll: string;
  classId: string;
  className: string;
  amount: number;
}

export interface MonthlyFeeSkippedStudent {
  studentId: string;
  name: string;
  roll: string;
  classId: string;
  className: string;
  monthlyFee: number;
  reason: MonthlyFeeSkipReason;
}

export interface MonthlyFeeClassSummary {
  classId: string;
  className: string;
  studentCount: number;
  totalAmount: number;
}

export interface MonthlyFeePreviewResult {
  month: string;
  billable: MonthlyFeeBillableStudent[];
  skipped: MonthlyFeeSkippedStudent[];
  classSummaries: MonthlyFeeClassSummary[];
  totalAmount: number;
}

export type ImportBatchStatus = 'running' | 'partial' | 'done' | 'undone';

export interface ImportBatchDoc {
  id: string; // IMP-YYMMDD-XXXX
  type: 'students';
  fileName: string;
  rowCount: number;
  importedCount: number;
  skippedCount: number;
  totalOpeningDues: number;
  status: ImportBatchStatus;
  createdBy: string;
  createdAt?: unknown;
  schemaVersion: number;
  hasPendingWrites?: boolean;
}

export interface ValidatedImportStudentRow {
  rowNumber: number;
  raw: Record<string, string>;
  name: string;
  guardianName: string;
  phone: string;
  className: string;
  matchedClassId: string | null;
  needsClassCreation: boolean;
  roll: string;
  monthlyFee: number;
  joinDate: string; // YYYY-MM-DD
  openingDues: number;
  status: 'ok' | 'warning' | 'error';
  reasonCode?:
    | 'missing_name'
    | 'name_too_long'
    | 'missing_class'
    | 'class_not_found'
    | 'missing_roll'
    | 'duplicate_roll_in_file'
    | 'duplicate_roll_in_class'
    | 'invalid_phone'
    | 'invalid_monthly_fee'
    | 'invalid_join_date'
    | 'invalid_opening_dues'
    | 'duplicate_student';
}

export type BackupCollectionKey =
  | 'classes'
  | 'students'
  | 'charges'
  | 'payments'
  | 'teachers'
  | 'classLogs'
  | 'teacherPayments'
  | 'teacherPayroll'
  | 'monthSkips'
  | 'settings'
  | 'users'
  | 'auditLogs';

export const RESTORABLE_COLLECTION_KEYS = [
  'classes',
  'students',
  'charges',
  'payments',
  'teachers',
  'classLogs',
  'teacherPayments',
  'teacherPayroll',
  'monthSkips',
] as const;

export type RestoreCollectionKey = (typeof RESTORABLE_COLLECTION_KEYS)[number];

export interface BackupRecord {
  id: string;
  [field: string]: unknown;
}

export interface BackupFilePayload {
  meta: {
    app: 'fee-manager';
    dataContract: number;
    schemaVersion: number;
    appVersion: number;
    exportedAt: string;
    instituteName: string;
    counts: Record<string, number>;
  };
  data: Record<string, BackupRecord[]>;
}

export interface RestoreCollectionPreview {
  collection: RestoreCollectionKey;
  inBackup: number;
  alreadyExist: number;
  toCreate: BackupRecord[];
}

export interface RestoreChunkLog {
  collection: RestoreCollectionKey;
  chunkIndex: number;
  totalChunks: number;
  count: number;
  status: 'ok' | 'failed';
  errorMessage?: string;
}

export type Language = 'bn' | 'en';
export type TabKey = 'home' | 'students' | 'collect' | 'reports' | 'settings';
