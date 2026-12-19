import React from 'react';
import { BookOpen, ChevronRight, DatabaseBackup, FolderOpen, Lock, Settings } from 'lucide-react';
import { HomeSkeleton } from '../components/Skeletons';
import { SyncBadge } from '../components/SyncBadge';
import { getCreatedAtMillis } from '../data/ops';
import { formatRupees, todayISO, translations } from '../i18n/translations';
import { AppConfigDoc, ClassDoc, Language, PaymentDoc, StudentDoc, UserRole } from '../types';
import { formatMonthLabel } from '../utils/messageTemplates';
import { shiftMonthISO } from '../utils/reportCalculations';

interface HomeScreenProps {
  lang: Language;
  role: UserRole;
  appConfig: AppConfigDoc | null;
  classes: ClassDoc[];
  students: StudentDoc[];
  payments: PaymentDoc[];
  loading: boolean;
  onSelectClass: (classId: string) => void;
  onOpenSettings: () => void;
  onOpenBackup: () => void;
  onOpenLogClass?: () => void;
  onOpenMonthLock?: () => void;
}

const BACKUP_REMINDER_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export const HomeScreen: React.FC<HomeScreenProps> = ({
  lang,
  role,
  appConfig,
  classes,
  students,
  payments,
  loading,
  onSelectClass,
  onOpenSettings,
  onOpenBackup,
  onOpenLogClass,
  onOpenMonthLock,
}) => {
  const t = translations[lang];

  if (loading) {
    return <HomeSkeleton />;
  }

  const activeClasses = classes.filter((c) => c.active);
  const totalStudents = students.length;
  const totalDues = students.reduce((sum, s) => sum + (s.balance > 0 ? s.balance : 0), 0);
  const totalAdvance = students.reduce(
    (sum, s) => sum + (s.balance < 0 ? Math.abs(s.balance) : 0),
    0
  );
  const currentMonth = todayISO().slice(0, 7);
  const collectedThisMonth = payments
    .filter((p) => !p.voided && p.paidOn.startsWith(currentMonth))
    .reduce((sum, p) => sum + p.amount, 0);

  const lastBackupMs = appConfig?.lastBackupAt
    ? getCreatedAtMillis(appConfig.lastBackupAt, 0)
    : 0;
  const showBackupReminder =
    role === 'admin' &&
    appConfig !== null &&
    (!lastBackupMs || Date.now() - lastBackupMs > BACKUP_REMINDER_MAX_AGE_MS);

  const lastMonth = shiftMonthISO(currentMonth, -1);
  const isFirst5Days = new Date().getDate() <= 5;
  const lockedUntil = (appConfig?.lockedUntilMonth || '').trim();
  const showMonthLockHint =
    role === 'admin' &&
    Boolean(onOpenMonthLock) &&
    isFirst5Days &&
    (!lockedUntil || lockedUntil < lastMonth);

  return (
    <div className="space-y-5">
      {role === 'teacher' && onOpenLogClass && (
        <button
          type="button"
          onClick={onOpenLogClass}
          className="flex w-full min-h-[56px] items-center justify-center gap-2.5 rounded-2xl bg-[#00C896] px-5 py-3.5 text-[18px] md:text-lg font-bold text-white shadow-sm hover:bg-[#00b386] active:scale-[0.99] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-2"
        >
          <BookOpen className="h-6 w-6 shrink-0" />
          <span>{t.logTodaysClassButton}</span>
        </button>
      )}

      {showMonthLockHint && onOpenMonthLock && (
        <div className="flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-[#008c69]">
              <Lock className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[17px] md:text-base font-bold text-slate-900">
                {t.homeLockLastMonthTitle}
              </p>
              <p className="mt-0.5 text-[15px] md:text-sm text-slate-700">
                {t.homeLockLastMonthDesc.replace('{month}', formatMonthLabel(lastMonth, lang))}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenMonthLock}
            className="inline-flex w-full sm:w-auto min-h-[52px] md:min-h-[40px] shrink-0 items-center justify-center rounded-xl border border-emerald-300 bg-white px-4 py-2 text-[16px] md:text-sm font-semibold text-[#008c69] hover:bg-emerald-50 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
          >
            {t.homeLockLastMonthBtn}
          </button>
        </div>
      )}

      {showBackupReminder && (
        <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
              <DatabaseBackup className="h-5 w-5" />
            </div>
            <p className="text-[16px] md:text-base font-medium text-amber-950">
              {t.homeBackupReminderText}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenBackup}
            className="inline-flex w-full sm:w-auto min-h-[48px] md:min-h-[40px] shrink-0 items-center justify-center rounded-xl border border-amber-300 bg-white px-4 py-2 text-[16px] md:text-sm font-semibold text-amber-900 hover:bg-amber-100/70 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            {t.homeBackupReminderButton}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:gap-4">
        <div className="rounded-2xl bg-white p-4 shadow-sm border border-slate-100 lg:p-5">
          <p className="text-[17px] md:text-base font-medium text-slate-600">{t.totalStudents}</p>
          <p className="mt-1.5 text-[28px] leading-tight font-bold text-slate-900 tabular-nums md:text-2xl lg:text-3xl">
            {totalStudents}
          </p>
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-sm border border-slate-100 lg:p-5">
          <p className="text-[17px] md:text-base font-medium text-slate-600">{t.totalDues}</p>
          <p
            className={`mt-1.5 text-[28px] leading-tight font-bold tabular-nums md:text-2xl lg:text-3xl ${
              totalDues > 0 ? 'text-red-600' : 'text-slate-800'
            }`}
          >
            {formatRupees(totalDues)}
          </p>
          {totalAdvance > 0 && (
            <p className="mt-1 text-[15px] md:text-sm font-semibold text-emerald-700 tabular-nums">
              {t.advanceLabel} {formatRupees(totalAdvance)}
            </p>
          )}
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-sm border border-slate-100 lg:p-5">
          <p className="text-[17px] md:text-base font-medium text-slate-600">
            {t.collectedThisMonth}
          </p>
          <p className="mt-1.5 text-[28px] leading-tight font-bold text-emerald-700 tabular-nums md:text-2xl lg:text-3xl">
            {formatRupees(collectedThisMonth)}
          </p>
        </div>
      </div>

      <section>
        <h2 className="mb-3 text-[18px] md:text-lg font-bold text-slate-900">{t.classesHeading}</h2>

        {activeClasses.length === 0 ? (
          <div className="rounded-2xl bg-white p-4 md:p-6 text-center shadow-sm border border-slate-100">
            <FolderOpen className="mx-auto h-10 w-10 text-slate-300" />
            <h3 className="mt-3 text-[18px] md:text-lg font-bold text-slate-800">
              {t.noClassesTitle}
            </h3>
            <p className="mt-1 text-[17px] md:text-base text-slate-600">
              {role === 'admin' ? t.noClassesDescAdmin : t.noClassesDescTeacher}
            </p>
            {role === 'admin' && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="mt-4 inline-flex w-full md:w-auto min-h-[52px] md:min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#00C896] px-4 py-2.5 text-[17px] md:text-base font-semibold text-white hover:bg-[#00b386] active:scale-[0.99] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-2"
              >
                <Settings className="h-5 w-5" />
                <span>{t.goToSettings}</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 md:gap-3 lg:grid-cols-3 lg:gap-4">
            {activeClasses.map((cls) => {
              const classStudents = students.filter((s) => s.classId === cls.id);
              const classDues = classStudents.reduce(
                (sum, s) => sum + (s.balance > 0 ? s.balance : 0),
                0
              );
              const classAdvance = classStudents.reduce(
                (sum, s) => sum + (s.balance < 0 ? Math.abs(s.balance) : 0),
                0
              );

              return (
                <button
                  key={cls.id}
                  type="button"
                  onClick={() => onSelectClass(cls.id)}
                  className="flex w-full min-h-[72px] md:min-h-[68px] items-center justify-between gap-3 rounded-2xl bg-white p-4 md:px-4 md:py-3.5 text-left shadow-sm border border-slate-100 hover:border-emerald-300 hover:bg-emerald-50/20 active:scale-[0.99] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <p className="truncate text-[18px] md:text-lg font-bold text-slate-900">
                        {cls.name}
                      </p>
                      <SyncBadge hasPendingWrites={cls.hasPendingWrites} lang={lang} />
                    </div>
                    <p className="mt-0.5 text-[15px] md:text-base text-slate-600 tabular-nums">
                      {cls.studentCount} {t.studentsCountLabel}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right">
                      <p
                        className={`text-[18px] md:text-lg font-bold tabular-nums ${
                          classDues > 0 ? 'text-red-600' : 'text-slate-700'
                        }`}
                      >
                        {formatRupees(classDues)}
                      </p>
                      <p className="text-[15px] md:text-sm text-slate-500">{t.duesLabel}</p>
                      {classAdvance > 0 && (
                        <p className="text-[15px] md:text-sm font-semibold text-emerald-700 tabular-nums">
                          {t.advanceLabel} {formatRupees(classAdvance)}
                        </p>
                      )}
                    </div>
                    <ChevronRight className="h-5 w-5 text-slate-400" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
