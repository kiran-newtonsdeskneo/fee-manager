import React from 'react';
import { createPortal } from 'react-dom';
import { translations } from '../../i18n/translations';
import {
  AppConfigDoc,
  ClassDoc,
  ClassLogDoc,
  Language,
  MonthSkipDoc,
  TeacherDoc,
} from '../../types';
import { formatMonthLabel } from '../../utils/messageTemplates';
import { formatDateDDMMYYYY } from '../../utils/numberToWords';
import {
  computeTeacherMonthDiarySummary,
  normalizeLogPeriods,
} from '../../utils/teacherDiaryCalculations';

interface TeacherDiaryPrintPortalProps {
  lang: Language;
  appConfig: AppConfigDoc | null;
  teacher: TeacherDoc | null;
  month: string; // YYYY-MM
  classLogs: ClassLogDoc[];
  classes: ClassDoc[];
  monthSkips: MonthSkipDoc[];
}

export const TeacherDiaryPrintPortal: React.FC<TeacherDiaryPrintPortalProps> = ({
  lang,
  appConfig,
  teacher,
  month,
  classLogs,
  classes,
  monthSkips,
}) => {
  if (typeof document === 'undefined' || !teacher || !/^\d{4}-\d{2}$/.test(month)) {
    return null;
  }

  const t = translations[lang];
  const instituteName = appConfig?.instituteName?.trim() || t.appName;
  const instituteAddress = appConfig?.address?.trim() || '';
  const institutePhone = appConfig?.phone?.trim() || '';

  const classMap = new Map<string, ClassDoc>();
  classes.forEach((c) => classMap.set(c.id, c));

  const summary = computeTeacherMonthDiarySummary({
    teacher,
    month,
    classLogs,
    classes,
    monthSkips,
  });

  const chronologicalLogs = classLogs
    .filter((l) => !l.voided && l.date.startsWith(month) && (l.teacherId === teacher.id || (!l.teacherId && teacher.userId && l.teacherUserId === teacher.userId)))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

  return createPortal(
    <div className="print-area print-a4">
      <div className="rounded-xl border border-slate-300 bg-white p-5 text-black space-y-4">
        {/* Institute Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-300 pb-3">
          <div>
            <h2 className="text-xl font-extrabold text-black">{instituteName}</h2>
            {instituteAddress && <p className="text-sm text-slate-700">{instituteAddress}</p>}
            {institutePhone && (
              <p className="text-sm text-slate-700 tabular-nums">{institutePhone}</p>
            )}
          </div>
          <div className="text-right">
            <p className="text-base font-extrabold uppercase tracking-wide text-black">
              {t.teacherDiaryPrintTitle}
            </p>
            <p className="text-sm font-medium text-slate-700">
              {formatMonthLabel(month, lang)}
            </p>
          </div>
        </div>

        {/* Teacher Metadata */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-3 text-sm">
          <div>
            <span className="text-slate-600">{t.teacherColumn}: </span>
            <span className="font-bold text-black">{teacher.name}</span>
            {teacher.phone ? (
              <span className="ml-2 text-slate-700 tabular-nums">· {teacher.phone}</span>
            ) : null}
          </div>
          <div className="flex items-center gap-4 tabular-nums">
            <span>
              <span className="text-slate-600">{t.daysTaughtLabel}: </span>
              <span className="font-bold text-black">{summary.daysTaught}</span>
            </span>
            <span>
              <span className="text-slate-600">{t.totalPeriodsLabel}: </span>
              <span className="font-bold text-black">{summary.totalPeriods}</span>
            </span>
          </div>
        </div>

        {/* Chronological Table */}
        {chronologicalLogs.length === 0 ? (
          <p className="py-4 text-center text-sm text-slate-600">{t.noLogsFoundText}</p>
        ) : (
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-300 bg-slate-50 text-slate-700">
                <th className="py-2 px-2 font-semibold">{t.logDateLabel}</th>
                <th className="py-2 px-2 font-semibold">{t.classLabel}</th>
                <th className="py-2 px-2 font-semibold">{t.subjectColumn}</th>
                <th className="py-2 px-2 text-right font-semibold">{t.periodsColumn}</th>
                <th className="py-2 px-2 font-semibold">{t.noteColumn}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {chronologicalLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2 px-2 tabular-nums whitespace-nowrap text-slate-800">
                    {formatDateDDMMYYYY(log.date)}
                  </td>
                  <td className="py-2 px-2 text-black">
                    {classMap.get(log.classId)?.name || '-'}
                  </td>
                  <td className="py-2 px-2 text-slate-800">{log.subject || '—'}</td>
                  <td className="py-2 px-2 text-right font-bold tabular-nums text-black">
                    {normalizeLogPeriods(log.periods)}
                  </td>
                  <td className="py-2 px-2 text-slate-700">{log.note || '—'}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold text-black">
                <td className="py-2 px-2" colSpan={3}>
                  {t.daysTaughtLabel}: {summary.daysTaught} · {t.totalPeriodsLabel}
                </td>
                <td className="py-2 px-2 text-right tabular-nums">{summary.totalPeriods}</td>
                <td className="py-2 px-2" />
              </tr>
            </tfoot>
          </table>
        )}

        {/* Per-class totals */}
        {summary.perClass.length > 0 && (
          <div className="border-t border-slate-200 pt-3">
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600">
              {t.perClassCountHeading}
            </p>
            <div className="flex flex-wrap gap-2 text-sm">
              {summary.perClass.map((pc) => (
                <div
                  key={pc.classId}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 tabular-nums"
                >
                  <span className="font-semibold text-black">{pc.className}:</span>{' '}
                  <span className="font-bold text-black">{pc.periods}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
