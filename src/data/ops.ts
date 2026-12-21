import { deleteApp, initializeApp } from 'firebase/app';
import {
  EmailAuthProvider,
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reauthenticateWithCredential,
  signInWithEmailAndPassword,
  signOut,
  getAuth as getSecondaryAuth,
} from 'firebase/auth';
import {
  DocumentSnapshot,
  QueryDocumentSnapshot,
  Timestamp,
  Unsubscribe,
  clearIndexedDbPersistence,
  collection,
  deleteField,
  doc,
  documentId,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromCache,
  getDocsFromServer,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  startAfter,
  terminate,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getFirebaseServices, isFirebaseConfigured, resetFirebaseSingletons } from '../firebase';
import { firebaseConfig } from '../firebaseConfig';
import {
  APP_VERSION,
  AppConfigDoc,
  AuditLogDoc,
  BackupFilePayload,
  BackupRecord,
  ChargeDoc,
  ClassDoc,
  ClassDuesDiff,
  ClassLogDoc,
  ImportBatchDoc,
  ImportBatchStatus,
  MonthlyFeeBillableStudent,
  MonthlyFeeClassSummary,
  MonthlyFeePreviewResult,
  MonthlyFeeSkippedStudent,
  MonthSkipDoc,
  PaymentDoc,
  PaymentMethod,
  RESTORABLE_COLLECTION_KEYS,
  RecalculatePreviewResult,
  RestoreChunkLog,
  RestoreCollectionKey,
  RestoreCollectionPreview,
  SCHEMA_VERSION,
  StudentBalanceDiff,
  StudentDoc,
  TeacherDoc,
  TeacherPayMode,
  TeacherPayrollDoc,
  UserDoc,
  UserRole,
  ValidatedImportStudentRow,
} from '../types';
import {
  computeTeacherPayAmount,
  isClassMonthSkipped,
  shiftDaysISO,
} from '../utils/teacherDiaryCalculations';
import { todayISO } from '../i18n/translations';

export { isFirebaseConfigured };

let writesLockedByVersion = false;

export function setWritesLockedByVersion(locked: boolean): void {
  writesLockedByVersion = locked;
}

function assertWritesAllowed(): void {
  if (writesLockedByVersion) {
    throw new Error('APP_UPDATE_REQUIRED');
  }
}

function assertOnline(): void {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('NEEDS_INTERNET');
  }
}

type WriteErrorListener = (err: Error) => void;
const writeErrorListeners = new Set<WriteErrorListener>();

export function subscribeWriteErrors(listener: WriteErrorListener): () => void {
  writeErrorListeners.add(listener);
  return () => {
    writeErrorListeners.delete(listener);
  };
}

function logFirestoreError(context: string, err: unknown): Error {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code: string }).code) : '';
  const msg = err instanceof Error ? err.message : String(err);
  if (code === 'failed-precondition' || msg.toLowerCase().includes('index')) {
    console.error(`[Firestore Index Required] (${context}):`, err);
  } else {
    console.error(`[Firestore Error] (${context}):`, err);
  }
  return err instanceof Error ? err : new Error(msg);
}

export function extractFirestoreIndexInfo(err: unknown): {
  isIndexError: boolean;
  url: string | null;
  message: string;
} {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code: string }).code) : '';
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const isIndexError =
    code === 'failed-precondition' || msg.toLowerCase().includes('index');
  const urlMatch = msg.match(/https:\/\/console\.firebase\.google\.com\/[^\s)"']+/);
  return {
    isIndexError,
    url: urlMatch ? urlMatch[0] : null,
    message: msg,
  };
}

function commitBatchNonBlocking(
  batch: ReturnType<typeof writeBatch>,
  context = 'batch.commit'
): void {
  void batch.commit().catch((err) => {
    const error = logFirestoreError(context, err) as Error & { operation?: string };
    error.operation = context;
    writeErrorListeners.forEach((fn) => fn(error));
  });
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      return await navigator.storage.persist();
    }
  } catch {
    // Ignore unsupported environments
  }
  return false;
}

const LAST_SYNC_PREFIX = 'fm_last_synced_';

export function getLastSyncedAt(uid: string): string | null {
  try {
    return localStorage.getItem(`${LAST_SYNC_PREFIX}${uid}`);
  } catch {
    return null;
  }
}

export function setLastSyncedAt(uid: string, iso: string): void {
  try {
    localStorage.setItem(`${LAST_SYNC_PREFIX}${uid}`, iso);
  } catch {
    // ignore storage errors
  }
}

export function clearLastSyncedAt(uid: string): void {
  try {
    localStorage.removeItem(`${LAST_SYNC_PREFIX}${uid}`);
  } catch {
    // ignore
  }
}

export async function clearOfflineData(uid: string): Promise<void> {
  clearLastSyncedAt(uid);
  if (!isFirebaseConfigured()) return;
  const { auth, db } = getFirebaseServices();
  try {
    await signOut(auth);
  } catch {
    // ignore
  }
  try {
    await terminate(db);
    await clearIndexedDbPersistence(db);
  } finally {
    resetFirebaseSingletons();
  }
}

export async function reauthenticateCurrentUser(password: string): Promise<void> {
  assertOnline();
  if (!isFirebaseConfigured()) {
    throw new Error('FIREBASE_NOT_CONFIGURED');
  }
  const { auth } = getFirebaseServices();
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('NO_AUTH_USER');
  }
  const credential = EmailAuthProvider.credential(user.email, password);
  await reauthenticateWithCredential(user, credential);
}

export function generateId(): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

export function generateReceiptId(paidOnOrDate: string | Date = new Date()): string {
  let yy = '';
  let mm = '';
  let dd = '';
  if (typeof paidOnOrDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(paidOnOrDate)) {
    yy = paidOnOrDate.slice(2, 4);
    mm = paidOnOrDate.slice(5, 7);
    dd = paidOnOrDate.slice(8, 10);
  } else {
    const d = paidOnOrDate instanceof Date ? paidOnOrDate : new Date();
    yy = String(d.getFullYear()).slice(-2);
    mm = String(d.getMonth() + 1).padStart(2, '0');
    dd = String(d.getDate()).padStart(2, '0');
  }
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[bytes[i] % chars.length];
  }
  return `R-${yy}${mm}${dd}-${suffix}`;
}

export function generateMonthlyChargeId(studentId: string, yyyyMm: string): string {
  return `${studentId}_${yyyyMm}`;
}

export function generateImportBatchId(date: Date = new Date()): string {
  const yy = String(date.getFullYear()).slice(-2);
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[bytes[i] % chars.length];
  }
  return `IMP-${yy}${mm}${dd}-${suffix}`;
}

export function generateClassLogId(dateStrOrDate: string | Date = new Date()): string {
  let yy = '';
  let mm = '';
  let dd = '';
  if (typeof dateStrOrDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateStrOrDate)) {
    yy = dateStrOrDate.slice(2, 4);
    mm = dateStrOrDate.slice(5, 7);
    dd = dateStrOrDate.slice(8, 10);
  } else {
    const d = dateStrOrDate instanceof Date ? dateStrOrDate : new Date();
    yy = String(d.getFullYear()).slice(-2);
    mm = String(d.getMonth() + 1).padStart(2, '0');
    dd = String(d.getDate()).padStart(2, '0');
  }
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[bytes[i] % chars.length];
  }
  return `L-${yy}${mm}${dd}-${suffix}`;
}

export function generateDiscountId(dateStrOrDate: string | Date = new Date()): string {
  let yy = '';
  let mm = '';
  let dd = '';
  if (typeof dateStrOrDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateStrOrDate)) {
    yy = dateStrOrDate.slice(2, 4);
    mm = dateStrOrDate.slice(5, 7);
    dd = dateStrOrDate.slice(8, 10);
  } else {
    const d = dateStrOrDate instanceof Date ? dateStrOrDate : new Date();
    yy = String(d.getFullYear()).slice(-2);
    mm = String(d.getMonth() + 1).padStart(2, '0');
    dd = String(d.getDate()).padStart(2, '0');
  }
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[bytes[i] % chars.length];
  }
  return `D-${yy}${mm}${dd}-${suffix}`;
}

export interface AssertMonthOpenOptions {
  role: UserRole;
  lockedUntilMonth?: string | null;
  allowAdminOverride?: boolean;
  overrideReason?: string;
}

export interface AssertMonthOpenResult {
  month: string;
  isLocked: boolean;
  overriddenByAdmin: boolean;
  overrideReason: string;
}

export function assertMonthOpen(
  dateOrMonth: string,
  options: AssertMonthOpenOptions
): AssertMonthOpenResult {
  const month = (dateOrMonth || '').trim().slice(0, 7);
  const lockedUntil = (options.lockedUntilMonth || '').trim();
  const locked = Boolean(
    lockedUntil &&
      /^\d{4}-\d{2}$/.test(lockedUntil) &&
      /^\d{4}-\d{2}$/.test(month) &&
      month <= lockedUntil
  );

  if (!locked) {
    return {
      month,
      isLocked: false,
      overriddenByAdmin: false,
      overrideReason: '',
    };
  }

  if (options.role !== 'admin' || !options.allowAdminOverride) {
    throw new Error(`MONTH_LOCKED:${lockedUntil}`);
  }

  const reason = (options.overrideReason || '').trim();
  if (!reason) {
    throw new Error('MONTH_LOCK_REASON_REQUIRED');
  }

  return {
    month,
    isLocked: true,
    overriddenByAdmin: true,
    overrideReason: reason,
  };
}

function toISODateFromTimestampLocal(ts: unknown, fallback: string): string {
  if (!ts) return fallback;
  let date: Date | null = null;
  if (ts instanceof Date) date = ts;
  else if (typeof ts === 'object') {
    const obj = ts as { toDate?: () => Date; seconds?: number };
    if (typeof obj.toDate === 'function') date = obj.toDate();
    else if (typeof obj.seconds === 'number') date = new Date(obj.seconds * 1000);
  }
  if (!date || Number.isNaN(date.getTime())) return fallback;
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function toIntMoney(value: number | string): number {
  const parsed = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(parsed)) return 0;
  return Math.round(parsed);
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function addAuditLogToBatch(
  batch: ReturnType<typeof writeBatch>,
  params: {
    action: string;
    entity: string;
    entityId: string;
    summary: string;
    by: string;
  }
): void {
  const { db } = getFirebaseServices();
  const auditRef = doc(db, 'auditLogs', generateId());
  batch.set(auditRef, {
    action: params.action,
    entity: params.entity,
    entityId: params.entityId,
    summary: params.summary,
    by: params.by,
    at: serverTimestamp(),
    schemaVersion: SCHEMA_VERSION,
  });
}

// ---------------- AUTH ----------------

export function subscribeAuthState(callback: (user: User | null) => void): Unsubscribe {
  if (!isFirebaseConfigured()) {
    callback(null);
    return () => {};
  }
  const { auth } = getFirebaseServices();
  return onAuthStateChanged(auth, callback);
}

export async function getUserProfile(uid: string): Promise<UserDoc | null> {
  const { db } = getFirebaseServices();
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  const data = snap.data();
  return {
    id: snap.id,
    name: String(data.name ?? ''),
    email: data.email ? String(data.email) : undefined,
    role: (data.role as UserRole) ?? 'student',
    active: Boolean(data.active),
    classIds: Array.isArray(data.classIds) ? data.classIds.map(String) : [],
    studentId: data.studentId ? String(data.studentId) : undefined,
    createdAt: data.createdAt,
    schemaVersion: Number(data.schemaVersion ?? SCHEMA_VERSION),
  };
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserDoc | null) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const { db } = getFirebaseServices();
  return onSnapshot(
    doc(db, 'users', uid),
    { includeMetadataChanges: true },
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data();
      onData({
        id: snap.id,
        name: String(data.name ?? ''),
        email: data.email ? String(data.email) : undefined,
        role: (data.role as UserRole) ?? 'student',
        active: Boolean(data.active),
        classIds: Array.isArray(data.classIds) ? data.classIds.map(String) : [],
        studentId: data.studentId ? String(data.studentId) : undefined,
        createdAt: data.createdAt,
        schemaVersion: Number(data.schemaVersion ?? SCHEMA_VERSION),
        hasPendingWrites: snap.metadata.hasPendingWrites,
      });
    },
    (error) => onError(error)
  );
}

export async function loginWithEmail(email: string, password: string): Promise<UserDoc> {
  assertOnline();
  const { auth } = getFirebaseServices();
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  const profile = await getUserProfile(cred.user.uid);
  if (!profile || !profile.active) {
    await signOut(auth);
    throw new Error('ACCOUNT_NOT_ACTIVE');
  }
  void requestPersistentStorage();
  return profile;
}

export async function logoutUser(): Promise<void> {
  if (!isFirebaseConfigured()) return;
  const { auth } = getFirebaseServices();
  await signOut(auth);
}

// ---------------- FIRST-LOGIN INITIAL SYNC ----------------

async function safeGetDocsServerOrCache(q: ReturnType<typeof query> | ReturnType<typeof collection>) {
  try {
    return await getDocsFromServer(q);
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err ? String((err as { code: string }).code) : '';
    if (code === 'permission-denied') {
      throw err;
    }
    return await getDocs(q);
  }
}

export async function performInitialSync(
  profile: UserDoc,
  onProgress?: (completed: number, total: number) => void
): Promise<string> {
  assertOnline();
  const { db } = getFirebaseServices();

  const tasks: Array<() => Promise<unknown>> = [];

  tasks.push(async () => {
    try {
      await getDocFromServer(doc(db, 'settings', 'appConfig'));
    } catch {
      await getDoc(doc(db, 'settings', 'appConfig'));
    }
  });

  if (profile.role === 'admin') {
    const coreCollections = ['classes', 'students', 'charges', 'payments', 'users', 'auditLogs'];
    coreCollections.forEach((colName) => {
      tasks.push(() => safeGetDocsServerOrCache(collection(db, colName)));
    });

    const secondaryCollections = [
      'teachers',
      'classLogs',
      'teacherPayments',
      'teacherPayroll',
      'monthSkips',
    ];
    secondaryCollections.forEach((colName) => {
      tasks.push(async () => {
        try {
          await safeGetDocsServerOrCache(collection(db, colName));
        } catch (err) {
          const code =
            err && typeof err === 'object' && 'code' in err
              ? String((err as { code: string }).code)
              : '';
          if (code !== 'permission-denied') throw err;
        }
      });
    });
  } else if (profile.role === 'teacher') {
    const uniqueIds = Array.from(new Set((profile.classIds || []).filter(Boolean)));
    const chunks = chunkArray(uniqueIds, 30);
    chunks.forEach((chunk) => {
      tasks.push(() =>
        safeGetDocsServerOrCache(query(collection(db, 'classes'), where(documentId(), 'in', chunk)))
      );
      tasks.push(() =>
        safeGetDocsServerOrCache(query(collection(db, 'students'), where('classId', 'in', chunk)))
      );
      tasks.push(() =>
        safeGetDocsServerOrCache(query(collection(db, 'charges'), where('classId', 'in', chunk)))
      );
      tasks.push(() =>
        safeGetDocsServerOrCache(query(collection(db, 'payments'), where('classId', 'in', chunk)))
      );
    });

    // Teacher's own teacher profile & classLogs (NEVER whole collection)
    tasks.push(async () => {
      try {
        await safeGetDocsServerOrCache(
          query(collection(db, 'teachers'), where('userId', '==', profile.id))
        );
      } catch (err) {
        const code =
          err && typeof err === 'object' && 'code' in err
            ? String((err as { code: string }).code)
            : '';
        if (code !== 'permission-denied') throw err;
      }
    });

    tasks.push(() =>
      safeGetDocsServerOrCache(
        query(collection(db, 'classLogs'), where('teacherUserId', '==', profile.id))
      )
    );

    const skipChunks = chunkArray(uniqueIds, 29);
    if (skipChunks.length === 0) {
      tasks.push(async () => {
        try {
          await safeGetDocsServerOrCache(
            query(collection(db, 'monthSkips'), where('classId', '==', 'ALL'))
          );
        } catch (err) {
          const code =
            err && typeof err === 'object' && 'code' in err
              ? String((err as { code: string }).code)
              : '';
          if (code !== 'permission-denied') throw err;
        }
      });
    } else {
      skipChunks.forEach((chunk) => {
        tasks.push(async () => {
          try {
            await safeGetDocsServerOrCache(
              query(collection(db, 'monthSkips'), where('classId', 'in', [...chunk, 'ALL']))
            );
          } catch (err) {
            const code =
              err && typeof err === 'object' && 'code' in err
                ? String((err as { code: string }).code)
                : '';
            if (code !== 'permission-denied') throw err;
          }
        });
      });
    }
  } else if (profile.role === 'student' && profile.studentId) {
    const sid = profile.studentId;
    tasks.push(() => getDocFromServer(doc(db, 'students', sid)).catch(() => getDoc(doc(db, 'students', sid))));
    tasks.push(() =>
      safeGetDocsServerOrCache(query(collection(db, 'charges'), where('studentId', '==', sid)))
    );
    tasks.push(() =>
      safeGetDocsServerOrCache(query(collection(db, 'payments'), where('studentId', '==', sid)))
    );
  }

  const total = tasks.length;
  let completed = 0;
  onProgress?.(0, total);

  for (const runTask of tasks) {
    await runTask();
    completed += 1;
    onProgress?.(completed, total);
  }

  const syncedAt = new Date().toISOString();
  setLastSyncedAt(profile.id, syncedAt);
  void requestPersistentStorage();
  return syncedAt;
}

