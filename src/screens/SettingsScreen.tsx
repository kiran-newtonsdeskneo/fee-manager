import React, { useEffect, useState } from 'react';
import {
  Building2,
  ChevronDown,
  ChevronRight,
  DatabaseBackup,
  Eye,
  EyeOff,
  FileCheck2,
  Globe,
  GraduationCap,
  Lock,
  LogOut,
  MessageSquareText,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { AuditLogView } from '../components/AuditLogView';
import { ClearOfflineDataPage } from '../components/ClearOfflineDataPage';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DataToolsSection, DataToolsSubView } from '../components/datatools/DataToolsSection';
import { MessageTemplatesCard } from '../components/MessageTemplatesCard';
import { MonthLockCard } from '../components/MonthLockCard';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { RecalculateBalancesCard } from '../components/RecalculateBalancesCard';
import { SyncBadge } from '../components/SyncBadge';
import { TeachersSettingsSection } from '../components/TeachersSettingsSection';
import {
  createClass,
  createUserAccount,
  deactivateClass,
  reactivateClass,
  refreshAppConfigFromServer,
  saveAppConfig,
  updateClass,
  updateUserAccount,
} from '../data/ops';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { formatRupees, getFriendlyErrorMessage, todayISO, translations } from '../i18n/translations';
import { formatShortMonthLabel } from '../reports/feeReportTemplate';
import {
  AppConfigDoc,
  ChargeDoc,
  ClassDoc,
  ClassLogDoc,
  Language,
  PaymentDoc,
  StudentDoc,
  TeacherDoc,
  UserDoc,
} from '../types';
import { formatMonthLabel } from '../utils/messageTemplates';

export type SettingsSection =
  | 'institute'
  | 'classes'
  | 'teachers'
  | 'users'
  | 'templates'
  | 'monthLock'
  | 'auditLog'
  | 'dataTools'
  | 'language'
  | 'advanced';

