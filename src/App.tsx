import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Home,
  IndianRupee,
  LogOut,
  RefreshCw,
  Settings as SettingsIcon,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { ConfirmDialog } from './components/ConfirmDialog';
import { DataToolsSubView } from './components/datatools/DataToolsSection';
import { MoveClassModal } from './components/MoveClassModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { PWAUpdateBanner } from './components/PWAUpdateBanner';
import { ReceiptModal } from './components/ReceiptModal';
import { SyncStatusBar } from './components/SyncStatusBar';
import { VoidChargeModal } from './components/VoidChargeModal';
import { VoidPaymentModal } from './components/VoidPaymentModal';
import { CustomWhatsAppSharePayload, WhatsAppShareModal } from './components/WhatsAppShareModal';
import {
  clearOfflineData,
  extractFirestoreIndexInfo,
  getLastSyncedAt,
  isFirebaseConfigured,
  logoutUser,
  performInitialSync,
  refreshAppConfigFromServer,
  requestPersistentStorage,
  subscribeAppConfig,
  subscribeAuthState,
  subscribeCharges,
  subscribeClassLogs,
  subscribeClasses,
  subscribeMonthSkips,
  subscribePayments,
  subscribeStudents,
  subscribeTeacherPayroll,
  subscribeTeachers,
  subscribeUserProfile,
  subscribeUsers,
  subscribeWriteErrors,
} from './data/ops';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { getFriendlyErrorMessage, translations } from './i18n/translations';
import { CollectScreen } from './screens/CollectScreen';
import { HomeScreen } from './screens/HomeScreen';
import { InitialSyncScreen } from './screens/InitialSyncScreen';
import { LoginScreen } from './screens/LoginScreen';
import { PlaceholderScreen } from './screens/PlaceholderScreen';
import { ReportsScreen, ReportsSubView } from './screens/ReportsScreen';
import { SettingsScreen, SettingsSection } from './screens/SettingsScreen';
import { StudentDetailScreen } from './screens/StudentDetailScreen';
import { StudentFormScreen } from './screens/StudentFormScreen';
import { StudentsScreen } from './screens/StudentsScreen';
import {
  APP_VERSION,
  AppConfigDoc,
  ChargeDoc,
  ClassDoc,
  ClassLogDoc,
  Language,
  MonthSkipDoc,
  PaymentDoc,
  StudentDoc,
  TabKey,
  TeacherDoc,
  TeacherPayrollDoc,
  UserDoc,
} from './types';
import {
  formatHashRoute,
  HashRouteState,
  parseHashRoute,
  StudentSubView,
} from './utils/hashRouter';

type InitialSyncState =
  | { phase: 'done' }
  | { phase: 'syncing'; completed: number; total: number }
  | { phase: 'ready'; completed: number; total: number }
  | { phase: 'needs_internet'; error?: string }
  | { phase: 'error'; error: string };

function getInitialLanguage(): Language {
  try {
    const saved = localStorage.getItem('fm_lang');
    if (saved === 'en' || saved === 'bn') return saved;
  } catch {
    // ignore storage errors
  }
  return 'bn';
}

