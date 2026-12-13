import React, { useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { todayISO, translations } from '../../i18n/translations';
import { ClassDoc, ClassLogDoc, Language, TeacherDoc, UserRole } from '../../types';
import { computeClassShareReport } from '../../utils/teacherDiaryCalculations';

interface ClassShareReportViewProps {
  lang: Language;
  role: UserRole;
  classes: ClassDoc[];
  teachers: TeacherDoc[];
  classLogs: ClassLogDoc[];
  onBack: () => void;
}

export const ClassShareReportView: React.FC<ClassShareReportViewProps> = ({
  lang,
  role,
  classes,
  teachers,
  classLogs,
  onBack,
}) => {
  const t = translations[lang];
  const currentMonth = todayISO().slice(0, 7);
  const [month, setMonth] = useState(currentMonth);

  const reportRows = useMemo(
    () =>
      computeClassShareReport({
        month,
        classes,
        teachers,
        classLogs,
      }),
    [month, classes, teachers, classLogs]
  );

  if (role !== 'admin') return null;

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
          {t.reportsClassShareTitle}
        </h2>
      </div>

      <section className="rounded-2xl border border-slate-100 bg-white p-4 md:p-5 shadow-sm">
        <div className="max-w-xs">
          <label
            htmlFor="cshare-month"
            className="block text-[17px] md:text-base font-semibold text-slate-800"
          >
            {t.selectMonthLabel}
          </label>
          <input
            id="cshare-month"
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 tabular-nums focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
          />
        </div>
      </section>

      {reportRows.length === 0 ? (
        <div className="rounded-2xl border border-slate-100 bg-white p-6 text-center shadow-sm">
          <p className="text-[17px] md:text-base text-slate-600">{t.noClassesTitle}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {reportRows.map((row) => (
            <section
              key={row.classDoc.id}
              className="rounded-2xl border border-slate-100 bg-white p-4 md:p-5 shadow-sm space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[18px] md:text-lg font-bold text-slate-900">
                  {row.classDoc.name}
                  {!row.classDoc.active ? ` (${t.inactiveLabel})` : ''}
                </h3>
                <span className="text-[15px] md:text-sm font-semibold text-slate-600 tabular-nums">
                  {t.totalPeriodsLabel}: {row.totalPeriods}
                </span>
              </div>

              {row.totalPeriods === 0 || row.teachers.length === 0 ? (
                <p className="text-[15px] md:text-sm text-slate-500">{t.noLogsShort}</p>
              ) : (
                <>
                  {/* Desktop table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                          <th className="py-2 px-3 font-semibold">{t.teacherColumn}</th>
                          <th className="py-2 px-3 text-right font-semibold">{t.periodsColumn}</th>
                          <th className="py-2 px-3 text-right font-semibold">
                            {t.sharePercentColumn}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {row.teachers.map((tr) => (
                          <tr key={tr.teacherKey}>
                            <td className="py-2 px-3 font-semibold text-slate-900">
                              {tr.teacherName}
                            </td>
                            <td className="py-2 px-3 text-right font-bold tabular-nums text-slate-800">
                              {tr.periods}
                            </td>
                            <td className="py-2 px-3 text-right font-bold tabular-nums text-emerald-700">
                              {tr.percentage}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile list */}
                  <div className="divide-y divide-slate-100 md:hidden">
                    {row.teachers.map((tr) => (
                      <div
                        key={tr.teacherKey}
                        className="flex items-center justify-between gap-3 py-2.5"
                      >
                        <p className="text-[17px] font-semibold text-slate-900 truncate">
                          {tr.teacherName}
                        </p>
                        <p className="shrink-0 text-[17px] font-bold tabular-nums text-slate-800">
                          {tr.periods} <span className="text-emerald-700">({tr.percentage}%)</span>
                        </p>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
