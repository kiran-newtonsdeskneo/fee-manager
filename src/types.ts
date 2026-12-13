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
  | 'joined_after_month';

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

export type Language = 'bn' | 'en';
export type TabKey = 'home' | 'students' | 'collect' | 'reports' | 'settings';