// ---------------- SETTINGS / APP CONFIG ----------------

function mapAppConfigSnap(snap: DocumentSnapshot): AppConfigDoc {
  const hasPendingWrites = snap.metadata.hasPendingWrites;
  if (!snap.exists()) {
    setWritesLockedByVersion(false);
    return {
      instituteName: '',
      address: '',
      phone: '',
      minVersion: APP_VERSION,
      lockedUntilMonth: '',
      whatsappReceiptTemplateEn: '',
      whatsappReceiptTemplateBn: '',
      dueReminderTemplateEn: '',
      dueReminderTemplateBn: '',
      lastBackupAt: undefined,
      schemaVersion: SCHEMA_VERSION,
      hasPendingWrites,
    };
  }
  const data = snap.data() as Record<string, unknown>;
  const minVersion = Number.isFinite(Number(data.minVersion))
    ? Math.round(Number(data.minVersion))
    : APP_VERSION;
  setWritesLockedByVersion(APP_VERSION < minVersion);
  return {
    instituteName: String(data.instituteName ?? ''),
    address: String(data.address ?? ''),
    phone: String(data.phone ?? ''),
    minVersion,
    lockedUntilMonth: String(data.lockedUntilMonth ?? ''),
    whatsappReceiptTemplateEn:
      typeof data.whatsappReceiptTemplateEn === 'string' ? data.whatsappReceiptTemplateEn : '',
    whatsappReceiptTemplateBn:
      typeof data.whatsappReceiptTemplateBn === 'string' ? data.whatsappReceiptTemplateBn : '',
    dueReminderTemplateEn:
      typeof data.dueReminderTemplateEn === 'string' ? data.dueReminderTemplateEn : '',
    dueReminderTemplateBn:
      typeof data.dueReminderTemplateBn === 'string' ? data.dueReminderTemplateBn : '',
    lastBackupAt: data.lastBackupAt,
    schemaVersion: Number(data.schemaVersion ?? SCHEMA_VERSION),
    hasPendingWrites,
  };
}

export function subscribeAppConfig(
  onData: (config: AppConfigDoc) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const { db } = getFirebaseServices();
  return onSnapshot(
    doc(db, 'settings', 'appConfig'),
    { includeMetadataChanges: true },
    (snap) => {
      onData(mapAppConfigSnap(snap));
    },
    (error) => onError(error)
  );
}

export async function refreshAppConfigFromServer(): Promise<AppConfigDoc> {
  assertOnline();
  const { db } = getFirebaseServices();
  const snap = await getDocFromServer(doc(db, 'settings', 'appConfig'));
  return mapAppConfigSnap(snap);
}

export async function saveAppConfig(input: {
  instituteName: string;
  address: string;
  phone: string;
  currentConfig?: AppConfigDoc | null;
  byUid: string;
}): Promise<void> {
  assertWritesAllowed();
  const { db } = getFirebaseServices();
  const batch = writeBatch(db);
  const configRef = doc(db, 'settings', 'appConfig');

  batch.set(
    configRef,
    {
      instituteName: input.instituteName.trim(),
      address: input.address.trim(),
      phone: input.phone.trim(),
      minVersion: input.currentConfig?.minVersion ?? APP_VERSION,
      lockedUntilMonth: input.currentConfig?.lockedUntilMonth ?? '',
      schemaVersion: SCHEMA_VERSION,
    },
    { merge: true }
  );

  addAuditLogToBatch(batch, {
    action: 'update',
    entity: 'settings',
    entityId: 'appConfig',
    summary: `Updated institute profile (${input.instituteName.trim()})`,
    by: input.byUid,
  });

  commitBatchNonBlocking(batch, 'saveAppConfig');
  await Promise.resolve();
}

export async function saveMessageTemplates(input: {
  whatsappReceiptTemplateEn?: string;
  whatsappReceiptTemplateBn?: string;
  dueReminderTemplateEn?: string;
  dueReminderTemplateBn?: string;
  currentConfig?: AppConfigDoc | null;
  byUid: string;
  role: UserRole;
}): Promise<void> {
  assertWritesAllowed();
  if (input.role !== 'admin') {
    throw Object.assign(new Error('PERMISSION_DENIED'), { code: 'permission-denied' });
  }
  const receiptEn =
    input.whatsappReceiptTemplateEn ?? input.currentConfig?.whatsappReceiptTemplateEn ?? '';
  const receiptBn =
    input.whatsappReceiptTemplateBn ?? input.currentConfig?.whatsappReceiptTemplateBn ?? '';
  const dueEn =
    input.dueReminderTemplateEn ?? input.currentConfig?.dueReminderTemplateEn ?? '';
  const dueBn =
    input.dueReminderTemplateBn ?? input.currentConfig?.dueReminderTemplateBn ?? '';

  if (
    receiptEn.length > 1000 ||
    receiptBn.length > 1000 ||
    dueEn.length > 1000 ||
    dueBn.length > 1000
  ) {
    throw new Error('TEMPLATE_TOO_LONG');
  }

  const { db } = getFirebaseServices();
  const batch = writeBatch(db);
  const configRef = doc(db, 'settings', 'appConfig');

  batch.set(
    configRef,
    {
      whatsappReceiptTemplateEn: receiptEn,
      whatsappReceiptTemplateBn: receiptBn,
      dueReminderTemplateEn: dueEn,
      dueReminderTemplateBn: dueBn,
      minVersion: input.currentConfig?.minVersion ?? APP_VERSION,
      lockedUntilMonth: input.currentConfig?.lockedUntilMonth ?? '',
      schemaVersion: SCHEMA_VERSION,
    },
    { merge: true }
  );

  addAuditLogToBatch(batch, {
    action: 'update',
    entity: 'settings',
    entityId: 'appConfig',
    summary: 'Updated WhatsApp message templates',
    by: input.byUid,
  });

  commitBatchNonBlocking(batch, 'saveMessageTemplates');
  await Promise.resolve();
}

export async function updateMonthLock(input: {
  newLockedUntilMonth: string; // "" to unlock all, or "YYYY-MM"
  currentConfig?: AppConfigDoc | null;
  unlockConfirmText?: string;
  unlockReason?: string;
  byUid: string;
  role: UserRole;
}): Promise<void> {
  assertWritesAllowed();
  assertOnline();
  if (input.role !== 'admin') {
    throw Object.assign(new Error('PERMISSION_DENIED'), { code: 'permission-denied' });
  }

  const nextLocked = input.newLockedUntilMonth.trim();
  if (nextLocked && !/^\d{4}-\d{2}$/.test(nextLocked)) {
    throw new Error('INVALID_MONTH');
  }

  const currentMonth = todayISO().slice(0, 7);
  if (nextLocked && nextLocked >= currentMonth) {
    throw new Error('LOCK_FUTURE_MONTH');
  }

  const currentLocked = (input.currentConfig?.lockedUntilMonth || '').trim();
  const isLoweringOrUnlocking = Boolean(
    currentLocked && (!nextLocked || nextLocked < currentLocked)
  );

  let reason = '';
  if (isLoweringOrUnlocking) {
    if ((input.unlockConfirmText || '').trim() !== 'UNLOCK') {
      throw new Error('UNLOCK_CONFIRM_REQUIRED');
    }
    reason = (input.unlockReason || '').trim();
    if (!reason) {
      throw new Error('UNLOCK_REASON_REQUIRED');
    }
  }

  const { db } = getFirebaseServices();
  const batch = writeBatch(db);
  batch.set(
    doc(db, 'settings', 'appConfig'),
    {
      lockedUntilMonth: nextLocked,
      minVersion: input.currentConfig?.minVersion ?? APP_VERSION,
      schemaVersion: SCHEMA_VERSION,
    },
    { merge: true }
  );

  addAuditLogToBatch(batch, {
    action: isLoweringOrUnlocking ? 'unlock' : 'lock',
    entity: 'settings',
    entityId: 'appConfig',
    summary: isLoweringOrUnlocking
      ? `Month lock changed from ${currentLocked} to ${nextLocked || 'None'} (${reason})`
      : `Locked months up to ${nextLocked}`,
    by: input.byUid,
  });

  await batch.commit();
}

// ---------------- AUDIT LOGS (READ-ONLY) ----------------

function mapAuditLogDoc(
  id: string,
  data: Record<string, unknown>,
  hasPendingWrites: boolean
): AuditLogDoc {
  return {
    id,
    action: String(data.action ?? ''),
    entity: String(data.entity ?? ''),
    entityId: String(data.entityId ?? ''),
    summary: String(data.summary ?? ''),
    by: String(data.by ?? ''),
    at: data.at,
    schemaVersion: Number(data.schemaVersion ?? SCHEMA_VERSION),
    hasPendingWrites,
  };
}

export interface AuditLogPageResult {
  items: AuditLogDoc[];
  lastDoc: QueryDocumentSnapshot | null;
  hasMore: boolean;
}

export async function fetchAuditLogsPage(input?: {
  limitCount?: number;
  cursorDoc?: QueryDocumentSnapshot | null;
}): Promise<AuditLogPageResult> {
  const { db } = getFirebaseServices();
  const pageSize = Math.max(1, Math.min(200, input?.limitCount ?? 100));

  const q = input?.cursorDoc
    ? query(
        collection(db, 'auditLogs'),
        orderBy('at', 'desc'),
        startAfter(input.cursorDoc),
        limit(pageSize)
      )
    : query(collection(db, 'auditLogs'), orderBy('at', 'desc'), limit(pageSize));

  const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
  const snap = isOffline
    ? await getDocsFromCache(q)
    : await getDocs(q).catch(() => getDocsFromCache(q));

  const items = snap.docs.map((d) => mapAuditLogDoc(d.id, d.data(), d.metadata.hasPendingWrites));
  const lastDoc = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
  return {
    items,
    lastDoc,
    hasMore: snap.docs.length >= pageSize,
  };
}

// ---------------- CLASSES ----------------

function normalizeNoFeeMonths(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const valid = new Set<string>();
  for (const item of raw) {
    if (typeof item === 'string' && /^\d{4}-\d{2}$/.test(item.trim())) {
      valid.add(item.trim());
    }
  }
  return Array.from(valid).sort();
}

function normalizeFeesEndMonth(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  return /^\d{4}-\d{2}$/.test(trimmed) ? trimmed : undefined;
}

function normalizeFeesEndedAt(raw: unknown): number | undefined {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) return undefined;
  return Math.round(raw);
}

function mapClassDoc(
  id: string,
  data: Record<string, unknown>,
  hasPendingWrites: boolean
): ClassDoc {
  const feesEndMonth = normalizeFeesEndMonth(data.feesEndMonth);
  const feesEndedAt = normalizeFeesEndedAt(data.feesEndedAt);
  return {
    id,
    name: String(data.name ?? ''),
    defaultMonthlyFee: toIntMoney(Number(data.defaultMonthlyFee ?? 0)),
    active: Boolean(data.active),
    studentCount: Math.round(Number(data.studentCount ?? 0)),
    totalDues: toIntMoney(Number(data.totalDues ?? 0)),
    noFeeMonths: normalizeNoFeeMonths(data.noFeeMonths),
    ...(feesEndMonth ? { feesEndMonth } : {}),
    ...(feesEndedAt !== undefined ? { feesEndedAt } : {}),
    createdAt: data.createdAt,
    schemaVersion: Number(data.schemaVersion ?? SCHEMA_VERSION),
    hasPendingWrites,
  };
}

