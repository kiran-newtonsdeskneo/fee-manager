import React, { useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, CheckCircle2, Minus, Plus } from 'lucide-react';
import { ConfirmDialog } from '../ConfirmDialog';
import { LockedMonthBadge } from '../LockedMonthBadge';
import { LockedMonthOverrideDialog } from '../LockedMonthOverrideDialog';
import { SyncBadge } from '../SyncBadge';
import { createClassLog } from '../../data/ops';
import { getFriendlyErrorMessage, todayISO, translations } from '../../i18n/translations';
import {
  APP_VERSION,
  AppConfigDoc,
  ClassDoc,
  ClassLogDoc,
  Language,
  MonthSkipDoc,
  TeacherDoc,
  UserRole,
} from '../../types';
import { formatDateDDMMYYYY } from '../../utils/numberToWords';
import {
  doesLogBelongToTeacher,
  isClassMonthSkipped,
  shiftDaysISO,
} from '../../utils/teacherDiaryCalculations';

interface ClassLogEntryViewProps {
  lang: Language;
  role: UserRole;
  uid: string;
  userName: string;
  userClassIds: string[];
  classes: ClassDoc[];
  teachers: TeacherDoc[];
  classLogs: ClassLogDoc[];
  monthSkips: MonthSkipDoc[];
  appConfig: AppConfigDoc | null;
  onBack: () => void;
  onOpenMyLogs: () => void;
}

