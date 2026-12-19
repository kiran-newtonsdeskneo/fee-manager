import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Ban, Printer, X } from 'lucide-react';
import { ConfirmDialog } from '../ConfirmDialog';
import { LockedMonthBadge } from '../LockedMonthBadge';
import { LockedMonthOverrideDialog } from '../LockedMonthOverrideDialog';
import { SyncBadge } from '../SyncBadge';
import { TeacherDiaryPrintPortal } from './TeacherDiaryPrintPortal';
import { voidClassLog } from '../../data/ops';
import { getFriendlyErrorMessage, todayISO, translations } from '../../i18n/translations';
import { isMonthLocked } from '../../utils/reportCalculations';
import {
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
  normalizeLogPeriods,
  sortClassLogsNewestFirst,
} from '../../utils/teacherDiaryCalculations';

interface TeacherLogsViewProps {
  lang: Language;
  role: UserRole;
  uid: string;
  userName: string;
  classes: ClassDoc[];
  teachers: TeacherDoc[];
  classLogs: ClassLogDoc[];
  monthSkips: MonthSkipDoc[];
  appConfig: AppConfigDoc | null;
  initialMonth?: string;
  initialTeacherId?: string;
  onBack: () => void;
}

export const TeacherLogsView: React.FC<TeacherLogsViewProps> = ({
  lang,
  role,
  uid,
  userName,
  classes,
  teachers,
  classLogs,
  monthSkips,
  appConfig,
  initialMonth,
  initialTeacherId,
  onBack,
}) => {
  const t = translations[lang];
  const isAdmin = role === 'admin';
  const currentMonth = todayISO().slice(0, 7);

  const [month, setMonth] = useState(initialMonth || currentMonth);
  const [teacherFilter, setTeacherFilter] = useState(initialTeacherId || 'all');
  const [classFilter, setClassFilter] = useState('all');

  useEffect(() => {
    if (initialMonth) setMonth(initialMonth);
  }, [initialMonth]);

  useEffect(() => {
    if (initialTeacherId) setTeacherFilter(initialTeacherId);
  }, [initialTeacherId]);

  const [voidTarget, setVoidTarget] = useState<ClassLogDoc | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [voidConfirmOpen, setVoidConfirmOpen] = useState(false);
  const [voidLockOverrideOpen, setVoidLockOverrideOpen] = useState(false);
  const [voiding, setVoiding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lockedUntilMonth = appConfig?.lockedUntilMonth?.trim() || '';

  const classMap = useMemo(() => {
    const map = new Map<string, ClassDoc>();
    classes.forEach((c) => map.set(c.id, c));
    return map;
  }, [classes]);

  const teacherById = useMemo(() => {
    const map = new Map<string, TeacherDoc>();
    teachers.forEach((tr) => map.set(tr.id, tr));
    return map;
  }, [teachers]);

  const teacherByUid = useMemo(() => {
    const map = new Map<string, TeacherDoc>();
    teachers.forEach((tr) => {
      if (tr.userId) map.set(tr.userId, tr);
    });
    return map;
  }, [teachers]);

  const selfTeacher: TeacherDoc | null = useMemo(() => {
    if (isAdmin) return null;
    const matched = teachers.find((tr) => tr.userId === uid);
    if (matched) return matched;
    return {
      id: '',
      name: userName || t.roleTeacher,
      phone: '',
      userId: uid,
      active: true,
      payMode: 'per_class',
      ratePerClass: 0,
      monthlySalary: 0,
      schemaVersion: 1,
    };
  }, [isAdmin, teachers, uid, userName, t.roleTeacher]);

  const sortedTeachers = useMemo(
    () => [...teachers].sort((a, b) => a.name.localeCompare(b.name)),
    [teachers]
  );

  const sortedClasses = useMemo(
    () => [...classes].sort((a, b) => a.name.localeCompare(b.name)),
    [classes]
  );

  const resolveTeacherName = (log: ClassLogDoc): string => {
    if (log.teacherId && teacherById.has(log.teacherId)) {
      return teacherById.get(log.teacherId)!.name;
    }
    if (log.teacherUserId && teacherByUid.has(log.teacherUserId)) {
      return teacherByUid.get(log.teacherUserId)!.name;
    }
    if (!isAdmin) return userName || t.roleTeacher;
    return log.teacherUserId || '-';
  };

  const selectedAdminTeacher = useMemo(() => {
    if (!isAdmin || teacherFilter === 'all') return null;
    return teacherById.get(teacherFilter) || null;
  }, [isAdmin, teacherFilter, teacherById]);

  const filteredLogs = useMemo(() => {
    const base = classLogs.filter((log) => {
      if (month && !log.date.startsWith(month)) return false;
      if (!isAdmin) {
        if (log.teacherUserId !== uid && !(selfTeacher?.id && log.teacherId === selfTeacher.id)) {
          return false;
        }
      } else {
        if (teacherFilter !== 'all') {
          const filterTeacher = teacherById.get(teacherFilter);
          if (filterTeacher) {
            if (!doesLogBelongToTeacher(log, filterTeacher)) return false;
          } else if (log.teacherId !== teacherFilter) {
            return false;
          }
        }
        if (classFilter !== 'all' && log.classId !== classFilter) return false;
      }
      return true;
    });
    return sortClassLogsNewestFirst(base);
  }, [classLogs, month, isAdmin, uid, selfTeacher, teacherFilter, teacherById, classFilter]);

  const totals = useMemo(() => {
    const activeLogs = filteredLogs.filter((l) => !l.voided);
    const uniqueDays = new Set<string>();
    const perClass = new Map<string, { classId: string; className: string; periods: number }>();
    let totalPeriods = 0;

    for (const log of activeLogs) {
      const p = normalizeLogPeriods(log.periods);
      uniqueDays.add(log.date);
      totalPeriods += p;
      const existing = perClass.get(log.classId);
      if (existing) {
        existing.periods += p;
      } else {
        perClass.set(log.classId, {
          classId: log.classId,
          className: classMap.get(log.classId)?.name || '-',
          periods: p,
        });
      }
    }

    return {
      daysTaught: uniqueDays.size,
      totalPeriods,
      perClass: Array.from(perClass.values()).sort((a, b) =>
        a.className.localeCompare(b.className)
      ),
    };
  }, [filteredLogs, classMap]);

  const printableTeacher = isAdmin ? selectedAdminTeacher : selfTeacher;

  const openVoidModal = (log: ClassLogDoc) => {
    if (!isAdmin || log.voided) return;
    setVoidTarget(log);
    setVoidReason('');
    setVoidConfirmOpen(false);
    setError(null);
  };

  const handleVoidFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidReason.trim()) {
      setError(t.errVoidLogReasonRequired);
      return;
    }
    setVoidConfirmOpen(true);
  };

  const executeVoid = async (overrideReason?: string) => {
    if (!voidTarget || voiding) return;
    setVoiding(true);
    setError(null);
    try {
      await voidClassLog({
        classLog: voidTarget,
        reason: voidReason,
        teacherName: resolveTeacherName(voidTarget),
        className: classMap.get(voidTarget.classId)?.name || '',
        byUid: uid,
        role,
        lockedUntilMonth,
        allowLockedMonthOverride: Boolean(overrideReason),
        lockedMonthOverrideReason: overrideReason,
      });
      setVoidConfirmOpen(false);
      setVoidLockOverrideOpen(false);
      setVoidTarget(null);
      setVoidReason('');
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
      setVoidConfirmOpen(false);
      setVoidLockOverrideOpen(false);
    } finally {
      setVoiding(false);
    }
  };

  const handleConfirmVoid = () => {
    if (!voidTarget) return;
    if (isMonthLocked(voidTarget.date, lockedUntilMonth)) {
      setVoidConfirmOpen(false);
      setVoidLockOverrideOpen(true);
      return;
    }
    void executeVoid();
  };

  return (
    <>
      <div className="space-y-5 pb-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex min-h-[52px] md:min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[17px] md:text-base font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
            >
              <ArrowLeft className="h-5 w-5" />
              <span>{t.backButton}</span>
            </button>
            <h2 className="truncate text-[22px] md:text-xl font-bold text-slate-900">
              {isAdmin ? t.reportsClassLogsAdminTitle : t.reportsMyLogsTitle}
            </h2>
          </div>

          {printableTeacher && month && (
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex w-full sm:w-auto min-h-[52px] md:min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#00C896] px-4 py-2 text-[17px] md:text-base font-bold text-white shadow-sm hover:bg-[#00b386]"
            >
              <Printer className="h-5 w-5" />
              <span>{t.printDiaryButton}</span>
            </button>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[17px] md:text-base font-medium text-red-700"
          >
            {error}
          </div>
        )}

        {/* Filters */}
        <section className="rounded-2xl border border-slate-100 bg-white p-4 md:p-5 shadow-sm">
          <div
            className={`grid grid-cols-1 gap-4 ${
              isAdmin ? 'md:grid-cols-3' : 'md:grid-cols-1 md:max-w-xs'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="logs-month"
                  className="block text-[17px] md:text-base font-semibold text-slate-800"
                >
                  {t.selectMonthLabel}
                </label>
                {isMonthLocked(month, lockedUntilMonth) && <LockedMonthBadge lang={lang} />}
              </div>
              <input
                id="logs-month"
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 tabular-nums focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
              />
            </div>

            {isAdmin && (
              <>
                <div>
                  <label
                    htmlFor="logs-teacher-filter"
                    className="block text-[17px] md:text-base font-semibold text-slate-800"
                  >
                    {t.logTeacherLabel}
                  </label>
                  <select
                    id="logs-teacher-filter"
                    value={teacherFilter}
                    onChange={(e) => setTeacherFilter(e.target.value)}
                    className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
                  >
                    <option value="all">{t.allTeachersFilter}</option>
                    {sortedTeachers.map((tr) => (
                      <option key={tr.id} value={tr.id}>
                        {tr.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="logs-class-filter"
                    className="block text-[17px] md:text-base font-semibold text-slate-800"
                  >
                    {t.classLabel}
                  </label>
                  <select
                    id="logs-class-filter"
                    value={classFilter}
                    onChange={(e) => setClassFilter(e.target.value)}
                    className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
                  >
                    <option value="all">{t.allClasses}</option>
                    {sortedClasses.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        {cls.name}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}
          </div>
        </section>

        {/* Totals */}
        <section className="rounded-2xl border border-slate-100 bg-white p-4 md:p-5 shadow-sm space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
              <p className="text-[15px] md:text-sm font-medium text-slate-600">
                {t.daysTaughtLabel}
              </p>
              <p className="mt-1 text-[24px] md:text-2xl font-bold text-slate-900 tabular-nums">
                {totals.daysTaught}
              </p>
            </div>
            <div className="rounded-xl bg-emerald-50/70 p-3.5 border border-emerald-100">
              <p className="text-[15px] md:text-sm font-medium text-emerald-900">
                {t.totalPeriodsLabel}
              </p>
              <p className="mt-1 text-[24px] md:text-2xl font-bold text-emerald-800 tabular-nums">
                {totals.totalPeriods}
              </p>
            </div>
          </div>

          {totals.perClass.length > 0 && (
            <div className="border-t border-slate-100 pt-3">
              <p className="mb-2 text-[15px] md:text-sm font-semibold text-slate-600">
                {t.perClassCountHeading}
              </p>
              <div className="flex flex-wrap gap-2">
                {totals.perClass.map((pc) => (
                  <div
                    key={pc.classId}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-[15px] md:text-sm tabular-nums"
                  >
                    <span className="font-semibold text-slate-800">{pc.className}:</span>{' '}
                    <span className="font-bold text-slate-900">{pc.periods}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Logs List */}
        {filteredLogs.length === 0 ? (
          <div className="rounded-2xl border border-slate-100 bg-white p-6 text-center shadow-sm">
            <p className="text-[17px] md:text-base text-slate-600">{t.noLogsFoundText}</p>
          </div>
        ) : (
          <section className="rounded-2xl border border-slate-100 bg-white shadow-sm overflow-hidden">
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="py-3 px-4 font-semibold">{t.logDateLabel}</th>
                    <th className="py-3 px-4 font-semibold">{t.classLabel}</th>
                    {isAdmin && <th className="py-3 px-4 font-semibold">{t.teacherColumn}</th>}
                    <th className="py-3 px-4 font-semibold">{t.subjectColumn}</th>
                    <th className="py-3 px-4 text-right font-semibold">{t.periodsColumn}</th>
                    <th className="py-3 px-4 font-semibold">{t.noteColumn}</th>
                    {isAdmin && <th className="py-3 px-4 text-right font-semibold">{t.actionsColumn}</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLogs.map((log) => {
                    const clsName = classMap.get(log.classId)?.name || '-';
                    const teacherName = resolveTeacherName(log);
                    const periodsVal = normalizeLogPeriods(log.periods);
                    return (
                      <tr key={log.id} className={log.voided ? 'bg-slate-50/70 opacity-75' : ''}>
                        <td className="py-3 px-4 whitespace-nowrap tabular-nums">
                          <div className="flex items-center gap-2">
                            <span
                              className={`font-semibold ${
                                log.voided ? 'line-through text-slate-500' : 'text-slate-900'
                              }`}
                            >
                              {formatDateDDMMYYYY(log.date)}
                            </span>
                            <SyncBadge hasPendingWrites={log.hasPendingWrites} lang={lang} />
                            {isMonthLocked(log.date, lockedUntilMonth) && (
                              <LockedMonthBadge lang={lang} />
                            )}
                          </div>
                        </td>
                        <td
                          className={`py-3 px-4 ${
                            log.voided ? 'line-through text-slate-500' : 'font-medium text-slate-900'
                          }`}
                        >
                          {clsName}
                        </td>
                        {isAdmin && (
                          <td
                            className={`py-3 px-4 ${
                              log.voided ? 'line-through text-slate-500' : 'text-slate-800'
                            }`}
                          >
                            {teacherName}
                          </td>
                        )}
                        <td
                          className={`py-3 px-4 ${
                            log.voided ? 'line-through text-slate-500' : 'text-slate-700'
                          }`}
                        >
                          {log.subject || '—'}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-bold tabular-nums ${
                            log.voided ? 'line-through text-slate-500' : 'text-slate-900'
                          }`}
                        >
                          {periodsVal}
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          {log.voided ? (
                            <span className="text-red-700 font-medium">
                              {t.cancelledLabel}
                              {log.voidReason ? ` · ${log.voidReason}` : ''}
                            </span>
                          ) : (
                            log.note || '—'
                          )}
                        </td>
                        {isAdmin && (
                          <td className="py-3 px-4 text-right">
                            {!log.voided && (
                              <button
                                type="button"
                                onClick={() => openVoidModal(log)}
                                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-sm font-semibold text-red-700 hover:bg-red-100"
                              >
                                <Ban className="h-4 w-4" />
                                <span>{t.voidButton}</span>
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards (360px safe) */}
            <div className="divide-y divide-slate-100 md:hidden">
              {filteredLogs.map((log) => {
                const clsName = classMap.get(log.classId)?.name || '-';
                const teacherName = resolveTeacherName(log);
                const periodsVal = normalizeLogPeriods(log.periods);
                return (
                  <div
                    key={log.id}
                    className={`p-4 space-y-2 ${log.voided ? 'bg-slate-50 opacity-80' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`text-[18px] font-bold tabular-nums ${
                              log.voided ? 'line-through text-slate-500' : 'text-slate-900'
                            }`}
                          >
                            {formatDateDDMMYYYY(log.date)}
                          </span>
                          <SyncBadge hasPendingWrites={log.hasPendingWrites} lang={lang} />
                          {isMonthLocked(log.date, lockedUntilMonth) && (
                            <LockedMonthBadge lang={lang} />
                          )}
                        </div>
                        <p
                          className={`mt-0.5 text-[16px] font-semibold ${
                            log.voided ? 'line-through text-slate-500' : 'text-slate-800'
                          }`}
                        >
                          {clsName}
                          {isAdmin ? ` · ${teacherName}` : ''}
                        </p>
                      </div>

                      <div className="shrink-0 text-right">
                        <span
                          className={`inline-block rounded-lg border px-2.5 py-1 text-[16px] font-bold tabular-nums ${
                            log.voided
                              ? 'border-slate-200 bg-slate-100 line-through text-slate-500'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          }`}
                        >
                          {periodsVal} {t.periodsColumn}
                        </span>
                      </div>
                    </div>

                    {(log.subject || log.note) && (
                      <p
                        className={`text-[15px] ${
                          log.voided ? 'line-through text-slate-500' : 'text-slate-600'
                        }`}
                      >
                        {[log.subject, log.note].filter(Boolean).join(' · ')}
                      </p>
                    )}

                    {log.voided && (
                      <p className="text-[15px] font-semibold text-red-700">
                        {t.cancelledLabel}
                        {log.voidReason ? `: ${log.voidReason}` : ''}
                      </p>
                    )}

                    {isAdmin && !log.voided && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => openVoidModal(log)}
                          className="inline-flex w-full min-h-[52px] items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-[17px] font-semibold text-red-700 hover:bg-red-100"
                        >
                          <Ban className="h-5 w-5" />
                          <span>{t.voidButton}</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {/* Void Log Modal */}
      {voidTarget && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-white overflow-y-auto md:items-center md:justify-center md:bg-slate-900/50 md:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !voiding) setVoidTarget(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full min-h-full px-4 py-4 md:min-h-0 md:max-w-md md:rounded-2xl md:bg-white md:p-6 md:shadow-xl"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-[22px] md:text-xl font-bold text-slate-900">
                {t.voidClassLogTitle}
              </h3>
              <button
                type="button"
                disabled={voiding}
                onClick={() => setVoidTarget(null)}
                aria-label={t.closeButton}
                className="flex h-12 w-12 md:h-11 md:w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleVoidFormSubmit} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="void-log-reason"
                  className="block text-[17px] md:text-base font-semibold text-slate-800"
                >
                  {t.voidReasonInputLabel} *
                </label>
                <input
                  id="void-log-reason"
                  type="text"
                  required
                  value={voidReason}
                  placeholder={t.voidReasonPlaceholder}
                  onChange={(e) => setVoidReason(e.target.value)}
                  className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-200"
                />
              </div>

              <div className="flex flex-col-reverse gap-3 pt-2 md:flex-row">
                <button
                  type="button"
                  disabled={voiding}
                  onClick={() => setVoidTarget(null)}
                  className="w-full md:flex-1 min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-4 py-3 text-[17px] md:text-base font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {t.cancelButton}
                </button>
                <button
                  type="submit"
                  disabled={voiding}
                  className="w-full md:flex-1 min-h-[52px] md:min-h-[48px] rounded-xl bg-red-600 px-4 py-3 text-[17px] md:text-base font-bold text-white hover:bg-red-700"
                >
                  {t.continueToConfirmButton}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={voidConfirmOpen}
        title={t.voidClassLogTitle}
        description={
          voidTarget
            ? t.voidClassLogDesc
                .replace('{id}', voidTarget.id)
                .replace('{date}', formatDateDDMMYYYY(voidTarget.date))
            : ''
        }
        confirmLabel={t.voidButton}
        cancelLabel={t.cancelButton}
        destructive
        loading={voiding}
        onConfirm={handleConfirmVoid}
        onCancel={() => setVoidConfirmOpen(false)}
      />

      <LockedMonthOverrideDialog
        open={voidLockOverrideOpen}
        lang={lang}
        lockedUntilMonth={lockedUntilMonth}
        description={
          voidTarget
            ? t.voidClassLogDesc
                .replace('{id}', voidTarget.id)
                .replace('{date}', formatDateDDMMYYYY(voidTarget.date))
            : ''
        }
        loading={voiding}
        onConfirm={(overrideReason) => void executeVoid(overrideReason)}
        onCancel={() => setVoidLockOverrideOpen(false)}
      />

      <TeacherDiaryPrintPortal
        lang={lang}
        appConfig={appConfig}
        teacher={printableTeacher}
        month={month}
        classLogs={classLogs}
        classes={classes}
        monthSkips={monthSkips}
      />
    </>
  );
};