export function subscribeClasses(
  role: UserRole,
  classIds: string[],
  onData: (classes: ClassDoc[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const { db } = getFirebaseServices();

  if (role === 'teacher') {
    const uniqueIds = Array.from(new Set(classIds.filter(Boolean)));
    if (uniqueIds.length === 0) {
      onData([]);
      return () => {};
    }
    const chunks = chunkArray(uniqueIds, 30);
    const chunkMap = new Map<number, ClassDoc[]>();
    const unsubs = chunks.map((chunk, idx) => {
      const q = query(collection(db, 'classes'), where(documentId(), 'in', chunk));
      return onSnapshot(
        q,
        { includeMetadataChanges: true },
        (snap) => {
          const list = snap.docs
            .map((d) => mapClassDoc(d.id, d.data(), d.metadata.hasPendingWrites))
            .filter((c) => c.active);
          chunkMap.set(idx, list);
          const merged = Array.from(chunkMap.values())
            .flat()
            .sort((a, b) => a.name.localeCompare(b.name));
          onData(merged);
        },
        (err) => onError(logFirestoreError(`subscribeClasses(teacher chunk ${idx})`, err))
      );
    });
    return () => unsubs.forEach((u) => u());
  }

  return onSnapshot(
    collection(db, 'classes'),
    { includeMetadataChanges: true },
    (snap) => {
      const list = snap.docs
        .map((d) => mapClassDoc(d.id, d.data(), d.metadata.hasPendingWrites))
        .sort((a, b) => a.name.localeCompare(b.name));
      onData(list);
    },
    (err) => onError(logFirestoreError('subscribeClasses(admin)', err))
  );
}

export async function createClass(input: {
  name: string;
  defaultMonthlyFee: number;
  noFeeMonths?: string[];
  feesEndMonth?: string;
  feesEndedAt?: number;
  byUid: string;
}): Promise<string> {
  assertWritesAllowed();
  const { db } = getFirebaseServices();
  const classId = generateId();
  const fee = toIntMoney(input.defaultMonthlyFee);
  const name = input.name.trim();
  const noFeeMonths = normalizeNoFeeMonths(input.noFeeMonths);
  const feesEndMonth = normalizeFeesEndMonth(input.feesEndMonth);
  const feesEndedAt = normalizeFeesEndedAt(input.feesEndedAt);

  const batch = writeBatch(db);
  const payload: Record<string, unknown> = {
    name,
    defaultMonthlyFee: fee,
    active: true,
    studentCount: 0,
    totalDues: 0,
    noFeeMonths,
    createdAt: serverTimestamp(),
    schemaVersion: SCHEMA_VERSION,
  };
  if (feesEndMonth) payload.feesEndMonth = feesEndMonth;
  if (feesEndedAt !== undefined) payload.feesEndedAt = feesEndedAt;

  batch.set(doc(db, 'classes', classId), payload);

  addAuditLogToBatch(batch, {
    action: 'create',
    entity: 'class',
    entityId: classId,
    summary: `Created class ${name} (fee ₹${fee})`,
    by: input.byUid,
  });

  commitBatchNonBlocking(batch, 'createClass');
  await Promise.resolve();
  return classId;
}

export async function updateClass(input: {
  classId: string;
  name: string;
  defaultMonthlyFee: number;
  noFeeMonths?: string[];
  feesEndMonth?: string | null;
  feesEndedAt?: number | null;
  byUid: string;
}): Promise<void> {
  assertWritesAllowed();
  const { db } = getFirebaseServices();
  const fee = toIntMoney(input.defaultMonthlyFee);
  const name = input.name.trim();

  const updatePayload: Record<string, unknown> = {
    name,
    defaultMonthlyFee: fee,
  };
  if (input.noFeeMonths !== undefined) {
    updatePayload.noFeeMonths = normalizeNoFeeMonths(input.noFeeMonths);
  }
  let auditNote = '';
  if (input.feesEndMonth !== undefined) {
    if (input.feesEndMonth === null) {
      updatePayload.feesEndMonth = deleteField();
      auditNote = ' · Reopened fee collection';
    } else {
      const normalized = normalizeFeesEndMonth(input.feesEndMonth);
      if (normalized) {
        updatePayload.feesEndMonth = normalized;
        auditNote = ` · Fees ended after ${normalized}`;
      }
    }
  }
  if (input.feesEndedAt !== undefined) {
    if (input.feesEndedAt === null) {
      updatePayload.feesEndedAt = deleteField();
    } else {
      const normalizedMs = normalizeFeesEndedAt(input.feesEndedAt);
      if (normalizedMs !== undefined) {
        updatePayload.feesEndedAt = normalizedMs;
      }
    }
  }

  const batch = writeBatch(db);
  batch.update(doc(db, 'classes', input.classId), updatePayload);

  addAuditLogToBatch(batch, {
    action: 'update',
    entity: 'class',
    entityId: input.classId,
    summary: `Updated class ${name} (fee ₹${fee})${auditNote}`,
    by: input.byUid,
  });

  commitBatchNonBlocking(batch, 'updateClass');
  await Promise.resolve();
}

export async function deactivateClass(input: {
  classId: string;
  name: string;
  byUid: string;
}): Promise<void> {
  assertWritesAllowed();
  const { db } = getFirebaseServices();
  const batch = writeBatch(db);
  batch.update(doc(db, 'classes', input.classId), {
    active: false,
  });

  addAuditLogToBatch(batch, {
    action: 'deactivate',
    entity: 'class',
    entityId: input.classId,
    summary: `Deactivated class ${input.name}`,
    by: input.byUid,
  });

  commitBatchNonBlocking(batch, 'deactivateClass');
  await Promise.resolve();
}

export async function reactivateClass(input: {
  classId: string;
  name: string;
  byUid: string;
}): Promise<void> {
  assertWritesAllowed();
  const { db } = getFirebaseServices();
  const batch = writeBatch(db);
  batch.update(doc(db, 'classes', input.classId), {
    active: true,
  });

  addAuditLogToBatch(batch, {
    action: 'reactivate',
    entity: 'class',
    entityId: input.classId,
    summary: `Reactivated class ${input.name}`,
    by: input.byUid,
  });

  commitBatchNonBlocking(batch, 'reactivateClass');
  await Promise.resolve();
}

// ---------------- STUDENTS ----------------

function mapStudentDoc(
  id: string,
  data: Record<string, unknown>,
  hasPendingWrites: boolean
): StudentDoc {
  return {
    id,
    name: String(data.name ?? ''),
    guardianName: String(data.guardianName ?? ''),
    phone: String(data.phone ?? ''),
    classId: String(data.classId ?? ''),
    roll: String(data.roll ?? ''),
    monthlyFee: toIntMoney(Number(data.monthlyFee ?? 0)),
    balance: toIntMoney(Number(data.balance ?? 0)),
    active: Boolean(data.active),
    joinDate: String(data.joinDate ?? ''),
    importBatchId: data.importBatchId ? String(data.importBatchId) : undefined,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    schemaVersion: Number(data.schemaVersion ?? SCHEMA_VERSION),
    hasPendingWrites,
  };
}

export function subscribeStudents(
  role: UserRole,
  classIds: string[],
  onData: (students: StudentDoc[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const { db } = getFirebaseServices();

  if (role === 'teacher') {
    const uniqueIds = Array.from(new Set(classIds.filter(Boolean)));
    if (uniqueIds.length === 0) {
      onData([]);
      return () => {};
    }
    const chunks = chunkArray(uniqueIds, 30);
    const chunkMap = new Map<number, StudentDoc[]>();
    const unsubs = chunks.map((chunk, idx) => {
      const q = query(
        collection(db, 'students'),
        where('active', '==', true),
        where('classId', 'in', chunk)
      );
      return onSnapshot(
        q,
        { includeMetadataChanges: true },
        (snap) => {
          const list = snap.docs.map((d) =>
            mapStudentDoc(d.id, d.data(), d.metadata.hasPendingWrites)
          );
          chunkMap.set(idx, list);
          const merged = Array.from(chunkMap.values())
            .flat()
            .sort((a, b) => a.name.localeCompare(b.name));
          onData(merged);
        },
        (err) => onError(logFirestoreError(`subscribeStudents(teacher chunk ${idx})`, err))
      );
    });
    return () => unsubs.forEach((u) => u());
  }

  const q = query(collection(db, 'students'), where('active', '==', true));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const list = snap.docs
        .map((d) => mapStudentDoc(d.id, d.data(), d.metadata.hasPendingWrites))
        .sort((a, b) => a.name.localeCompare(b.name));
      onData(list);
    },
    (err) => onError(logFirestoreError('subscribeStudents(admin)', err))
  );
}

function mapChargeDoc(
  id: string,
  data: Record<string, unknown>,
  hasPendingWrites: boolean
): ChargeDoc {
  return {
    id,
    studentId: String(data.studentId ?? ''),
    classId: String(data.classId ?? ''),
    type: (data.type as ChargeDoc['type']) ?? 'adjustment',
    month: data.month ? String(data.month) : undefined,
    amount: toIntMoney(Number(data.amount ?? 0)),
    note: String(data.note ?? ''),
    voided: Boolean(data.voided),
    voidReason: String(data.voidReason ?? ''),
    importBatchId: data.importBatchId ? String(data.importBatchId) : undefined,
    createdBy: String(data.createdBy ?? ''),
    createdAt: data.createdAt,
    schemaVersion: Number(data.schemaVersion ?? SCHEMA_VERSION),
    hasPendingWrites,
  };
}

function mapPaymentDoc(
  id: string,
  data: Record<string, unknown>,
  hasPendingWrites: boolean
): PaymentDoc {
  const methodRaw = String(data.method ?? 'cash');
  const method: PaymentMethod =
    methodRaw === 'upi' || methodRaw === 'other' ? methodRaw : 'cash';
  return {
    id,
    studentId: String(data.studentId ?? ''),
    classId: String(data.classId ?? ''),
    amount: toIntMoney(Number(data.amount ?? 0)),
    method,
    paidOn: String(data.paidOn ?? ''),
    note: String(data.note ?? ''),
    voided: Boolean(data.voided),
    voidReason: String(data.voidReason ?? ''),
    createdBy: String(data.createdBy ?? ''),
    createdAt: data.createdAt,
    schemaVersion: Number(data.schemaVersion ?? SCHEMA_VERSION),
    hasPendingWrites,
  };
}

export function getCreatedAtMillis(createdAt: unknown, fallbackMs = Date.now()): number {
  if (!createdAt) return fallbackMs;
  if (createdAt instanceof Date) return createdAt.getTime();
  if (typeof createdAt === 'number') return createdAt;
  if (typeof createdAt === 'object') {
    const obj = createdAt as { toMillis?: () => number; seconds?: number };
    if (typeof obj.toMillis === 'function') return obj.toMillis();
    if (typeof obj.seconds === 'number') return obj.seconds * 1000;
  }
  return fallbackMs;
}

export function subscribeCharges(
  role: UserRole,
  classIds: string[],
  studentId: string | undefined,
  onData: (charges: ChargeDoc[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const { db } = getFirebaseServices();
  const sortCharges = (list: ChargeDoc[]) =>
    list.sort(
      (a, b) =>
        getCreatedAtMillis(b.createdAt) - getCreatedAtMillis(a.createdAt) ||
        b.id.localeCompare(a.id)
    );

  if (role === 'admin') {
    return onSnapshot(
      collection(db, 'charges'),
      { includeMetadataChanges: true },
      (snap) => {
        onData(sortCharges(snap.docs.map((d) => mapChargeDoc(d.id, d.data(), d.metadata.hasPendingWrites))));
      },
      (err) => onError(logFirestoreError('subscribeCharges(admin)', err))
    );
  }

  if (role === 'teacher') {
    const uniqueIds = Array.from(new Set(classIds.filter(Boolean)));
    if (uniqueIds.length === 0) {
      onData([]);
      return () => {};
    }
    const chunks = chunkArray(uniqueIds, 30);
    const chunkMap = new Map<number, ChargeDoc[]>();
    const unsubs = chunks.map((chunk, idx) =>
      onSnapshot(
        query(collection(db, 'charges'), where('classId', 'in', chunk)),
        { includeMetadataChanges: true },
        (snap) => {
          chunkMap.set(
            idx,
            snap.docs.map((d) => mapChargeDoc(d.id, d.data(), d.metadata.hasPendingWrites))
          );
          onData(sortCharges(Array.from(chunkMap.values()).flat()));
        },
        (err) => onError(logFirestoreError(`subscribeCharges(teacher chunk ${idx})`, err))
      )
    );
    return () => unsubs.forEach((u) => u());
  }

  if (role === 'student' && studentId) {
    return onSnapshot(
      query(collection(db, 'charges'), where('studentId', '==', studentId)),
      { includeMetadataChanges: true },
      (snap) => {
        onData(sortCharges(snap.docs.map((d) => mapChargeDoc(d.id, d.data(), d.metadata.hasPendingWrites))));
      },
      (err) => onError(logFirestoreError('subscribeCharges(student)', err))
    );
  }

  onData([]);
  return () => {};
}

export function subscribePayments(
  role: UserRole,
  classIds: string[],
  studentId: string | undefined,
  onData: (payments: PaymentDoc[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const { db } = getFirebaseServices();
  const sortPayments = (list: PaymentDoc[]) =>
    list.sort((a, b) => {
      if (b.paidOn !== a.paidOn) return b.paidOn.localeCompare(a.paidOn);
      const timeDiff = getCreatedAtMillis(b.createdAt) - getCreatedAtMillis(a.createdAt);
      if (timeDiff !== 0) return timeDiff;
      return b.id.localeCompare(a.id);
    });

  if (role === 'admin') {
    return onSnapshot(
      collection(db, 'payments'),
      { includeMetadataChanges: true },
      (snap) => {
        onData(
          sortPayments(snap.docs.map((d) => mapPaymentDoc(d.id, d.data(), d.metadata.hasPendingWrites)))
        );
      },
      (err) => onError(logFirestoreError('subscribePayments(admin)', err))
    );
  }

  if (role === 'teacher') {
    const uniqueIds = Array.from(new Set(classIds.filter(Boolean)));
    if (uniqueIds.length === 0) {
      onData([]);
      return () => {};
    }
    const chunks = chunkArray(uniqueIds, 30);
    const chunkMap = new Map<number, PaymentDoc[]>();
    const unsubs = chunks.map((chunk, idx) =>
      onSnapshot(
        query(collection(db, 'payments'), where('classId', 'in', chunk)),
        { includeMetadataChanges: true },
        (snap) => {
          chunkMap.set(
            idx,
            snap.docs.map((d) => mapPaymentDoc(d.id, d.data(), d.metadata.hasPendingWrites))
          );
          onData(sortPayments(Array.from(chunkMap.values()).flat()));
        },
        (err) => onError(logFirestoreError(`subscribePayments(teacher chunk ${idx})`, err))
      )
    );
    return () => unsubs.forEach((u) => u());
  }

  if (role === 'student' && studentId) {
    return onSnapshot(
      query(collection(db, 'payments'), where('studentId', '==', studentId)),
      { includeMetadataChanges: true },
      (snap) => {
        onData(
          sortPayments(snap.docs.map((d) => mapPaymentDoc(d.id, d.data(), d.metadata.hasPendingWrites)))
        );
      },
      (err) => onError(logFirestoreError('subscribePayments(student)', err))
    );
  }

  onData([]);
  return () => {};
}

export async function createPayment(input: {
  student: StudentDoc;
  amount: number;
  method: PaymentMethod;
  paidOn: string;
  note: string;
  byUid: string;
  role: UserRole;
  lockedUntilMonth?: string;
  allowLockedMonthOverride?: boolean;
  lockedMonthOverrideReason?: string;
}): Promise<PaymentDoc> {
  assertWritesAllowed();

  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new Error('INVALID_AMOUNT');
  }

  const lockCheck = assertMonthOpen(input.paidOn, {
    role: input.role,
    lockedUntilMonth: input.lockedUntilMonth,
    allowAdminOverride: input.allowLockedMonthOverride,
    overrideReason: input.lockedMonthOverrideReason,
  });

  const { db } = getFirebaseServices();
  const receiptId = generateReceiptId(input.paidOn);
  const amount = input.amount;
  const note = input.note.trim();

  const batch = writeBatch(db);
  batch.set(doc(db, 'payments', receiptId), {
    studentId: input.student.id,
    classId: input.student.classId,
    amount,
    method: input.method,
    paidOn: input.paidOn,
    note,
    voided: false,
    voidReason: '',
    createdBy: input.byUid,
    createdAt: serverTimestamp(),
    schemaVersion: SCHEMA_VERSION,
  });

  // Security rules allow teachers to update ONLY balance on students/{studentId}
  batch.update(doc(db, 'students', input.student.id), {
    balance: increment(-amount),
  });

  batch.update(doc(db, 'classes', input.student.classId), {
    totalDues: increment(-amount),
  });

  const lockSuffix = lockCheck.overriddenByAdmin
    ? ` [Locked month override: ${lockCheck.overrideReason}]`
    : '';
  addAuditLogToBatch(batch, {
    action: 'create',
    entity: 'payment',
    entityId: receiptId,
    summary: `Collected ₹${amount} (${input.method}) from ${input.student.name} on ${input.paidOn}${lockSuffix}`,
    by: input.byUid,
  });

  commitBatchNonBlocking(batch, 'createPayment');
  await Promise.resolve();

  return {
    id: receiptId,
    studentId: input.student.id,
    classId: input.student.classId,
    amount,
    method: input.method,
    paidOn: input.paidOn,
    note,
    voided: false,
    voidReason: '',
    createdBy: input.byUid,
    createdAt: new Date(),
    schemaVersion: SCHEMA_VERSION,
    hasPendingWrites: true,
  };
}

export async function voidPayment(input: {
  payment: PaymentDoc;
  reason: string;
  studentName?: string;
  byUid: string;
  role: UserRole;
  lockedUntilMonth?: string;
  allowLockedMonthOverride?: boolean;
  lockedMonthOverrideReason?: string;
}): Promise<void> {
  assertWritesAllowed();

  if (input.role !== 'admin') {
    throw Object.assign(new Error('PERMISSION_DENIED'), { code: 'permission-denied' });
  }
  if (input.payment.voided) {
    throw new Error('ALREADY_VOIDED');
  }
  const reason = input.reason.trim();
  if (!reason) {
    throw new Error('VOID_REASON_REQUIRED');
  }

  const originalDate =
    input.payment.paidOn || toISODateFromTimestampLocal(input.payment.createdAt, todayISO());
  const lockCheck = assertMonthOpen(originalDate, {
    role: input.role,
    lockedUntilMonth: input.lockedUntilMonth,
    allowAdminOverride: input.allowLockedMonthOverride,
    overrideReason: input.lockedMonthOverrideReason,
  });

  const { db } = getFirebaseServices();
  const amount = toIntMoney(input.payment.amount);
  const batch = writeBatch(db);

  batch.update(doc(db, 'payments', input.payment.id), {
    voided: true,
    voidReason: reason,
  });

  batch.update(doc(db, 'students', input.payment.studentId), {
    balance: increment(amount),
  });

  batch.update(doc(db, 'classes', input.payment.classId), {
    totalDues: increment(amount),
  });

  const lockSuffix = lockCheck.overriddenByAdmin
    ? ` [Locked month override: ${lockCheck.overrideReason}]`
    : '';
  addAuditLogToBatch(batch, {
    action: 'void',
    entity: 'payment',
    entityId: input.payment.id,
    summary: `Voided payment ${input.payment.id} (₹${amount}${input.studentName ? `, ${input.studentName}` : ''}): ${reason}${lockSuffix}`,
    by: input.byUid,
  });

  commitBatchNonBlocking(batch, 'voidPayment');
  await Promise.resolve();
}

export async function createDiscount(input: {
  student: StudentDoc;
  amount: number;
  reason: string;
  month?: string;
  byUid: string;
  role: UserRole;
  lockedUntilMonth?: string;
  allowLockedMonthOverride?: boolean;
  lockedMonthOverrideReason?: string;
}): Promise<ChargeDoc> {
  assertWritesAllowed();

  if (input.role !== 'admin') {
    throw Object.assign(new Error('PERMISSION_DENIED'), { code: 'permission-denied' });
  }
  const amount = toIntMoney(input.amount);
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new Error('INVALID_AMOUNT');
  }
  const reason = input.reason.trim();
  if (!reason) {
    throw new Error('DISCOUNT_REASON_REQUIRED');
  }
  const month = (input.month ?? '').trim();
  if (month && !/^\d{4}-\d{2}$/.test(month)) {
    throw new Error('INVALID_MONTH');
  }

  const today = todayISO();
  const lockDate = month || today;
  const lockCheck = assertMonthOpen(lockDate, {
    role: input.role,
    lockedUntilMonth: input.lockedUntilMonth,
    allowAdminOverride: input.allowLockedMonthOverride,
    overrideReason: input.lockedMonthOverrideReason,
  });

  const { db } = getFirebaseServices();
  const discountId = generateDiscountId(today);
  const batch = writeBatch(db);

  batch.set(doc(db, 'charges', discountId), {
    studentId: input.student.id,
    classId: input.student.classId,
    type: 'discount',
    month,
    amount: -amount,
    note: reason,
    voided: false,
    voidReason: '',
    createdBy: input.byUid,
    createdAt: serverTimestamp(),
    schemaVersion: SCHEMA_VERSION,
  });

  batch.update(doc(db, 'students', input.student.id), {
    balance: increment(-amount),
  });

  batch.update(doc(db, 'classes', input.student.classId), {
    totalDues: increment(-amount),
  });

  const lockSuffix = lockCheck.overriddenByAdmin
    ? ` [Locked month override: ${lockCheck.overrideReason}]`
    : '';
  addAuditLogToBatch(batch, {
    action: 'create',
    entity: 'discount',
    entityId: discountId,
    summary: `Discount ₹${amount} for ${input.student.name}${month ? ` (${month})` : ''}: ${reason}${lockSuffix}`,
    by: input.byUid,
  });

  commitBatchNonBlocking(batch, 'createDiscount');
  await Promise.resolve();

  return {
    id: discountId,
    studentId: input.student.id,
    classId: input.student.classId,
    type: 'discount',
    month: month || undefined,
    amount: -amount,
    note: reason,
    voided: false,
    voidReason: '',
    createdBy: input.byUid,
    createdAt: new Date(),
    schemaVersion: SCHEMA_VERSION,
    hasPendingWrites: true,
  };
}

export async function voidCharge(input: {
  charge: ChargeDoc;
  reason: string;
  studentName?: string;
  byUid: string;
  role: UserRole;
  lockedUntilMonth?: string;
  allowLockedMonthOverride?: boolean;
  lockedMonthOverrideReason?: string;
}): Promise<void> {
  assertWritesAllowed();

  if (input.role !== 'admin') {
    throw Object.assign(new Error('PERMISSION_DENIED'), { code: 'permission-denied' });
  }
  if (input.charge.voided) {
    throw new Error('ALREADY_VOIDED_CHARGE');
  }
  const reason = input.reason.trim();
  if (!reason) {
    throw new Error('VOID_CHARGE_REASON_REQUIRED');
  }

  const originalDate = input.charge.month
    ? `${input.charge.month}-01`
    : toISODateFromTimestampLocal(input.charge.createdAt, todayISO());
  const lockCheck = assertMonthOpen(originalDate, {
    role: input.role,
    lockedUntilMonth: input.lockedUntilMonth,
    allowAdminOverride: input.allowLockedMonthOverride,
    overrideReason: input.lockedMonthOverrideReason,
  });

  const { db } = getFirebaseServices();
  const amount = toIntMoney(input.charge.amount);
  const batch = writeBatch(db);

  // Only voided and voidReason may change on a charge document
  batch.update(doc(db, 'charges', input.charge.id), {
    voided: true,
    voidReason: reason,
  });

  batch.update(doc(db, 'students', input.charge.studentId), {
    balance: increment(-amount),
  });

  batch.update(doc(db, 'classes', input.charge.classId), {
    totalDues: increment(-amount),
  });

  const lockSuffix = lockCheck.overriddenByAdmin
    ? ` [Locked month override: ${lockCheck.overrideReason}]`
    : '';
  const isDiscount = input.charge.type === 'discount';
  addAuditLogToBatch(batch, {
    action: 'void',
    entity: isDiscount ? 'discount' : 'charge',
    entityId: input.charge.id,
    summary: `Voided ${isDiscount ? 'discount' : 'charge'} ${input.charge.id} (₹${Math.abs(amount)}${input.studentName ? `, ${input.studentName}` : ''}): ${reason}${lockSuffix}`,
    by: input.byUid,
  });

  commitBatchNonBlocking(batch, 'voidCharge');
  await Promise.resolve();
}

function getMonthEndISO(yyyyMm: string): string {
  const [yStr, mStr] = yyyyMm.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const lastDay = new Date(y, m, 0).getDate();
  return `${yStr}-${mStr}-${String(lastDay).padStart(2, '0')}`;
}

export async function previewMonthlyFees(input: {
  month: string; // YYYY-MM
  classIds: string[] | 'all';
  role: UserRole;
  lockedUntilMonth?: string;
}): Promise<MonthlyFeePreviewResult> {
  assertWritesAllowed();
  assertOnline();

  if (input.role !== 'admin') {
    throw Object.assign(new Error('PERMISSION_DENIED'), { code: 'permission-denied' });
  }
  if (!/^\d{4}-\d{2}$/.test(input.month)) {
    throw new Error('INVALID_MONTH');
  }

  const { db } = getFirebaseServices();
  const [chargesSnap, studentsSnap, classesSnap] = await Promise.all([
    getDocsFromServer(query(collection(db, 'charges'), where('month', '==', input.month))),
    getDocsFromServer(collection(db, 'students')),
    getDocsFromServer(collection(db, 'classes')),
  ]);

  const classMap = new Map<string, ClassDoc>();
  classesSnap.docs.forEach((d) => {
    const cls = mapClassDoc(d.id, d.data(), d.metadata.hasPendingWrites);
    classMap.set(d.id, cls);
  });

  const existingStudentIds = new Set<string>();
  chargesSnap.docs.forEach((d) => {
    const data = d.data();
    const type = String(data.type ?? '');
    const sid = String(data.studentId ?? '');
    if ((type === 'monthly' || d.id === generateMonthlyChargeId(sid, input.month)) && sid) {
      existingStudentIds.add(sid);
    }
  });

  const selectedClassSet =
    input.classIds === 'all' ? null : new Set(input.classIds.filter(Boolean));
  const monthEndISO = getMonthEndISO(input.month);

  const billable: MonthlyFeeBillableStudent[] = [];
  const skipped: MonthlyFeeSkippedStudent[] = [];
  const classSummaryMap = new Map<string, MonthlyFeeClassSummary>();

  const allStudents = studentsSnap.docs
    .map((d) => mapStudentDoc(d.id, d.data(), d.metadata.hasPendingWrites))
    .sort((a, b) => a.name.localeCompare(b.name));

  for (const stu of allStudents) {
    const cls = classMap.get(stu.classId);
    if (selectedClassSet) {
      if (!selectedClassSet.has(stu.classId)) continue;
    } else if (!cls || !cls.active) {
      continue;
    }

    const className = cls?.name || '-';
    const fee = toIntMoney(stu.monthlyFee);

    if (cls && cls.noFeeMonths?.includes(input.month)) {
      skipped.push({
        studentId: stu.id,
        name: stu.name,
        roll: stu.roll,
        classId: stu.classId,
        className,
        monthlyFee: fee,
        reason: 'no_fee_month',
      });
      continue;
    }

    if (cls && cls.feesEndMonth && input.month > cls.feesEndMonth) {
      skipped.push({
        studentId: stu.id,
        name: stu.name,
        roll: stu.roll,
        classId: stu.classId,
        className,
        monthlyFee: fee,
        reason: 'class_ended',
      });
      continue;
    }

    if (!stu.active) {
      skipped.push({
        studentId: stu.id,
        name: stu.name,
        roll: stu.roll,
        classId: stu.classId,
        className,
        monthlyFee: fee,
        reason: 'inactive',
      });
      continue;
    }

    if (existingStudentIds.has(stu.id)) {
      skipped.push({
        studentId: stu.id,
        name: stu.name,
        roll: stu.roll,
        classId: stu.classId,
        className,
        monthlyFee: fee,
        reason: 'already_generated',
      });
      continue;
    }

    if (stu.joinDate && stu.joinDate > monthEndISO) {
      skipped.push({
        studentId: stu.id,
        name: stu.name,
        roll: stu.roll,
        classId: stu.classId,
        className,
        monthlyFee: fee,
        reason: 'joined_after_month',
      });
      continue;
    }

    if (!Number.isInteger(fee) || fee <= 0) {
      skipped.push({
        studentId: stu.id,
        name: stu.name,
        roll: stu.roll,
        classId: stu.classId,
        className,
        monthlyFee: fee,
        reason: 'zero_fee',
      });
      continue;
    }

    billable.push({
      studentId: stu.id,
      name: stu.name,
      roll: stu.roll,
      classId: stu.classId,
      className,
      amount: fee,
    });

    const existingSummary = classSummaryMap.get(stu.classId);
    if (existingSummary) {
      existingSummary.studentCount += 1;
      existingSummary.totalAmount += fee;
    } else {
      classSummaryMap.set(stu.classId, {
        classId: stu.classId,
        className,
        studentCount: 1,
        totalAmount: fee,
      });
    }
  }

  const classSummaries = Array.from(classSummaryMap.values()).sort((a, b) =>
    a.className.localeCompare(b.className)
  );
  const totalAmount = billable.reduce((sum, item) => sum + item.amount, 0);

  return {
    month: input.month,
    billable,
    skipped,
    classSummaries,
    totalAmount,
  };
}

export interface MonthlyFeeGenerationResult {
  totalChunks: number;
  succeededChunks: number;
  failedChunkIndex: number | null; // 1-based
  createdCount: number;
  createdAmount: number;
  error?: unknown;
}

export async function generateMonthlyFeesInChunks(input: {
  month: string;
  billable: MonthlyFeeBillableStudent[];
  classes?: ClassDoc[];
  byUid: string;
  role: UserRole;
  lockedUntilMonth?: string;
  allowLockedMonthOverride?: boolean;
  lockedMonthOverrideReason?: string;
  onProgress?: (currentChunk: number, totalChunks: number) => void;
}): Promise<MonthlyFeeGenerationResult> {
  assertWritesAllowed();
  assertOnline();

  if (input.role !== 'admin') {
    throw Object.assign(new Error('PERMISSION_DENIED'), { code: 'permission-denied' });
  }
  const lockCheck = assertMonthOpen(input.month, {
    role: input.role,
    lockedUntilMonth: input.lockedUntilMonth,
    allowAdminOverride: input.allowLockedMonthOverride,
    overrideReason: input.lockedMonthOverrideReason,
  });

  // Defense-in-depth: skip any student whose class marks input.month as a no-fee month or ended before input.month (no extra Firestore reads)
  const blockedClassIds = new Set<string>();
  if (input.classes) {
    for (const cls of input.classes) {
      if (
        cls.noFeeMonths?.includes(input.month) ||
        (cls.feesEndMonth && input.month > cls.feesEndMonth)
      ) {
        blockedClassIds.add(cls.id);
      }
    }
  }
  const effectiveBillable = blockedClassIds.size
    ? input.billable.filter((item) => !blockedClassIds.has(item.classId))
    : input.billable;

  if (effectiveBillable.length === 0) {
    return {
      totalChunks: 0,
      succeededChunks: 0,
      failedChunkIndex: null,
      createdCount: 0,
      createdAmount: 0,
    };
  }

  const { db } = getFirebaseServices();
  const chunks = chunkArray(effectiveBillable, 150);
  const totalChunks = chunks.length;
  let succeededChunks = 0;
  let createdCount = 0;
  let createdAmount = 0;

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    input.onProgress?.(i + 1, totalChunks);

    const batch = writeBatch(db);
    const classTotals = new Map<string, number>();
    let chunkTotal = 0;

    for (const item of chunk) {
      const chargeId = generateMonthlyChargeId(item.studentId, input.month);
      batch.set(doc(db, 'charges', chargeId), {
        studentId: item.studentId,
        classId: item.classId,
        type: 'monthly',
        month: input.month,
        amount: item.amount,
        note: '',
        voided: false,
        voidReason: '',
        createdBy: input.byUid,
        createdAt: serverTimestamp(),
        schemaVersion: SCHEMA_VERSION,
      });

      batch.update(doc(db, 'students', item.studentId), {
        balance: increment(item.amount),
      });

      classTotals.set(item.classId, (classTotals.get(item.classId) ?? 0) + item.amount);
      chunkTotal += item.amount;
    }

    // One class update per batch with sum of that class's amounts in the batch
    for (const [classId, sumAmount] of classTotals.entries()) {
      batch.update(doc(db, 'classes', classId), {
        totalDues: increment(sumAmount),
      });
    }

    const formattedChunkTotal = new Intl.NumberFormat('en-IN').format(chunkTotal);
    const lockSuffix = lockCheck.overriddenByAdmin
      ? ` [Locked month override: ${lockCheck.overrideReason}]`
      : '';
    addAuditLogToBatch(batch, {
      action: 'create',
      entity: 'charge',
      entityId: totalChunks > 1 ? `${input.month}_group_${i + 1}` : input.month,
      summary: `Monthly fees ${input.month}: ${chunk.length} students, ₹${formattedChunkTotal}${lockSuffix}`,
      by: input.byUid,
    });

    try {
      await batch.commit();
      succeededChunks += 1;
      createdCount += chunk.length;
      createdAmount += chunkTotal;
    } catch (err) {
      logFirestoreError(`generateMonthlyFeesInChunks(${i + 1}/${totalChunks})`, err);
      return {
        totalChunks,
        succeededChunks,
        failedChunkIndex: i + 1,
        createdCount,
        createdAmount,
        error: err,
      };
    }
  }

  return {
    totalChunks,
    succeededChunks,
    failedChunkIndex: null,
    createdCount,
    createdAmount,
  };
}

export async function isRollTakenInClass(
  classId: string,
  roll: string,
  excludeStudentId?: string
): Promise<boolean> {
  const { db } = getFirebaseServices();
  const normalized = roll.trim();
  const q = query(
    collection(db, 'students'),
    where('classId', '==', classId),
    where('active', '==', true),
    where('roll', '==', normalized)
  );
  const snap =
    typeof navigator !== 'undefined' && !navigator.onLine
      ? await getDocsFromCache(q)
      : await getDocsFromCache(q).catch(() => getDocs(q));
  return snap.docs.some((d) => d.id !== excludeStudentId);
}

export async function createStudent(input: {
  name: string;
  guardianName: string;
  phone: string;
  classId: string;
  roll: string;
  monthlyFee: number;
  joinDate: string;
  openingDues?: number;
  byUid: string;
}): Promise<string> {
  assertWritesAllowed();
  const { db } = getFirebaseServices();

  const rollTrimmed = input.roll.trim();
  const taken = await isRollTakenInClass(input.classId, rollTrimmed);
  if (taken) {
    throw new Error('DUPLICATE_ROLL');
  }

  const studentId = generateId();
  const monthlyFee = toIntMoney(input.monthlyFee);
  const openingDues = Math.max(0, toIntMoney(input.openingDues ?? 0));
  const studentName = input.name.trim();

  const batch = writeBatch(db);
  const studentRef = doc(db, 'students', studentId);

  batch.set(studentRef, {
    name: studentName,
    guardianName: input.guardianName.trim(),
    phone: input.phone.trim(),
    classId: input.classId,
    roll: rollTrimmed,
    monthlyFee,
    balance: openingDues > 0 ? increment(openingDues) : 0,
    active: true,
    joinDate: input.joinDate,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    schemaVersion: SCHEMA_VERSION,
  });

  if (openingDues > 0) {
    const chargeId = generateId();
    batch.set(doc(db, 'charges', chargeId), {
      studentId,
      classId: input.classId,
      type: 'opening',
      amount: openingDues,
      note: 'Opening dues',
      voided: false,
      voidReason: '',
      createdBy: input.byUid,
      createdAt: serverTimestamp(),
      schemaVersion: SCHEMA_VERSION,
    });
  }

  const classUpdate: Record<string, unknown> = {
    studentCount: increment(1),
  };
  if (openingDues > 0) {
    classUpdate.totalDues = increment(openingDues);
  }
  batch.update(doc(db, 'classes', input.classId), classUpdate);

  addAuditLogToBatch(batch, {
    action: 'create',
    entity: 'student',
    entityId: studentId,
    summary:
      openingDues > 0
        ? `Added student ${studentName} (roll ${rollTrimmed}, opening dues ₹${openingDues})`
        : `Added student ${studentName} (roll ${rollTrimmed})`,
    by: input.byUid,
  });

  commitBatchNonBlocking(batch, 'createStudent');
  await Promise.resolve();
  return studentId;
}

export async function updateStudent(input: {
  studentId: string;
  name: string;
  guardianName: string;
  phone: string;
  oldClassId: string;
  newClassId: string;
  currentBalance: number;
  roll: string;
  monthlyFee: number;
  joinDate: string;
  byUid: string;
}): Promise<void> {
  assertWritesAllowed();
  const { db } = getFirebaseServices();

  const rollTrimmed = input.roll.trim();
  const taken = await isRollTakenInClass(input.newClassId, rollTrimmed, input.studentId);
  if (taken) {
    throw new Error('DUPLICATE_ROLL');
  }

  const batch = writeBatch(db);
  const monthlyFee = toIntMoney(input.monthlyFee);
  const balance = toIntMoney(input.currentBalance);
  const studentName = input.name.trim();

  batch.update(doc(db, 'students', input.studentId), {
    name: studentName,
    guardianName: input.guardianName.trim(),
    phone: input.phone.trim(),
    classId: input.newClassId,
    roll: rollTrimmed,
    monthlyFee,
    joinDate: input.joinDate,
    updatedAt: serverTimestamp(),
  });

  if (input.oldClassId !== input.newClassId) {
    batch.update(doc(db, 'classes', input.oldClassId), {
      studentCount: increment(-1),
      totalDues: increment(-balance),
    });
    batch.update(doc(db, 'classes', input.newClassId), {
      studentCount: increment(1),
      totalDues: increment(balance),
    });
  }

  addAuditLogToBatch(batch, {
    action: 'update',
    entity: 'student',
    entityId: input.studentId,
    summary: `Updated student ${studentName} (roll ${rollTrimmed})`,
    by: input.byUid,
  });

  commitBatchNonBlocking(batch, 'updateStudent');
  await Promise.resolve();
}

export async function moveStudent(input: {
  studentId: string;
  studentName: string;
  fromClassId: string;
  toClassId: string;
  newRoll: string;
  currentBalance: number;
  byUid: string;
}): Promise<void> {
  assertWritesAllowed();
  if (input.fromClassId === input.toClassId) return;

  const { db } = getFirebaseServices();
  const rollTrimmed = input.newRoll.trim();
  const taken = await isRollTakenInClass(input.toClassId, rollTrimmed, input.studentId);
  if (taken) {
    throw new Error('DUPLICATE_ROLL');
  }

  const balance = toIntMoney(input.currentBalance);
  const batch = writeBatch(db);

  batch.update(doc(db, 'students', input.studentId), {
    classId: input.toClassId,
    roll: rollTrimmed,
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'classes', input.fromClassId), {
    studentCount: increment(-1),
    totalDues: increment(-balance),
  });

  batch.update(doc(db, 'classes', input.toClassId), {
    studentCount: increment(1),
    totalDues: increment(balance),
  });

  addAuditLogToBatch(batch, {
    action: 'move',
    entity: 'student',
    entityId: input.studentId,
    summary: `Moved ${input.studentName} to new class (roll ${rollTrimmed})`,
    by: input.byUid,
  });

  commitBatchNonBlocking(batch, 'moveStudent');
  await Promise.resolve();
}

export async function deactivateStudent(input: {
  studentId: string;
  studentName: string;
  classId: string;
  currentBalance: number;
  byUid: string;
}): Promise<void> {
  assertWritesAllowed();
  const { db } = getFirebaseServices();
  const balance = toIntMoney(input.currentBalance);
  const batch = writeBatch(db);

  batch.update(doc(db, 'students', input.studentId), {
    active: false,
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'classes', input.classId), {
    studentCount: increment(-1),
    totalDues: increment(-balance),
  });

  addAuditLogToBatch(batch, {
    action: 'deactivate',
    entity: 'student',
    entityId: input.studentId,
    summary: `Deactivated student ${input.studentName}`,
    by: input.byUid,
  });

  commitBatchNonBlocking(batch, 'deactivateStudent');
  await Promise.resolve();
}

// ---------------- USERS (ADMIN ONLY) ----------------

export function subscribeUsers(
  onData: (users: UserDoc[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const { db } = getFirebaseServices();
  return onSnapshot(
    collection(db, 'users'),
    { includeMetadataChanges: true },
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name ?? ''),
            email: data.email ? String(data.email) : undefined,
            role: (data.role as UserRole) ?? 'student',
            active: Boolean(data.active),
            classIds: Array.isArray(data.classIds) ? data.classIds.map(String) : [],
            studentId: data.studentId ? String(data.studentId) : undefined,
            createdAt: data.createdAt,
            schemaVersion: Number(data.schemaVersion ?? SCHEMA_VERSION),
            hasPendingWrites: d.metadata.hasPendingWrites,
          } as UserDoc;
        })
        .sort((a, b) => a.name.localeCompare(b.name));
      onData(list);
    },
    (err) => onError(logFirestoreError('subscribeUsers', err))
  );
}

