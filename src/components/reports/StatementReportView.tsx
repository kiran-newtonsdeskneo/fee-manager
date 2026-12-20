import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, MessageCircle, Printer } from 'lucide-react';
import { formatRupees, todayISO, translations } from '../../i18n/translations';
import { canUseWindowPrint, printReport } from '../../reports/printReport';
import {
  buildStatementsHtml,
  StudentStatementTemplateItem,
} from '../../reports/statementTemplate';
import { AppConfigDoc, ChargeDoc, ClassDoc, Language, PaymentDoc, StudentDoc } from '../../types';
import {
  buildStatementWhatsAppSummary,
  formatBalanceText,
  formatMonthLabel,
} from '../../utils/messageTemplates';
import { formatDateDDMMYYYY, getPaymentMethodLabel } from '../../utils/numberToWords';
import {
  StudentPeriodStatement,
  computeStudentPeriodStatement,
  getEndOfMonthISO,
  isMonthLocked,
  shiftMonthISO,
} from '../../utils/reportCalculations';
import { LockedMonthBadge } from '../LockedMonthBadge';
import { CustomWhatsAppSharePayload } from '../WhatsAppShareModal';

interface StatementReportViewProps {
  lang: Language;
  classes: ClassDoc[];
  students: StudentDoc[];
  charges: ChargeDoc[];
  payments: PaymentDoc[];
  appConfig: AppConfigDoc | null;
  onBack: () => void;
  onShareWhatsApp: (payload: CustomWhatsAppSharePayload) => void;
}

