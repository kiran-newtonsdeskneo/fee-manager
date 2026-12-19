import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Printer } from 'lucide-react';
import { LockedMonthBadge } from '../LockedMonthBadge';
import { TeacherDiaryPrintPortal } from './TeacherDiaryPrintPortal';
import { formatRupees, todayISO, translations } from '../../i18n/translations';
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
import {
  TeacherMonthDiarySummary,
  computeTeacherMonthDiarySummary,
  doesLogBelongToTeacher,
} from '../../utils/teacherDiaryCalculations';

interface TeacherSummaryReportViewProps {
  lang: Language;
  role: UserRole;
  classes: ClassDoc[];
  teachers: TeacherDoc[];
  classLogs: ClassLogDoc[];
  monthSkips: MonthSkipDoc[];
  appConfig: AppConfigDoc | null;
  onBack: () => void;
}

export const TeacherSummaryReportView: React.FC<TeacherSummaryReportViewProps> = ({
  lang,
  role,
  classes,
  teachers,
  classLogs,
  monthSkips,
  appConfig,
  onBack,
}) => {
  const t = translations[lang];
  const currentMonth = todayISO().slice(0, 7);
  const [month, setMonth] = useState(currentMonth);
  const [printRequest, setPrintRequest] = useState<{
    teacher: TeacherDoc;
    seq: number;
  } | null>(null);

  useEffect(() => {
    if (!printRequest) return;
    const timer = window.setTimeout(() => {
      window.print();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [printRequest]);

  const rows = useMemo<TeacherMonthDiarySummary[]>(() => {
    const monthLogs = classLogs.filter((l) => !l.voided && l.date.startsWith(month));
    const includedTeachers = teachers
      .filter((tr) => tr.active || monthLogs.some((l) => doesLogBelongToTeacher(l, tr)))
      .sort((a, b) => a.name.localeCompare(b.name));

    return includedTeachers.map((teacher) =>
      computeTeacherMonthDiarySummary({
        teacher,
        month,
        classLogs,
        classes,
        monthSkips,
      })
    );
  }, [teachers, classLogs, classes, monthSkips, month]);

  if (role !== 'admin') return null;

  return (
    <>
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
            {t.reportsTeacherSummaryTitle}
          </h2>
        </div>

        <section className="rounded-2xl border border-slate-100 bg-white p-4 md:p-5 shadow-sm">
          <div className="max-w-xs">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="tsum-month"
                className="block text-[17px] md:text-base font-semibold text-slate-800"
              >
                {t.selectMonthLabel}
              </label>
              {isMonthLocked(month, appConfig?.lockedUntilMonth) && (
                <LockedMonthBadge lang={lang} />
              )}
            </div>
            <input
              id="tsum-month"
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 tabular-nums focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
            />
          </div>
        </section>

        {rows.length === 0 ? (
          <div className="rounded-2xl border border-slate-100 bg-white p-6 text-center shadow-sm">
            <p className="text-[17px] md:text-base text-slate-600">{t.noTeachersText}</p>
          </div>
        ) : (
          <section className="rounded-2xl border border-slate-100 bg-white shadow-sm overflow-hidden">
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="py-3 px-4 font-semibold">{t.teacherColumn}</th>
                    <th className="py-3 px-4 text-right font-semibold">{t.daysTaughtLabel}</th>
                    <th className="py-3 px-4 text-right font-semibold">{t.totalPeriodsLabel}</th>
                    <th className="py-3 px-4 font-semibold">{t.perClassCountHeading}</th>
                    <th className="py-3 px-4 text-right font-semibold">{t.payablePreviewLabel}</th>
                    <th className="py-3 px-4 text-right font-semibold">{t.actionsColumn}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((r) => (
                    <tr key={r.teacher.id}>
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {r.teacher.name}
                        {!r.teacher.active ? ` (${t.inactiveLabel})` : ''}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold tabular-nums text-slate-800">
                        {r.daysTaught}
                      </td>
                      <td className="py-3 px-4 text-right font-bold tabular-nums text-slate-900">
                        {r.totalPeriods}
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        {r.perClass.length === 0 ? (
                          <span className="text-slate-400">{t.noLogsShort}</span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {r.perClass.map((pc) => (
                              <span
                                key={pc.classId}
                                className={`rounded-md border px-2 py-0.5 text-xs tabular-nums ${
                                  pc.skipped
                                    ? 'border-amber-200 bg-amber-50 text-amber-800'
                                    : 'border-slate-200 bg-slate-50 text-slate-700'
                                }`}
                              >
                                {pc.className}: <strong>{pc.periods}</strong>
                                {pc.skipped ? ` (${t.skippedClassTag})` : ''}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-bold tabular-nums text-emerald-700">
                        {formatRupees(r.payableAmount)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setPrintRequest((prev) => ({
                              teacher: r.teacher,
                              seq: (prev?.seq ?? 0) + 1,
                            }))
                          }
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Printer className="h-4 w-4" />
                          <span>A4</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="divide-y divide-slate-100 md:hidden">
              {rows.map((r) => (
                <div key={r.teacher.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[18px] font-bold text-slate-900">
                        {r.teacher.name}
                        {!r.teacher.active ? ` (${t.inactiveLabel})` : ''}
                      </p>
                      <p className="mt-0.5 text-[15px] text-slate-600 tabular-nums">
                        {t.daysTaughtLabel}: {r.daysTaught} · {t.totalPeriodsLabel}: {r.totalPeriods}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[18px] font-bold text-emerald-700 tabular-nums">
                        {formatRupees(r.payableAmount)}
                      </p>
                      <p className="text-[14px] text-slate-500">{t.payablePreviewLabel}</p>
                    </div>
                  </div>

                  {r.perClass.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {r.perClass.map((pc) => (
                        <span
                          key={pc.classId}
                          className={`rounded-md border px-2.5 py-1 text-[14px] tabular-nums ${
                            pc.skipped
                              ? 'border-amber-200 bg-amber-50 text-amber-800'
                              : 'border-slate-200 bg-slate-50 text-slate-700'
                          }`}
                        >
                          {pc.className}: <strong>{pc.periods}</strong>
                          {pc.skipped ? ` (${t.skippedClassTag})` : ''}
                        </span>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      setPrintRequest((prev) => ({
                        teacher: r.teacher,
                        seq: (prev?.seq ?? 0) + 1,
                      }))
                    }
                    className="inline-flex w-full min-h-[52px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-[17px] font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Printer className="h-5 w-5" />
                    <span>{t.printDiaryButton}</span>
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      <TeacherDiaryPrintPortal
        lang={lang}
        appConfig={appConfig}
        teacher={printRequest?.teacher || null}
        month={month}
        classLogs={classLogs}
        classes={classes}
        monthSkips={monthSkips}
      />
    </>
  );
};