export async function createUserAccount(input: {
  name: string;
  email: string;
  password: string;
  classIds: string[];
  byUid: string;
}): Promise<string> {
  assertWritesAllowed();
  assertOnline();
  const { db } = getFirebaseServices();

  const secondaryAppName = `secondary-${generateId()}`;
  const secondaryApp = initializeApp(firebaseConfig, secondaryAppName);
  const secondaryAuth = getSecondaryAuth(secondaryApp);

  let newUid = '';
  try {
    const cred = await createUserWithEmailAndPassword(
      secondaryAuth,
      input.email.trim(),
      input.password
    );
    newUid = cred.user.uid;
    await signOut(secondaryAuth);
  } finally {
    await deleteApp(secondaryApp).catch(() => {});
  }

  const batch = writeBatch(db);
  const name = input.name.trim();
  const teacherId = generateId();

  batch.set(doc(db, 'users', newUid), {
    name,
    email: input.email.trim(),
    role: 'teacher',
    active: true,
    classIds: input.classIds,
    createdAt: serverTimestamp(),
    schemaVersion: SCHEMA_VERSION,
  });

  // Also create the matching teachers profile in the same flow
  batch.set(doc(db, 'teachers', teacherId), {
    name,
    phone: '',
    userId: newUid,
    active: true,
    payMode: 'per_class' as TeacherPayMode,
    ratePerClass: 0,
    monthlySalary: 0,
    createdAt: serverTimestamp(),
    schemaVersion: SCHEMA_VERSION,
  });

  addAuditLogToBatch(batch, {
    action: 'create',
    entity: 'user',
    entityId: newUid,
    summary: `Created teacher account ${name} and teacher profile ${teacherId}`,
    by: input.byUid,
  });

  await batch.commit();
  return newUid;
}