export default function App() {
  const [lang, setLang] = useState<Language>(getInitialLanguage);
  const t = translations[lang];
  const isOnline = useOnlineStatus();

  const handleChangeLang = (next: Language) => {
    setLang(next);
    try {
      localStorage.setItem('fm_lang', next);
    } catch {
      // ignore
    }
  };

  const configured = isFirebaseConfigured();

  const [authReady, setAuthReady] = useState(false);
  const [authUid, setAuthUid] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<UserDoc | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncState, setSyncState] = useState<InitialSyncState>({ phase: 'done' });

  const [appConfig, setAppConfig] = useState<AppConfigDoc | null>(null);
  const [classes, setClasses] = useState<ClassDoc[]>([]);
  const [students, setStudents] = useState<StudentDoc[]>([]);
  const [charges, setCharges] = useState<ChargeDoc[]>([]);
  const [payments, setPayments] = useState<PaymentDoc[]>([]);
  const [teachers, setTeachers] = useState<TeacherDoc[]>([]);
  const [classLogs, setClassLogs] = useState<ClassLogDoc[]>([]);
  const [monthSkips, setMonthSkips] = useState<MonthSkipDoc[]>([]);
  const [teacherPayrolls, setTeacherPayrolls] = useState<TeacherPayrollDoc[]>([]);
  const [users, setUsers] = useState<UserDoc[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);
  const [dataErrorIndexUrl, setDataErrorIndexUrl] = useState<string | null>(null);
  const [refreshingVersion, setRefreshingVersion] = useState(false);

  const [initialRoute] = useState<HashRouteState>(() =>
    parseHashRoute(typeof window !== 'undefined' ? window.location.hash : '')
  );
  const [activeTab, setActiveTab] = useState<TabKey>(initialRoute.activeTab);
  const [selectedClassId, setSelectedClassId] = useState<string>(initialRoute.selectedClassId);
  const [studentView, setStudentView] = useState<StudentSubView>(initialRoute.studentView);
  const [detailExpanded, setDetailExpanded] = useState(false);
  const [moveModalStudent, setMoveModalStudent] = useState<StudentDoc | null>(null);
  const [confirmSidebarLogout, setConfirmSidebarLogout] = useState(false);
  const [collectPreselectStudentId, setCollectPreselectStudentId] = useState<string | null>(null);
  const [activeReceipt, setActiveReceipt] = useState<PaymentDoc | null>(null);
  const [receiptJustSaved, setReceiptJustSaved] = useState(false);
  const [whatsAppTarget, setWhatsAppTarget] = useState<PaymentDoc | null>(null);
  const [customWhatsAppShare, setCustomWhatsAppShare] =
    useState<CustomWhatsAppSharePayload | null>(null);
  const [voidTarget, setVoidTarget] = useState<PaymentDoc | null>(null);
  const [voidChargeTarget, setVoidChargeTarget] = useState<ChargeDoc | null>(null);
  const [requestedDataTool, setRequestedDataTool] = useState<DataToolsSubView | null>(null);
  const [requestedReportsView, setRequestedReportsView] = useState<ReportsSubView | null>(null);
  const [requestedSettingsSection, setRequestedSettingsSection] = useState<SettingsSection | null>(
    null
  );

  const navigateTo = useCallback(
    (next: HashRouteState, options?: { replace?: boolean }) => {
      setActiveTab(next.activeTab);
      setSelectedClassId(next.selectedClassId);
      setStudentView(next.studentView);
      if (next.studentView.mode !== 'detail') {
        setDetailExpanded(false);
      }
      if (typeof window === 'undefined') return;
      const targetHash = formatHashRoute(next);
      if (window.location.hash !== targetHash) {
        if (options?.replace) {
          window.history.replaceState(null, '', targetHash);
        } else {
          window.location.hash = targetHash;
        }
      }
    },
    []
  );

  // Sync URL hash on initial mount and browser back/forward
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!window.location.hash || window.location.hash === '#' || window.location.hash === '#/') {
      window.history.replaceState(null, '', formatHashRoute(initialRoute));
    }
    const handleHashChange = () => {
      const parsed = parseHashRoute(window.location.hash);
      setActiveTab(parsed.activeTab);
      setSelectedClassId((prev) =>
        parsed.activeTab === 'students' ? parsed.selectedClassId : prev
      );
      setStudentView(parsed.studentView);
      if (parsed.studentView.mode !== 'detail') {
        setDetailExpanded(false);
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [initialRoute]);

  // 1. Auth state listener
  useEffect(() => {
    if (!configured) {
      setAuthReady(true);
      return;
    }
    const unsub = subscribeAuthState((firebaseUser) => {
      setAuthUid(firebaseUser ? firebaseUser.uid : null);
      if (!firebaseUser) {
        setUserProfile(null);
        setProfileLoading(false);
        setClasses([]);
        setStudents([]);
        setCharges([]);
        setPayments([]);
        setTeachers([]);
        setClassLogs([]);
        setMonthSkips([]);
        setTeacherPayrolls([]);
        setUsers([]);
        setActiveReceipt(null);
        setReceiptJustSaved(false);
        setWhatsAppTarget(null);
        setCustomWhatsAppShare(null);
        setVoidTarget(null);
        setVoidChargeTarget(null);
        setRequestedDataTool(null);
        setRequestedReportsView(null);
        setRequestedSettingsSection(null);
        setCollectPreselectStudentId(null);
        setDataError(null);
        setDataErrorIndexUrl(null);
        setAppConfig(null);
        setLastSyncedAt(null);
        setSyncState({ phase: 'done' });
      } else {
        setProfileLoading(true);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [configured]);

  const handleDataError = useCallback(
    (err: unknown) => {
      const idx = extractFirestoreIndexInfo(err);
      setDataError(getFriendlyErrorMessage(err, lang));
      setDataErrorIndexUrl(idx.isIndexError ? idx.url : null);
    },
    [lang]
  );

  // 2. Global async write error listener (surfaces rejected background syncs)
  useEffect(() => {
    return subscribeWriteErrors((err) => {
      handleDataError(err);
    });
  }, [handleDataError]);

  // 3. User profile listener (verify active status)
  useEffect(() => {
    if (!configured || !authUid) return;
    setProfileLoading(true);
    const unsub = subscribeUserProfile(
      authUid,
      (profile) => {
        if (!profile || !profile.active) {
          setUserProfile(null);
          setProfileLoading(false);
          setAuthNotice(translations[lang].accountNotActive);
          void logoutUser();
          return;
        }
        setUserProfile(profile);
        setProfileLoading(false);
        void requestPersistentStorage();
      },
      (err) => {
        setAuthNotice(getFriendlyErrorMessage(err, lang));
        setProfileLoading(false);
      }
    );
    return unsub;
  }, [configured, authUid, lang]);

  // 4. First-login initial sync check
  const runInitialSync = useCallback(
    async (profile: UserDoc) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncState({ phase: 'needs_internet' });
        return;
      }
      setSyncState({ phase: 'syncing', completed: 0, total: 1 });
      try {
        let lastTotal = 1;
        let lastCompleted = 0;
        const syncedAt = await performInitialSync(profile, (completed, total) => {
          lastCompleted = completed;
          lastTotal = total;
          setSyncState({ phase: 'syncing', completed, total });
        });
        setLastSyncedAt(syncedAt);
        setSyncState({ phase: 'ready', completed: lastCompleted, total: lastTotal });
      } catch (err) {
        const msg = getFriendlyErrorMessage(err, lang);
        if (err instanceof Error && err.message === 'NEEDS_INTERNET') {
          setSyncState({ phase: 'needs_internet', error: msg });
        } else {
          setSyncState({ phase: 'error', error: msg });
        }
      }
    },
    [lang]
  );

  useEffect(() => {
    if (!configured || !userProfile) return;
    const saved = getLastSyncedAt(userProfile.id);
    if (saved) {
      setLastSyncedAt(saved);
      setSyncState({ phase: 'done' });
    } else {
      void runInitialSync(userProfile);
    }
  }, [configured, userProfile?.id, runInitialSync]);

  // Auto-advance from "Ready for offline use" screen after brief confirmation
  useEffect(() => {
    if (syncState.phase !== 'ready') return;
    const timer = window.setTimeout(() => {
      setSyncState({ phase: 'done' });
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [syncState.phase]);

  // 5. AppConfig + version check listener
  useEffect(() => {
    if (!configured || !userProfile || syncState.phase !== 'done') return;
    const unsub = subscribeAppConfig(
      (cfg) => setAppConfig(cfg),
      (err) => setDataError(getFriendlyErrorMessage(err, lang))
    );
    return unsub;
  }, [configured, userProfile, syncState.phase, lang]);

  // 6. Classes, Students, Users & Ledger Watchers listeners
  const classIdsKey = useMemo(
    () => (userProfile?.classIds || []).join(','),
    [userProfile?.classIds]
  );

  useEffect(() => {
    if (!configured || !userProfile || syncState.phase !== 'done') {
      setDataLoading(false);
      return;
    }

    const classIds = userProfile.classIds || [];

    const unsubCharges = subscribeCharges(
      userProfile.role,
      classIds,
      userProfile.studentId,
      (list) => setCharges(list),
      (err) => setDataError(getFriendlyErrorMessage(err, lang))
    );

    const unsubPayments = subscribePayments(
      userProfile.role,
      classIds,
      userProfile.studentId,
      (list) => setPayments(list),
      (err) => setDataError(getFriendlyErrorMessage(err, lang))
    );

    if (userProfile.role === 'student') {
      setDataLoading(false);
      return () => {
        unsubCharges();
        unsubPayments();
      };
    }

    setDataLoading(true);
    setDataError(null);
    setDataErrorIndexUrl(null);

    let classesDone = false;
    let studentsDone = false;
    const markDone = () => {
      if (classesDone && studentsDone) {
        setDataLoading(false);
      }
    };

    const unsubClasses = subscribeClasses(
      userProfile.role,
      classIds,
      (list) => {
        setClasses(list);
        classesDone = true;
        markDone();
      },
      (err) => {
        handleDataError(err);
        classesDone = true;
        markDone();
      }
    );

    const unsubStudents = subscribeStudents(
      userProfile.role,
      classIds,
      (list) => {
        setStudents(list);
        studentsDone = true;
        markDone();
      },
      (err) => {
        handleDataError(err);
        studentsDone = true;
        markDone();
      }
    );

    const unsubTeachers = subscribeTeachers(
      userProfile.role,
      userProfile.id,
      (list) => setTeachers(list),
      handleDataError
    );

    const unsubClassLogs = subscribeClassLogs(
      userProfile.role,
      userProfile.id,
      (list) => setClassLogs(list),
      handleDataError
    );

    const unsubMonthSkips = subscribeMonthSkips(
      userProfile.role,
      classIds,
      (list) => setMonthSkips(list),
      handleDataError
    );

    let unsubTeacherPayroll = () => {};
    let unsubUsers = () => {};
    if (userProfile.role === 'admin') {
      unsubTeacherPayroll = subscribeTeacherPayroll(
        userProfile.role,
        (list) => setTeacherPayrolls(list),
        handleDataError
      );
      unsubUsers = subscribeUsers(
        (list) => setUsers(list),
        handleDataError
      );
    } else {
      setTeacherPayrolls([]);
    }

    return () => {
      unsubCharges();
      unsubPayments();
      unsubClasses();
      unsubStudents();
      unsubTeachers();
      unsubClassLogs();
      unsubMonthSkips();
      unsubTeacherPayroll();
      unsubUsers();
    };
  }, [
    configured,
    userProfile?.id,
    userProfile?.role,
    userProfile?.studentId,
    classIdsKey,
    syncState.phase,
    lang,
    handleDataError,
  ]);

  const pendingCount = useMemo(() => {
    const ids = new Set<string>();
    charges.forEach((c) => {
      if (c.hasPendingWrites) ids.add(`chg:${c.id}`);
    });
    payments.forEach((p) => {
      if (p.hasPendingWrites) ids.add(`pay:${p.id}`);
    });
    classes.forEach((c) => {
      if (c.hasPendingWrites) ids.add(`cls:${c.id}`);
    });
    students.forEach((s) => {
      if (s.hasPendingWrites) ids.add(`stu:${s.id}`);
    });
    teachers.forEach((tr) => {
      if (tr.hasPendingWrites) ids.add(`tch:${tr.id}`);
    });
    classLogs.forEach((l) => {
      if (l.hasPendingWrites) ids.add(`clg:${l.id}`);
    });
    teacherPayrolls.forEach((tp) => {
      if (tp.hasPendingWrites) ids.add(`payr:${tp.id}`);
    });
    users.forEach((u) => {
      if (u.hasPendingWrites) ids.add(`usr:${u.id}`);
    });
    if (appConfig?.hasPendingWrites) {
      ids.add('cfg:appConfig');
    }
    return ids.size;
  }, [
    charges,
    payments,
    classes,
    students,
    teachers,
    classLogs,
    teacherPayrolls,
    users,
    appConfig?.hasPendingWrites,
  ]);

  // Firebase not configured state
  if (!configured) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-white p-4 md:p-6 shadow-sm border border-slate-100 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#00A87E]">
            <Wrench className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-[22px] md:text-xl font-bold text-slate-900">{t.configTitle}</h1>
          <p className="mt-2 text-[17px] md:text-base leading-relaxed text-slate-600">
            {t.configDesc}
          </p>
          <div className="mt-5 flex flex-col gap-2.5 md:flex-row md:justify-center md:gap-2">
            <button
              type="button"
              onClick={() => handleChangeLang('bn')}
              className={`min-h-[52px] md:min-h-[44px] w-full md:w-auto rounded-xl px-4 py-2 text-[17px] md:text-base font-semibold ${
                lang === 'bn' ? 'bg-[#00C896] text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              বাংলা
            </button>
            <button
              type="button"
              onClick={() => handleChangeLang('en')}
              className={`min-h-[52px] md:min-h-[44px] w-full md:w-auto rounded-xl px-4 py-2 text-[17px] md:text-base font-semibold ${
                lang === 'en' ? 'bg-[#00C896] text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              English
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Initial auth loading
  if (!authReady || (authUid && profileLoading)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="w-full max-w-sm space-y-3 animate-pulse">
          <div className="h-12 rounded-2xl bg-emerald-200/60" />
          <div className="h-44 rounded-2xl bg-white border border-slate-100" />
        </div>
      </div>
    );
  }

  // Not logged in
  if (!authUid || !userProfile) {
    return (
      <LoginScreen
        lang={lang}
        onChangeLang={handleChangeLang}
        externalError={authNotice}
        onClearExternalError={() => setAuthNotice(null)}
      />
    );
  }

  // First-login sync screen
  if (syncState.phase !== 'done') {
    return (
      <InitialSyncScreen
        lang={lang}
        status={syncState.phase}
        completed={
          syncState.phase === 'syncing' || syncState.phase === 'ready'
            ? syncState.completed
            : 0
        }
        total={
          syncState.phase === 'syncing' || syncState.phase === 'ready'
            ? syncState.total
            : 1
        }
        errorMessage={
          syncState.phase === 'error' || syncState.phase === 'needs_internet'
            ? syncState.error
            : null
        }
        onRetry={() => void runInitialSync(userProfile)}
        onContinue={() => setSyncState({ phase: 'done' })}
        onLogout={() => void logoutUser()}
      />
    );
  }

  // Blocking version check
  if (appConfig && APP_VERSION < appConfig.minVersion) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-white p-4 md:p-6 shadow-sm border border-red-100 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
            <AlertTriangle className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-[22px] md:text-2xl font-bold text-slate-900">
            {t.updateRequiredTitle}
          </h1>
          <p className="mt-2 text-[17px] md:text-base leading-relaxed text-slate-600">
            {t.updateRequiredDesc}
          </p>
          <div className="mt-6 space-y-2.5">
            <button
              type="button"
              disabled={!isOnline || refreshingVersion}
              onClick={async () => {
                setRefreshingVersion(true);
                try {
                  const cfg = await refreshAppConfigFromServer();
                  setAppConfig(cfg);
                } catch {
                  // stay on screen if error
                } finally {
                  setRefreshingVersion(false);
                }
              }}
              className="inline-flex min-h-[52px] md:min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#00C896] px-4 py-3 text-[17px] md:text-base font-bold text-white hover:bg-[#00b386] disabled:opacity-50"
            >
              <RefreshCw className={`h-5 w-5 ${refreshingVersion ? 'animate-spin' : ''}`} />
              <span>{!isOnline ? t.needsInternetLabel : t.checkVersionButton}</span>
            </button>
            <button
              type="button"
              onClick={() => void logoutUser()}
              className="inline-flex min-h-[52px] md:min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-[17px] md:text-base font-semibold text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="h-5 w-5" />
              <span>{t.logout}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Student role view
  if (userProfile.role === 'student') {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <header className="bg-[#00C896] text-white">
          <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3.5">
            <span className="text-[22px] md:text-xl font-bold truncate">
              {appConfig?.instituteName || t.appName}
            </span>
            <button
              type="button"
              onClick={() => handleChangeLang(lang === 'bn' ? 'en' : 'bn')}
              className="min-h-[52px] md:min-h-[44px] rounded-xl bg-white/20 px-4 py-2 text-[17px] md:text-base font-semibold text-white"
            >
              {lang === 'bn' ? 'EN' : 'বাংলা'}
            </button>
          </div>
        </header>
        <SyncStatusBar lang={lang} pendingCount={pendingCount} />
        <PWAUpdateBanner lang={lang} />
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-8">
          <PlaceholderScreen title={t.studentViewSoonTitle} description={t.studentViewSoonDesc} />
          <button
            type="button"
            onClick={() => void logoutUser()}
            className="mt-4 flex w-full min-h-[52px] md:min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-red-200 bg-white px-4 py-3 text-[17px] md:text-base font-bold text-red-600 shadow-sm"
          >
            <LogOut className="h-5 w-5" />
            <span>{t.logout}</span>
          </button>
        </main>
      </div>
    );
  }

  const headerTitle = appConfig?.instituteName?.trim() || t.appName;

  const selectedStudent =
    studentView.mode === 'detail' || studentView.mode === 'edit'
      ? students.find((s) => s.id === studentView.studentId) || null
      : null;

  const handleOpenClassFromHome = (classId: string) => {
    navigateTo({
      activeTab: 'students',
      selectedClassId: classId,
      studentView: { mode: 'list' },
    });
  };

  const handleSwitchTab = (tab: TabKey) => {
    if (tab !== 'collect') {
      setCollectPreselectStudentId(null);
    }
    navigateTo({
      activeTab: tab,
      selectedClassId: tab === 'students' ? selectedClassId : 'all',
      studentView: { mode: 'list' },
    });
  };

  const handleOpenStudentById = (studentId: string) => {
    const target = students.find((s) => s.id === studentId);
    navigateTo({
      activeTab: 'students',
      selectedClassId: target?.classId || 'all',
      studentView: { mode: 'detail', studentId },
    });
  };

  const handleOpenReceiptModal = (payment: PaymentDoc) => {
    setReceiptJustSaved(false);
    setActiveReceipt(payment);
  };

  const liveReceipt = activeReceipt
    ? payments.find((p) => p.id === activeReceipt.id) || activeReceipt
    : null;
  const receiptStudent = liveReceipt
    ? students.find((s) => s.id === liveReceipt.studentId) || null
    : null;
  const receiptClass = liveReceipt
    ? classes.find((c) => c.id === (receiptStudent?.classId || liveReceipt.classId)) || null
    : null;
  const receiptReceivedBy = liveReceipt
    ? users.find((u) => u.id === liveReceipt.createdBy)?.name ||
      (liveReceipt.createdBy === userProfile.id ? userProfile.name : liveReceipt.createdBy)
    : '';

  const liveWhatsAppPayment = whatsAppTarget
    ? payments.find((p) => p.id === whatsAppTarget.id) || whatsAppTarget
    : null;
  const whatsAppStudent = liveWhatsAppPayment
    ? students.find((s) => s.id === liveWhatsAppPayment.studentId) || null
    : null;
  const whatsAppClass = liveWhatsAppPayment
    ? classes.find((c) => c.id === (whatsAppStudent?.classId || liveWhatsAppPayment.classId)) ||
      null
    : null;
  const whatsAppReceivedBy = liveWhatsAppPayment
    ? users.find((u) => u.id === liveWhatsAppPayment.createdBy)?.name ||
      (liveWhatsAppPayment.createdBy === userProfile.id
        ? userProfile.name
        : liveWhatsAppPayment.createdBy)
    : '';

  const handleSyncNow = async () => {
    const syncedAt = await performInitialSync(userProfile);
    setLastSyncedAt(syncedAt);
  };

  const handleClearData = async () => {
    await clearOfflineData(userProfile.id);
    window.location.reload();
  };

  const navItems: { key: TabKey; label: string; Icon: React.ComponentType<{ className?: string }> }[] = [
    { key: 'home', label: t.navHome, Icon: Home },
    { key: 'students', label: t.navStudents, Icon: Users },
    { key: 'collect', label: t.navCollect, Icon: IndianRupee },
    { key: 'reports', label: t.navReports, Icon: BarChart3 },
    { key: 'settings', label: t.navSettings, Icon: SettingsIcon },
  ];

  const currentPageTitle =
    navItems.find((item) => item.key === activeTab)?.label || headerTitle;

  const roleLabel =
    userProfile.role === 'admin' ? t.roleAdmin : t.roleTeacher;

  const showMobileList =
    studentView.mode === 'list' ||
    (studentView.mode === 'detail' && !selectedStudent);

  const sidebarLogoutWarning =
    pendingCount > 0
      ? t.unsyncedWarningPrefix.replace('{count}', String(pendingCount))
      : '';

  return (
    <>
      <div className="app-shell-nonprint min-h-screen bg-slate-50 pb-24 lg:pb-0 overflow-x-hidden">
      {/* Desktop Fixed Left Sidebar (240px) */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-[240px] lg:flex-col lg:border-r lg:border-slate-200 lg:bg-white">
        <div className="flex h-14 items-center gap-2.5 border-b border-slate-100 px-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#00C896] text-lg font-extrabold text-white">
            ₹
          </div>
          <div className="min-w-0">
            <p className="truncate text-base font-bold text-slate-900">{headerTitle}</p>
            {appConfig?.instituteName?.trim() ? (
              <p className="truncate text-xs text-slate-500">{t.appName}</p>
            ) : null}
          </div>
        </div>

        <nav aria-label="Sidebar Navigation" className="flex-1 space-y-1 overflow-y-auto p-3">
          {navItems.map((item) => {
            const active = activeTab === item.key;
            const ItemIcon = item.Icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleSwitchTab(item.key)}
                className={`flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-base transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] ${
                  active
                    ? 'bg-emerald-50 font-bold text-[#008c69]'
                    : 'font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <ItemIcon className="h-5 w-5 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-100 p-3 space-y-2.5">
          <div className="px-2">
            <p className="truncate text-base font-bold text-slate-900">{userProfile.name}</p>
            <p className="text-sm text-slate-500">{roleLabel}</p>
          </div>
          <PWAInstallButton lang={lang} variant="card" />
          <button
            type="button"
            onClick={() => setConfirmSidebarLogout(true)}
            className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-3 py-2 text-base font-semibold text-red-600 hover:bg-red-50 active:scale-[0.98] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>{t.logout}</span>
          </button>
        </div>
      </aside>

      {/* Mobile & Tablet Top Header */}
      <header className="sticky top-0 z-30 bg-[#00C896] text-white shadow-sm lg:hidden">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-3 px-4 md:max-w-[1200px] md:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-lg font-extrabold text-[#00A87E]">
              ₹
            </div>
            <h1 className="truncate text-[22px] md:text-lg font-bold tracking-tight">
              {headerTitle}
            </h1>
          </div>
          <PWAInstallButton lang={lang} variant="header" />
        </div>
      </header>

      {/* Main Content Area */}
      <div className="lg:pl-[240px] flex min-h-screen flex-col">
        <header className="hidden lg:flex h-14 items-center justify-between border-b border-slate-200 bg-white px-8 sticky top-0 z-20">
          <h1 className="text-lg font-bold text-slate-900">{currentPageTitle}</h1>
        </header>

        <SyncStatusBar lang={lang} pendingCount={pendingCount} />
        <PWAUpdateBanner lang={lang} />

        <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-4 md:max-w-[1200px] md:px-6 lg:px-8 lg:py-6">
          {dataError && (
            <div
              role="alert"
              className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[17px] md:text-base font-medium text-red-700"
            >
              <div className="min-w-0 space-y-1">
                <p>{dataError}</p>
                {dataErrorIndexUrl && (
                  <a
                    href={dataErrorIndexUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block text-[15px] md:text-sm font-semibold underline break-all"
                  >
                    {t.indexHelpConsoleLink}
                  </a>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setDataError(null);
                  setDataErrorIndexUrl(null);
                }}
                aria-label={t.closeButton}
                className="flex h-12 w-12 md:h-9 md:w-9 shrink-0 items-center justify-center rounded-lg text-red-600 hover:bg-red-100"
              >
                <X className="h-5 w-5 md:h-4 md:w-4" />
              </button>
            </div>
          )}

          {activeTab === 'home' && (
            <HomeScreen
              lang={lang}
              role={userProfile.role}
              appConfig={appConfig}
              classes={classes}
              students={students}
              payments={payments}
              loading={dataLoading}
              onSelectClass={handleOpenClassFromHome}
              onOpenSettings={() => handleSwitchTab('settings')}
              onOpenBackup={() => {
                setRequestedDataTool('backup');
                handleSwitchTab('settings');
              }}
              onOpenLogClass={() => {
                setRequestedReportsView('class_log');
                handleSwitchTab('reports');
              }}
              onOpenMonthLock={() => {
                setRequestedSettingsSection('monthLock');
                handleSwitchTab('settings');
              }}
            />
          )}

          {activeTab === 'students' && (
            <>
              <div
                className={
                  !showMobileList
                    ? detailExpanded && studentView.mode === 'detail'
                      ? 'hidden'
                      : 'hidden lg:block'
                    : 'block'
                }
              >
                <StudentsScreen
                  lang={lang}
                  role={userProfile.role}
                  instituteName={appConfig?.instituteName?.trim() || ''}
                  classes={classes}
                  students={students}
                  charges={charges}
                  payments={payments}
                  monthSkips={monthSkips}
                  loading={dataLoading}
                  selectedClassId={selectedClassId}
                  selectedStudentId={selectedStudent?.id || null}
                  onSelectClassId={(cid) =>
                    navigateTo(
                      {
                        activeTab: 'students',
                        selectedClassId: cid,
                        studentView: { mode: 'list' },
                      },
                      { replace: true }
                    )
                  }
                  onOpenStudent={(studentId) => {
                    navigateTo({
                      activeTab: 'students',
                      selectedClassId,
                      studentView: { mode: 'detail', studentId },
                    });
                  }}
                  onAddStudent={() =>
                    navigateTo({
                      activeTab: 'students',
                      selectedClassId,
                      studentView: { mode: 'add' },
                    })
                  }
                />
              </div>

              {studentView.mode === 'detail' && selectedStudent && (
                <div
                  className={
                    detailExpanded
                      ? 'block'
                      : 'lg:fixed lg:top-14 lg:bottom-0 lg:right-0 lg:z-30 lg:w-[480px] lg:overflow-y-auto lg:border-l lg:border-slate-200 lg:bg-slate-50 lg:p-5 lg:shadow-xl'
                  }
                >
                  <StudentDetailScreen
                    lang={lang}
                    role={userProfile.role}
                    uid={userProfile.id}
                    student={selectedStudent}
                    classDoc={classes.find((c) => c.id === selectedStudent.classId)}
                    charges={charges}
                    payments={payments}
                    appConfig={appConfig}
                    loadingLedger={dataLoading}
                    isSidePanel={!detailExpanded}
                    isExpanded={detailExpanded}
                    onToggleExpand={() => setDetailExpanded((prev) => !prev)}
                    onBack={() =>
                      navigateTo({
                        activeTab: 'students',
                        selectedClassId,
                        studentView: { mode: 'list' },
                      })
                    }
                    onEdit={() =>
                      navigateTo({
                        activeTab: 'students',
                        selectedClassId,
                        studentView: {
                          mode: 'edit',
                          studentId: selectedStudent.id,
                          fromDetail: true,
                        },
                      })
                    }
                    onMoveClass={() => setMoveModalStudent(selectedStudent)}
                    onCollectPayment={() => {
                      setCollectPreselectStudentId(selectedStudent.id);
                      navigateTo({
                        activeTab: 'collect',
                        selectedClassId: 'all',
                        studentView: { mode: 'list' },
                      });
                    }}
                    onOpenReceipt={(p) => {
                      setReceiptJustSaved(false);
                      setActiveReceipt(p);
                    }}
                    onShareWhatsApp={(p) => {
                      setCustomWhatsAppShare(null);
                      setWhatsAppTarget(p);
                    }}
                    onVoidPayment={(p) => setVoidTarget(p)}
                    onVoidCharge={(ch) => setVoidChargeTarget(ch)}
                    onDeactivated={() =>
                      navigateTo(
                        {
                          activeTab: 'students',
                          selectedClassId,
                          studentView: { mode: 'list' },
                        },
                        { replace: true }
                      )
                    }
                  />
                </div>
              )}

              {studentView.mode === 'add' && userProfile.role === 'admin' && (
                <StudentFormScreen
                  lang={lang}
                  uid={userProfile.id}
                  classes={classes}
                  existingStudents={students}
                  defaultClassId={selectedClassId}
                  onCancel={() =>
                    navigateTo(
                      {
                        activeTab: 'students',
                        selectedClassId,
                        studentView: { mode: 'list' },
                      },
                      { replace: true }
                    )
                  }
                  onSaved={(newId) =>
                    navigateTo(
                      {
                        activeTab: 'students',
                        selectedClassId,
                        studentView: { mode: 'detail', studentId: newId },
                      },
                      { replace: true }
                    )
                  }
                />
              )}

              {studentView.mode === 'edit' &&
                userProfile.role === 'admin' &&
                selectedStudent && (
                  <StudentFormScreen
                    lang={lang}
                    uid={userProfile.id}
                    classes={classes}
                    existingStudents={students}
                    editingStudent={selectedStudent}
                    onCancel={() =>
                      navigateTo(
                        {
                          activeTab: 'students',
                          selectedClassId,
                          studentView: { mode: 'detail', studentId: selectedStudent.id },
                        },
                        { replace: true }
                      )
                    }
                    onSaved={(id) =>
                      navigateTo(
                        {
                          activeTab: 'students',
                          selectedClassId,
                          studentView: { mode: 'detail', studentId: id },
                        },
                        { replace: true }
                      )
                    }
                  />
                )}
            </>
          )}

          {activeTab === 'collect' && (
            <CollectScreen
              lang={lang}
              role={userProfile.role}
              uid={userProfile.id}
              classes={classes}
              students={students}
              payments={payments}
              appConfig={appConfig}
              loading={dataLoading}
              preselectedStudentId={collectPreselectStudentId}
              onClearPreselected={() => setCollectPreselectStudentId(null)}
              onPaymentCreated={(created) => {
                setCollectPreselectStudentId(null);
                setReceiptJustSaved(true);
                setActiveReceipt(created);
              }}
              onOpenReceipt={(p) => {
                setReceiptJustSaved(false);
                setActiveReceipt(p);
              }}
              onShareWhatsApp={(p) => {
                setCustomWhatsAppShare(null);
                setWhatsAppTarget(p);
              }}
            />
          )}

          {activeTab === 'reports' && (
            <ReportsScreen
              lang={lang}
              role={userProfile.role}
              uid={userProfile.id}
              userName={userProfile.name}
              userClassIds={userProfile.classIds || []}
              classes={classes}
              students={students}
              charges={charges}
              payments={payments}
              teachers={teachers}
              classLogs={classLogs}
              monthSkips={monthSkips}
              teacherPayrolls={teacherPayrolls}
              users={users}
              appConfig={appConfig}
              loading={dataLoading}
              requestedSubView={requestedReportsView}
              onClearRequestedSubView={() => setRequestedReportsView(null)}
              onShareWhatsApp={(payload) => {
                setWhatsAppTarget(null);
                setCustomWhatsAppShare(payload);
              }}
              onOpenStudent={handleOpenStudentById}
              onOpenReceipt={handleOpenReceiptModal}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsScreen
              lang={lang}
              onChangeLang={handleChangeLang}
              currentUser={userProfile}
              appConfig={appConfig}
              classes={classes}
              students={students}
              charges={charges}
              payments={payments}
              teachers={teachers}
              classLogs={classLogs}
              users={users}
              pendingCount={pendingCount}
              lastSyncedAt={lastSyncedAt}
              requestedDataTool={requestedDataTool}
              onClearRequestedDataTool={() => setRequestedDataTool(null)}
              requestedSettingsSection={requestedSettingsSection}
              onClearRequestedSettingsSection={() => setRequestedSettingsSection(null)}
              onOpenStudent={handleOpenStudentById}
              onOpenReceipt={handleOpenReceiptModal}
              onSyncNow={handleSyncNow}
              onClearData={handleClearData}
              onLogout={logoutUser}
            />
          )}
        </main>
      </div>

      {/* Mobile & Tablet Bottom Navigation */}
      <nav
        aria-label="Bottom Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white pb-safe lg:hidden"
      >
        <div className="mx-auto grid max-w-3xl grid-cols-5 md:max-w-[1200px]">
          {navItems.map((item) => {
            const active = activeTab === item.key;
            const ItemIcon = item.Icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleSwitchTab(item.key)}
                className={`flex min-h-[68px] md:min-h-[56px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#00C896] ${
                  active ? 'text-[#00A87E]' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <ItemIcon className="h-[26px] w-[26px] md:h-5 md:w-5 shrink-0" />
                <span className="text-[13px] md:text-xs font-semibold truncate max-w-full">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {moveModalStudent && (
        <MoveClassModal
          open={Boolean(moveModalStudent)}
          lang={lang}
          uid={userProfile.id}
          student={moveModalStudent}
          classes={classes}
          existingStudents={students}
          onClose={() => setMoveModalStudent(null)}
          onMoved={() => setMoveModalStudent(null)}
        />
      )}

      <ConfirmDialog
        open={confirmSidebarLogout}
        title={t.logoutConfirmTitle}
        description={`${sidebarLogoutWarning}${t.logoutConfirmDesc}`}
        confirmLabel={t.logout}
        cancelLabel={t.cancelButton}
        destructive
        onConfirm={() => {
          setConfirmSidebarLogout(false);
          void logoutUser();
        }}
        onCancel={() => setConfirmSidebarLogout(false)}
      />
      </div>

      <ReceiptModal
        open={Boolean(liveReceipt)}
        lang={lang}
        payment={liveReceipt}
        student={receiptStudent}
        classDoc={receiptClass}
        appConfig={appConfig}
        receivedByName={receiptReceivedBy}
        justSaved={receiptJustSaved}
        onClose={() => {
          setActiveReceipt(null);
          setReceiptJustSaved(false);
        }}
        onShareWhatsApp={(p) => {
          setCustomWhatsAppShare(null);
          setWhatsAppTarget(p);
        }}
      />

      <WhatsAppShareModal
        open={Boolean(liveWhatsAppPayment || customWhatsAppShare)}
        lang={lang}
        payment={liveWhatsAppPayment}
        student={whatsAppStudent}
        classDoc={whatsAppClass}
        appConfig={appConfig}
        receivedByName={whatsAppReceivedBy}
        customShare={customWhatsAppShare}
        onClose={() => {
          setWhatsAppTarget(null);
          setCustomWhatsAppShare(null);
        }}
      />

      <VoidPaymentModal
        open={Boolean(voidTarget)}
        lang={lang}
        role={userProfile.role}
        uid={userProfile.id}
        payment={voidTarget}
        appConfig={appConfig}
        studentName={
          voidTarget ? students.find((s) => s.id === voidTarget.studentId)?.name : undefined
        }
        onClose={() => setVoidTarget(null)}
      />

      <VoidChargeModal
        open={Boolean(voidChargeTarget)}
        lang={lang}
        role={userProfile.role}
        uid={userProfile.id}
        charge={voidChargeTarget}
        appConfig={appConfig}
        studentName={
          voidChargeTarget
            ? students.find((s) => s.id === voidChargeTarget.studentId)?.name
            : undefined
        }
        onClose={() => setVoidChargeTarget(null)}
      />
    </>
  );
}