export const ClassLogEntryView: React.FC<ClassLogEntryViewProps> = ({
  lang,
  role,
  uid,
  userName,
  userClassIds,
  classes,
  teachers,
  classLogs,
  monthSkips,
  appConfig,
  onBack,
  onOpenMyLogs,
}) => {
  const t = translations[lang];
  const isAdmin = role === 'admin';
  const today = todayISO();
  const minTeacherDate = shiftDaysISO(today, -7);

  const selectableClasses = useMemo(() => {
    return classes
      .filter((c) => {
        if (!c.active) return false;
        if (isAdmin) return true;
        return userClassIds.includes(c.id);
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [classes, isAdmin, userClassIds]);

  const activeTeachers = useMemo(
    () => teachers.filter((tr) => tr.active).sort((a, b) => a.name.localeCompare(b.name)),
    [teachers]
  );

  const selfTeacher = useMemo(
    () => teachers.find((tr) => tr.userId === uid) || null,
    [teachers, uid]
  );

  const [date, setDate] = useState(today);
  const [classId, setClassId] = useState<string>(() => selectableClasses[0]?.id || '');
  const [teacherId, setTeacherId] = useState<string>(() =>
    isAdmin ? activeTeachers[0]?.id || '' : selfTeacher?.id || ''
  );
  const [subject, setSubject] = useState('');
  const [periods, setPeriods] = useState(1);
  const [note, setNote] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedLogId, setSavedLogId] = useState<string | null>(null);
  const [savedLogSnapshot, setSavedLogSnapshot] = useState<ClassLogDoc | null>(null);

  const [duplicateConfirmOpen, setDuplicateConfirmOpen] = useState(false);
  const [lockedConfirmOpen, setLockedConfirmOpen] = useState(false);
  const [lockedOverrideReason, setLockedOverrideReason] = useState('');

  const effectiveClassId =
    selectableClasses.some((c) => c.id === classId) ? classId : selectableClasses[0]?.id || '';
  const effectiveTeacher = isAdmin
    ? activeTeachers.find((tr) => tr.id === teacherId) || activeTeachers[0] || null
    : selfTeacher;

  const selectedMonth = date ? date.slice(0, 7) : '';
  const selectedClassDoc = selectableClasses.find((c) => c.id === effectiveClassId) || null;

  const isSkippedMonth =
    Boolean(effectiveClassId && selectedMonth) &&
    isClassMonthSkipped(monthSkips, effectiveClassId, selectedMonth);

  const lockedUntilMonth = appConfig?.lockedUntilMonth || '';
  const isMonthLocked = Boolean(
    lockedUntilMonth &&
      /^\d{4}-\d{2}$/.test(lockedUntilMonth) &&
      selectedMonth &&
      selectedMonth <= lockedUntilMonth
  );

  const versionBlocked = Boolean(appConfig && APP_VERSION < appConfig.minVersion);

  const teacherProfileUnavailable = !isAdmin && (!selfTeacher || !selfTeacher.active);
  const adminNoTeachers = isAdmin && activeTeachers.length === 0;

  const liveSavedLog = savedLogId
    ? classLogs.find((l) => l.id === savedLogId) || savedLogSnapshot
    : null;

  const hasDuplicateToday = useMemo(() => {
    if (!effectiveClassId || !date) return false;
    return classLogs.some((log) => {
      if (log.voided || log.date !== date || log.classId !== effectiveClassId) return false;
      if (effectiveTeacher) {
        return doesLogBelongToTeacher(log, effectiveTeacher);
      }
      return Boolean(uid && log.teacherUserId === uid);
    });
  }, [classLogs, effectiveClassId, date, effectiveTeacher, uid]);

  const executeSave = async (allowLockedOverride: boolean, overrideReason?: string) => {
    if (saving) return;
    if (!effectiveClassId || !selectedClassDoc) {
      setError(t.errRequiredFields);
      return;
    }

    const resolvedTeacherId = effectiveTeacher?.id || '';
    const resolvedTeacherUserId = isAdmin ? effectiveTeacher?.userId || '' : uid;
    const resolvedTeacherName = effectiveTeacher?.name || userName || t.roleTeacher;

    setSaving(true);
    setError(null);
    try {
      const created = await createClassLog({
        date,
        classId: effectiveClassId,
        teacherId: resolvedTeacherId,
        teacherUserId: resolvedTeacherUserId,
        teacherName: resolvedTeacherName,
        className: selectedClassDoc.name,
        subject,
        periods,
        note,
        byUid: uid,
        role,
        monthSkips,
        lockedUntilMonth,
        allowLockedMonthOverride: allowLockedOverride,
        lockedMonthOverrideReason: overrideReason ?? lockedOverrideReason,
      });
      setSavedLogId(created.id);
      setSavedLogSnapshot(created);
      setSubject('');
      setPeriods(1);
      setNote('');
      setLockedOverrideReason('');
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError(null);

    if (versionBlocked) {
      setError(t.errUpdateRequired);
      return;
    }
    if (teacherProfileUnavailable) {
      setError(t.errNoTeacherProfile);
      return;
    }
    if (adminNoTeachers || (isAdmin && !effectiveTeacher)) {
      setError(t.errNoActiveTeachers);
      return;
    }
    if (!effectiveClassId) {
      setError(t.errRequiredFields);
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today) {
      setError(t.errFutureLogDate);
      return;
    }
    if (!isAdmin && date < minTeacherDate) {
      setError(t.errTeacherOldLogDate);
      return;
    }
    if (isSkippedMonth) {
      setError(t.classMonthSkippedErr.replace('{month}', selectedMonth));
      return;
    }
    if (isMonthLocked) {
      if (!isAdmin) {
        setError(t.lockedLogMonthTeacherErr.replace('{month}', lockedUntilMonth));
        return;
      }
      setLockedConfirmOpen(true);
      return;
    }
    if (hasDuplicateToday) {
      setDuplicateConfirmOpen(true);
      return;
    }

    void executeSave(false);
  };

  const handleResetForAnother = () => {
    setSavedLogId(null);
    setSavedLogSnapshot(null);
    setError(null);
  };

  const savedClassName = liveSavedLog
    ? classes.find((c) => c.id === liveSavedLog.classId)?.name || '-'
    : '';

  return (
    <div className="space-y-5 pb-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[52px] md:min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[17px] md:text-base font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
        >
          <ArrowLeft className="h-5 w-5" />
          <span>{t.backButton}</span>
        </button>
        <h2 className="truncate text-[22px] md:text-xl font-bold text-slate-900">
          {t.reportsClassLogTitle}
        </h2>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[17px] md:text-base font-medium text-red-700"
        >
          {error}
        </div>
      )}

      {liveSavedLog ? (
        <section className="rounded-2xl border border-emerald-200 bg-white p-4 md:p-6 shadow-sm space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#00A87E]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <h3 className="text-[18px] md:text-lg font-bold text-slate-900">
                  {t.classLogSavedToast}
                </h3>
                <p className="text-[15px] md:text-sm text-slate-600 tabular-nums">
                  {formatDateDDMMYYYY(liveSavedLog.date)} · {savedClassName} ·{' '}
                  {liveSavedLog.periods} {t.periodsColumn}
                </p>
              </div>
            </div>
            <div className="inline-flex items-center gap-1.5 shrink-0 text-[14px] md:text-xs font-semibold text-slate-600">
              <SyncBadge hasPendingWrites={liveSavedLog.hasPendingWrites} lang={lang} />
              <span>
                {liveSavedLog.hasPendingWrites ? t.pendingSyncBadge : t.savedSyncedBadge}
              </span>
            </div>
          </div>

          {liveSavedLog.subject && (
            <p className="text-[15px] md:text-sm text-slate-700">
              <span className="font-semibold">{t.subjectColumn}:</span> {liveSavedLog.subject}
            </p>
          )}

          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={handleResetForAnother}
              className="inline-flex w-full sm:flex-1 min-h-[52px] md:min-h-[48px] items-center justify-center rounded-xl bg-[#00C896] px-5 py-3 text-[17px] md:text-base font-bold text-white shadow-sm hover:bg-[#00b386]"
            >
              {t.logAnotherButton}
            </button>
            <button
              type="button"
              onClick={onOpenMyLogs}
              className="inline-flex w-full sm:flex-1 min-h-[52px] md:min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-[17px] md:text-base font-semibold text-slate-700 hover:bg-slate-50"
            >
              <BookOpen className="h-5 w-5" />
              <span>{isAdmin ? t.reportsClassLogsAdminTitle : t.reportsMyLogsTitle}</span>
            </button>
          </div>
        </section>
      ) : (
        <section className="rounded-2xl border border-slate-100 bg-white p-4 md:p-5 shadow-sm">
          {selectableClasses.length === 0 ? (
            <p className="text-[17px] md:text-base text-slate-600">
              {isAdmin ? t.noClassesTitle : t.noAssignedClasses}
            </p>
          ) : adminNoTeachers ? (
            <p className="text-[17px] md:text-base text-amber-800">{t.errNoActiveTeachers}</p>
          ) : teacherProfileUnavailable ? (
            <p className="text-[17px] md:text-base text-red-700">{t.errNoTeacherProfile}</p>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {/* Date */}
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="log-date"
                      className="block text-[17px] md:text-base font-semibold text-slate-800"
                    >
                      {t.logDateLabel} *
                    </label>
                    {isMonthLocked && <LockedMonthBadge lang={lang} />}
                  </div>
                  <input
                    id="log-date"
                    type="date"
                    required
                    value={date}
                    min={isAdmin ? undefined : minTeacherDate}
                    max={today}
                    onChange={(e) => {
                      setDate(e.target.value);
                      setLockedOverrideReason('');
                      setError(null);
                    }}
                    className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 tabular-nums focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
                  />
                </div>

                {/* Class */}
                <div>
                  <label
                    htmlFor="log-class"
                    className="block text-[17px] md:text-base font-semibold text-slate-800"
                  >
                    {t.classLabel} *
                  </label>
                  <select
                    id="log-class"
                    value={effectiveClassId}
                    onChange={(e) => {
                      setClassId(e.target.value);
                      setError(null);
                    }}
                    className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
                  >
                    {selectableClasses.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        {cls.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {/* Teacher */}
                <div>
                  <label
                    htmlFor="log-teacher"
                    className="block text-[17px] md:text-base font-semibold text-slate-800"
                  >
                    {t.logTeacherLabel} *
                  </label>
                  {isAdmin ? (
                    <select
                      id="log-teacher"
                      value={effectiveTeacher?.id || ''}
                      onChange={(e) => setTeacherId(e.target.value)}
                      className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
                    >
                      {activeTeachers.map((tr) => (
                        <option key={tr.id} value={tr.id}>
                          {tr.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div
                      id="log-teacher"
                      className="mt-1.5 flex min-h-[52px] md:min-h-[48px] items-center rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[17px] md:text-base font-semibold text-slate-800"
                    >
                      {selfTeacher?.name || userName}
                    </div>
                  )}
                </div>

                {/* Periods stepper 1-5 */}
                <div>
                  <span className="block text-[17px] md:text-base font-semibold text-slate-800">
                    {t.logPeriodsLabel} *
                  </span>
                  <div className="mt-1.5 flex items-center gap-3">
                    <button
                      type="button"
                      disabled={periods <= 1}
                      onClick={() => setPeriods((p) => Math.max(1, p - 1))}
                      aria-label="-"
                      className="flex h-[52px] w-[52px] md:h-[48px] md:w-[48px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
                    >
                      <Minus className="h-5 w-5" />
                    </button>
                    <div className="flex min-h-[52px] md:min-h-[48px] flex-1 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-4 text-[20px] md:text-lg font-extrabold text-slate-900 tabular-nums">
                      {periods}
                    </div>
                    <button
                      type="button"
                      disabled={periods >= 5}
                      onClick={() => setPeriods((p) => Math.min(5, p + 1))}
                      aria-label="+"
                      className="flex h-[52px] w-[52px] md:h-[48px] md:w-[48px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
                    >
                      <Plus className="h-5 w-5" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {/* Subject */}
                <div>
                  <label
                    htmlFor="log-subject"
                    className="block text-[17px] md:text-base font-semibold text-slate-800"
                  >
                    {t.logSubjectLabel}
                  </label>
                  <input
                    id="log-subject"
                    type="text"
                    value={subject}
                    placeholder={t.logSubjectPlaceholder}
                    onChange={(e) => setSubject(e.target.value)}
                    className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
                  />
                </div>

                {/* Note */}
                <div>
                  <label
                    htmlFor="log-note"
                    className="block text-[17px] md:text-base font-semibold text-slate-800"
                  >
                    {t.noteOptionalLabel}
                  </label>
                  <input
                    id="log-note"
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
                  />
                </div>
              </div>

              {isSkippedMonth && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[15px] md:text-sm font-medium text-red-700">
                  {t.classMonthSkippedErr.replace('{month}', selectedMonth)}
                </div>
              )}

              {isMonthLocked && !isAdmin && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[15px] md:text-sm font-medium text-red-700">
                  {t.lockedLogMonthTeacherErr.replace('{month}', lockedUntilMonth)}
                </div>
              )}

              <button
                type="submit"
                disabled={saving || versionBlocked || isSkippedMonth || (!isAdmin && isMonthLocked)}
                className="w-full min-h-[52px] md:min-h-[48px] rounded-xl bg-[#00C896] px-5 py-3 text-[17px] md:text-base font-bold text-white shadow-sm hover:bg-[#00b386] active:scale-[0.99] transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-2"
              >
                {saving ? t.savingButton : t.saveClassLogButton}
              </button>
            </form>
          )}
        </section>
      )}

      <ConfirmDialog
        open={duplicateConfirmOpen}
        title={t.duplicateLogWarningTitle}
        description={t.duplicateLogWarningDesc}
        confirmLabel={t.duplicateLogAddButton}
        cancelLabel={t.cancelButton}
        loading={saving}
        onConfirm={() => {
          setDuplicateConfirmOpen(false);
          void executeSave(Boolean(lockedOverrideReason), lockedOverrideReason);
        }}
        onCancel={() => setDuplicateConfirmOpen(false)}
      />

      <LockedMonthOverrideDialog
        open={lockedConfirmOpen}
        lang={lang}
        lockedUntilMonth={lockedUntilMonth}
        description={t.lockedLogOverrideDesc.replace('{month}', lockedUntilMonth)}
        loading={saving}
        onConfirm={(overrideReasonText) => {
          setLockedConfirmOpen(false);
          setLockedOverrideReason(overrideReasonText);
          if (hasDuplicateToday) {
            setDuplicateConfirmOpen(true);
          } else {
            void executeSave(true, overrideReasonText);
          }
        }}
        onCancel={() => setLockedConfirmOpen(false)}
      />
    </div>
  );
};