export async function updateUserAccount(input: {
  uid: string;
  name: string;
  active: boolean;
  classIds: string[];
  byUid: string;
}): Promise<void> {
  assertWritesAllowed();
  const { db } = getFirebaseServices();
  const batch = writeBatch(db);

  batch.update(doc(db, 'users', input.uid), {
    name: input.name.trim(),
    active: input.active,
    classIds: input.classIds,
  });

  addAuditLogToBatch(batch, {
    action: input.active ? 'update' : 'deactivate',
    entity: 'user',
    entityId: input.uid,
    summary: `${input.active ? 'Updated' : 'Deactivated'} user ${input.name.trim()}`,
    by: input.byUid,
  });

  commitBatchNonBlocking(batch, 'updateUserAccount');
  await Promise.resolve();
}

// ---------------- ADMIN RECALCULATE BALANCES TOOL ----------------

export async function previewBalanceRecalculation(): Promise<RecalculatePreviewResult> {
  assertWritesAllowed();
  assertOnline();
  const { db } = getFirebaseServices();

  const [studentsSnap, classesSnap, chargesSnap, paymentsSnap] = await Promise.all([
    getDocsFromServer(query(collection(db, 'students'), where('active', '==', true))),
    getDocsFromServer(query(collection(db, 'classes'), where('active', '==', true))),
    getDocsFromServer(query(collection(db, 'charges'), where('voided', '==', false))),
    getDocsFromServer(query(collection(db, 'payments'), where('voided', '==', false))),
  ]);

  const chargesByStudent = new Map<string, number>();
  chargesSnap.docs.forEach((d) => {
    const data = d.data();
    const sid = String(data.studentId ?? '');
    const amt = toIntMoney(Number(data.amount ?? 0));
    chargesByStudent.set(sid, (chargesByStudent.get(sid) ?? 0) + amt);
  });

  const paymentsByStudent = new Map<string, number>();
  paymentsSnap.docs.forEach((d) => {
    const data = d.data();
    const sid = String(data.studentId ?? '');
    const amt = toIntMoney(Number(data.amount ?? 0));
    paymentsByStudent.set(sid, (paymentsByStudent.get(sid) ?? 0) + amt);
  });

  const classNameMap = new Map<string, string>();
  classesSnap.docs.forEach((d) => {
    classNameMap.set(d.id, String(d.data().name ?? ''));
  });

  const studentDiffs: StudentBalanceDiff[] = [];
  const expectedClassDues = new Map<string, number>();
  const expectedClassCounts = new Map<string, number>();

  studentsSnap.docs.forEach((d) => {
    const data = d.data();
    const sid = d.id;
    const classId = String(data.classId ?? '');
    const oldBalance = toIntMoney(Number(data.balance ?? 0));
    const newBalance = (chargesByStudent.get(sid) ?? 0) - (paymentsByStudent.get(sid) ?? 0);

    expectedClassDues.set(classId, (expectedClassDues.get(classId) ?? 0) + newBalance);
    expectedClassCounts.set(classId, (expectedClassCounts.get(classId) ?? 0) + 1);

    if (oldBalance !== newBalance) {
      studentDiffs.push({
        studentId: sid,
        name: String(data.name ?? ''),
        roll: String(data.roll ?? ''),
        className: classNameMap.get(classId) || '-',
        oldBalance,
        newBalance,
      });
    }
  });

  const classDiffs: ClassDuesDiff[] = [];
  classesSnap.docs.forEach((d) => {
    const data = d.data();
    const cid = d.id;
    const oldTotalDues = toIntMoney(Number(data.totalDues ?? 0));
    const newTotalDues = expectedClassDues.get(cid) ?? 0;
    const oldStudentCount = Math.round(Number(data.studentCount ?? 0));
    const newStudentCount = expectedClassCounts.get(cid) ?? 0;

    if (oldTotalDues !== newTotalDues || oldStudentCount !== newStudentCount) {
      classDiffs.push({
        classId: cid,
        name: String(data.name ?? ''),
        oldTotalDues,
        newTotalDues,
        oldStudentCount,
        newStudentCount,
      });
    }
  });

  return {
    studentDiffs,
    classDiffs,
    totalStudentsChecked: studentsSnap.size,
    totalClassesChecked: classesSnap.size,
  };
}

export async function applyBalanceRecalculation(input: {
  studentDiffs: StudentBalanceDiff[];
  classDiffs: ClassDuesDiff[];
  byUid: string;
}): Promise<void> {
  assertWritesAllowed();
  assertOnline();
  const { db } = getFirebaseServices();

  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

  input.studentDiffs.forEach((diff) => {
    ops.push((b) =>
      b.update(doc(db, 'students', diff.studentId), {
        balance: diff.newBalance,
        updatedAt: serverTimestamp(),
      })
    );
  });

  input.classDiffs.forEach((diff) => {
    ops.push((b) =>
      b.update(doc(db, 'classes', diff.classId), {
        totalDues: diff.newTotalDues,
        studentCount: diff.newStudentCount,
      })
    );
  });

  ops.push((b) =>
    addAuditLogToBatch(b, {
      action: 'recalculate',
      entity: 'balance',
      entityId: 'all',
      summary: `Recalculated balances (${input.studentDiffs.length} students, ${input.classDiffs.length} classes)`,
      by: input.byUid,
    })
  );

  const batches = chunkArray(ops, 450);
  for (const group of batches) {
    const batch = writeBatch(db);
    group.forEach((applyOp) => applyOp(batch));
    await batch.commit();
  }
}

// ---------------- CSV STUDENT IMPORT & UNDO (ADMIN ONLY, ONLINE ONLY) ----------------

export async function refreshServerStudentsAndClassesForImport(role: UserRole): Promise<{
  classes: ClassDoc[];
  students: StudentDoc[];
}> {
  assertWritesAllowed();
  assertOnline();
  if (role !== 'admin') {
    throw Object.assign(new Error('PERMISSION_DENIED'), { code: 'permission-denied' });
  }
  const { db } = getFirebaseServices();
  const [classesSnap, studentsSnap] = await Promise.all([
    getDocsFromServer(collection(db, 'classes')),
    getDocsFromServer(collection(db, 'students')),
  ]);
  const classes = classesSnap.docs
    .map((d) => mapClassDoc(d.id, d.data(), d.metadata.hasPendingWrites))
    .sort((a, b) => a.name.localeCompare(b.name));
  const students = studentsSnap.docs
    .map((d) => mapStudentDoc(d.id, d.data(), d.metadata.hasPendingWrites))
    .sort((a, b) => a.name.localeCompare(b.name));
  return { classes, students };
}

export interface StudentCsvImportResult {
  importBatchId: string;
  totalChunks: number;
  succeededChunks: number;
  failedChunkIndex: number | null;
  importedCount: number;
  totalOpeningDues: number;
  error?: unknown;
}

