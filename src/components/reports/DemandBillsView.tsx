import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Eye, MessageCircle, Printer, X } from 'lucide-react';
import { formatRupees, todayISO, translations } from '../../i18n/translations';
import { buildDemandBillsHtml, DemandBillTemplateItem } from '../../reports/demandBillTemplate';
import { formatShortMonthLabel } from '../../reports/feeReportTemplate';
import { canUseWindowPrint, printReport } from '../../reports/printReport';
import { AppConfigDoc, ChargeDoc, ClassDoc, Language, PaymentDoc, StudentDoc } from '../../types';
import {
  buildDueReminderMessageFromTemplate,
  formatMonthLabel,
} from '../../utils/messageTemplates';
import { formatDateDDMMYYYY } from '../../utils/numberToWords';
import {
  DemandBillRow,
  computeDemandBillForStudent,
  computeUnpaidMonthlyChargesMap,
  getEndOfMonthISO,
  isMonthLocked,
} from '../../utils/reportCalculations';
import { LockedMonthBadge } from '../LockedMonthBadge';
import { CustomWhatsAppSharePayload } from '../WhatsAppShareModal';

interface DemandBillsViewProps {
  lang: Language;
  initialMonth?: string;
  initialSelectedIds?: string[];
  onClearInitialSelection?: () => void;
  classes: ClassDoc[];
  students: StudentDoc[];
  charges: ChargeDoc[];
  payments: PaymentDoc[];
  appConfig: AppConfigDoc | null;
  onBack: () => void;
  onShareWhatsApp: (payload: CustomWhatsAppSharePayload) => void;
}