interface SettingsScreenProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  currentUser: UserDoc;
  appConfig: AppConfigDoc | null;
  classes: ClassDoc[];
  students: StudentDoc[];
  charges: ChargeDoc[];
  payments: PaymentDoc[];
  teachers: TeacherDoc[];
  classLogs: ClassLogDoc[];
  users: UserDoc[];
  pendingCount: number;
  lastSyncedAt: string | null;
  requestedDataTool?: DataToolsSubView | null;
  onClearRequestedDataTool?: () => void;
  requestedSettingsSection?: SettingsSection | null;
  onClearRequestedSettingsSection?: () => void;
  onOpenStudent: (studentId: string) => void;
  onOpenReceipt: (payment: PaymentDoc) => void;
  onSyncNow: () => Promise<void>;
  onClearData: () => Promise<void>;
  onLogout: () => Promise<void>;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  lang,
  onChangeLang,
  currentUser,
  appConfig,
  classes,
  students,
  charges,
  payments,
  teachers,
  classLogs,
  users,
  pendingCount,
  lastSyncedAt,
  requestedDataTool,
  onClearRequestedDataTool,
  requestedSettingsSection,
  onClearRequestedSettingsSection,
  onOpenStudent,
  onOpenReceipt,
  onSyncNow,
  onClearData,
  onLogout,
}) => {
  const t = translations[lang];
  const isAdmin = currentUser.role === 'admin';
  const isOnline = useOnlineStatus();

  const [desktopSection, setDesktopSection] = useState<SettingsSection>(
    isAdmin
      ? requestedSettingsSection
        ? requestedSettingsSection
        : requestedDataTool
        ? 'dataTools'
        : 'institute'
      : 'language'
  );
  const [settingsToast, setSettingsToast] = useState<string | null>(null);

  useEffect(() => {
    if (isAdmin && requestedDataTool) {
      setDesktopSection('dataTools');
    }
  }, [isAdmin, requestedDataTool]);

  useEffect(() => {
    if (isAdmin && requestedSettingsSection) {
      setDesktopSection(requestedSettingsSection);
      onClearRequestedSettingsSection?.();
      if (requestedSettingsSection === 'monthLock') {
        window.setTimeout(() => {
          document.getElementById('settings-month-lock')?.scrollIntoView({ behavior: 'smooth' });
        }, 60);
      }
    }
  }, [isAdmin, requestedSettingsSection, onClearRequestedSettingsSection]);

  // Institute profile
  const [instName, setInstName] = useState(appConfig?.instituteName || '');
  const [instAddress, setInstAddress] = useState(appConfig?.address || '');
  const [instPhone, setInstPhone] = useState(appConfig?.phone || '');
  const [savingInst, setSavingInst] = useState(false);
  const [instSaved, setInstSaved] = useState(false);

  // Sync / version refresh state
  const [syncingNow, setSyncingNow] = useState(false);
  const [checkingVersion, setCheckingVersion] = useState(false);
  const [versionNotice, setVersionNotice] = useState<string | null>(null);
  const [advancedExpanded, setAdvancedExpanded] = useState(false);
  const [clearPageOpen, setClearPageOpen] = useState(false);

  useEffect(() => {
    if (appConfig) {
      setInstName(appConfig.instituteName);
      setInstAddress(appConfig.address);
      setInstPhone(appConfig.phone);
    }
  }, [appConfig]);

  // Global feedback
  const [error, setError] = useState<string | null>(null);

  // Class modal state
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassDoc | null>(null);
  const [classNameInput, setClassNameInput] = useState('');
  const [classFeeInput, setClassFeeInput] = useState('');
  const [classNoFeeMonths, setClassNoFeeMonths] = useState<string[]>([]);
  const [noFeeMonthInput, setNoFeeMonthInput] = useState('');
  const [savingClass, setSavingClass] = useState(false);
  const [confirmDeactivateClass, setConfirmDeactivateClass] = useState<ClassDoc | null>(null);
  const [endingFeesClass, setEndingFeesClass] = useState<ClassDoc | null>(null);
  const [endFeesMonthInput, setEndFeesMonthInput] = useState('');
  const [confirmReopenFeesClass, setConfirmReopenFeesClass] = useState<ClassDoc | null>(null);

  // User modal state
  const [createTeacherOpen, setCreateTeacherOpen] = useState(false);
  const [teacherName, setTeacherName] = useState('');
  const [teacherEmail, setTeacherEmail] = useState('');
  const [teacherPassword, setTeacherPassword] = useState('');
  const [showTeacherPassword, setShowTeacherPassword] = useState(false);
  const [teacherClassIds, setTeacherClassIds] = useState<string[]>([]);
  const [savingUser, setSavingUser] = useState(false);

  const [editingUser, setEditingUser] = useState<UserDoc | null>(null);
  const [editUserName, setEditUserName] = useState('');
  const [editUserClassIds, setEditUserClassIds] = useState<string[]>([]);
  const [confirmToggleUser, setConfirmToggleUser] = useState<UserDoc | null>(null);

  // Logout confirm
  const [confirmLogout, setConfirmLogout] = useState(false);

  useEffect(() => {
    if (!classModalOpen && !createTeacherOpen && !editingUser) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (classModalOpen && !savingClass) setClassModalOpen(false);
      if (createTeacherOpen && !savingUser) setCreateTeacherOpen(false);
      if (editingUser && !savingUser) setEditingUser(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [classModalOpen, createTeacherOpen, editingUser, savingClass, savingUser]);

  const activeClasses = classes.filter((c) => c.active);
  const inactiveClasses = classes.filter((c) => !c.active);

  const handleSaveInstitute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingInst) return;
    setError(null);
    setInstSaved(false);
    if (!instName.trim()) {
      setError(t.errRequiredFields);
      return;
    }
    setSavingInst(true);
    try {
      await saveAppConfig({
        instituteName: instName,
        address: instAddress,
        phone: instPhone,
        currentConfig: appConfig,
        byUid: currentUser.id,
      });
      setInstSaved(true);
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
    } finally {
      setSavingInst(false);
    }
  };

  const handleSyncNow = async () => {
    if (!isOnline || syncingNow) return;
    setError(null);
    setSyncingNow(true);
    try {
      await onSyncNow();
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
    } finally {
      setSyncingNow(false);
    }
  };

  const handleRefreshVersion = async () => {
    if (!isOnline || checkingVersion) return;
    setError(null);
    setVersionNotice(null);
    setCheckingVersion(true);
    try {
      await refreshAppConfigFromServer();
      setVersionNotice(t.versionUpToDate);
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
    } finally {
      setCheckingVersion(false);
    }
  };

  const openAddClass = () => {
    setEditingClass(null);
    setClassNameInput('');
    setClassFeeInput('');
    setClassNoFeeMonths([]);
    setNoFeeMonthInput('');
    setError(null);
    setClassModalOpen(true);
  };

  const openEditClass = (cls: ClassDoc) => {
    setEditingClass(cls);
    setClassNameInput(cls.name);
    setClassFeeInput(String(cls.defaultMonthlyFee));
    setClassNoFeeMonths([...(cls.noFeeMonths ?? [])].sort());
    setNoFeeMonthInput('');
    setError(null);
    setClassModalOpen(true);
  };

  const handleAddNoFeeMonth = () => {
    const val = noFeeMonthInput.trim();
    if (!/^\d{4}-\d{2}$/.test(val)) return;
    setClassNoFeeMonths((prev) => (prev.includes(val) ? prev : [...prev, val].sort()));
    setNoFeeMonthInput('');
  };

  const handleRemoveNoFeeMonth = (monthToRemove: string) => {
    setClassNoFeeMonths((prev) => prev.filter((m) => m !== monthToRemove));
  };

  const handleSaveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingClass) return;
    setError(null);
    const fee = Math.round(Number(classFeeInput));
    if (!classNameInput.trim() || !Number.isFinite(fee) || fee < 0) {
      setError(t.errRequiredFields);
      return;
    }
    setSavingClass(true);
    try {
      if (editingClass) {
        await updateClass({
          classId: editingClass.id,
          name: classNameInput,
          defaultMonthlyFee: fee,
          noFeeMonths: classNoFeeMonths,
          byUid: currentUser.id,
        });
      } else {
        await createClass({
          name: classNameInput,
          defaultMonthlyFee: fee,
          noFeeMonths: classNoFeeMonths,
          byUid: currentUser.id,
        });
      }
      setClassModalOpen(false);
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
    } finally {
      setSavingClass(false);
    }
  };

  const handleDeactivateClass = async () => {
    if (!confirmDeactivateClass) return;
    setSavingClass(true);
    setError(null);
    try {
      await deactivateClass({
        classId: confirmDeactivateClass.id,
        name: confirmDeactivateClass.name,
        byUid: currentUser.id,
      });
      setConfirmDeactivateClass(null);
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
      setConfirmDeactivateClass(null);
    } finally {
      setSavingClass(false);
    }
  };

  const getDefaultFeesEndMonth = (classId: string): string => {
    let latest: string | null = null;
    for (const ch of charges) {
      if (
        !ch.voided &&
        ch.type === 'monthly' &&
        ch.classId === classId &&
        ch.month &&
        /^\d{4}-\d{2}$/.test(ch.month)
      ) {
        if (!latest || ch.month > latest) latest = ch.month;
      }
    }
    return latest || todayISO().slice(0, 7);
  };

  const openEndFeeCollection = (cls: ClassDoc) => {
    setError(null);
    setEndingFeesClass(cls);
    setEndFeesMonthInput(getDefaultFeesEndMonth(cls.id));
  };

  const handleConfirmEndFeeCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!endingFeesClass || savingClass) return;
    const trimmedMonth = endFeesMonthInput.trim();
    if (!/^\d{4}-\d{2}$/.test(trimmedMonth)) {
      setError(t.errRequiredFields);
      return;
    }
    setSavingClass(true);
    setError(null);
    try {
      await updateClass({
        classId: endingFeesClass.id,
        name: endingFeesClass.name,
        defaultMonthlyFee: endingFeesClass.defaultMonthlyFee,
        feesEndMonth: trimmedMonth,
        feesEndedAt: Date.now(),
        byUid: currentUser.id,
      });
      setEndingFeesClass(null);
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
    } finally {
      setSavingClass(false);
    }
  };

  const handleConfirmReopenFeeCollection = async () => {
    if (!confirmReopenFeesClass || savingClass) return;
    setSavingClass(true);
    setError(null);
    try {
      await updateClass({
        classId: confirmReopenFeesClass.id,
        name: confirmReopenFeesClass.name,
        defaultMonthlyFee: confirmReopenFeesClass.defaultMonthlyFee,
        feesEndMonth: null,
        feesEndedAt: null,
        byUid: currentUser.id,
      });
      setConfirmReopenFeesClass(null);
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
      setConfirmReopenFeesClass(null);
    } finally {
      setSavingClass(false);
    }
  };

  const handleReactivateClass = async (cls: ClassDoc) => {
    setError(null);
    try {
      await reactivateClass({
        classId: cls.id,
        name: cls.name,
        byUid: currentUser.id,
      });
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
    }
  };

  const openCreateTeacher = () => {
    setTeacherName('');
    setTeacherEmail('');
    setTeacherPassword('');
    setShowTeacherPassword(false);
    setTeacherClassIds([]);
    setError(null);
    setCreateTeacherOpen(true);
  };

  const handleCreateTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingUser) return;
    setError(null);
    if (!isOnline) {
      setError(t.errNeedsInternet);
      return;
    }
    if (!teacherName.trim() || !teacherEmail.trim() || !teacherPassword) {
      setError(t.errRequiredFields);
      return;
    }
    if (teacherPassword.length < 6) {
      setError(t.errWeakPassword);
      return;
    }
    setSavingUser(true);
    try {
      await createUserAccount({
        name: teacherName,
        email: teacherEmail,
        password: teacherPassword,
        classIds: teacherClassIds,
        byUid: currentUser.id,
      });
      setCreateTeacherOpen(false);
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
    } finally {
      setSavingUser(false);
    }
  };

  const openEditUser = (u: UserDoc) => {
    setEditingUser(u);
    setEditUserName(u.name);
    setEditUserClassIds(u.classIds);
    setError(null);
  };

  const handleSaveUserEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser || savingUser) return;
    setError(null);
    if (!editUserName.trim()) {
      setError(t.errRequiredFields);
      return;
    }
    setSavingUser(true);
    try {
      await updateUserAccount({
        uid: editingUser.id,
        name: editUserName,
        active: editingUser.active,
        classIds: editUserClassIds,
        byUid: currentUser.id,
      });
      setEditingUser(null);
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
    } finally {
      setSavingUser(false);
    }
  };

  const handleToggleUserActive = async () => {
    if (!confirmToggleUser) return;
    setSavingUser(true);
    setError(null);
    try {
      await updateUserAccount({
        uid: confirmToggleUser.id,
        name: confirmToggleUser.name,
        active: !confirmToggleUser.active,
        classIds: confirmToggleUser.classIds,
        byUid: currentUser.id,
      });
      setConfirmToggleUser(null);
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
      setConfirmToggleUser(null);
    } finally {
      setSavingUser(false);
    }
  };

  const toggleSelection = (list: string[], id: string, setter: (next: string[]) => void) => {
    if (list.includes(id)) {
      setter(list.filter((item) => item !== id));
    } else {
      setter([...list, id]);
    }
  };

  const roleLabel = (r: UserDoc['role']) => {
    if (r === 'admin') return t.roleAdmin;
    if (r === 'teacher') return t.roleTeacher;
    return t.roleStudent;
  };

  const formattedLastSynced = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-IN')
    : t.neverSyncedLabel;

  const unsyncedWarning =
    pendingCount > 0
      ? t.unsyncedWarningPrefix.replace('{count}', String(pendingCount))
      : '';

  const desktopSections: { key: SettingsSection; label: string; icon: React.ReactNode }[] = isAdmin
    ? [
        {
          key: 'institute',
          label: t.instituteProfileTitle,
          icon: <Building2 className="h-5 w-5 shrink-0" />,
        },
        {
          key: 'classes',
          label: t.classesManagementTitle,
          icon: <GraduationCap className="h-5 w-5 shrink-0" />,
        },
        {
          key: 'teachers',
          label: t.teachersSectionTitle,
          icon: <UserCheck className="h-5 w-5 shrink-0" />,
        },
        {
          key: 'users',
          label: t.usersManagementTitle,
          icon: <Users className="h-5 w-5 shrink-0" />,
        },
        {
          key: 'templates',
          label: t.messageTemplatesTitle,
          icon: <MessageSquareText className="h-5 w-5 shrink-0" />,
        },
        {
          key: 'monthLock',
          label: t.monthLockTitle,
          icon: <Lock className="h-5 w-5 shrink-0" />,
        },
        {
          key: 'auditLog',
          label: t.auditLogTitle,
          icon: <FileCheck2 className="h-5 w-5 shrink-0" />,
        },
        {
          key: 'dataTools',
          label: t.dataToolsTitle,
          icon: <DatabaseBackup className="h-5 w-5 shrink-0" />,
        },
        {
          key: 'language',
          label: t.languageTitle,
          icon: <Globe className="h-5 w-5 shrink-0" />,
        },
        {
          key: 'advanced',
          label: t.advancedSectionTitle,
          icon: <ShieldAlert className="h-5 w-5 shrink-0" />,
        },
      ]
    : [
        {
          key: 'language',
          label: t.languageTitle,
          icon: <Globe className="h-5 w-5 shrink-0" />,
        },
      ];

  return (
    <div className="space-y-5 pb-6">
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[17px] md:text-base font-medium text-red-700"
        >
          {error}
        </div>
      )}
      {settingsToast && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[16px] md:text-sm font-semibold text-emerald-800">
          {settingsToast}
        </div>
      )}

      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:gap-6">
        <aside className="hidden lg:block lg:w-64 shrink-0 rounded-2xl bg-white p-2 shadow-sm border border-slate-100">
          <nav aria-label={t.settingsTitle} className="space-y-1">
            {desktopSections.map((sec) => {
              const active = desktopSection === sec.key;
              return (
                <button
                  key={sec.key}
                  type="button"
                  onClick={() => {
                    setDesktopSection(sec.key);
                    if (sec.key !== 'advanced') {
                      setAdvancedExpanded(false);
                    }
                  }}
                  className={`flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-base transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] ${
                    active
                      ? 'bg-emerald-50 font-bold text-[#008c69]'
                      : 'font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  {sec.icon}
                  <span className="truncate">{sec.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        <div className="flex-1 min-w-0 space-y-5">
          {/* Language, Sync Info & App */}
          <section
            className={`rounded-2xl bg-white p-4 md:p-5 shadow-sm border border-slate-100 space-y-4 ${
              desktopSection === 'language' ? 'block' : 'block lg:hidden'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[18px] md:text-lg font-bold text-slate-900">
                  {t.languageTitle}
                </h2>
                <p className="text-[15px] md:text-sm text-slate-500">{currentUser.name}</p>
              </div>
              <div className="flex w-full md:w-auto rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => onChangeLang('bn')}
                  className={`flex-1 md:flex-none min-h-[52px] md:min-h-[44px] rounded-lg px-4 py-2 text-[17px] md:text-base font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] ${
                    lang === 'bn'
                      ? 'bg-[#00C896] text-white shadow-sm'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  {t.bengaliLabel}
                </button>
                <button
                  type="button"
                  onClick={() => onChangeLang('en')}
                  className={`flex-1 md:flex-none min-h-[52px] md:min-h-[44px] rounded-lg px-4 py-2 text-[17px] md:text-base font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] ${
                    lang === 'en'
                      ? 'bg-[#00C896] text-white shadow-sm'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  {t.englishLabel}
                </button>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4 space-y-3">
              <p className="text-[17px] md:text-base text-slate-700">
                <span className="font-semibold">{t.lastSyncedLabel}:</span>{' '}
                <span className="tabular-nums text-slate-600">{formattedLastSynced}</span>
              </p>

              {versionNotice && (
                <p className="text-[17px] md:text-base font-semibold text-emerald-700">
                  {versionNotice}
                </p>
              )}

              <div className="flex flex-col gap-2.5 md:flex-row md:flex-wrap">
                <button
                  type="button"
                  disabled={!isOnline || syncingNow}
                  onClick={() => void handleSyncNow()}
                  className="inline-flex w-full md:w-auto min-h-[52px] md:min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-[17px] md:text-base font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                >
                  <RefreshCw className={`h-4 w-4 ${syncingNow ? 'animate-spin' : ''}`} />
                  <span>{!isOnline ? t.needsInternetLabel : t.syncNowButton}</span>
                </button>

                <button
                  type="button"
                  disabled={!isOnline || checkingVersion}
                  onClick={() => void handleRefreshVersion()}
                  className="inline-flex w-full md:w-auto min-h-[52px] md:min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-[17px] md:text-base font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                >
                  <span>{!isOnline ? t.needsInternetLabel : t.checkVersionButton}</span>
                </button>
              </div>
            </div>

            <PWAInstallButton lang={lang} variant="card" />
          </section>

          {/* Institute Profile (Admin only) */}
          {isAdmin && (
            <section
              className={`rounded-2xl bg-white p-4 md:p-5 shadow-sm border border-slate-100 ${
                desktopSection === 'institute' ? 'block' : 'block lg:hidden'
              }`}
            >
              <h2 className="text-[18px] md:text-lg font-bold text-slate-900">
                {t.instituteProfileTitle}
              </h2>
              <form onSubmit={handleSaveInstitute} className="mt-4 space-y-3.5">
                <div>
                  <label
                    htmlFor="inst-name"
                    className="block text-[17px] md:text-base font-semibold text-slate-800"
                  >
                    {t.instituteNameLabel} *
                  </label>
                  <input
                    id="inst-name"
                    type="text"
                    value={instName}
                    onChange={(e) => {
                      setInstName(e.target.value);
                      setInstSaved(false);
                    }}
                    className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
                  />
                </div>

                <div>
                  <label
                    htmlFor="inst-addr"
                    className="block text-[17px] md:text-base font-semibold text-slate-800"
                  >
                    {t.instituteAddressLabel}
                  </label>
                  <input
                    id="inst-addr"
                    type="text"
                    value={instAddress}
                    onChange={(e) => {
                      setInstAddress(e.target.value);
                      setInstSaved(false);
                    }}
                    className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
                  />
                </div>

                <div>
                  <label
                    htmlFor="inst-phone"
                    className="block text-[17px] md:text-base font-semibold text-slate-800"
                  >
                    {t.institutePhoneLabel}
                  </label>
                  <input
                    id="inst-phone"
                    type="tel"
                    value={instPhone}
                    onChange={(e) => {
                      setInstPhone(e.target.value);
                      setInstSaved(false);
                    }}
                    className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 tabular-nums focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
                  />
                </div>

                {instSaved && (
                  <p className="text-[17px] md:text-base font-semibold text-emerald-700">
                    {t.savedToast}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={savingInst}
                  className="w-full min-h-[52px] md:min-h-[48px] rounded-xl bg-[#00C896] px-4 py-3 text-[17px] md:text-base font-bold text-white hover:bg-[#00b386] active:scale-[0.99] transition disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-2"
                >
                  {savingInst ? t.savingButton : t.saveButton}
                </button>
              </form>
            </section>
          )}

          {/* Classes Management & Recalculate Balances (Admin only) */}
          {isAdmin && (
            <div
              className={`space-y-5 ${
                desktopSection === 'classes' ? 'block' : 'block lg:hidden'
              }`}
            >
              <section className="rounded-2xl bg-white p-4 md:p-5 shadow-sm border border-slate-100">
                <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:justify-between">
                  <h2 className="text-[18px] md:text-lg font-bold text-slate-900">
                    {t.classesManagementTitle}
                  </h2>
                  <button
                    type="button"
                    onClick={openAddClass}
                    className="inline-flex w-full md:w-auto min-h-[52px] md:min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#00C896] px-3.5 py-2 text-[17px] md:text-base font-semibold text-white hover:bg-[#00b386] active:scale-[0.98] transition shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-2"
                  >
                    <Plus className="h-5 w-5" />
                    <span>{t.addClassButton}</span>
                  </button>
                </div>

                {activeClasses.length === 0 && inactiveClasses.length === 0 ? (
                  <p className="mt-4 text-[17px] md:text-base text-slate-500">{t.noClassesTitle}</p>
                ) : (
                  <div className="mt-4 divide-y divide-slate-100">
                    {activeClasses.map((cls) => (
                      <div key={cls.id} className="space-y-2.5 py-3">
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                              <p className="truncate text-[17px] md:text-base font-bold text-slate-900">
                                {cls.name}
                              </p>
                              <SyncBadge hasPendingWrites={cls.hasPendingWrites} lang={lang} />
                              {cls.feesEndMonth && (
                                <span className="inline-flex items-center rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                                  {t.feesEndedBadge.replace(
                                    '{month}',
                                    `${formatShortMonthLabel(cls.feesEndMonth, lang, false)} ${cls.feesEndMonth.slice(0, 4)}`
                                  )}
                                </span>
                              )}
                            </div>
                            <p className="text-[15px] md:text-sm text-slate-600 tabular-nums">
                              {formatRupees(cls.defaultMonthlyFee)} · {cls.studentCount}{' '}
                              {t.studentsCountLabel}
                            </p>
                            {(cls.noFeeMonths?.length ?? 0) > 0 && (
                              <div className="mt-1.5 flex flex-wrap gap-1.5">
                                {cls.noFeeMonths!.map((m) => (
                                  <span
                                    key={m}
                                    className="inline-flex items-center rounded-full border border-[#E8C97A] bg-[#FFF6E5] px-2.5 py-0.5 text-xs font-semibold text-[#1B2430]"
                                  >
                                    {t.noFeeMonthsLabel}: {formatMonthLabel(m, lang)}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditClass(cls)}
                              aria-label={t.editButton}
                              className="flex h-12 w-12 md:h-11 md:w-11 items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
                            >
                              <Pencil className="h-5 w-5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeactivateClass(cls)}
                              aria-label={t.deactivateButton}
                              className="flex h-12 w-12 md:h-11 md:w-11 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                            >
                              <Trash2 className="h-5 w-5" />
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {cls.feesEndMonth ? (
                            <button
                              type="button"
                              onClick={() => setConfirmReopenFeesClass(cls)}
                              className="inline-flex min-h-[44px] md:min-h-[36px] items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[14px] md:text-xs font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7A5A]"
                            >
                              {t.reopenFeeCollectionButton}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openEndFeeCollection(cls)}
                              className="inline-flex min-h-[44px] md:min-h-[36px] items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[14px] md:text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7A5A]"
                            >
                              {t.endFeeCollectionButton}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}

                    {inactiveClasses.map((cls) => (
                      <div
                        key={cls.id}
                        className="flex items-center justify-between gap-3 py-3 opacity-70"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <p className="truncate text-[17px] md:text-base font-bold text-slate-700">
                              {cls.name} ({t.inactiveLabel})
                            </p>
                            <SyncBadge hasPendingWrites={cls.hasPendingWrites} lang={lang} />
                          </div>
                          <p className="text-[15px] md:text-sm text-slate-500 tabular-nums">
                            {formatRupees(cls.defaultMonthlyFee)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleReactivateClass(cls)}
                          className="inline-flex min-h-[52px] md:min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-[17px] md:text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
                        >
                          <RotateCcw className="h-4 w-4" />
                          <span>{t.reactivateButton}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <RecalculateBalancesCard lang={lang} uid={currentUser.id} />
            </div>
          )}

          {/* Users Management (Admin only) */}
          {isAdmin && (
            <section
              className={`rounded-2xl bg-white p-4 md:p-5 shadow-sm border border-slate-100 ${
                desktopSection === 'users' ? 'block' : 'block lg:hidden'
              }`}
            >
              <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:justify-between">
                <h2 className="text-[18px] md:text-lg font-bold text-slate-900">
                  {t.usersManagementTitle}
                </h2>
                <button
                  type="button"
                  disabled={!isOnline}
                  onClick={openCreateTeacher}
                  className="inline-flex w-full md:w-auto min-h-[52px] md:min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#00C896] px-3.5 py-2 text-[17px] md:text-base font-semibold text-white hover:bg-[#00b386] active:scale-[0.98] transition shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-2"
                >
                  <UserPlus className="h-5 w-5" />
                  <span>{!isOnline ? t.needsInternetLabel : t.createTeacherButton}</span>
                </button>
              </div>

              <div className="mt-4 divide-y divide-slate-100">
                {users.map((u) => {
                  const assignedNames = u.classIds
                    .map((cid) => classes.find((c) => c.id === cid)?.name)
                    .filter(Boolean)
                    .join(', ');

                  return (
                    <div key={u.id} className="flex items-start justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <p className="truncate text-[17px] md:text-base font-bold text-slate-900">
                            {u.name}
                            {!u.active ? ` (${t.userStatusInactive})` : ''}
                          </p>
                          <SyncBadge hasPendingWrites={u.hasPendingWrites} lang={lang} />
                        </div>
                        <p className="text-[15px] md:text-sm text-slate-600">
                          {roleLabel(u.role)}
                          {u.email ? ` · ${u.email}` : ''}
                        </p>
                        {u.role === 'teacher' && (
                          <p className="mt-0.5 text-[15px] md:text-sm text-slate-500">
                            {assignedNames || t.noAssignedClasses}
                          </p>
                        )}
                      </div>

                      {u.id !== currentUser.id && (
                        <div className="flex items-center gap-2 shrink-0">
                          {u.role === 'teacher' && (
                            <button
                              type="button"
                              onClick={() => openEditUser(u)}
                              aria-label={t.editButton}
                              className="flex h-12 w-12 md:h-11 md:w-11 items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
                            >
                              <Pencil className="h-5 w-5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setConfirmToggleUser(u)}
                            className={`min-h-[52px] md:min-h-[44px] rounded-xl px-3 py-2 text-[17px] md:text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 ${
                              u.active
                                ? 'border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 focus-visible:ring-red-500'
                                : 'border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 focus-visible:ring-[#00C896]'
                            }`}
                          >
                            {u.active ? t.deactivateButton : t.reactivateButton}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Teachers Management & Pay Setup (Admin only) */}
          {isAdmin && (
            <TeachersSettingsSection
              lang={lang}
              role={currentUser.role}
              uid={currentUser.id}
              teachers={teachers}
              users={users}
              visibilityClassName={desktopSection === 'teachers' ? 'block' : 'block lg:hidden'}
            />
          )}

          {/* Message Templates (Admin only) */}
          {isAdmin && (
            <MessageTemplatesCard
              lang={lang}
              role={currentUser.role}
              uid={currentUser.id}
              appConfig={appConfig}
              payments={payments}
              students={students}
              classes={classes}
              users={users}
              visibilityClassName={desktopSection === 'templates' ? 'block' : 'block lg:hidden'}
            />
          )}

          {/* Month Lock (Admin only) */}
          {isAdmin && (
            <div id="settings-month-lock">
              <MonthLockCard
                lang={lang}
                role={currentUser.role}
                byUid={currentUser.id}
                isOnline={isOnline}
                appConfig={appConfig}
                onSavedToast={(msg) => {
                  setSettingsToast(msg);
                  window.setTimeout(() => setSettingsToast(null), 3500);
                }}
                visibilityClassName={desktopSection === 'monthLock' ? 'block' : 'block lg:hidden'}
              />
            </div>
          )}

          {/* Audit Log (Admin only) */}
          {isAdmin && (
            <AuditLogView
              lang={lang}
              users={users}
              students={students}
              payments={payments}
              charges={charges}
              onOpenStudent={onOpenStudent}
              onOpenReceipt={onOpenReceipt}
              visibilityClassName={desktopSection === 'auditLog' ? 'block' : 'block lg:hidden'}
            />
          )}

          {/* Data Tools (Admin only) */}
          {isAdmin && (
            <DataToolsSection
              lang={lang}
              role={currentUser.role}
              uid={currentUser.id}
              appConfig={appConfig}
              classes={classes}
              students={students}
              charges={charges}
              payments={payments}
              teachers={teachers}
              classLogs={classLogs}
              initialSubView={requestedDataTool ?? undefined}
              onSubViewChanged={onClearRequestedDataTool}
              visibilityClassName={desktopSection === 'dataTools' ? 'block' : 'block lg:hidden'}
            />
          )}

          {/* Logout (shown on mobile & tablet; desktop sidebar has its own Logout at bottom) */}
          <button
            type="button"
            onClick={() => setConfirmLogout(true)}
            className="flex w-full min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-red-200 bg-white px-4 py-3 text-[17px] md:text-base font-bold text-red-600 shadow-sm hover:bg-red-50 active:scale-[0.99] transition lg:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
          >
            <LogOut className="h-5 w-5" />
            <span>{t.logout}</span>
          </button>

          {/* Advanced (Admin only, collapsed by default, below Logout after >=64px gap on mobile/tablet) */}
          {isAdmin && (
            <div
              className={`pt-16 lg:pt-0 ${
                desktopSection === 'advanced' ? 'block' : 'block lg:hidden'
              }`}
            >
              <section className="rounded-2xl bg-white px-4 py-2 md:px-5 md:py-2.5 shadow-sm border border-slate-100">
                <button
                  type="button"
                  aria-expanded={advancedExpanded}
                  onClick={() => setAdvancedExpanded((prev) => !prev)}
                  className="flex w-full min-h-[48px] items-center justify-between gap-3 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] rounded-lg"
                >
                  <span className="text-[18px] md:text-lg font-bold text-slate-900">
                    {t.advancedSectionTitle}
                  </span>
                  {advancedExpanded ? (
                    <ChevronDown className="h-5 w-5 shrink-0 text-slate-500" />
                  ) : (
                    <ChevronRight className="h-5 w-5 shrink-0 text-slate-500" />
                  )}
                </button>

                {advancedExpanded && (
                  <div className="border-t border-slate-100 pt-2 pb-1">
                    <button
                      type="button"
                      onClick={() => setClearPageOpen(true)}
                      className="inline-flex w-auto min-h-[48px] items-center bg-transparent px-1 py-2 text-[15px] md:text-sm font-medium text-slate-500 underline underline-offset-4 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] rounded"
                    >
                      {t.clearDataLinkLabel}
                    </button>
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      </div>

      {/* Add/Edit Class Modal */}
      {classModalOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-white overflow-y-auto md:items-center md:justify-center md:bg-slate-900/50 md:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingClass) setClassModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full min-h-full px-4 py-4 md:min-h-0 md:max-w-[560px] md:rounded-2xl md:bg-white md:p-6 md:shadow-xl"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-[22px] md:text-xl font-bold text-slate-900">
                {editingClass ? t.editClassTitle : t.addClassTitle}
              </h3>
              <button
                type="button"
                disabled={savingClass}
                onClick={() => setClassModalOpen(false)}
                aria-label={t.closeButton}
                className="flex h-12 w-12 md:h-11 md:w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveClass} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="cls-name"
                  className="block text-[17px] md:text-base font-semibold text-slate-800"
                >
                  {t.classNameLabel} *
                </label>
                <input
                  id="cls-name"
                  type="text"
                  required
                  value={classNameInput}
                  onChange={(e) => setClassNameInput(e.target.value)}
                  className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
                />
              </div>

              <div>
                <label
                  htmlFor="cls-fee"
                  className="block text-[17px] md:text-base font-semibold text-slate-800"
                >
                  {t.defaultMonthlyFeeLabel} *
                </label>
                <input
                  id="cls-fee"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  required
                  value={classFeeInput}
                  onChange={(e) => setClassFeeInput(e.target.value)}
                  className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 tabular-nums focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
                />
              </div>

              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                <label
                  htmlFor="cls-no-fee-month"
                  className="block text-[17px] md:text-base font-semibold text-slate-800"
                >
                  {t.noFeeMonthsLabel}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="cls-no-fee-month"
                    type="month"
                    value={noFeeMonthInput}
                    onChange={(e) => setNoFeeMonthInput(e.target.value)}
                    className="min-w-0 flex-1 min-h-[48px] md:min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-[16px] md:text-sm text-slate-900 tabular-nums focus:border-[#0B7A5A] focus:outline-none focus:ring-2 focus:ring-[#0B7A5A]/20"
                  />
                  <button
                    type="button"
                    disabled={!/^\d{4}-\d{2}$/.test(noFeeMonthInput)}
                    onClick={handleAddNoFeeMonth}
                    className="inline-flex min-h-[48px] md:min-h-[42px] shrink-0 items-center justify-center rounded-xl border border-[#0B7A5A] bg-white px-4 py-2 text-[15px] md:text-sm font-semibold text-[#0B7A5A] hover:bg-[#E6F4EF] disabled:opacity-50 disabled:cursor-not-allowed transition"
                  >
                    {t.addNoFeeMonthButton}
                  </button>
                </div>

                {classNoFeeMonths.length === 0 ? (
                  <p className="text-[14px] md:text-xs text-[#5B6675]">{t.noFeeMonthsEmpty}</p>
                ) : (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {classNoFeeMonths.map((m) => (
                      <span
                        key={m}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#E8C97A] bg-[#FFF6E5] px-3 py-1 text-[14px] md:text-xs font-semibold text-[#1B2430]"
                      >
                        <span>{formatMonthLabel(m, lang)}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveNoFeeMonth(m)}
                          aria-label={t.removeNoFeeMonthAria.replace(
                            '{month}',
                            formatMonthLabel(m, lang)
                          )}
                          className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[#5B6675] hover:bg-amber-200/70 hover:text-[#1B2430] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7A5A]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <p className="text-[14px] md:text-xs text-[#5B6675]">{t.noFeeMonthsHelp}</p>
              </div>

              <div className="flex flex-col-reverse gap-3 pt-2 md:flex-row">
                <button
                  type="button"
                  disabled={savingClass}
                  onClick={() => setClassModalOpen(false)}
                  className="w-full md:flex-1 min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-4 py-3 text-[17px] md:text-base font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
                >
                  {t.cancelButton}
                </button>
                <button
                  type="submit"
                  disabled={savingClass}
                  className="w-full md:flex-1 min-h-[52px] md:min-h-[48px] rounded-xl bg-[#00C896] px-4 py-3 text-[17px] md:text-base font-bold text-white hover:bg-[#00b386] active:scale-[0.99] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-2"
                >
                  {savingClass ? t.savingButton : t.saveButton}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Teacher Modal (Online only) */}
      {createTeacherOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-white overflow-y-auto md:items-center md:justify-center md:bg-slate-900/50 md:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingUser) setCreateTeacherOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full min-h-full px-4 py-4 md:min-h-0 md:max-w-[560px] md:rounded-2xl md:bg-white md:p-6 md:shadow-xl md:my-auto"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-[22px] md:text-xl font-bold text-slate-900">
                {t.createTeacherButton}
              </h3>
              <button
                type="button"
                disabled={savingUser}
                onClick={() => setCreateTeacherOpen(false)}
                aria-label={t.closeButton}
                className="flex h-12 w-12 md:h-11 md:w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateTeacher} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="tc-name"
                  className="block text-[17px] md:text-base font-semibold text-slate-800"
                >
                  {t.teacherNameLabel} *
                </label>
                <input
                  id="tc-name"
                  type="text"
                  required
                  value={teacherName}
                  onChange={(e) => setTeacherName(e.target.value)}
                  className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
                />
              </div>

              <div>
                <label
                  htmlFor="tc-email"
                  className="block text-[17px] md:text-base font-semibold text-slate-800"
                >
                  {t.emailLabel} *
                </label>
                <input
                  id="tc-email"
                  type="email"
                  required
                  value={teacherEmail}
                  onChange={(e) => setTeacherEmail(e.target.value)}
                  className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
                />
              </div>

              <div>
                <label
                  htmlFor="tc-pass"
                  className="block text-[17px] md:text-base font-semibold text-slate-800"
                >
                  {t.passwordLabel} *
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="tc-pass"
                    type={showTeacherPassword ? 'text' : 'password'}
                    required
                    value={teacherPassword}
                    onChange={(e) => setTeacherPassword(e.target.value)}
                    className="w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 pl-3.5 pr-14 md:pr-12 py-2.5 text-[17px] md:text-base text-slate-900 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
                  />
                  <button
                    type="button"
                    onClick={() => setShowTeacherPassword((prev) => !prev)}
                    aria-label={showTeacherPassword ? t.hidePassword : t.showPassword}
                    className="absolute right-1.5 top-1/2 flex h-12 w-12 md:h-11 md:w-11 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
                  >
                    {showTeacherPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>

              <div>
                <p className="text-[17px] md:text-base font-semibold text-slate-800">
                  {t.assignClassesLabel}
                </p>
                <div className="mt-2 max-h-40 overflow-y-auto space-y-2 rounded-xl border border-slate-200 p-3">
                  {activeClasses.length === 0 ? (
                    <p className="text-[15px] md:text-sm text-slate-500">{t.noClassesTitle}</p>
                  ) : (
                    activeClasses.map((cls) => (
                      <label
                        key={cls.id}
                        className="flex min-h-[44px] items-center gap-3 cursor-pointer text-[17px] md:text-base text-slate-800"
                      >
                        <input
                          type="checkbox"
                          checked={teacherClassIds.includes(cls.id)}
                          onChange={() => toggleSelection(teacherClassIds, cls.id, setTeacherClassIds)}
                          className="h-5 w-5 rounded border-slate-300 text-[#00C896] focus:ring-[#00C896]"
                        />
                        <span>{cls.name}</span>
                      </label>
                    ))
                  )}
                </div>
              </div>

              <div className="flex flex-col-reverse gap-3 pt-2 md:flex-row">
                <button
                  type="button"
                  disabled={savingUser}
                  onClick={() => setCreateTeacherOpen(false)}
                  className="w-full md:flex-1 min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-4 py-3 text-[17px] md:text-base font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
                >
                  {t.cancelButton}
                </button>
                <button
                  type="submit"
                  disabled={savingUser || !isOnline}
                  className="w-full md:flex-1 min-h-[52px] md:min-h-[48px] rounded-xl bg-[#00C896] px-4 py-3 text-[17px] md:text-base font-bold text-white hover:bg-[#00b386] active:scale-[0.99] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-2"
                >
                  {!isOnline ? t.needsInternetLabel : savingUser ? t.savingButton : t.saveButton}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Teacher Classes Modal */}
      {editingUser && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-white overflow-y-auto md:items-center md:justify-center md:bg-slate-900/50 md:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingUser) setEditingUser(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full min-h-full px-4 py-4 md:min-h-0 md:max-w-[560px] md:rounded-2xl md:bg-white md:p-6 md:shadow-xl"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-[22px] md:text-xl font-bold text-slate-900">
                {t.editUserTitle}
              </h3>
              <button
                type="button"
                disabled={savingUser}
                onClick={() => setEditingUser(null)}
                aria-label={t.closeButton}
                className="flex h-12 w-12 md:h-11 md:w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveUserEdit} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="eu-name"
                  className="block text-[17px] md:text-base font-semibold text-slate-800"
                >
                  {t.teacherNameLabel} *
                </label>
                <input
                  id="eu-name"
                  type="text"
                  required
                  value={editUserName}
                  onChange={(e) => setEditUserName(e.target.value)}
                  className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
                />
              </div>

              <div>
                <p className="text-[17px] md:text-base font-semibold text-slate-800">
                  {t.assignClassesLabel}
                </p>
                <div className="mt-2 max-h-44 overflow-y-auto space-y-2 rounded-xl border border-slate-200 p-3">
                  {activeClasses.map((cls) => (
                    <label
                      key={cls.id}
                      className="flex min-h-[44px] items-center gap-3 cursor-pointer text-[17px] md:text-base text-slate-800"
                    >
                      <input
                        type="checkbox"
                        checked={editUserClassIds.includes(cls.id)}
                        onChange={() =>
                          toggleSelection(editUserClassIds, cls.id, setEditUserClassIds)
                        }
                        className="h-5 w-5 rounded border-slate-300 text-[#00C896] focus:ring-[#00C896]"
                      />
                      <span>{cls.name}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex flex-col-reverse gap-3 pt-2 md:flex-row">
                <button
                  type="button"
                  disabled={savingUser}
                  onClick={() => setEditingUser(null)}
                  className="w-full md:flex-1 min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-4 py-3 text-[17px] md:text-base font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
                >
                  {t.cancelButton}
                </button>
                <button
                  type="submit"
                  disabled={savingUser}
                  className="w-full md:flex-1 min-h-[52px] md:min-h-[48px] rounded-xl bg-[#00C896] px-4 py-3 text-[17px] md:text-base font-bold text-white hover:bg-[#00b386] active:scale-[0.99] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-2"
                >
                  {savingUser ? t.savingButton : t.saveButton}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Dialogs */}
      <ConfirmDialog
        open={Boolean(confirmDeactivateClass)}
        title={t.deactivateClassTitle}
        description={t.deactivateClassDesc}
        confirmLabel={t.deactivateButton}
        cancelLabel={t.cancelButton}
        destructive
        loading={savingClass}
        onConfirm={() => void handleDeactivateClass()}
        onCancel={() => setConfirmDeactivateClass(null)}
      />

      {/* End Fee Collection Dialog */}
      {endingFeesClass && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="end-fees-dialog-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingClass) setEndingFeesClass(null);
          }}
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="end-fees-dialog-title" className="text-[20px] md:text-lg font-bold text-[#1B2430]">
                  {t.endFeeCollectionDialogTitle}
                </h3>
                <p className="mt-0.5 text-[15px] md:text-sm font-semibold text-[#5B6675]">
                  {endingFeesClass.name}
                </p>
              </div>
              <button
                type="button"
                disabled={savingClass}
                onClick={() => setEndingFeesClass(null)}
                aria-label={t.closeButton}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleConfirmEndFeeCollection(e)} className="space-y-4">
              <div>
                <label
                  htmlFor="end-fees-month"
                  className="block text-[15px] md:text-sm font-semibold text-[#1B2430]"
                >
                  {t.lastMonthFeesChargedLabel}
                </label>
                <input
                  id="end-fees-month"
                  type="month"
                  required
                  value={endFeesMonthInput}
                  onChange={(e) => setEndFeesMonthInput(e.target.value)}
                  className="mt-1.5 w-full min-h-[48px] md:min-h-[44px] rounded-xl border border-[#DDE3EA] bg-white px-3.5 py-2 text-[16px] md:text-sm text-[#1B2430] tabular-nums focus:border-[#0B7A5A] focus:outline-none focus:ring-2 focus:ring-[#0B7A5A]/20"
                />
              </div>

              <p className="rounded-xl border border-[#E8C97A] bg-[#FFF6E5] px-3.5 py-2.5 text-[14px] md:text-xs text-[#1B2430]">
                {t.endFeeCollectionDialogDesc}
              </p>

              <div className="flex flex-col-reverse gap-2.5 sm:flex-row">
                <button
                  type="button"
                  disabled={savingClass}
                  onClick={() => setEndingFeesClass(null)}
                  className="w-full sm:flex-1 min-h-[48px] md:min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-[16px] md:text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {t.cancelButton}
                </button>
                <button
                  type="submit"
                  disabled={savingClass || !/^\d{4}-\d{2}$/.test(endFeesMonthInput)}
                  className="w-full sm:flex-1 min-h-[48px] md:min-h-[44px] rounded-xl bg-[#1B2430] px-4 py-2.5 text-[16px] md:text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {savingClass ? t.savingButton : t.endFeeCollectionButton}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmReopenFeesClass)}
        title={t.reopenFeeCollectionDialogTitle}
        description={
          confirmReopenFeesClass
            ? t.reopenFeeCollectionDialogDesc.replace('{class}', confirmReopenFeesClass.name)
            : ''
        }
        confirmLabel={t.reopenFeeCollectionButton}
        cancelLabel={t.cancelButton}
        loading={savingClass}
        onConfirm={() => void handleConfirmReopenFeeCollection()}
        onCancel={() => setConfirmReopenFeesClass(null)}
      />

      <ConfirmDialog
        open={Boolean(confirmToggleUser)}
        title={confirmToggleUser?.active ? t.deactivateUserTitle : t.reactivateButton}
        description={confirmToggleUser?.active ? t.deactivateUserDesc : confirmToggleUser?.name || ''}
        confirmLabel={confirmToggleUser?.active ? t.deactivateButton : t.reactivateButton}
        cancelLabel={t.cancelButton}
        destructive={Boolean(confirmToggleUser?.active)}
        loading={savingUser}
        onConfirm={() => void handleToggleUserActive()}
        onCancel={() => setConfirmToggleUser(null)}
      />

      <ConfirmDialog
        open={confirmLogout}
        title={t.logoutConfirmTitle}
        description={`${unsyncedWarning}${t.logoutConfirmDesc}`}
        confirmLabel={t.logout}
        cancelLabel={t.cancelButton}
        destructive
        onConfirm={() => {
          setConfirmLogout(false);
          void onLogout();
        }}
        onCancel={() => setConfirmLogout(false)}
      />

      {isAdmin && (
        <ClearOfflineDataPage
          open={clearPageOpen}
          lang={lang}
          pendingCount={pendingCount}
          isOnline={isOnline}
          onCancel={() => {
            setClearPageOpen(false);
            setAdvancedExpanded(false);
          }}
          onSuccessClear={onClearData}
        />
      )}
    </div>
  );
};