export async function executeStudentsCsvImport(input: {
  fileName: string;
  totalRowCount: number;
  rowsToImport: ValidatedImportStudentRow[];
  skippedCount: number;
  missingClassesToCreate: Array<{ name: string; defaultMonthlyFee: number }>;
  byUid: string;
  role: UserRole;
  onProgress?: (currentChunk: number, totalChunks: number) => void;
}): Promise<StudentCsvImportResult> {
  assertWritesAllowed();
  assertOnline();
  if (input.role !== 'admin') {
    throw Object.assign(new Error('PERMISSION_DENIED'), { code: 'permission-denied' });
  }

  const { db } = getFirebaseServices();
  const importBatchId = generateImportBatchId();
  const totalOpeningDuesPlanned = input.rowsToImport.reduce((sum, r) => sum + r.openingDues, 0);

  // 1. Write importBatches/{importBatchId} first with status "running"
  const initBatch = writeBatch(db);
  initBatch.set(doc(db, 'importBatches', importBatchId), {
    type: 'students',
    fileName: input.fileName,
    rowCount: input.totalRowCount,
    importedCount: input.rowsToImport.length,
    skippedCount: input.skippedCount,
    totalOpeningDues: totalOpeningDuesPlanned,
    status: 'running' as ImportBatchStatus,
    createdBy: input.byUid,
    createdAt: serverTimestamp(),
    schemaVersion: SCHEMA_VERSION,
  });
  await initBatch.commit();

  // 2. Create missing classes automatically if opted-in
  const createdClassIdByLower = new Map<string, string>();
  if (input.missingClassesToCreate.length > 0) {
    const classChunks = chunkArray(input.missingClassesToCreate, 400);
    for (const cGroup of classChunks) {
      const cBatch = writeBatch(db);
      for (const clsSpec of cGroup) {
        const newClassId = generateId();
        createdClassIdByLower.set(clsSpec.name.trim().toLowerCase(), newClassId);
        cBatch.set(doc(db, 'classes', newClassId), {
          name: clsSpec.name.trim(),
          defaultMonthlyFee: toIntMoney(clsSpec.defaultMonthlyFee),
          active: true,
          studentCount: 0,
          totalDues: 0,
          createdAt: serverTimestamp(),
          schemaVersion: SCHEMA_VERSION,
        });
      }
      addAuditLogToBatch(cBatch, {
        action: 'create',
        entity: 'class',
        entityId: importBatchId,
        summary: `Auto-created ${cGroup.length} class(es) for import ${importBatchId}`,
        by: input.byUid,
      });
      await cBatch.commit();
    }
  }

  // 3. Create students in chunks of 100 rows per writeBatch
  const chunks = chunkArray(input.rowsToImport, 100);
  const totalChunks = chunks.length;
  let succeededChunks = 0;
  let savedCount = 0;
  let savedOpeningDues = 0;

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    input.onProgress?.(i + 1, totalChunks);

    const batch = writeBatch(db);
    const classStudentCounts = new Map<string, number>();
    const classOpeningSums = new Map<string, number>();
    let chunkOpeningTotal = 0;

    for (const row of chunk) {
      const classId =
        row.matchedClassId || createdClassIdByLower.get(row.className.trim().toLowerCase()) || '';
      if (!classId) {
        throw new Error('CLASS_NOT_RESOLVED');
      }

      const studentId = generateId();
      const openingDues = toIntMoney(row.openingDues);

      batch.set(doc(db, 'students', studentId), {
        name: row.name,
        guardianName: row.guardianName,
        phone: row.phone,
        classId,
        roll: row.roll,
        monthlyFee: toIntMoney(row.monthlyFee),
        balance: openingDues,
        active: true,
        joinDate: row.joinDate,
        importBatchId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        schemaVersion: SCHEMA_VERSION,
      });

      if (openingDues > 0) {
        batch.set(doc(db, 'charges', `${studentId}_opening`), {
          studentId,
          classId,
          type: 'opening',
          amount: openingDues,
          note: 'Opening dues (import)',
          voided: false,
          voidReason: '',
          importBatchId,
          createdBy: input.byUid,
          createdAt: serverTimestamp(),
          schemaVersion: SCHEMA_VERSION,
        });
      }

      classStudentCounts.set(classId, (classStudentCounts.get(classId) ?? 0) + 1);
      classOpeningSums.set(classId, (classOpeningSums.get(classId) ?? 0) + openingDues);
      chunkOpeningTotal += openingDues;
    }

    for (const [classId, count] of classStudentCounts.entries()) {
      const openingSum = classOpeningSums.get(classId) ?? 0;
      const classUpdate: Record<string, unknown> = {
        studentCount: increment(count),
      };
      if (openingSum > 0) {
        classUpdate.totalDues = increment(openingSum);
      }
      batch.update(doc(db, 'classes', classId), classUpdate);
    }

    addAuditLogToBatch(batch, {
      action: 'import',
      entity: 'student',
      entityId: importBatchId,
      summary: `Import ${importBatchId}: ${chunk.length} students`,
      by: input.byUid,
    });

    try {
      await batch.commit();
      succeededChunks += 1;
      savedCount += chunk.length;
      savedOpeningDues += chunkOpeningTotal;
    } catch (err) {
      logFirestoreError(`executeStudentsCsvImport(${i + 1}/${totalChunks})`, err);
      try {
        const partialBatch = writeBatch(db);
        partialBatch.update(doc(db, 'importBatches', importBatchId), {
          status: 'partial' as ImportBatchStatus,
          importedCount: savedCount,
          skippedCount: Math.max(0, input.totalRowCount - savedCount),
          totalOpeningDues: savedOpeningDues,
        });
        addAuditLogToBatch(partialBatch, {
          action: 'import',
          entity: 'importBatch',
          entityId: importBatchId,
          summary: `Import ${importBatchId} partial: ${savedCount} students saved`,
          by: input.byUid,
        });
        await partialBatch.commit();
      } catch {
        // Keep primary error
      }
      return {
        importBatchId,
        totalChunks,
        succeededChunks,
        failedChunkIndex: i + 1,
        importedCount: savedCount,
        totalOpeningDues: savedOpeningDues,
        error: err,
      };
    }
  }

  // 4. Final writeBatch marking importBatches/{id} as "done" with an audit entry
  const doneBatch = writeBatch(db);
  doneBatch.update(doc(db, 'importBatches', importBatchId), {
    status: 'done' as ImportBatchStatus,
    importedCount: savedCount,
    skippedCount: input.skippedCount,
    totalOpeningDues: savedOpeningDues,
  });
  addAuditLogToBatch(doneBatch, {
    action: 'import',
    entity: 'importBatch',
    entityId: importBatchId,
    summary: `Completed import ${importBatchId}: ${savedCount} students`,
    by: input.byUid,
  });
  await doneBatch.commit();

  return {
    importBatchId,
    totalChunks,
    succeededChunks,
    failedChunkIndex: null,
    importedCount: savedCount,
    totalOpeningDues: savedOpeningDues,
  };
}

export function subscribeImportBatches(
  role: UserRole,
  onData: (batches: ImportBatchDoc[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  if (role !== 'admin') {
    onData([]);
    return () => {};
  }
  const { db } = getFirebaseServices();
  return onSnapshot(
    collection(db, 'importBatches'),
    { includeMetadataChanges: true },
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          const statusRaw = String(data.status ?? 'done');
          const status: ImportBatchStatus =
            statusRaw === 'running' ||
            statusRaw === 'partial' ||
            statusRaw === 'undone'
              ? statusRaw
              : 'done';
          return {
            id: d.id,
            type: 'students' as const,
            fileName: String(data.fileName ?? ''),
            rowCount: Math.round(Number(data.rowCount ?? 0)),
            importedCount: Math.round(Number(data.importedCount ?? 0)),
            skippedCount: Math.round(Number(data.skippedCount ?? 0)),
            totalOpeningDues: toIntMoney(Number(data.totalOpeningDues ?? 0)),
            status,
            createdBy: String(data.createdBy ?? ''),
            createdAt: data.createdAt,
            schemaVersion: Number(data.schemaVersion ?? SCHEMA_VERSION),
            hasPendingWrites: d.metadata.hasPendingWrites,
          } satisfies ImportBatchDoc;
        })
        .sort(
          (a, b) =>
            getCreatedAtMillis(b.createdAt, 0) - getCreatedAtMillis(a.createdAt, 0) ||
            b.id.localeCompare(a.id)
        );
      onData(list);
    },
    (err) => onError(logFirestoreError('subscribeImportBatches', err))
  );
}

export interface UndoImportSkippedStudent {
  studentId: string;
  name: string;
  roll: string;
  classId: string;
}

export interface UndoImportResult {
  undoneCount: number;
  skippedWithPayments: UndoImportSkippedStudent[];
  batchMarkedUndone: boolean;
}

export async function undoImportBatch(input: {
  batchDoc: ImportBatchDoc;
  byUid: string;
  role: UserRole;
  onProgress?: (currentChunk: number, totalChunks: number) => void;
}): Promise<UndoImportResult> {
  assertWritesAllowed();
  assertOnline();
  if (input.role !== 'admin') {
    throw Object.assign(new Error('PERMISSION_DENIED'), { code: 'permission-denied' });
  }
  if (input.batchDoc.status !== 'done') {
    throw new Error('IMPORT_NOT_UNDOABLE');
  }

  const { db } = getFirebaseServices();

  const [studentsSnap, chargesSnap] = await Promise.all([
    getDocsFromServer(
      query(collection(db, 'students'), where('importBatchId', '==', input.batchDoc.id))
    ),
    getDocsFromServer(
      query(collection(db, 'charges'), where('importBatchId', '==', input.batchDoc.id))
    ),
  ]);

  const activeStudentsInBatch = studentsSnap.docs
    .map((d) => mapStudentDoc(d.id, d.data(), d.metadata.hasPendingWrites))
    .filter((s) => s.active);

  const chargeByStudentId = new Map<string, ChargeDoc>();
  chargesSnap.docs.forEach((d) => {
    const ch = mapChargeDoc(d.id, d.data(), d.metadata.hasPendingWrites);
    if (ch.type === 'opening' && ch.studentId) {
      chargeByStudentId.set(ch.studentId, ch);
    }
  });

  // Check for non-voided payments for each student using single-field `in` chunks of 30
  const studentIdsWithActivePayments = new Set<string>();
  const studentIdChunks = chunkArray(
    activeStudentsInBatch.map((s) => s.id),
    30
  );
  for (const sidChunk of studentIdChunks) {
    if (sidChunk.length === 0) continue;
    const paySnap = await getDocsFromServer(
      query(collection(db, 'payments'), where('studentId', 'in', sidChunk))
    );
    paySnap.docs.forEach((d) => {
      const p = mapPaymentDoc(d.id, d.data(), d.metadata.hasPendingWrites);
      if (!p.voided && p.studentId) {
        studentIdsWithActivePayments.add(p.studentId);
      }
    });
  }

  const skippedWithPayments: UndoImportSkippedStudent[] = [];
  const eligibleStudents: StudentDoc[] = [];

  for (const stu of activeStudentsInBatch) {
    if (studentIdsWithActivePayments.has(stu.id)) {
      skippedWithPayments.push({
        studentId: stu.id,
        name: stu.name,
        roll: stu.roll,
        classId: stu.classId,
      });
    } else {
      eligibleStudents.push(stu);
    }
  }

  if (eligibleStudents.length === 0 && skippedWithPayments.length > 0) {
    return {
      undoneCount: 0,
      skippedWithPayments,
      batchMarkedUndone: false,
    };
  }

  const chunks = chunkArray(eligibleStudents, 100);
  let undoneCount = 0;

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    input.onProgress?.(i + 1, chunks.length);

    const batch = writeBatch(db);
    const classCounts = new Map<string, number>();
    const classDuesReduction = new Map<string, number>();

    for (const stu of chunk) {
      batch.update(doc(db, 'students', stu.id), {
        active: false,
        updatedAt: serverTimestamp(),
      });

      const openingCharge = chargeByStudentId.get(stu.id);
      if (openingCharge && !openingCharge.voided) {
        batch.update(doc(db, 'charges', openingCharge.id), {
          voided: true,
          voidReason: 'Import undone',
        });
      }

      classCounts.set(stu.classId, (classCounts.get(stu.classId) ?? 0) + 1);
      const posBalance = stu.balance > 0 ? stu.balance : 0;
      classDuesReduction.set(stu.classId, (classDuesReduction.get(stu.classId) ?? 0) + posBalance);
    }

    for (const [classId, count] of classCounts.entries()) {
      const duesSub = classDuesReduction.get(classId) ?? 0;
      const classUpdate: Record<string, unknown> = {
        studentCount: increment(-count),
      };
      if (duesSub > 0) {
        classUpdate.totalDues = increment(-duesSub);
      }
      batch.update(doc(db, 'classes', classId), classUpdate);
    }

    addAuditLogToBatch(batch, {
      action: 'undo_import',
      entity: 'student',
      entityId: input.batchDoc.id,
      summary: `Undid import ${input.batchDoc.id}: ${chunk.length} students`,
      by: input.byUid,
    });

    await batch.commit();
    undoneCount += chunk.length;
  }

  const finalBatch = writeBatch(db);
  finalBatch.update(doc(db, 'importBatches', input.batchDoc.id), {
    status: 'undone' as ImportBatchStatus,
  });
  addAuditLogToBatch(finalBatch, {
    action: 'undo_import',
    entity: 'importBatch',
    entityId: input.batchDoc.id,
    summary: `Marked import ${input.batchDoc.id} undone (${undoneCount} deactivated, ${skippedWithPayments.length} skipped)`,
    by: input.byUid,
  });
  await finalBatch.commit();

  return {
    undoneCount,
    skippedWithPayments,
    batchMarkedUndone: true,
  };
}

// ---------------- JSON BACKUP & RESTORE (ADMIN ONLY, ONLINE ONLY) ----------------

function isFirestoreTimestampLike(val: unknown): val is { toMillis?: () => number; seconds?: number; nanoseconds?: number } {
  if (!val || typeof val !== 'object') return false;
  if (val instanceof Timestamp) return true;
  const obj = val as Record<string, unknown>;
  if (typeof obj.toMillis === 'function') return true;
  return (
    typeof obj.seconds === 'number' &&
    typeof obj.nanoseconds === 'number' &&
    Object.keys(obj).length <= 3
  );
}

function serializeBackupValue(val: unknown): unknown {
  if (val === null || val === undefined) return val;
  if (isFirestoreTimestampLike(val)) {
    const ms =
      typeof val.toMillis === 'function'
        ? val.toMillis()
        : Math.round((val.seconds ?? 0) * 1000 + (val.nanoseconds ?? 0) / 1e6);
    return { __ts: ms };
  }
  if (val instanceof Date) {
    return { __ts: val.getTime() };
  }
  if (Array.isArray(val)) {
    return val.map((item) => serializeBackupValue(item));
  }
  if (typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = serializeBackupValue(v);
      }
    }
    return out;
  }
  return val;
}

function deserializeBackupValue(val: unknown): unknown {
  if (val === null || val === undefined) return val;
  if (Array.isArray(val)) {
    return val.map((item) => deserializeBackupValue(item));
  }
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    const keys = Object.keys(obj);
    if (keys.length === 1 && keys[0] === '__ts' && typeof obj.__ts === 'number' && Number.isFinite(obj.__ts)) {
      return Timestamp.fromMillis(Math.round(obj.__ts));
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (v !== undefined) {
        out[k] = deserializeBackupValue(v);
      }
    }
    return out;
  }
  return val;
}

const BACKUP_COLLECTION_ORDER = [
  'classes',
  'students',
  'charges',
  'payments',
  'teachers',
  'classLogs',
  'teacherPayments',
  'teacherPayroll',
  'monthSkips',
  'settings',
  'users',
  'auditLogs',
] as const;

const OPTIONAL_SECONDARY_COLLECTIONS = new Set<string>([
  'teachers',
  'classLogs',
  'teacherPayments',
  'teacherPayroll',
  'monthSkips',
]);

export async function createServerBackup(input: {
  role: UserRole;
  instituteName: string;
  onProgress?: (collectionName: string, completed: number, total: number) => void;
}): Promise<BackupFilePayload> {
  assertWritesAllowed();
  assertOnline();
  if (input.role !== 'admin') {
    throw Object.assign(new Error('PERMISSION_DENIED'), { code: 'permission-denied' });
  }

  const { db } = getFirebaseServices();
  const total = BACKUP_COLLECTION_ORDER.length;
  const counts: Record<string, number> = {};
  const data: Record<string, BackupRecord[]> = {};

  for (let i = 0; i < BACKUP_COLLECTION_ORDER.length; i++) {
    const colName = BACKUP_COLLECTION_ORDER[i];
    input.onProgress?.(colName, i, total);

    if (colName === 'settings') {
      const cfgSnap = await getDocFromServer(doc(db, 'settings', 'appConfig'));
      if (cfgSnap.exists()) {
        const serialized = serializeBackupValue(cfgSnap.data()) as Record<string, unknown>;
        data.settings = [{ id: 'appConfig', ...serialized }];
        counts.settings = 1;
      } else {
        data.settings = [];
        counts.settings = 0;
      }
      input.onProgress?.(colName, i + 1, total);
      continue;
    }

    try {
      const snap = await getDocsFromServer(collection(db, colName));
      if (colName === 'users') {
        data.users = snap.docs.map((d) => {
          const raw = d.data();
          const safeUser: BackupRecord = {
            id: d.id,
            name: String(raw.name ?? ''),
            role: (raw.role as UserRole) ?? 'student',
            active: Boolean(raw.active),
            classIds: Array.isArray(raw.classIds) ? raw.classIds.map(String) : [],
            schemaVersion: Number(raw.schemaVersion ?? SCHEMA_VERSION),
          };
          if (raw.studentId) safeUser.studentId = String(raw.studentId);
          if (raw.email) safeUser.email = String(raw.email);
          if (raw.createdAt !== undefined) safeUser.createdAt = serializeBackupValue(raw.createdAt);
          return safeUser;
        });
      } else {
        data[colName] = snap.docs.map((d) => {
          const serialized = serializeBackupValue(d.data()) as Record<string, unknown>;
          return { id: d.id, ...serialized };
        });
      }
      counts[colName] = data[colName].length;
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err ? String((err as { code: string }).code) : '';
      if (code === 'permission-denied' && OPTIONAL_SECONDARY_COLLECTIONS.has(colName)) {
        data[colName] = [];
        counts[colName] = 0;
      } else {
        throw err;
      }
    }

    input.onProgress?.(colName, i + 1, total);
  }

  return {
    meta: {
      app: 'fee-manager',
      dataContract: 1,
      schemaVersion: SCHEMA_VERSION,
      appVersion: APP_VERSION,
      exportedAt: new Date().toISOString(),
      instituteName: input.instituteName,
      counts,
    },
    data,
  };
}