const PrintableStatementSheet: React.FC<{
  statement: StudentPeriodStatement;
  appConfig: AppConfigDoc | null;
  lang: Language;
  isPrintPage?: boolean;
}> = ({ statement, appConfig, lang, isPrintPage = false }) => {
  const t = translations[lang];
  const instituteName = appConfig?.instituteName?.trim() || t.appName;
  const instituteAddress = appConfig?.address?.trim() || '';
  const institutePhone = appConfig?.phone?.trim() || '';
  const periodStr = `${formatMonthLabel(statement.fromMonth, lang)} – ${formatMonthLabel(
    statement.toMonth,
    lang
  )}`;

  const renderBalance = (bal: number) => {
    const label = formatBalanceText(bal, lang);
    if (bal > 0) return <span className="font-bold text-red-600 tabular-nums">{label}</span>;
    if (bal < 0) return <span className="font-bold text-emerald-700 tabular-nums">{label}</span>;
    return <span className="font-semibold text-slate-700 tabular-nums">{label}</span>;
  };

  return (
    <div
      className={`rounded-xl border border-slate-300 bg-white p-5 text-black space-y-4 ${
        isPrintPage ? 'print-page-break' : ''
      }`}
    >
      {/* Institute Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-300 pb-3">
        <div>
          <h3 className="text-xl font-extrabold text-black">{instituteName}</h3>
          {instituteAddress && <p className="text-sm text-slate-700">{instituteAddress}</p>}
          {institutePhone && (
            <p className="text-sm text-slate-700 tabular-nums">{institutePhone}</p>
          )}
        </div>
        <div className="text-right">
          <p className="text-base font-extrabold uppercase tracking-wide text-black">
            {t.statementReportTitle}
          </p>
          <p className="text-sm font-medium text-slate-700">{periodStr}</p>
        </div>
      </div>

      {/* Student Details */}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-b border-slate-200 pb-3 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-slate-600">{t.studentColumn}</dt>
          <dd className="font-bold text-black">{statement.student.name}</dd>
        </div>
        <div>
          <dt className="text-slate-600">
            {t.classLabel} / {t.rollLabel}
          </dt>
          <dd className="font-semibold text-black tabular-nums">
            {statement.classDoc?.name || '-'} · {t.rollLabel} {statement.student.roll}
          </dd>
        </div>
        <div>
          <dt className="text-slate-600">{t.guardianLabel}</dt>
          <dd className="font-semibold text-black">{statement.student.guardianName}</dd>
        </div>
      </dl>

      {/* Opening Balance */}
      <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm border border-slate-200">
        <span className="font-semibold text-slate-700">{t.openingBalanceLabel}</span>
        <span>{renderBalance(statement.openingBalance)}</span>
      </div>

      {/* Period Ledger */}
      {statement.entries.length === 0 ? (
        <p className="py-3 text-center text-sm text-slate-600">{t.noEntriesInPeriod}</p>
      ) : (
        <>
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-300 bg-slate-50 text-slate-700">
                <th className="py-2 px-2 font-semibold">{t.receiptDateLabel}</th>
                <th className="py-2 px-2 font-semibold">{t.descriptionColumn}</th>
                <th className="py-2 px-2 text-right font-semibold">{t.debitColumn}</th>
                <th className="py-2 px-2 text-right font-semibold">{t.creditColumn}</th>
                <th className="py-2 px-2 text-right font-semibold">{t.balanceColumn}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {statement.entries.map((entry) => (
                <tr key={`${entry.kind}:${entry.id}`}>
                  <td className="py-2 px-2 tabular-nums whitespace-nowrap text-slate-700">
                    <span className="inline-flex items-center gap-1.5">
                      <span>{formatDateDDMMYYYY(entry.date)}</span>
                      {!isPrintPage && isMonthLocked(entry.date, appConfig?.lockedUntilMonth) && (
                        <LockedMonthBadge lang={lang} />
                      )}
                    </span>
                  </td>
                  <td className="py-2 px-2 text-black">{entry.description}</td>
                  <td className="py-2 px-2 text-right tabular-nums text-red-700">
                    {entry.debit > 0 ? formatRupees(entry.debit) : '—'}
                  </td>
                  <td className="py-2 px-2 text-right tabular-nums text-emerald-700">
                    {entry.credit > 0 ? formatRupees(entry.credit) : '—'}
                  </td>
                  <td className="py-2 px-2 text-right">{renderBalance(entry.runningBalance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {/* Totals & Closing Balance */}
      <div className="grid grid-cols-1 gap-2 border-t border-slate-300 pt-3 text-sm sm:grid-cols-3">
        <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
          <span className="text-slate-600">{t.totalFeesPeriodLabel}</span>
          <span className="font-bold text-black tabular-nums">
            {formatRupees(statement.totalFees)}
          </span>
        </div>
        <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
          <span className="text-slate-600">{t.totalPaidPeriodLabel}</span>
          <span className="font-bold text-emerald-700 tabular-nums">
            {formatRupees(statement.totalPaid)}
          </span>
        </div>
        <div className="flex items-center justify-between rounded-lg border border-slate-300 bg-slate-50 px-3 py-2">
          <span className="font-bold text-slate-800">{t.closingBalanceLabel}</span>
          <span>{renderBalance(statement.closingBalance)}</span>
        </div>
      </div>
    </div>
  );
};

export const StatementReportView: React.FC<StatementReportViewProps> = ({
  lang,
  classes,
  students,
  charges,
  payments,
  appConfig,
  onBack,
  onShareWhatsApp,
}) => {
  const t = translations[lang];
  const currentMonth = todayISO().slice(0, 7);

  const activeClasses = useMemo(
    () => classes.filter((c) => c.active).sort((a, b) => a.name.localeCompare(b.name)),
    [classes]
  );

  const classMap = useMemo(() => {
    const map = new Map<string, ClassDoc>();
    classes.forEach((c) => map.set(c.id, c));
    return map;
  }, [classes]);

  const sortedStudents = useMemo(
    () =>
      [...students]
        .filter((s) => s.active)
        .sort((a, b) => {
          const cA = classMap.get(a.classId)?.name || '';
          const cB = classMap.get(b.classId)?.name || '';
          if (cA !== cB) return cA.localeCompare(cB);
          return a.roll.localeCompare(b.roll, undefined, { numeric: true });
        }),
    [students, classMap]
  );

  const [mode, setMode] = useState<'single' | 'class'>('single');
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    () => sortedStudents[0]?.id || ''
  );
  const [selectedClassId, setSelectedClassId] = useState<string>(
    () => activeClasses[0]?.id || ''
  );
  const [fromMonth, setFromMonth] = useState(() => shiftMonthISO(currentMonth, -2));
  const [toMonth, setToMonth] = useState(() => currentMonth);
  const [includeNoTx, setIncludeNoTx] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = (kind: 'ok' | 'err', text: string, durationMs = 4000) => {
    setToast({ kind, text });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, durationMs);
  };

  const invalidRange = Boolean(fromMonth && toMonth && fromMonth > toMonth);

  const resolvedSelectedStudent = useMemo(
    () =>
      sortedStudents.find((s) => s.id === selectedStudentId) || sortedStudents[0] || null,
    [sortedStudents, selectedStudentId]
  );

  const activePrintClassId =
    mode === 'class'
      ? selectedClassId || activeClasses[0]?.id || ''
      : resolvedSelectedStudent?.classId || selectedClassId || activeClasses[0]?.id || '';

  const chargeById = useMemo(() => {
    const m = new Map<string, ChargeDoc>();
    charges.forEach((c) => m.set(c.id, c));
    return m;
  }, [charges]);

  const paymentById = useMemo(() => {
    const m = new Map<string, PaymentDoc>();
    payments.forEach((p) => m.set(p.id, p));
    return m;
  }, [payments]);

  const singleStatement = useMemo<StudentPeriodStatement | null>(() => {
    if (invalidRange || !resolvedSelectedStudent) return null;
    return computeStudentPeriodStatement({
      student: resolvedSelectedStudent,
      classDoc: classMap.get(resolvedSelectedStudent.classId) || null,
      fromMonth,
      toMonth,
      charges,
      payments,
      lang,
    });
  }, [invalidRange, resolvedSelectedStudent, classMap, fromMonth, toMonth, charges, payments, lang]);

  const classStatementsAll = useMemo<StudentPeriodStatement[]>(() => {
    if (invalidRange || !activePrintClassId) return [];
    return sortedStudents
      .filter((s) => s.classId === activePrintClassId)
      .map((stu) =>
        computeStudentPeriodStatement({
          student: stu,
          classDoc: classMap.get(stu.classId) || null,
          fromMonth,
          toMonth,
          charges,
          payments,
          lang,
        })
      );
  }, [invalidRange, activePrintClassId, sortedStudents, classMap, fromMonth, toMonth, charges, payments, lang]);

  const filteredClassStatements = useMemo<StudentPeriodStatement[]>(() => {
    if (includeNoTx) return classStatementsAll;
    return classStatementsAll.filter(
      (st) => !(st.openingBalance === 0 && st.closingBalance === 0 && st.entries.length === 0)
    );
  }, [classStatementsAll, includeNoTx]);

  const statements = useMemo<StudentPeriodStatement[]>(() => {
    if (mode === 'single') {
      return singleStatement ? [singleStatement] : [];
    }
    return filteredClassStatements;
  }, [mode, singleStatement, filteredClassStatements]);

  const formatEntryDescriptionForPdf = (
    stEntry: StudentPeriodStatement['entries'][number]
  ): string => {
    if (stEntry.kind === 'charge') {
      const ch = chargeById.get(stEntry.id);
      if (!ch) return stEntry.description;
      if (ch.type === 'monthly') {
        const base = ch.month ? `${t.chargeMonthly} ${ch.month}` : t.chargeMonthly;
        const note = ch.note?.trim();
        return note ? `${base} · ${note}` : base;
      }
      if (ch.type === 'opening') {
        return t.chargeOpening;
      }
      if (ch.type === 'discount') {
        const note = ch.note?.trim();
        return note ? `${t.chargeDiscount} · ${note}` : t.chargeDiscount;
      }
      const note = ch.note?.trim();
      return note ? `${t.chargeAdjustment} · ${note}` : t.chargeAdjustment;
    }

    const p = paymentById.get(stEntry.id);
    if (!p) return stEntry.description;
    const methodText = getPaymentMethodLabel(p.method, lang);
    const note = p.note?.trim();
    return note
      ? `${t.paymentPrefix} · ${methodText} · ${note}`
      : `${t.paymentPrefix} · ${methodText}`;
  };

  const toTemplateItem = (st: StudentPeriodStatement): StudentStatementTemplateItem => ({
    name: st.student.name,
    roll: st.student.roll,
    className: st.classDoc?.name || '-',
    monthlyFee: Math.round(st.student.monthlyFee),
    joinDate: st.student.joinDate ? formatDateDDMMYYYY(st.student.joinDate) : '—',
    opening: Math.round(st.openingBalance),
    rows: st.entries.map((entry) => ({
      date: formatDateDDMMYYYY(entry.date),
      description: formatEntryDescriptionForPdf(entry),
      charge: entry.debit > 0 ? Math.round(entry.debit) : null,
      payment: entry.credit > 0 ? Math.round(entry.credit) : null,
      balance: Math.round(entry.runningBalance),
    })),
    totalCharged: Math.round(st.totalFees),
    totalPaid: Math.round(st.totalPaid),
    closing: Math.round(st.closingBalance),
  });

  const handlePrintStatementsPdf = async (list: StudentPeriodStatement[]) => {
    if (list.length === 0 || invalidRange || printing) return;
    setPrinting(true);
    try {
      const today = todayISO();
      const instituteName = appConfig?.instituteName?.trim() || t.appName;
      const fromDate = formatDateDDMMYYYY(`${fromMonth}-01`);
      const toISO = toMonth === currentMonth ? today : getEndOfMonthISO(toMonth);
      const toDate = formatDateDDMMYYYY(toISO);
      const generatedDate = formatDateDDMMYYYY(today);

      const html = buildStatementsHtml({
        lang,
        instituteName,
        fromDate,
        toDate,
        generatedDate,
        statements: list.map(toTemplateItem),
      });

      if (canUseWindowPrint()) {
        showToast('ok', t.reportSavePdfHintToast, 4000);
      }
      await printReport(html, () => showToast('err', t.reportPrintError));
    } catch {
      showToast('err', t.reportPrintError);
    } finally {
      setPrinting(false);
    }
  };

  const handleShareStatementSummary = (st: StudentPeriodStatement) => {
    const defaultMessage = buildStatementWhatsAppSummary({
      lang,
      appConfig,
      student: st.student,
      classDoc: st.classDoc,
      fromMonth: st.fromMonth,
      toMonth: st.toMonth,
      openingBalance: st.openingBalance,
      totalFees: st.totalFees,
      totalPaid: st.totalPaid,
      closingBalance: st.closingBalance,
    });
    onShareWhatsApp({
      title: t.whatsappSummaryEditorTitle,
      phone: st.student.phone,
      defaultMessage,
    });
  };

  const renderBalance = (bal: number) => {
    const label = formatBalanceText(bal, lang);
    if (bal > 0) return <span className="font-bold text-red-600 tabular-nums">{label}</span>;
    if (bal < 0) return <span className="font-bold text-emerald-700 tabular-nums">{label}</span>;
    return <span className="font-semibold text-slate-700 tabular-nums">{label}</span>;
  };

  return (
    <>
      <div className="space-y-5 pb-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[52px] md:min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[17px] md:text-base font-semibold text-slate-700 shadow-sm hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
          >
            <ArrowLeft className="h-5 w-5" />
            <span>{t.backButton}</span>
          </button>
          <h2 className="truncate text-[22px] md:text-xl font-bold text-slate-900">
            {t.reportsStatementsTitle}
          </h2>
        </div>

        {/* Controls */}
        <section className="rounded-2xl border border-slate-100 bg-white p-4 md:p-5 shadow-sm space-y-4">
          <div className="grid grid-cols-1 gap-2 rounded-xl bg-slate-100 p-1 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setMode('single')}
              className={`min-h-[52px] md:min-h-[44px] rounded-lg px-3 py-2 text-[17px] md:text-base font-semibold transition ${
                mode === 'single'
                  ? 'bg-[#00C896] text-white shadow-sm'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              {t.statementModeSingle}
            </button>
            <button
              type="button"
              onClick={() => setMode('class')}
              className={`min-h-[52px] md:min-h-[44px] rounded-lg px-3 py-2 text-[17px] md:text-base font-semibold transition ${
                mode === 'class'
                  ? 'bg-[#00C896] text-white shadow-sm'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              {t.statementModeBulkClass}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {mode === 'single' ? (
              <div>
                <label
                  htmlFor="st-student"
                  className="block text-[17px] md:text-base font-semibold text-slate-800"
                >
                  {t.studentColumn}
                </label>
                <select
                  id="st-student"
                  value={selectedStudentId || sortedStudents[0]?.id || ''}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
                >
                  {sortedStudents.map((stu) => (
                    <option key={stu.id} value={stu.id}>
                      {stu.name} ({classMap.get(stu.classId)?.name || '-'} · {t.rollLabel}{' '}
                      {stu.roll})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label
                  htmlFor="st-class"
                  className="block text-[17px] md:text-base font-semibold text-slate-800"
                >
                  {t.selectClassLabel}
                </label>
                <select
                  id="st-class"
                  value={selectedClassId || activeClasses[0]?.id || ''}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
                >
                  {activeClasses.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="st-from"
                  className="block text-[17px] md:text-base font-semibold text-slate-800"
                >
                  {t.fromMonthLabel}
                </label>
                {isMonthLocked(fromMonth, appConfig?.lockedUntilMonth) && (
                  <LockedMonthBadge lang={lang} />
                )}
              </div>
              <input
                id="st-from"
                type="month"
                value={fromMonth}
                onChange={(e) => setFromMonth(e.target.value)}
                className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 tabular-nums focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="st-to"
                  className="block text-[17px] md:text-base font-semibold text-slate-800"
                >
                  {t.toMonthLabel}
                </label>
                {isMonthLocked(toMonth, appConfig?.lockedUntilMonth) && (
                  <LockedMonthBadge lang={lang} />
                )}
              </div>
              <input
                id="st-to"
                type="month"
                value={toMonth}
                onChange={(e) => setToMonth(e.target.value)}
                className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 tabular-nums focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
              />
            </div>
          </div>

          {invalidRange && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[17px] md:text-base font-medium text-red-700"
            >
              {t.invalidMonthRangeError}
            </div>
          )}

          <label className="flex min-h-[44px] items-center gap-2.5 text-[15px] md:text-sm font-medium text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeNoTx}
              onChange={(e) => setIncludeNoTx(e.target.checked)}
              className="h-5 w-5 rounded border-slate-300 text-[#0B7A5A] focus:ring-[#0B7A5A]"
            />
            <span>{t.includeEmptyStatementsLabel}</span>
          </label>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
            {mode === 'single' && (
              <button
                type="button"
                disabled={!singleStatement || invalidRange || printing}
                onClick={() => singleStatement && void handlePrintStatementsPdf([singleStatement])}
                className="inline-flex w-full sm:w-auto min-h-[52px] md:min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#0B7A5A] px-5 py-3 text-[17px] md:text-base font-bold text-white shadow-sm hover:bg-[#09644a] disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7A5A] focus-visible:ring-offset-2"
              >
                <Printer className="h-5 w-5 shrink-0" />
                <span>{t.printStatementButton}</span>
              </button>
            )}

            <button
              type="button"
              disabled={filteredClassStatements.length === 0 || invalidRange || printing}
              onClick={() => void handlePrintStatementsPdf(filteredClassStatements)}
              className={`inline-flex w-full sm:w-auto min-h-[52px] md:min-h-[48px] items-center justify-center gap-2 rounded-xl px-5 py-3 text-[17px] md:text-base font-bold shadow-sm disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7A5A] focus-visible:ring-offset-2 ${
                mode === 'class'
                  ? 'bg-[#0B7A5A] text-white hover:bg-[#09644a]'
                  : 'border border-[#0B7A5A] bg-white text-[#0B7A5A] hover:bg-[#E6F4EF]'
              }`}
            >
              <Printer className="h-5 w-5 shrink-0" />
              <span>
                {t.printAllInClassButton} ({filteredClassStatements.length})
              </span>
            </button>

            {mode === 'single' && singleStatement && (
              <button
                type="button"
                onClick={() => handleShareStatementSummary(singleStatement)}
                className="inline-flex w-full sm:w-auto min-h-[52px] md:min-h-[48px] items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-3 text-[17px] md:text-base font-bold text-[#008c69] hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
              >
                <MessageCircle className="h-5 w-5 shrink-0" />
                <span>{t.shareSummaryWhatsAppButton}</span>
              </button>
            )}
          </div>
        </section>

        {/* On-screen Statement Display */}
        {statements.length === 0 ? (
          !invalidRange && (
            <div className="rounded-2xl border border-slate-100 bg-white p-6 text-center shadow-sm">
              <p className="text-[17px] md:text-base text-slate-600">{t.noStudentsTitle}</p>
            </div>
          )
        ) : mode === 'single' && statements[0] ? (
          <section className="rounded-2xl border border-slate-100 bg-white p-4 md:p-5 shadow-sm space-y-4">
            {/* Desktop table view */}
            <div className="hidden md:block">
              <PrintableStatementSheet
                statement={statements[0]}
                appConfig={appConfig}
                lang={lang}
              />
            </div>

            {/* Mobile card view */}
            <div className="space-y-4 md:hidden">
              <div className="space-y-1 border-b border-slate-100 pb-3">
                <h3 className="text-[18px] font-bold text-slate-900">
                  {statements[0].student.name}
                </h3>
                <p className="text-[15px] text-slate-600">
                  {statements[0].classDoc?.name || '-'} · {t.rollLabel}{' '}
                  {statements[0].student.roll}
                </p>
                <p className="text-[15px] text-slate-500">
                  {formatMonthLabel(statements[0].fromMonth, lang)} –{' '}
                  {formatMonthLabel(statements[0].toMonth, lang)}
                </p>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-4 text-[17px]">
                <span className="font-semibold text-slate-700">{t.openingBalanceLabel}</span>
                {renderBalance(statements[0].openingBalance)}
              </div>

              {statements[0].entries.length === 0 ? (
                <p className="py-2 text-center text-[17px] text-slate-500">
                  {t.noEntriesInPeriod}
                </p>
              ) : (
                <div className="space-y-2.5">
                  {statements[0].entries.map((entry) => (
                    <div
                      key={`${entry.kind}:${entry.id}`}
                      className="rounded-xl border border-slate-200 p-4 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-[17px] font-semibold text-slate-900 break-words">
                              {entry.description}
                            </p>
                            {isMonthLocked(entry.date, appConfig?.lockedUntilMonth) && (
                              <LockedMonthBadge lang={lang} />
                            )}
                          </div>
                          <p className="text-[15px] text-slate-500 tabular-nums">
                            {formatDateDDMMYYYY(entry.date)}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          {entry.debit > 0 && (
                            <p className="text-[17px] font-bold text-red-600 tabular-nums">
                              +{formatRupees(entry.debit)}
                            </p>
                          )}
                          {entry.credit > 0 && (
                            <p className="text-[17px] font-bold text-emerald-700 tabular-nums">
                              {formatRupees(entry.credit)}
                            </p>
                          )}
                          <p className="text-[15px]">{renderBalance(entry.runningBalance)}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2 border-t border-slate-200 pt-3">
                <div className="flex items-center justify-between text-[17px]">
                  <span className="text-slate-600">{t.totalFeesPeriodLabel}</span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {formatRupees(statements[0].totalFees)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[17px]">
                  <span className="text-slate-600">{t.totalPaidPeriodLabel}</span>
                  <span className="font-bold text-emerald-700 tabular-nums">
                    {formatRupees(statements[0].totalPaid)}
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-4 text-[17px]">
                  <span className="font-bold text-slate-900">{t.closingBalanceLabel}</span>
                  {renderBalance(statements[0].closingBalance)}
                </div>
              </div>
            </div>
          </section>
        ) : (
          /* Bulk Class View: summary list with individual WhatsApp summary button */
          <section className="rounded-2xl border border-slate-100 bg-white p-4 md:p-5 shadow-sm space-y-3">
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-base">
                <thead className="border-b border-slate-200 text-sm font-semibold text-slate-600">
                  <tr>
                    <th className="py-2.5 pr-3">{t.studentColumn}</th>
                    <th className="py-2.5 pr-3">{t.rollLabel}</th>
                    <th className="py-2.5 pr-3 text-right">{t.openingBalanceLabel}</th>
                    <th className="py-2.5 pr-3 text-right">{t.totalFeesPeriodLabel}</th>
                    <th className="py-2.5 pr-3 text-right">{t.totalPaidPeriodLabel}</th>
                    <th className="py-2.5 pr-3 text-right">{t.closingBalanceLabel}</th>
                    <th className="py-2.5 text-right">{t.actionsColumn}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {statements.map((st) => (
                    <tr key={st.student.id}>
                      <td className="py-3 pr-3 font-bold text-slate-900">{st.student.name}</td>
                      <td className="py-3 pr-3 tabular-nums text-slate-700">{st.student.roll}</td>
                      <td className="py-3 pr-3 text-right">
                        {renderBalance(st.openingBalance)}
                      </td>
                      <td className="py-3 pr-3 text-right tabular-nums">
                        {formatRupees(st.totalFees)}
                      </td>
                      <td className="py-3 pr-3 text-right tabular-nums text-emerald-700">
                        {formatRupees(st.totalPaid)}
                      </td>
                      <td className="py-3 pr-3 text-right">
                        {renderBalance(st.closingBalance)}
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleShareStatementSummary(st)}
                          aria-label={t.shareSummaryWhatsAppButton}
                          title={t.shareSummaryWhatsAppButton}
                          className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-[#008c69] hover:bg-emerald-100"
                        >
                          <MessageCircle className="h-5 w-5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-3 md:hidden">
              {statements.map((st) => (
                <div
                  key={st.student.id}
                  className="rounded-xl border border-slate-200 p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[18px] font-bold text-slate-900">{st.student.name}</p>
                      <p className="text-[15px] text-slate-600 tabular-nums">
                        {t.rollLabel} {st.student.roll}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleShareStatementSummary(st)}
                      aria-label={t.shareSummaryWhatsAppButton}
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-[#008c69] hover:bg-emerald-100"
                    >
                      <MessageCircle className="h-5 w-5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[15px] pt-1">
                    <div>
                      <span className="text-slate-500">{t.openingBalanceLabel}: </span>
                      {renderBalance(st.openingBalance)}
                    </div>
                    <div>
                      <span className="text-slate-500">{t.closingBalanceLabel}: </span>
                      {renderBalance(st.closingBalance)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-24 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 rounded-xl px-4 py-2.5 text-[15px] md:text-sm font-semibold shadow-lg ${
            toast.kind === 'ok' ? 'bg-[#1B2430] text-white' : 'bg-[#B3261E] text-white'
          }`}
        >
          {toast.text}
        </div>
      )}
    </>
  );
};
