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
  Unsubscribe,
  clearIndexedDbPersistence,
  collection,
  doc,
  documentId,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromCache,
  getDocsFromServer,
  increment,
  onSnapshot,
  query,
  serverTimestamp,
  terminate,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getFirebaseServices, isFirebaseConfigured, resetFirebaseSingletons } from '../firebase';
import { firebaseConfig } from '../firebaseConfig';
import {
  APP_VERSION,
  AppConfigDoc,
  ChargeDoc,
  ClassDoc,
  ClassDuesDiff,
  MonthlyFeeBillableStudent,
  MonthlyFeeClassSummary,
  MonthlyFeePreviewResult,
  MonthlyFeeSkippedStudent,
  PaymentDoc,
  PaymentMethod,
  RecalculatePreviewResult,
  SCHEMA_VERSION,
  StudentBalanceDiff,
  StudentDoc,
  UserDoc,
  UserRole,
} from '../types';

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

function commitBatchNonBlocking(batch: ReturnType<typeof writeBatch>): void {
  void batch.commit().catch((err) => {
    const error = logFirestoreError('batch.commit', err);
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

    const secondaryCollections = ['teachers', 'classLogs', 'teacherPayments'];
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

  commitBatchNonBlocking(batch);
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

  commitBatchNonBlocking(batch);
  await Promise.resolve();
}

// ---------------- CLASSES ----------------

function mapClassDoc(
  id: string,
  data: Record<string, unknown>,
  hasPendingWrites: boolean
): ClassDoc {
  return {
    id,
    name: String(data.name ?? ''),
    defaultMonthlyFee: toIntMoney(Number(data.defaultMonthlyFee ?? 0)),
    active: Boolean(data.active),
    studentCount: Math.round(Number(data.studentCount ?? 0)),
    totalDues: toIntMoney(Number(data.totalDues ?? 0)),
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
  byUid: string;
}): Promise<string> {
  assertWritesAllowed();
  const { db } = getFirebaseServices();
  const classId = generateId();
  const fee = toIntMoney(input.defaultMonthlyFee);
  const name = input.name.trim();

  const batch = writeBatch(db);
  batch.set(doc(db, 'classes', classId), {
    name,
    defaultMonthlyFee: fee,
    active: true,
    studentCount: 0,
    totalDues: 0,
    createdAt: serverTimestamp(),
    schemaVersion: SCHEMA_VERSION,
  });

  addAuditLogToBatch(batch, {
    action: 'create',
    entity: 'class',
    entityId: classId,
    summary: `Created class ${name} (fee ₹${fee})`,
    by: input.byUid,
  });

  commitBatchNonBlocking(batch);
  await Promise.resolve();
  return classId;
}

export async function updateClass(input: {
  classId: string;
  name: string;
  defaultMonthlyFee: number;
  byUid: string;
}): Promise<void> {
  assertWritesAllowed();
  const { db } = getFirebaseServices();
  const fee = toIntMoney(input.defaultMonthlyFee);
  const name = input.name.trim();

  const batch = writeBatch(db);
  batch.update(doc(db, 'classes', input.classId), {
    name,
    defaultMonthlyFee: fee,
  });

  addAuditLogToBatch(batch, {
    action: 'update',
    entity: 'class',
    entityId: input.classId,
    summary: `Updated class ${name} (fee ₹${fee})`,
    by: input.byUid,
  });

  commitBatchNonBlocking(batch);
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

  commitBatchNonBlocking(batch);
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

  commitBatchNonBlocking(batch);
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
}): Promise<PaymentDoc> {
  assertWritesAllowed();

  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new Error('INVALID_AMOUNT');
  }

  const paidOnMonth = input.paidOn.slice(0, 7);
  if (
    input.lockedUntilMonth &&
    /^\d{4}-\d{2}$/.test(input.lockedUntilMonth) &&
    paidOnMonth <= input.lockedUntilMonth
  ) {
    if (input.role !== 'admin' || !input.allowLockedMonthOverride) {
      throw new Error(`MONTH_LOCKED:${input.lockedUntilMonth}`);
    }
  }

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

  addAuditLogToBatch(batch, {
    action: 'create',
    entity: 'payment',
    entityId: receiptId,
    summary: `Collected ₹${amount} (${input.method}) from ${input.student.name} on ${input.paidOn}`,
    by: input.byUid,
  });

  commitBatchNonBlocking(batch);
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

  addAuditLogToBatch(batch, {
    action: 'void',
    entity: 'payment',
    entityId: input.payment.id,
    summary: `Voided payment ${input.payment.id} (₹${amount}${input.studentName ? `, ${input.studentName}` : ''}): ${reason}`,
    by: input.byUid,
  });

  commitBatchNonBlocking(batch);
  await Promise.resolve();
}

export async function voidCharge(input: {
  charge: ChargeDoc;
  reason: string;
  studentName?: string;
  byUid: string;
  role: UserRole;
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

  addAuditLogToBatch(batch, {
    action: 'void',
    entity: 'charge',
    entityId: input.charge.id,
    summary: `Voided charge ${input.charge.id} (₹${amount}${input.studentName ? `, ${input.studentName}` : ''}): ${reason}`,
    by: input.byUid,
  });

  commitBatchNonBlocking(batch);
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
  if (
    input.lockedUntilMonth &&
    /^\d{4}-\d{2}$/.test(input.lockedUntilMonth) &&
    input.month <= input.lockedUntilMonth
  ) {
    throw new Error(`GENERATE_MONTH_LOCKED:${input.lockedUntilMonth}`);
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
  byUid: string;
  role: UserRole;
  lockedUntilMonth?: string;
  onProgress?: (currentChunk: number, totalChunks: number) => void;
}): Promise<MonthlyFeeGenerationResult> {
  assertWritesAllowed();
  assertOnline();

  if (input.role !== 'admin') {
    throw Object.assign(new Error('PERMISSION_DENIED'), { code: 'permission-denied' });
  }
  if (
    input.lockedUntilMonth &&
    /^\d{4}-\d{2}$/.test(input.lockedUntilMonth) &&
    input.month <= input.lockedUntilMonth
  ) {
    throw new Error(`GENERATE_MONTH_LOCKED:${input.lockedUntilMonth}`);
  }

  const { db } = getFirebaseServices();
  const chunks = chunkArray(input.billable, 150);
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
    addAuditLogToBatch(batch, {
      action: 'create',
      entity: 'charge',
      entityId: totalChunks > 1 ? `${input.month}_group_${i + 1}` : input.month,
      summary: `Monthly fees ${input.month}: ${chunk.length} students, ₹${formattedChunkTotal}`,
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

  commitBatchNonBlocking(batch);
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

  commitBatchNonBlocking(batch);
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

  commitBatchNonBlocking(batch);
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

  commitBatchNonBlocking(batch);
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
  batch.set(doc(db, 'users', newUid), {
    name,
    email: input.email.trim(),
    role: 'teacher',
    active: true,
    classIds: input.classIds,
    createdAt: serverTimestamp(),
    schemaVersion: SCHEMA_VERSION,
  });

  addAuditLogToBatch(batch, {
    action: 'create',
    entity: 'user',
    entityId: newUid,
    summary: `Created teacher account ${name}`,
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

  commitBatchNonBlocking(batch);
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