export async function recordBackupCompleted(input: {
  byUid: string;
  role: UserRole;
  totalRecords: number;
}): Promise<void> {
  assertWritesAllowed();
  assertOnline();
  if (input.role !== 'admin') {
    throw Object.assign(new Error('PERMISSION_DENIED'), { code: 'permission-denied' });
  }
  const { db } = getFirebaseServices();
  const batch = writeBatch(db);
  batch.set(
    doc(db, 'settings', 'appConfig'),
    {
      lastBackupAt: serverTimestamp(),
      schemaVersion: SCHEMA_VERSION,
    },
    { merge: true }
  );
  addAuditLogToBatch(batch, {
    action: 'backup',
    entity: 'settings',
    entityId: 'appConfig',
    summary: `Created JSON backup (${input.totalRecords} records)`,
    by: input.byUid,
  });
  await batch.commit();
}

export async function previewServerRestore(input: {
  payload: BackupFilePayload;
  role: UserRole;
  onProgress?: (collectionName: string, completed: number, total: number) => void;
}): Promise<RestoreCollectionPreview[]> {
  assertWritesAllowed();
  assertOnline();
  if (input.role !== 'admin') {
    throw Object.assign(new Error('PERMISSION_DENIED'), { code: 'permission-denied' });
  }

  const { db } = getFirebaseServices();
  const previews: RestoreCollectionPreview[] = [];
  const total = RESTORABLE_COLLECTION_KEYS.length;

  for (let i = 0; i < RESTORABLE_COLLECTION_KEYS.length; i++) {
    const colName = RESTORABLE_COLLECTION_KEYS[i];
    input.onProgress?.(colName, i, total);

    const rawList = Array.isArray(input.payload.data[colName]) ? input.payload.data[colName] : [];
    const dedupMap = new Map<string, BackupRecord>();
    for (const item of rawList) {
      if (item && typeof item === 'object' && typeof item.id === 'string' && item.id.trim()) {
        dedupMap.set(item.id.trim(), { ...item, id: item.id.trim() });
      }
    }
    const uniqueRecords = Array.from(dedupMap.values());

    if (uniqueRecords.length === 0) {
      previews.push({
        collection: colName,
        inBackup: 0,
        alreadyExist: 0,
        toCreate: [],
      });
      input.onProgress?.(colName, i + 1, total);
      continue;
    }

    let existingIds = new Set<string>();
    try {
      const snap = await getDocsFromServer(collection(db, colName));
      existingIds = new Set(snap.docs.map((d) => d.id));
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err ? String((err as { code: string }).code) : '';
      if (code === 'permission-denied' && OPTIONAL_SECONDARY_COLLECTIONS.has(colName)) {
        // Optional collection not accessible in current rules -> skip if empty, else surface
        throw err;
      }
      throw err;
    }

    const toCreate: BackupRecord[] = [];
    let alreadyExist = 0;
    for (const rec of uniqueRecords) {
      if (existingIds.has(rec.id)) {
        alreadyExist += 1;
      } else {
        toCreate.push(rec);
      }
    }

    previews.push({
      collection: colName,
      inBackup: uniqueRecords.length,
      alreadyExist,
      toCreate,
    });
    input.onProgress?.(colName, i + 1, total);
  }

  return previews;
}