const DemandBillPrintableCard: React.FC<{
  bill: DemandBillRow;
  month: string;
  dueByDate: string;
  appConfig: AppConfigDoc | null;
  lang: Language;
  isPrintPage?: boolean;
}> = ({ bill, month, dueByDate, appConfig, lang, isPrintPage = false }) => {
  const t = translations[lang];
  const instituteName = appConfig?.instituteName?.trim() || t.appName;
  const instituteAddress = appConfig?.address?.trim() || '';
  const institutePhone = appConfig?.phone?.trim() || '';

  const prevLabel = bill.previousDues < 0 ? t.previousAdvanceLine : t.previousDuesLine;
  const prevValue = formatRupees(Math.abs(bill.previousDues));
  const total = bill.totalPayableNow;

  return (
    <div
      className={`rounded-xl border border-slate-300 bg-white p-5 text-black ${
        isPrintPage ? 'print-page-break' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-4 border-b border-dashed border-slate-300 pb-3">
        <div>
          <h3 className="text-xl font-extrabold text-black">{instituteName}</h3>
          {instituteAddress && <p className="text-sm text-slate-700">{instituteAddress}</p>}
          {institutePhone && (
            <p className="text-sm text-slate-700 tabular-nums">{institutePhone}</p>
          )}
        </div>
        <div className="text-right shrink-0">
          <p className="text-sm font-bold uppercase tracking-wide text-slate-700">
            {t.demandBillTitle}
          </p>
          <p className="text-sm font-semibold text-black">{formatMonthLabel(month, lang)}</p>
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 border-b border-slate-200 pb-3 text-sm">
        <div>
          <dt className="text-slate-600">{t.studentColumn}</dt>
          <dd className="font-bold text-black">{bill.student.name}</dd>
        </div>
        <div>
          <dt className="text-slate-600">
            {t.classLabel} / {t.rollLabel}
          </dt>
          <dd className="font-semibold text-black tabular-nums">
            {bill.classDoc?.name || '-'} · {t.rollLabel} {bill.student.roll}
          </dd>
        </div>
        <div>
          <dt className="text-slate-600">{t.guardianLabel}</dt>
          <dd className="font-semibold text-black">{bill.student.guardianName}</dd>
        </div>
        {dueByDate && (
          <div>
            <dt className="text-slate-600">{t.dueByDateLabel}</dt>
            <dd className="font-bold text-black tabular-nums">{formatDateDDMMYYYY(dueByDate)}</dd>
          </div>
        )}
      </dl>

      <div className="mt-3 space-y-2 text-base">
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-700">{prevLabel}</span>
          <span
            className={`font-semibold tabular-nums ${
              bill.previousDues < 0 ? 'text-emerald-700' : 'text-black'
            }`}
          >
            {prevValue}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-700">{t.thisMonthFeeLine}</span>
          <span className="font-semibold text-black tabular-nums">
            {formatRupees(bill.thisMonthFee)}
          </span>
        </div>

        {bill.discountsThisMonth > 0 && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-700">{t.discountLineLabel}</span>
            <span className="font-semibold text-emerald-700 tabular-nums">
              {formatRupees(bill.discountsThisMonth)}
            </span>
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-700">{t.paidThisMonthLine}</span>
          <span className="font-semibold text-emerald-700 tabular-nums">
            {formatRupees(bill.paidThisMonth)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-slate-300 pt-2.5 text-lg">
          <span className="font-bold text-black">{t.totalPayableNowLine}</span>
          {total > 0 ? (
            <span className="font-extrabold text-red-600 tabular-nums">
              {formatRupees(total)}
            </span>
          ) : total < 0 ? (
            <span className="font-extrabold text-emerald-700 tabular-nums">
              {t.advanceLabel} {formatRupees(Math.abs(total))}
            </span>
          ) : (
            <span className="font-bold text-slate-800 tabular-nums">
              {t.statusPaid} ({formatRupees(0)})
            </span>
          )}
        </div>

        {total <= 0 && (
          <p className="rounded-lg bg-emerald-50 px-3 py-1.5 text-sm font-semibold text-emerald-800">
            {t.noPaymentNeededNote}
          </p>
        )}
      </div>

      <p className="mt-4 border-t border-dashed border-slate-300 pt-2.5 text-center text-sm font-medium text-slate-700">
        {t.ignoreIfPaidFooter}
      </p>
    </div>
  );
};

export const DemandBillsView: React.FC<DemandBillsViewProps> = ({
  lang,
  initialMonth,
  initialSelectedIds,
  onClearInitialSelection,
  classes,
  students,
  charges,
  payments,
  appConfig,
  onBack,
  onShareWhatsApp,
}) => {
  const t = translations[lang];

  const [month, setMonth] = useState(() => initialMonth || todayISO().slice(0, 7));
  const [filterMode, setFilterMode] = useState<string>('all'); // 'all' | 'student' | classId
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [onlyWithDues, setOnlyWithDues] = useState(true);
  const [dueByDate, setDueByDate] = useState(() => getEndOfMonthISO(todayISO().slice(0, 7)));
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(initialSelectedIds || [])
  );
  const [singleBillStudentId, setSingleBillStudentId] = useState<string | null>(null);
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

  useEffect(() => {
    if (initialSelectedIds && initialSelectedIds.length > 0) {
      setOnlyWithDues(true);
      setFilterMode('all');
      setSelectedIds(new Set(initialSelectedIds));
      onClearInitialSelection?.();
    }
  }, [initialSelectedIds, onClearInitialSelection]);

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

  const filteredBills = useMemo(() => {
    let list = sortedStudents;
    if (filterMode === 'student') {
      list = selectedStudentId ? list.filter((s) => s.id === selectedStudentId) : [];
    } else if (filterMode !== 'all') {
      list = list.filter((s) => s.classId === filterMode);
    }

    if (onlyWithDues) {
      list = list.filter((s) => s.balance > 0);
    }

    return list.map((stu) =>
      computeDemandBillForStudent({
        student: stu,
        classDoc: classMap.get(stu.classId) || null,
        month,
        charges,
        payments,
      })
    );
  }, [sortedStudents, filterMode, selectedStudentId, onlyWithDues, classMap, month, charges, payments]);

  const allVisibleSelected =
    filteredBills.length > 0 && filteredBills.every((b) => selectedIds.has(b.student.id));

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredBills.map((b) => b.student.id)));
    }
  };

  const toggleSelectOne = (studentId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(studentId)) next.delete(studentId);
      else next.add(studentId);
      return next;
    });
  };

  const activeSingleBill = singleBillStudentId
    ? filteredBills.find((b) => b.student.id === singleBillStudentId) ||
      (() => {
        const stu = students.find((s) => s.id === singleBillStudentId);
        return stu
          ? computeDemandBillForStudent({
              student: stu,
              classDoc: classMap.get(stu.classId) || null,
              month,
              charges,
              payments,
            })
          : null;
      })()
    : null;

  const unpaidMonthlyByStudent = useMemo(
    () => computeUnpaidMonthlyChargesMap(charges, payments),
    [charges, payments]
  );

  const selectedBills = filteredBills.filter((b) => selectedIds.has(b.student.id));
  const dueBillsInView = useMemo(
    () => filteredBills.filter((b) => b.student.balance > 0),
    [filteredBills]
  );
  const bulkDueBills =
    selectedBills.length > 0
      ? selectedBills.filter((b) => b.student.balance > 0)
      : dueBillsInView;

  const toTemplateBill = (bill: DemandBillRow, billYearMonth: string): DemandBillTemplateItem => {
    const unpaidInfo = unpaidMonthlyByStudent.get(bill.student.id);
    const rawMonths = unpaidInfo?.unpaidMonths ?? [];
    const months =
      rawMonths.length > 0
        ? rawMonths.map((item) => ({
            label: `${formatShortMonthLabel(item.month, lang, false)} ${item.month.slice(0, 4)}`,
            amount: Math.round(item.amount),
          }))
        : [
            {
              label: t.previousDuesLine,
              amount: Math.round(bill.student.balance),
            },
          ];
    const total = months.reduce((sum, item) => sum + item.amount, 0);

    return {
      billNo: `DB-${billYearMonth}-${bill.student.roll}`,
      name: bill.student.name,
      roll: bill.student.roll,
      className: bill.classDoc?.name || '-',
      months,
      total,
    };
  };

  const handlePrintBills = async (list: DemandBillRow[]) => {
    const dueList = list
      .filter((b) => b.student.balance > 0)
      .sort(
        (a, b) =>
          a.student.roll.localeCompare(b.student.roll, undefined, { numeric: true }) ||
          a.student.name.localeCompare(b.student.name)
      );
    if (dueList.length === 0 || printing) return;

    setPrinting(true);
    try {
      const today = todayISO();
      const billYearMonth = `${today.slice(0, 4)}${today.slice(5, 7)}`;
      const billDate = formatDateDDMMYYYY(today);
      const payByISO = dueByDate || getEndOfMonthISO(today.slice(0, 7));
      const payBy = formatDateDDMMYYYY(payByISO);
      const instituteName = appConfig?.instituteName?.trim() || t.appName;
      const selectedClassName =
        filterMode !== 'all' && filterMode !== 'student'
          ? classMap.get(filterMode)?.name || t.allClasses
          : t.allClasses;

      const html = buildDemandBillsHtml({
        lang,
        instituteName,
        className: selectedClassName,
        billDate,
        payBy,
        generatedDate: billDate,
        bills: dueList.map((b) => toTemplateBill(b, billYearMonth)),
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

  const openWhatsAppForBill = (bill: DemandBillRow) => {
    const defaultMessage = buildDueReminderMessageFromTemplate({
      lang,
      appConfig,
      month,
      dueDate: dueByDate,
      student: bill.student,
      classDoc: bill.classDoc,
      previousDue: bill.previousDues,
      thisMonthFee: bill.thisMonthFee,
      paidThisMonth: bill.paidThisMonth,
    });
    onShareWhatsApp({
      title: t.whatsappReminderEditorTitle,
      phone: bill.student.phone,
      defaultMessage,
    });
  };

  const renderPayableBadge = (balance: number) => {
    if (balance > 0) {
      return (
        <span className="font-bold text-red-600 tabular-nums">
          {t.statusDue} {formatRupees(balance)}
        </span>
      );
    }
    if (balance < 0) {
      return (
        <span className="font-bold text-emerald-700 tabular-nums">
          {t.advanceLabel} {formatRupees(Math.abs(balance))}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-slate-700 tabular-nums">
        <Check className="h-4 w-4" />
        <span>{t.statusPaid}</span>
      </span>
    );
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
            {t.reportsDemandBillsTitle}
          </h2>
        </div>

        {/* Filters */}
        <section className="rounded-2xl border border-slate-100 bg-white p-4 md:p-5 shadow-sm space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="db-month"
                  className="block text-[17px] md:text-base font-semibold text-slate-800"
                >
                  {t.billMonthLabel}
                </label>
                {isMonthLocked(month, appConfig?.lockedUntilMonth) && (
                  <LockedMonthBadge lang={lang} />
                )}
              </div>
              <input
                id="db-month"
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 tabular-nums focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
              />
            </div>

            <div>
              <label
                htmlFor="db-scope"
                className="block text-[17px] md:text-base font-semibold text-slate-800"
              >
                {t.selectClassLabel}
              </label>
              <select
                id="db-scope"
                value={filterMode}
                onChange={(e) => {
                  const val = e.target.value;
                  setFilterMode(val);
                  if (val === 'student' && !selectedStudentId && sortedStudents.length > 0) {
                    setSelectedStudentId(sortedStudents[0].id);
                  }
                }}
                className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
              >
                <option value="all">{t.allClasses}</option>
                {activeClasses.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                  </option>
                ))}
                <option value="student">{t.singleStudentOption}</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="db-due-by"
                className="block text-[17px] md:text-base font-semibold text-slate-800"
              >
                {t.payByDateLabel}
              </label>
              <input
                id="db-due-by"
                type="date"
                value={dueByDate}
                onChange={(e) => setDueByDate(e.target.value)}
                className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 tabular-nums focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
              />
            </div>
          </div>

          {filterMode === 'student' && (
            <div>
              <label
                htmlFor="db-student"
                className="block text-[17px] md:text-base font-semibold text-slate-800"
              >
                {t.studentColumn}
              </label>
              <select
                id="db-student"
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
              >
                {sortedStudents.map((stu) => (
                  <option key={stu.id} value={stu.id}>
                    {stu.name} ({classMap.get(stu.classId)?.name || '-'} · {t.rollLabel} {stu.roll})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <label className="flex min-h-[48px] items-center gap-3 cursor-pointer text-[17px] md:text-base font-medium text-slate-800">
              <input
                type="checkbox"
                checked={onlyWithDues}
                onChange={(e) => setOnlyWithDues(e.target.checked)}
                className="h-5 w-5 rounded border-slate-300 text-[#00C896] focus:ring-[#00C896]"
              />
              <span>{t.onlyStudentsWithDues}</span>
            </label>

            <button
              type="button"
              disabled={bulkDueBills.length === 0 || printing}
              onClick={() => handlePrintBills(bulkDueBills)}
              className="inline-flex w-full sm:w-auto min-h-[52px] md:min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#00C896] px-4 py-2.5 text-[17px] md:text-base font-bold text-white shadow-sm hover:bg-[#00b386] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-2"
            >
              <Printer className="h-5 w-5 shrink-0" />
              <span>
                {t.printDemandBillsButton} ({bulkDueBills.length})
              </span>
            </button>
          </div>
        </section>

        {/* List */}
        {filteredBills.length === 0 ? (
          <div className="rounded-2xl border border-slate-100 bg-white p-6 text-center shadow-sm">
            <p className="text-[17px] md:text-base text-slate-600">{t.noStudentsTitle}</p>
          </div>
        ) : (
          <section className="rounded-2xl border border-slate-100 bg-white p-4 md:p-5 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <label className="flex min-h-[48px] items-center gap-3 cursor-pointer text-[17px] md:text-base font-semibold text-slate-800">
                <input
                  type="checkbox"
                  checked={allVisibleSelected}
                  onChange={toggleSelectAll}
                  className="h-5 w-5 rounded border-slate-300 text-[#00C896] focus:ring-[#00C896]"
                />
                <span>{t.selectAllLabel}</span>
              </label>
              <span className="text-[15px] md:text-sm font-semibold text-slate-600 tabular-nums">
                {t.selectedCountLabel.replace('{count}', String(selectedBills.length))}
              </span>
            </div>

            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-base">
                <thead className="border-b border-slate-200 text-sm font-semibold text-slate-600">
                  <tr>
                    <th className="w-10 py-2.5 pr-2" />
                    <th className="py-2.5 pr-3">{t.studentColumn}</th>
                    <th className="py-2.5 pr-3">{t.classLabel}</th>
                    <th className="py-2.5 pr-3">{t.rollLabel}</th>
                    <th className="py-2.5 pr-3 text-right">{t.amountPayableColumn}</th>
                    <th className="py-2.5 text-right">{t.actionsColumn}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredBills.map((bill) => {
                    const checked = selectedIds.has(bill.student.id);
                    return (
                      <tr key={bill.student.id} className="hover:bg-slate-50/70">
                        <td className="py-3 pr-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSelectOne(bill.student.id)}
                            aria-label={bill.student.name}
                            className="h-5 w-5 rounded border-slate-300 text-[#00C896] focus:ring-[#00C896]"
                          />
                        </td>
                        <td className="py-3 pr-3 font-bold text-slate-900">{bill.student.name}</td>
                        <td className="py-3 pr-3 text-slate-700">{bill.classDoc?.name || '-'}</td>
                        <td className="py-3 pr-3 tabular-nums text-slate-700">
                          {bill.student.roll}
                        </td>
                        <td className="py-3 pr-3 text-right">
                          {renderPayableBadge(bill.totalPayableNow)}
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openWhatsAppForBill(bill)}
                              aria-label={t.whatsappReminderAction}
                              title={t.whatsappReminderAction}
                              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-[#008c69] hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
                            >
                              <MessageCircle className="h-5 w-5" />
                            </button>
                            <button
                              type="button"
                              disabled={bill.student.balance <= 0 || printing}
                              onClick={() => handlePrintBills([bill])}
                              aria-label={t.printThisBillButton}
                              title={t.printThisBillButton}
                              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
                            >
                              <Printer className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setSingleBillStudentId(bill.student.id)}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                            >
                              <Eye className="h-4 w-4" />
                              <span>{t.viewBillButton}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="space-y-3 md:hidden">
              {filteredBills.map((bill) => {
                const checked = selectedIds.has(bill.student.id);
                return (
                  <div
                    key={bill.student.id}
                    className="rounded-xl border border-slate-200 p-4 space-y-3"
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSelectOne(bill.student.id)}
                        aria-label={bill.student.name}
                        className="mt-1 h-5 w-5 shrink-0 rounded border-slate-300 text-[#00C896] focus:ring-[#00C896]"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-[18px] font-bold text-slate-900 break-words">
                          {bill.student.name}
                        </p>
                        <p className="text-[15px] text-slate-600 tabular-nums">
                          {bill.classDoc?.name || '-'} · {t.rollLabel} {bill.student.roll}
                        </p>
                      </div>
                      <div className="shrink-0 text-right text-[18px]">
                        {renderPayableBadge(bill.totalPayableNow)}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setSingleBillStudentId(bill.student.id)}
                        className="flex-1 inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-[17px] font-semibold text-slate-800 hover:bg-slate-50"
                      >
                        <Eye className="h-5 w-5" />
                        <span>{t.viewBillButton}</span>
                      </button>
                      <button
                        type="button"
                        disabled={bill.student.balance <= 0 || printing}
                        onClick={() => handlePrintBills([bill])}
                        aria-label={t.printThisBillButton}
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        <Printer className="h-5 w-5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openWhatsAppForBill(bill)}
                        aria-label={t.whatsappReminderAction}
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-[#008c69] hover:bg-emerald-100"
                      >
                        <MessageCircle className="h-5 w-5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {/* Single Bill Preview Modal */}
      {activeSingleBill && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-slate-50 overflow-y-auto md:items-center md:justify-center md:bg-slate-900/50 md:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={t.demandBillTitle}
        >
          <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 md:hidden">
            <button
              type="button"
              onClick={() => setSingleBillStudentId(null)}
              className="inline-flex min-h-[52px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[17px] font-semibold text-slate-700"
            >
              <ArrowLeft className="h-5 w-5" />
              <span>{t.backButton}</span>
            </button>
            <h3 className="truncate text-[22px] font-bold text-slate-900">{t.demandBillTitle}</h3>
            <div className="w-12" aria-hidden="true" />
          </div>

          <div className="w-full px-4 py-4 md:max-w-lg md:p-0">
            <div className="relative rounded-2xl border border-slate-200 bg-white p-4 shadow-xl md:p-6 space-y-4">
              <button
                type="button"
                onClick={() => setSingleBillStudentId(null)}
                aria-label={t.closeButton}
                className="hidden md:flex absolute right-3 top-3 h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              >
                <X className="h-5 w-5" />
              </button>

              <DemandBillPrintableCard
                bill={activeSingleBill}
                month={month}
                dueByDate={dueByDate}
                appConfig={appConfig}
                lang={lang}
              />

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => openWhatsAppForBill(activeSingleBill)}
                  className="flex min-h-[52px] md:min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[17px] md:text-base font-bold text-[#008c69] hover:bg-emerald-100"
                >
                  <MessageCircle className="h-5 w-5 shrink-0" />
                  <span>{t.whatsappReminderAction}</span>
                </button>

                <button
                  type="button"
                  disabled={activeSingleBill.student.balance <= 0 || printing}
                  onClick={() => handlePrintBills([activeSingleBill])}
                  className="flex min-h-[52px] md:min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-[17px] md:text-base font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                >
                  <Printer className="h-5 w-5 shrink-0" />
                  <span>{t.printThisBillButton}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSingleBillStudentId(null)}
                  className="flex min-h-[52px] md:min-h-[48px] w-full items-center justify-center rounded-xl bg-[#00C896] px-4 py-3 text-[17px] md:text-base font-bold text-white hover:bg-[#00b386]"
                >
                  {t.closeButton}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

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