export async function executeServerRestore(input: {
  previews: RestoreCollectionPreview[];
  byUid: string;
  role: UserRole;
  onProgress?: (collectionName: RestoreCollectionKey, chunkIndex: number, totalChunks: number) => void;
}): Promise<{
  chunkLogs: RestoreChunkLog[];
  totalCreated: number;
  failedChunks: number;
}> {
  assertWritesAllowed();
  assertOnline();
  if (input.role !== 'admin') {
    throw Object.assign(new Error('PERMISSION_DENIED'), { code: 'permission-denied' });
  }

  const { db } = getFirebaseServices();
  const chunkLogs: RestoreChunkLog[] = [];
  let totalCreated = 0;
  let failedChunks = 0;

  for (const preview of input.previews) {
    const colName = preview.collection;
    if (preview.toCreate.length === 0) continue;

    // 200 operations max per writeBatch (reserve 1 op on the final chunk for auditLogs when possible)
    const chunks = chunkArray(preview.toCreate, 200);
    let colRestoredCount = 0;

    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      const isLastChunk = i === chunks.length - 1;
      input.onProgress?.(colName, i + 1, chunks.length);

      const batch = writeBatch(db);
      for (const rec of chunk) {
        const { id, ...fields } = rec;
        const deserialized = deserializeBackupValue(fields) as Record<string, unknown>;
        batch.set(doc(db, colName, id), deserialized);
      }

      const auditFitsInBatch = isLastChunk && chunk.length < 200;
      if (auditFitsInBatch) {
        addAuditLogToBatch(batch, {
          action: 'restore',
          entity: colName,
          entityId: colName,
          summary: `Restored ${colRestoredCount + chunk.length} missing ${colName} record(s) from backup`,
          by: input.byUid,
        });
      }

      try {
        await batch.commit();
        colRestoredCount += chunk.length;
        totalCreated += chunk.length;
        chunkLogs.push({
          collection: colName,
          chunkIndex: i + 1,
          totalChunks: chunks.length,
          count: chunk.length,
          status: 'ok',
        });

        if (isLastChunk && !auditFitsInBatch) {
          const auditBatch = writeBatch(db);
          addAuditLogToBatch(auditBatch, {
            action: 'restore',
            entity: colName,
            entityId: colName,
            summary: `Restored ${colRestoredCount} missing ${colName} record(s) from backup`,
            by: input.byUid,
          });
          await auditBatch.commit();
        }
      } catch (err) {
        failedChunks += 1;
        logFirestoreError(`executeServerRestore(${colName} ${i + 1}/${chunks.length})`, err);
        chunkLogs.push({
          collection: colName,
          chunkIndex: i + 1,
          totalChunks: chunks.length,
          count: chunk.length,
          status: 'failed',
          errorMessage: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }

  return {
    chunkLogs,
    totalCreated,
    failedChunks,
  };
}

// ---------------- TEACHERS, CLASS LOGS (DIARY), MONTH SKIPS & SALARY ----------------

function mapTeacherDoc(
  id: string,
  data: Record<string, unknown>,
  hasPendingWrites: boolean
): TeacherDoc {
  const payModeRaw = String(data.payMode ?? 'per_class');
  const payMode: TeacherPayMode =
    payModeRaw === 'monthly' || payModeRaw === 'both' ? payModeRaw : 'per_class';
  return {
    id,
    name: String(data.name ?? ''),
    phone: String(data.phone ?? ''),
    userId: String(data.userId ?? ''),
    active: data.active !== false,
    payMode,
    ratePerClass: Math.max(0, toIntMoney(Number(data.ratePerClass ?? 0))),
    monthlySalary: Math.max(0, toIntMoney(Number(data.monthlySalary ?? 0))),
    createdAt: data.createdAt,
    schemaVersion: Number(data.schemaVersion ?? SCHEMA_VERSION),
    hasPendingWrites,
  };
}

function mapClassLogDoc(
  id: string,
  data: Record<string, unknown>,
  hasPendingWrites: boolean
): ClassLogDoc {
  const rawPeriods = Number(data.periods);
  const periods = Number.isFinite(rawPeriods) && rawPeriods >= 1 ? Math.round(rawPeriods) : 1;
  return {
    id,
    date: String(data.date ?? ''),
    classId: String(data.classId ?? ''),
    teacherId: String(data.teacherId ?? ''),
    teacherUserId: String(data.teacherUserId ?? ''),
    subject: String(data.subject ?? ''),
    periods,
    note: String(data.note ?? ''),
    voided: Boolean(data.voided),
    voidReason: String(data.voidReason ?? ''),
    createdBy: String(data.createdBy ?? ''),
    createdAt: data.createdAt,
    schemaVersion: Number(data.schemaVersion ?? SCHEMA_VERSION),
    hasPendingWrites,
  };
}

function mapMonthSkipDoc(
  id: string,
  data: Record<string, unknown>,
  hasPendingWrites: boolean
): MonthSkipDoc {
  const isVoided = data.voided === true;
  const active = isVoided ? false : data.active !== false;
  return {
    id,
    classId: String(data.classId ?? ''),
    month: String(data.month ?? ''),
    active,
    reason: data.reason ? String(data.reason) : undefined,
    createdBy: data.createdBy ? String(data.createdBy) : undefined,
    createdAt: data.createdAt,
    schemaVersion: Number(data.schemaVersion ?? SCHEMA_VERSION),
    hasPendingWrites,
  };
}

function mapTeacherPayrollDoc(
  id: string,
  data: Record<string, unknown>,
  hasPendingWrites: boolean
): TeacherPayrollDoc {
  const payModeRaw = String(data.payMode ?? 'per_class');
  const payMode: TeacherPayMode =
    payModeRaw === 'monthly' || payModeRaw === 'both' ? payModeRaw : 'per_class';
  return {
    id,
    teacherId: String(data.teacherId ?? ''),
    month: String(data.month ?? ''),
    payMode,
    perClassCount: Math.max(0, Math.round(Number(data.perClassCount ?? 0))),
    logCount: Math.max(0, Math.round(Number(data.logCount ?? 0))),
    ratePerClass: Math.max(0, toIntMoney(Number(data.ratePerClass ?? 0))),
    monthlySalary: Math.max(0, toIntMoney(Number(data.monthlySalary ?? 0))),
    totalAmount: Math.max(0, toIntMoney(Number(data.totalAmount ?? 0))),
    voided: Boolean(data.voided),
    voidReason: String(data.voidReason ?? ''),
    createdBy: String(data.createdBy ?? ''),
    createdAt: data.createdAt,
    schemaVersion: Number(data.schemaVersion ?? SCHEMA_VERSION),
    hasPendingWrites,
  };
}

export function subscribeTeachers(
  role: UserRole,
  uid: string,
  onData: (teachers: TeacherDoc[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const { db } = getFirebaseServices();
  if (role === 'admin') {
    return onSnapshot(
      collection(db, 'teachers'),
      { includeMetadataChanges: true },
      (snap) => {
        const list = snap.docs
          .map((d) => mapTeacherDoc(d.id, d.data(), d.metadata.hasPendingWrites))
          .sort((a, b) => a.name.localeCompare(b.name));
        onData(list);
      },
      (err) => {
        const code =
          err && typeof err === 'object' && 'code' in err ? String((err as { code: string }).code) : '';
        if (code === 'permission-denied') {
          onData([]);
          return;
        }
        onError(logFirestoreError('subscribeTeachers(admin)', err));
      }
    );
  }

  if (role === 'teacher' && uid) {
    return onSnapshot(
      query(collection(db, 'teachers'), where('userId', '==', uid)),
      { includeMetadataChanges: true },
      (snap) => {
        const list = snap.docs
          .map((d) => mapTeacherDoc(d.id, d.data(), d.metadata.hasPendingWrites))
          .sort((a, b) => a.name.localeCompare(b.name));
        onData(list);
      },
      (err) => {
        const code =
          err && typeof err === 'object' && 'code' in err ? String((err as { code: string }).code) : '';
        if (code === 'permission-denied') {
          onData([]);
          return;
        }
        onError(logFirestoreError('subscribeTeachers(teacher)', err));
      }
    );
  }

  onData([]);
  return () => {};
}

export function subscribeClassLogs(
  role: UserRole,
  uid: string,
  onData: (logs: ClassLogDoc[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const { db } = getFirebaseServices();
  const sortLogs = (list: ClassLogDoc[]) =>
    list.sort((a, b) => {
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      const timeDiff = getCreatedAtMillis(b.createdAt, 0) - getCreatedAtMillis(a.createdAt, 0);
      if (timeDiff !== 0) return timeDiff;
      return b.id.localeCompare(a.id);
    });

  if (role === 'admin') {
    return onSnapshot(
      collection(db, 'classLogs'),
      { includeMetadataChanges: true },
      (snap) => {
        onData(
          sortLogs(snap.docs.map((d) => mapClassLogDoc(d.id, d.data(), d.metadata.hasPendingWrites)))
        );
      },
      (err) => onError(logFirestoreError('subscribeClassLogs(admin)', err))
    );
  }

  if (role === 'teacher' && uid) {
    // Teachers query classLogs with where("teacherUserId", "==", uid) ONLY
    return onSnapshot(
      query(collection(db, 'classLogs'), where('teacherUserId', '==', uid)),
      { includeMetadataChanges: true },
      (snap) => {
        onData(
          sortLogs(snap.docs.map((d) => mapClassLogDoc(d.id, d.data(), d.metadata.hasPendingWrites)))
        );
      },
      (err) => onError(logFirestoreError('subscribeClassLogs(teacher)', err))
    );
  }

  onData([]);
  return () => {};
}

export function subscribeMonthSkips(
  role: UserRole,
  classIds: string[],
  onData: (skips: MonthSkipDoc[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const { db } = getFirebaseServices();

  if (role === 'admin') {
    return onSnapshot(
      collection(db, 'monthSkips'),
      { includeMetadataChanges: true },
      (snap) => {
        onData(snap.docs.map((d) => mapMonthSkipDoc(d.id, d.data(), d.metadata.hasPendingWrites)));
      },
      (err) => {
        const code =
          err && typeof err === 'object' && 'code' in err ? String((err as { code: string }).code) : '';
        if (code === 'permission-denied') {
          onData([]);
          return;
        }
        onError(logFirestoreError('subscribeMonthSkips(admin)', err));
      }
    );
  }

  if (role === 'teacher') {
    const uniqueIds = Array.from(new Set(classIds.filter(Boolean)));
    const chunks = chunkArray(uniqueIds, 29);
    const queryLists = chunks.length > 0 ? chunks.map((c) => [...c, 'ALL']) : [['ALL']];
    const chunkMap = new Map<number, MonthSkipDoc[]>();
    const unsubs = queryLists.map((listIds, idx) =>
      onSnapshot(
        query(collection(db, 'monthSkips'), where('classId', 'in', listIds)),
        { includeMetadataChanges: true },
        (snap) => {
          chunkMap.set(
            idx,
            snap.docs.map((d) => mapMonthSkipDoc(d.id, d.data(), d.metadata.hasPendingWrites))
          );
          const dedup = new Map<string, MonthSkipDoc>();
          Array.from(chunkMap.values())
            .flat()
            .forEach((s) => dedup.set(s.id, s));
          onData(Array.from(dedup.values()));
        },
        (err) => {
          const code =
            err && typeof err === 'object' && 'code' in err
              ? String((err as { code: string }).code)
              : '';
          if (code === 'permission-denied') {
            onData([]);
            return;
          }
          onError(logFirestoreError(`subscribeMonthSkips(teacher ${idx})`, err));
        }
      )
    );
    return () => unsubs.forEach((u) => u());
  }

  onData([]);
  return () => {};
}

export function subscribeTeacherPayroll(
  role: UserRole,
  onData: (payrolls: TeacherPayrollDoc[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  if (role !== 'admin') {
    onData([]);
    return () => {};
  }
  const { db } = getFirebaseServices();
  return onSnapshot(
    collection(db, 'teacherPayroll'),
    { includeMetadataChanges: true },
    (snap) => {
      const list = snap.docs
        .map((d) => mapTeacherPayrollDoc(d.id, d.data(), d.metadata.hasPendingWrites))
        .sort((a, b) => b.month.localeCompare(a.month) || a.id.localeCompare(b.id));
      onData(list);
    },
    (err) => {
      const code =
        err && typeof err === 'object' && 'code' in err ? String((err as { code: string }).code) : '';
      if (code === 'permission-denied') {
        onData([]);
        return;
      }
      onError(logFirestoreError('subscribeTeacherPayroll', err));
    }
  );
}

export async function createTeacherProfile(input: {
  name: string;
  phone: string;
  userId: string;
  payMode: TeacherPayMode;
  ratePerClass: number;
  monthlySalary: number;
  byUid: string;
  role: UserRole;
}): Promise<string> {
  assertWritesAllowed();
  if (input.role !== 'admin') {
    throw Object.assign(new Error('PERMISSION_DENIED'), { code: 'permission-denied' });
  }
  const { db } = getFirebaseServices();
  const teacherId = generateId();
  const name = input.name.trim();
  const phone = input.phone.trim();
  const userId = input.userId.trim();
  const ratePerClass = Math.max(0, toIntMoney(input.ratePerClass));
  const monthlySalary = Math.max(0, toIntMoney(input.monthlySalary));

  const batch = writeBatch(db);
  batch.set(doc(db, 'teachers', teacherId), {
    name,
    phone,
    userId,
    active: true,
    payMode: input.payMode,
    ratePerClass,
    monthlySalary,
    createdAt: serverTimestamp(),
    schemaVersion: SCHEMA_VERSION,
  });

  addAuditLogToBatch(batch, {
    action: 'create',
    entity: 'teacher',
    entityId: teacherId,
    summary: `Created teacher profile ${name} (${input.payMode})`,
    by: input.byUid,
  });

  commitBatchNonBlocking(batch, 'createTeacherProfile');
  await Promise.resolve();
  return teacherId;
}

export async function updateTeacherProfile(input: {
  teacherId: string;
  name: string;
  phone: string;
  userId: string;
  payMode: TeacherPayMode;
  ratePerClass: number;
  monthlySalary: number;
  byUid: string;
  role: UserRole;
}): Promise<void> {
  assertWritesAllowed();
  if (input.role !== 'admin') {
    throw Object.assign(new Error('PERMISSION_DENIED'), { code: 'permission-denied' });
  }
  const { db } = getFirebaseServices();
  const name = input.name.trim();
  const phone = input.phone.trim();
  const userId = input.userId.trim();
  const ratePerClass = Math.max(0, toIntMoney(input.ratePerClass));
  const monthlySalary = Math.max(0, toIntMoney(input.monthlySalary));

  const batch = writeBatch(db);
  batch.update(doc(db, 'teachers', input.teacherId), {
    name,
    phone,
    userId,
    payMode: input.payMode,
    ratePerClass,
    monthlySalary,
  });

  addAuditLogToBatch(batch, {
    action: 'update',
    entity: 'teacher',
    entityId: input.teacherId,
    summary: `Updated teacher profile ${name} (${input.payMode})`,
    by: input.byUid,
  });

  commitBatchNonBlocking(batch, 'updateTeacherProfile');
  await Promise.resolve();
}

export async function setTeacherActiveStatus(input: {
  teacherId: string;
  name: string;
  active: boolean;
  byUid: string;
  role: UserRole;
}): Promise<void> {
  assertWritesAllowed();
  if (input.role !== 'admin') {
    throw Object.assign(new Error('PERMISSION_DENIED'), { code: 'permission-denied' });
  }
  const { db } = getFirebaseServices();
  const batch = writeBatch(db);

  batch.update(doc(db, 'teachers', input.teacherId), {
    active: input.active,
  });

  addAuditLogToBatch(batch, {
    action: input.active ? 'reactivate' : 'deactivate',
    entity: 'teacher',
    entityId: input.teacherId,
    summary: `${input.active ? 'Reactivated' : 'Deactivated'} teacher ${input.name}`,
    by: input.byUid,
  });

  commitBatchNonBlocking(batch, 'setTeacherActiveStatus');
  await Promise.resolve();
}

export async function linkExistingTeacherAccounts(input: {
  users: UserDoc[];
  teachers: TeacherDoc[];
  byUid: string;
  role: UserRole;
}): Promise<number> {
  assertWritesAllowed();
  if (input.role !== 'admin') {
    throw Object.assign(new Error('PERMISSION_DENIED'), { code: 'permission-denied' });
  }

  const linkedUserIds = new Set(input.teachers.map((t) => t.userId).filter(Boolean));
  const unlinkedTeacherUsers = input.users.filter(
    (u) => u.role === 'teacher' && !linkedUserIds.has(u.id)
  );

  if (unlinkedTeacherUsers.length === 0) {
    return 0;
  }

  const { db } = getFirebaseServices();
  const batch = writeBatch(db);

  for (const u of unlinkedTeacherUsers) {
    const teacherId = generateId();
    batch.set(doc(db, 'teachers', teacherId), {
      name: u.name.trim() || u.email || 'Teacher',
      phone: '',
      userId: u.id,
      active: u.active,
      payMode: 'per_class' as TeacherPayMode,
      ratePerClass: 0,
      monthlySalary: 0,
      createdAt: serverTimestamp(),
      schemaVersion: SCHEMA_VERSION,
    });
  }

  addAuditLogToBatch(batch, {
    action: 'link',
    entity: 'teacher',
    entityId: 'batch',
    summary: `Linked ${unlinkedTeacherUsers.length} existing teacher account(s) to teacher profiles`,
    by: input.byUid,
  });

  commitBatchNonBlocking(batch, 'linkExistingTeacherAccounts');
  await Promise.resolve();
  return unlinkedTeacherUsers.length;
}

export async function createClassLog(input: {
  date: string; // YYYY-MM-DD
  classId: string;
  teacherId: string;
  teacherUserId: string;
  teacherName: string;
  className: string;
  subject: string;
  periods: number;
  note: string;
  byUid: string;
  role: UserRole;
  monthSkips: MonthSkipDoc[];
  lockedUntilMonth?: string;
  allowLockedMonthOverride?: boolean;
  lockedMonthOverrideReason?: string;
}): Promise<ClassLogDoc> {
  assertWritesAllowed();

  if (input.role !== 'admin' && input.role !== 'teacher') {
    throw Object.assign(new Error('PERMISSION_DENIED'), { code: 'permission-denied' });
  }

  const today = todayISO();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || input.date > today) {
    throw new Error('INVALID_LOG_DATE_FUTURE');
  }
  if (input.role === 'teacher') {
    const minTeacherDate = shiftDaysISO(today, -7);
    if (input.date < minTeacherDate) {
      throw new Error('INVALID_LOG_DATE_TOO_OLD');
    }
  }

  const periods = Math.round(Number(input.periods));
  if (!Number.isInteger(periods) || periods < 1 || periods > 5) {
    throw new Error('INVALID_LOG_PERIODS');
  }

  const month = input.date.slice(0, 7);
  if (isClassMonthSkipped(input.monthSkips, input.classId, month)) {
    throw new Error(`CLASS_MONTH_SKIPPED:${month}`);
  }

  const lockCheck = assertMonthOpen(input.date, {
    role: input.role,
    lockedUntilMonth: input.lockedUntilMonth,
    allowAdminOverride: input.allowLockedMonthOverride,
    overrideReason: input.lockedMonthOverrideReason,
  });

  if (!input.teacherId.trim()) {
    throw new Error('TEACHER_PROFILE_MISSING');
  }
  if (input.role === 'teacher' && input.teacherUserId !== input.byUid) {
    throw Object.assign(new Error('PERMISSION_DENIED'), { code: 'permission-denied' });
  }

  const { db } = getFirebaseServices();
  const logId = generateClassLogId(input.date);
  const subject = input.subject.trim();
  const note = input.note.trim();

  const batch = writeBatch(db);
  batch.set(doc(db, 'classLogs', logId), {
    date: input.date,
    classId: input.classId,
    teacherId: input.teacherId.trim(),
    teacherUserId: input.teacherUserId.trim(),
    subject,
    periods,
    note,
    voided: false,
    voidReason: '',
    createdBy: input.byUid,
    createdAt: serverTimestamp(),
    schemaVersion: SCHEMA_VERSION,
  });

  const lockSuffix = lockCheck.overriddenByAdmin
    ? ` [Locked month override: ${lockCheck.overrideReason}]`
    : '';
  addAuditLogToBatch(batch, {
    action: 'create',
    entity: 'classLog',
    entityId: logId,
    summary: `Logged ${periods} period(s) for ${input.className} by ${input.teacherName} on ${input.date}${lockSuffix}`,
    by: input.byUid,
  });

  commitBatchNonBlocking(batch, 'createClassLog');
  await Promise.resolve();

  return {
    id: logId,
    date: input.date,
    classId: input.classId,
    teacherId: input.teacherId.trim(),
    teacherUserId: input.teacherUserId.trim(),
    subject,
    periods,
    note,
    voided: false,
    voidReason: '',
    createdBy: input.byUid,
    createdAt: new Date(),
    schemaVersion: SCHEMA_VERSION,
    hasPendingWrites: true,
  };
}

export async function voidClassLog(input: {
  classLog: ClassLogDoc;
  reason: string;
  teacherName?: string;
  className?: string;
  byUid: string;
  role: UserRole;
  lockedUntilMonth?: string;
  allowLockedMonthOverride?: boolean;
  lockedMonthOverrideReason?: string;
}): Promise<void> {
  assertWritesAllowed();
  if (input.role !== 'admin') {
    throw Object.assign(new Error('PERMISSION_DENIED'), { code: 'permission-denied' });
  }
  if (input.classLog.voided) {
    throw new Error('ALREADY_VOIDED_LOG');
  }
  const reason = input.reason.trim();
  if (!reason) {
    throw new Error('VOID_LOG_REASON_REQUIRED');
  }

  const lockCheck = assertMonthOpen(input.classLog.date, {
    role: input.role,
    lockedUntilMonth: input.lockedUntilMonth,
    allowAdminOverride: input.allowLockedMonthOverride,
    overrideReason: input.lockedMonthOverrideReason,
  });

  const { db } = getFirebaseServices();
  const batch = writeBatch(db);

  // Admin voids by updating ONLY voided and voidReason
  batch.update(doc(db, 'classLogs', input.classLog.id), {
    voided: true,
    voidReason: reason,
  });

  const lockSuffix = lockCheck.overriddenByAdmin
    ? ` [Locked month override: ${lockCheck.overrideReason}]`
    : '';
  addAuditLogToBatch(batch, {
    action: 'void',
    entity: 'classLog',
    entityId: input.classLog.id,
    summary: `Voided class log ${input.classLog.id} (${input.teacherName || input.classLog.teacherId}, ${input.className || input.classLog.classId}, ${input.classLog.date}): ${reason}${lockSuffix}`,
    by: input.byUid,
  });

  commitBatchNonBlocking(batch, 'voidClassLog');
  await Promise.resolve();
}

export async function generateTeacherSalaryBatch(input: {
  month: string;
  items: Array<{
    teacher: TeacherDoc;
    perClassCount: number;
    logCount: number;
  }>;
  byUid: string;
  role: UserRole;
  lockedUntilMonth?: string;
  allowLockedMonthOverride?: boolean;
  lockedMonthOverrideReason?: string;
}): Promise<number> {
  assertWritesAllowed();
  if (input.role !== 'admin') {
    throw Object.assign(new Error('PERMISSION_DENIED'), { code: 'permission-denied' });
  }
  if (!/^\d{4}-\d{2}$/.test(input.month)) {
    throw new Error('INVALID_MONTH');
  }
  const lockCheck = assertMonthOpen(input.month, {
    role: input.role,
    lockedUntilMonth: input.lockedUntilMonth,
    allowAdminOverride: input.allowLockedMonthOverride,
    overrideReason: input.lockedMonthOverrideReason,
  });
  if (input.items.length === 0) return 0;

  const { db } = getFirebaseServices();
  const batch = writeBatch(db);
  let totalPayrollAmount = 0;

  for (const item of input.items) {
    const t = item.teacher;
    const totalAmount = computeTeacherPayAmount({
      payMode: t.payMode,
      ratePerClass: t.ratePerClass,
      monthlySalary: t.monthlySalary,
      periodsCount: item.perClassCount,
    });
    totalPayrollAmount += totalAmount;
    const payrollId = `${t.id}_${input.month}`;

    batch.set(doc(db, 'teacherPayroll', payrollId), {
      teacherId: t.id,
      month: input.month,
      payMode: t.payMode,
      perClassCount: item.perClassCount,
      logCount: item.logCount,
      ratePerClass: t.ratePerClass,
      monthlySalary: t.monthlySalary,
      totalAmount,
      voided: false,
      voidReason: '',
      createdBy: input.byUid,
      createdAt: serverTimestamp(),
      schemaVersion: SCHEMA_VERSION,
    });
  }

  const lockSuffix = lockCheck.overriddenByAdmin
    ? ` [Locked month override: ${lockCheck.overrideReason}]`
    : '';
  addAuditLogToBatch(batch, {
    action: 'create',
    entity: 'teacherPayroll',
    entityId: input.month,
    summary: `Generated salary for ${input.items.length} teacher(s) for ${input.month} (₹${totalPayrollAmount})${lockSuffix}`,
    by: input.byUid,
  });

  commitBatchNonBlocking(batch, 'generateTeacherSalaryBatch');
  await Promise.resolve();
  return input.items.length;
}

export async function voidTeacherPayroll(input: {
  payroll: TeacherPayrollDoc;
  reason: string;
  teacherName?: string;
  byUid: string;
  role: UserRole;
  lockedUntilMonth?: string;
  allowLockedMonthOverride?: boolean;
  lockedMonthOverrideReason?: string;
}): Promise<void> {
  assertWritesAllowed();
  if (input.role !== 'admin') {
    throw Object.assign(new Error('PERMISSION_DENIED'), { code: 'permission-denied' });
  }
  if (input.payroll.voided) {
    throw new Error('ALREADY_VOIDED_PAYROLL');
  }
  const reason = input.reason.trim();
  if (!reason) {
    throw new Error('VOID_PAYROLL_REASON_REQUIRED');
  }

  const lockCheck = assertMonthOpen(input.payroll.month, {
    role: input.role,
    lockedUntilMonth: input.lockedUntilMonth,
    allowAdminOverride: input.allowLockedMonthOverride,
    overrideReason: input.lockedMonthOverrideReason,
  });

  const { db } = getFirebaseServices();
  const batch = writeBatch(db);
  batch.update(doc(db, 'teacherPayroll', input.payroll.id), {
    voided: true,
    voidReason: reason,
  });

  const lockSuffix = lockCheck.overriddenByAdmin
    ? ` [Locked month override: ${lockCheck.overrideReason}]`
    : '';
  addAuditLogToBatch(batch, {
    action: 'void',
    entity: 'teacherPayroll',
    entityId: input.payroll.id,
    summary: `Voided salary ${input.payroll.id} (${input.teacherName || input.payroll.teacherId}, ${input.payroll.month}, ₹${input.payroll.totalAmount}): ${reason}${lockSuffix}`,
    by: input.byUid,
  });

  commitBatchNonBlocking(batch, 'voidTeacherPayroll');
  await Promise.resolve();
}

export async function createMonthSkip(input: {
  classId: string; // classId or 'ALL'
  className: string;
  month: string; // 'YYYY-MM' or 'ALL'
  reason: string;
  byUid: string;
  role: UserRole;
}): Promise<string> {
  assertWritesAllowed();
  if (input.role !== 'admin') {
    throw Object.assign(new Error('PERMISSION_DENIED'), { code: 'permission-denied' });
  }
  const classId = input.classId.trim() || 'ALL';
  const month = input.month.trim() || 'ALL';
  if (month !== 'ALL' && !/^\d{4}-\d{2}$/.test(month)) {
    throw new Error('INVALID_MONTH');
  }

  const { db } = getFirebaseServices();
  const skipId = generateId();
  const reason = input.reason.trim();
  const batch = writeBatch(db);

  batch.set(doc(db, 'monthSkips', skipId), {
    classId,
    month,
    active: true,
    reason,
    createdBy: input.byUid,
    createdAt: serverTimestamp(),
    schemaVersion: SCHEMA_VERSION,
  });

  addAuditLogToBatch(batch, {
    action: 'create',
    entity: 'monthSkip',
    entityId: skipId,
    summary: `Skipped ${input.className} for ${month}${reason ? `: ${reason}` : ''}`,
    by: input.byUid,
  });

  commitBatchNonBlocking(batch, 'createMonthSkip');
  await Promise.resolve();
  return skipId;
}

export async function setMonthSkipActive(input: {
  skip: MonthSkipDoc;
  active: boolean;
  className: string;
  byUid: string;
  role: UserRole;
}): Promise<void> {
  assertWritesAllowed();
  if (input.role !== 'admin') {
    throw Object.assign(new Error('PERMISSION_DENIED'), { code: 'permission-denied' });
  }

  const { db } = getFirebaseServices();
  const batch = writeBatch(db);
  batch.update(doc(db, 'monthSkips', input.skip.id), {
    active: input.active,
  });

  addAuditLogToBatch(batch, {
    action: input.active ? 'reactivate' : 'deactivate',
    entity: 'monthSkip',
    entityId: input.skip.id,
    summary: `${input.active ? 'Enabled' : 'Disabled'} month skip (${input.className}, ${input.skip.month})`,
    by: input.byUid,
  });

  commitBatchNonBlocking(batch, 'setMonthSkipActive');
  await Promise.resolve();
}
