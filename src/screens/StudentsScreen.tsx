import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Download, FileText, Plus, Search, Users, X } from 'lucide-react';
import { ListSkeleton } from '../components/Skeletons';
import { SyncBadge } from '../components/SyncBadge';
import { formatRupees, todayISO, translations } from '../i18n/translations';
import {
  buildDuesReportHtml,
  buildMonthSheetHtml,
  formatFullMonthLabel,
  formatShortMonthLabel,
  MonthCellStatus,
} from '../reports/feeReportTemplate';
import { canUseWindowPrint, printReport } from '../reports/printReport';
import {
  ChargeDoc,
  ClassDoc,
  Language,
  MonthSkipDoc,
  PaymentDoc,
  StudentDoc,
  UserRole,
} from '../types';
import {
  buildCsvContentWithBom,
  buildExcelWorkbookBlob,
  ExcelSheetSpec,
  sanitizeCsvCell,
} from '../utils/csvAndExcel';
import { downloadOrShareBlob } from '../utils/fileDownload';
import { formatDateDDMMYYYY } from '../utils/numberToWords';
import { calendarDaysBetween, computeUnpaidMonthlyChargesMap } from '../utils/reportCalculations';

function sanitizeFilenamePart(value: string): string {
  return value
    .trim()
    .replace(/[\\/:*?"<>|\s]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
}

type StatusFilter = 'all' | 'due' | 'paid' | 'advance';
type SortOption = 'roll' | 'name' | 'dues_desc' | 'dues_asc' | 'last_payment';

interface StudentsScreenProps {
  lang: Language;
  role: UserRole;
  instituteName?: string;
  classes: ClassDoc[];
  students: StudentDoc[];
  charges: ChargeDoc[];
  payments: PaymentDoc[];
  monthSkips?: MonthSkipDoc[];
  loading: boolean;
  selectedClassId: string;
  selectedStudentId?: string | null;
  onSelectClassId: (classId: string) => void;
  onOpenStudent: (studentId: string) => void;
  onAddStudent: () => void;
}

export const StudentsScreen: React.FC<StudentsScreenProps> = ({
  lang,
  role,
  instituteName,
  classes,
  students,
  charges,
  payments,
  monthSkips = [],
  loading,
  selectedClassId,
  selectedStudentId,
  onSelectClassId,
  onOpenStudent,
  onAddStudent,
}) => {
  const t = translations[lang];
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [selectedMonth, setSelectedMonth] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('roll');
  const [noPayment30Days, setNoPayment30Days] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [reportsMenuOpen, setReportsMenuOpen] = useState(false);
  const [generatingReport, setGeneratingReport] = useState(false);
  const [exportToast, setExportToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const reportsMenuRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!exportMenuOpen && !reportsMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (exportMenuOpen && exportMenuRef.current && !exportMenuRef.current.contains(target)) {
        setExportMenuOpen(false);
      }
      if (reportsMenuOpen && reportsMenuRef.current && !reportsMenuRef.current.contains(target)) {
        setReportsMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setExportMenuOpen(false);
        setReportsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [exportMenuOpen, reportsMenuOpen]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = (kind: 'ok' | 'err', text: string, durationMs = 3000) => {
    setExportToast({ kind, text });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setExportToast(null);
      toastTimerRef.current = null;
    }, durationMs);
  };

  const activeClasses = useMemo(() => classes.filter((c) => c.active), [classes]);

  const classMap = useMemo(() => {
    const m = new Map<string, ClassDoc>();
    classes.forEach((c) => m.set(c.id, c));
    return m;
  }, [classes]);

  const latestPaymentByStudent = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of payments) {
      if (p.voided || !p.studentId || !p.paidOn) continue;
      const prev = map.get(p.studentId);
      if (!prev || p.paidOn > prev) {
        map.set(p.studentId, p.paidOn);
      }
    }
    return map;
  }, [payments]);

  const unpaidMonthlyByStudent = useMemo(
    () => computeUnpaidMonthlyChargesMap(charges, payments),
    [charges, payments]
  );

  const hasValidSelectedMonth = /^\d{4}-\d{2}$/.test(selectedMonth);
  const today = todayISO();

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    const compareRoll = (a: StudentDoc, b: StudentDoc) =>
      a.roll.localeCompare(b.roll, undefined, { numeric: true }) || a.name.localeCompare(b.name);

    return students
      .filter((s) => {
        if (selectedClassId !== 'all' && s.classId !== selectedClassId) {
          return false;
        }
        if (statusFilter === 'due' && !(s.balance > 0)) return false;
        if (statusFilter === 'paid' && s.balance !== 0) return false;
        if (statusFilter === 'advance' && !(s.balance < 0)) return false;

        if (noPayment30Days) {
          const lastPaidOn = latestPaymentByStudent.get(s.id);
          if (lastPaidOn && calendarDaysBetween(lastPaidOn, today) <= 30) {
            return false;
          }
        }

        if (hasValidSelectedMonth) {
          const info = unpaidMonthlyByStudent.get(s.id);
          if (!info || !info.unpaidMonths.some((u) => u.month === selectedMonth)) {
            return false;
          }
        }

        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.guardianName.toLowerCase().includes(q) ||
          s.phone.toLowerCase().includes(q) ||
          s.roll.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        switch (sortBy) {
          case 'name':
            return a.name.localeCompare(b.name) || compareRoll(a, b);
          case 'dues_desc':
            return b.balance - a.balance || compareRoll(a, b);
          case 'dues_asc':
            return a.balance - b.balance || compareRoll(a, b);
          case 'last_payment': {
            const paidA = latestPaymentByStudent.get(a.id) || '';
            const paidB = latestPaymentByStudent.get(b.id) || '';
            if (!paidA && paidB) return -1;
            if (paidA && !paidB) return 1;
            if (paidA !== paidB) return paidA.localeCompare(paidB);
            return compareRoll(a, b);
          }
          case 'roll':
          default:
            return compareRoll(a, b);
        }
      });
  }, [
    students,
    selectedClassId,
    statusFilter,
    noPayment30Days,
    hasValidSelectedMonth,
    selectedMonth,
    unpaidMonthlyByStudent,
    search,
    sortBy,
    latestPaymentByStudent,
    today,
  ]);

  const summary = useMemo(() => {
    let studentsWithDues = 0;
    let totalDues = 0;
    for (const s of filteredStudents) {
      if (s.balance > 0) {
        studentsWithDues += 1;
        totalDues += s.balance;
      }
    }
    return {
      totalStudents: filteredStudents.length,
      studentsWithDues,
      totalDues,
    };
  }, [filteredStudents]);

  const statusChips: { key: StatusFilter; label: string }[] = [
    { key: 'all', label: t.statusAll },
    { key: 'due', label: t.statusDue },
    { key: 'paid', label: t.statusPaid },
    { key: 'advance', label: t.statusAdvance },
  ];

  const getUnpaidAmountForSelectedMonth = (studentId: string): number | null => {
    if (!hasValidSelectedMonth) return null;
    const info = unpaidMonthlyByStudent.get(studentId);
    const entry = info?.unpaidMonths.find((u) => u.month === selectedMonth);
    return entry ? entry.amount : null;
  };

  const buildExportBaseFilename = (): string => {
    const parts = [`students-${today}`];
    if (selectedClassId !== 'all') {
      const clsName = classMap.get(selectedClassId)?.name;
      if (clsName) {
        const sanitized = sanitizeFilenamePart(clsName);
        if (sanitized) parts.push(sanitized);
      }
    }
    if (hasValidSelectedMonth) {
      parts.push(selectedMonth);
    }
    return parts.join('-');
  };

  const handleExport = async (format: 'csv' | 'xlsx') => {
    setExportMenuOpen(false);
    if (filteredStudents.length === 0 || exporting) return;

    setExporting(true);
    try {
      const headers = [
        t.rollLabel,
        t.studentNameLabel,
        t.guardianLabel,
        t.phoneLabel,
        t.classLabel,
        t.exportColDues,
        t.statusColumn,
        t.exportColLastPayment,
        t.exportColUnpaidMonths,
        t.exportColUnpaidSelectedMonth,
      ];

      const exportItems = filteredStudents.map((s) => {
        const clsName = classMap.get(s.classId)?.name || '';
        const statusText = s.balance > 0 ? 'Due' : s.balance < 0 ? 'Advance' : 'Paid';
        const lastPaidOn = latestPaymentByStudent.get(s.id);
        const lastPaymentStr = lastPaidOn ? formatDateDDMMYYYY(lastPaidOn) : '';
        const unpaidInfo = unpaidMonthlyByStudent.get(s.id);
        const unpaidMonthsStr = unpaidInfo
          ? unpaidInfo.unpaidMonths.map((u) => u.month).join(', ')
          : '';
        const selectedMonthAmt = getUnpaidAmountForSelectedMonth(s.id);
        return {
          roll: s.roll,
          name: s.name,
          guardian: s.guardianName,
          phone: s.phone,
          className: clsName,
          dues: Math.round(s.balance),
          status: statusText,
          lastPayment: lastPaymentStr,
          unpaidMonths: unpaidMonthsStr,
          unpaidSelectedMonth: selectedMonthAmt !== null ? selectedMonthAmt : '',
        };
      });

      const baseName = buildExportBaseFilename();

      if (format === 'csv') {
        const rows = exportItems.map((item) => [
          item.roll,
          item.name,
          item.guardian,
          item.phone,
          item.className,
          item.dues,
          item.status,
          item.lastPayment,
          item.unpaidMonths,
          item.unpaidSelectedMonth,
        ]);
        const csvContent = buildCsvContentWithBom(headers, rows);
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        await downloadOrShareBlob({
          blob,
          filename: `${baseName}.csv`,
          mimeType: 'text/csv;charset=utf-8;',
          shareTitle: baseName,
        });
      } else {
        const sheet: ExcelSheetSpec = {
          name: 'Students',
          columns: [
            { header: headers[0], key: 'roll', type: 'text' },
            { header: headers[1], key: 'name', type: 'text' },
            { header: headers[2], key: 'guardian', type: 'text' },
            { header: headers[3], key: 'phone', type: 'text' },
            { header: headers[4], key: 'className', type: 'text' },
            { header: headers[5], key: 'dues', type: 'signedInt' },
            { header: headers[6], key: 'status', type: 'text' },
            { header: headers[7], key: 'lastPayment', type: 'text' },
            { header: headers[8], key: 'unpaidMonths', type: 'text' },
            {
              header: headers[9],
              key: 'unpaidSelectedMonth',
              type: hasValidSelectedMonth ? 'int' : 'text',
            },
          ],
          rows: exportItems.map((item) => ({
            roll: sanitizeCsvCell(item.roll),
            name: sanitizeCsvCell(item.name),
            guardian: sanitizeCsvCell(item.guardian),
            phone: sanitizeCsvCell(item.phone),
            className: sanitizeCsvCell(item.className),
            dues: item.dues,
            status: sanitizeCsvCell(item.status),
            lastPayment: sanitizeCsvCell(item.lastPayment),
            unpaidMonths: sanitizeCsvCell(item.unpaidMonths),
            unpaidSelectedMonth:
              hasValidSelectedMonth && typeof item.unpaidSelectedMonth === 'number'
                ? item.unpaidSelectedMonth
                : '',
          })),
        };
        const blob = await buildExcelWorkbookBlob([sheet]);
        await downloadOrShareBlob({
          blob,
          filename: `${baseName}.xlsx`,
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          shareTitle: baseName,
        });
      }

      showToast(
        'ok',
        t.exportedStudentsToast.replace('{count}', String(filteredStudents.length))
      );
    } catch {
      showToast('err', t.exportErrorGeneric);
    } finally {
      setExporting(false);
    }
  };

  const getReportContext = () => {
    const resolvedInstituteName = (instituteName || '').trim() || t.appName;
    const reportClassName =
      selectedClassId !== 'all'
        ? classMap.get(selectedClassId)?.name || t.allClassesReportLabel
        : t.allClassesReportLabel;
    const formattedToday = formatDateDDMMYYYY(today);
    const filteredIds = new Set(filteredStudents.map((s) => s.id));
    return { resolvedInstituteName, reportClassName, formattedToday, filteredIds };
  };

  const handlePrintDuesReport = async () => {
    setReportsMenuOpen(false);
    if (filteredStudents.length === 0 || generatingReport) return;

    setGeneratingReport(true);
    try {
      const { resolvedInstituteName, reportClassName, formattedToday, filteredIds } =
        getReportContext();

      let totalBilled = 0;
      for (const ch of charges) {
        if (ch.voided || !filteredIds.has(ch.studentId)) continue;
        totalBilled += Math.round(ch.amount);
      }

      let totalCollected = 0;
      for (const p of payments) {
        if (p.voided || !filteredIds.has(p.studentId)) continue;
        totalCollected += Math.round(p.amount);
      }

      const dueStudents = filteredStudents
        .filter((s) => s.balance > 0)
        .sort(
          (a, b) =>
            b.balance - a.balance ||
            a.roll.localeCompare(b.roll, undefined, { numeric: true }) ||
            a.name.localeCompare(b.name)
        );

      const unpaidYearSet = new Set<string>();
      for (const s of dueStudents) {
        const info = unpaidMonthlyByStudent.get(s.id);
        if (!info) continue;
        for (const u of info.unpaidMonths) {
          unpaidYearSet.add(u.month.slice(0, 4));
        }
      }
      const includeYear = unpaidYearSet.size > 1;

      const rows = dueStudents.map((s) => {
        const unpaidInfo = unpaidMonthlyByStudent.get(s.id);
        const unpaidMonths = unpaidInfo
          ? unpaidInfo.unpaidMonths
              .map((u) => formatShortMonthLabel(u.month, lang, includeYear))
              .join(', ')
          : '—';
        const lastPaidOn = latestPaymentByStudent.get(s.id);
        const lastPaymentDate = lastPaidOn ? formatDateDDMMYYYY(lastPaidOn) : '—';
        const lastPaymentOld = Boolean(lastPaidOn && calendarDaysBetween(lastPaidOn, today) > 30);
        return {
          roll: s.roll,
          name: s.name,
          unpaidMonths,
          lastPaymentDate,
          lastPaymentOld,
          dueAmount: Math.round(s.balance),
        };
      });

      const fullyPaidNames = filteredStudents.filter((s) => s.balance <= 0).map((s) => s.name);

      const html = buildDuesReportHtml({
        lang,
        instituteName: resolvedInstituteName,
        className: reportClassName,
        asOfDate: formattedToday,
        generatedDate: formattedToday,
        totalStudentsCount: filteredStudents.length,
        totalBilled,
        totalCollected,
        fullyPaidNames,
        rows,
      });

      if (canUseWindowPrint()) {
        showToast('ok', t.reportSavePdfHintToast, 4000);
      }
      await printReport(html, () => showToast('err', t.reportPrintError));
    } catch {
      showToast('err', t.reportPrintError);
    } finally {
      setGeneratingReport(false);
    }
  };

  const handlePrintMonthSheet = async () => {
    setReportsMenuOpen(false);
    if (filteredStudents.length === 0 || generatingReport) return;

    setGeneratingReport(true);
    try {
      const { resolvedInstituteName, reportClassName, formattedToday, filteredIds } =
        getReportContext();

      const monthSet = new Set<string>();
      const monthlyChargeByStudent = new Map<string, Map<string, number>>();
      const billedByStudent = new Map<string, number>();

      for (const ch of charges) {
        if (ch.voided || !filteredIds.has(ch.studentId)) continue;
        const amt = Math.round(ch.amount);
        billedByStudent.set(ch.studentId, (billedByStudent.get(ch.studentId) ?? 0) + amt);

        if (ch.type === 'monthly' && ch.month && /^\d{4}-\d{2}$/.test(ch.month) && amt > 0) {
          monthSet.add(ch.month);
          let stuMonths = monthlyChargeByStudent.get(ch.studentId);
          if (!stuMonths) {
            stuMonths = new Map<string, number>();
            monthlyChargeByStudent.set(ch.studentId, stuMonths);
          }
          stuMonths.set(ch.month, (stuMonths.get(ch.month) ?? 0) + amt);
        }
      }

      const paidByStudent = new Map<string, number>();
      for (const p of payments) {
        if (p.voided || !filteredIds.has(p.studentId)) continue;
        const amt = Math.round(p.amount);
        paidByStudent.set(p.studentId, (paidByStudent.get(p.studentId) ?? 0) + amt);
      }

      const sortedMonths = Array.from(monthSet).sort();
      const includeYear = new Set(sortedMonths.map((m) => m.slice(0, 4))).size > 1;
      const months = sortedMonths.map((m) => ({
        month: m,
        label: formatShortMonthLabel(m, lang, includeYear),
      }));

      const rows = filteredStudents.map((s) => {
        const stuMonths = monthlyChargeByStudent.get(s.id);
        const unpaidList = unpaidMonthlyByStudent.get(s.id)?.unpaidMonths ?? [];
        const unpaidMap = new Map<string, number>();
        for (const u of unpaidList) {
          unpaidMap.set(u.month, u.amount);
        }

        const cells: Record<string, MonthCellStatus> = {};
        for (const m of sortedMonths) {
          const monthCharge = stuMonths?.get(m) ?? 0;
          if (monthCharge <= 0) {
            cells[m] = { kind: 'none' };
            continue;
          }
          const unpaidAmt = unpaidMap.get(m) ?? 0;
          if (unpaidAmt <= 0) {
            cells[m] = { kind: 'paid' };
          } else {
            cells[m] = {
              kind: 'due',
              unpaidAmount: unpaidAmt,
              partial: unpaidAmt < monthCharge,
            };
          }
        }

        return {
          roll: s.roll,
          name: s.name,
          cells,
          billed: billedByStudent.get(s.id) ?? 0,
          paid: paidByStudent.get(s.id) ?? 0,
          due: Math.round(s.balance),
        };
      });

      const skippedMonthSet = new Set<string>();
      for (const ms of monthSkips) {
        if (!ms.active || !/^\d{4}-\d{2}$/.test(ms.month)) continue;
        if (ms.classId === 'ALL' || (selectedClassId !== 'all' && ms.classId === selectedClassId)) {
          skippedMonthSet.add(ms.month);
        }
      }
      const skippedMonthNames = Array.from(skippedMonthSet)
        .sort()
        .map((m) => formatFullMonthLabel(m, lang));

      const html = buildMonthSheetHtml({
        lang,
        instituteName: resolvedInstituteName,
        className: reportClassName,
        asOfDate: formattedToday,
        generatedDate: formattedToday,
        months,
        rows,
        skippedMonthNames: skippedMonthNames.length > 0 ? skippedMonthNames : undefined,
      });

      if (canUseWindowPrint()) {
        showToast('ok', t.reportSavePdfHintToast, 4000);
      }
      await printReport(html, () => showToast('err', t.reportPrintError));
    } catch {
      showToast('err', t.reportPrintError);
    } finally {
      setGeneratingReport(false);
    }
  };

  return (
    <div className="space-y-4 pb-20 lg:pb-6">
      {role === 'teacher' && (
        <div className="rounded-xl bg-slate-100 px-4 py-2.5 text-[17px] md:text-base font-medium text-slate-700">
          {t.readOnlyBadge}
        </div>
      )}

      {/* Toolbar: stacked on mobile/tablet, unified toolbar on desktop */}
      <div className="space-y-3 lg:rounded-2xl lg:bg-white lg:p-3.5 lg:shadow-sm lg:border lg:border-slate-100">
        <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
          <div className="w-full lg:max-w-xs">
            <label
              htmlFor="students-search"
              className="block mb-1.5 text-[17px] font-semibold text-slate-800 md:sr-only"
            >
              {t.searchLabel}
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input
                id="students-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="w-full min-h-[52px] md:min-h-[48px] rounded-2xl border border-slate-200 bg-white pl-11 pr-4 py-2.5 text-[17px] md:text-base text-slate-900 placeholder:text-slate-400 shadow-sm lg:min-h-[44px] lg:rounded-xl lg:shadow-none focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:flex-1 lg:flex-wrap lg:overflow-visible lg:pb-0">
            <button
              type="button"
              onClick={() => onSelectClassId('all')}
              className={`min-h-[52px] md:min-h-[44px] shrink-0 rounded-xl px-4 py-2 text-[17px] md:text-base font-semibold transition whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-1 ${
                selectedClassId === 'all'
                  ? 'bg-[#00C896] text-white shadow-sm'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {t.allClasses}
            </button>

            {activeClasses.map((cls) => (
              <button
                key={cls.id}
                type="button"
                onClick={() => onSelectClassId(cls.id)}
                className={`min-h-[52px] md:min-h-[44px] shrink-0 rounded-xl px-4 py-2 text-[17px] md:text-base font-semibold transition whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-1 ${
                  selectedClassId === cls.id
                    ? 'bg-[#00C896] text-white shadow-sm'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                {cls.name}
              </button>
            ))}
          </div>

          {role === 'admin' && activeClasses.length > 0 && (
            <button
              type="button"
              onClick={onAddStudent}
              className="hidden lg:inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl bg-[#00C896] px-4 py-2 text-base font-bold text-white shadow-sm hover:bg-[#00b386] active:scale-[0.98] transition whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-2"
            >
              <Plus className="h-5 w-5" />
              <span>{t.addStudent}</span>
            </button>
          )}
        </div>

        {/* Status filter chips, 30-day toggle, and Sort dropdown */}
        <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between lg:border-t lg:border-slate-100 lg:pt-3">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:flex-wrap lg:overflow-visible lg:pb-0">
            {statusChips.map((chip) => {
              const active = statusFilter === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setStatusFilter(chip.key)}
                  className={`min-h-[52px] md:min-h-[40px] shrink-0 rounded-xl px-4 py-2 md:py-1.5 text-[17px] md:text-sm font-semibold transition whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-1 ${
                    active
                      ? 'bg-[#00C896] text-white shadow-sm'
                      : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}

            <button
              type="button"
              aria-pressed={noPayment30Days}
              onClick={() => setNoPayment30Days((prev) => !prev)}
              className={`min-h-[52px] md:min-h-[40px] shrink-0 rounded-xl px-4 py-2 md:py-1.5 text-[16px] md:text-sm font-semibold transition whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-1 ${
                noPayment30Days
                  ? 'bg-amber-100 text-amber-900 border border-amber-300 shadow-sm'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {t.noPaymentLast30Days}
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              <label
                htmlFor="students-month-filter"
                className="sr-only"
              >
                {t.unpaidForMonthLabel}
              </label>
              <input
                id="students-month-filter"
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                aria-label={t.unpaidForMonthLabel}
                title={t.unpaidForMonthLabel}
                className={`min-h-[52px] md:min-h-[40px] rounded-xl border px-3 py-2 md:py-1.5 text-[16px] md:text-sm font-semibold transition focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25 ${
                  hasValidSelectedMonth
                    ? 'border-[#00C896] bg-emerald-50/60 text-emerald-900'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              />
              {selectedMonth && (
                <button
                  type="button"
                  onClick={() => setSelectedMonth('')}
                  aria-label={t.clearMonthFilter}
                  title={t.clearMonthFilter}
                  className="inline-flex min-h-[52px] min-w-[48px] md:min-h-[40px] md:min-w-[40px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end md:items-center gap-2 shrink-0">
            <div className="flex flex-col md:flex-row md:items-center gap-1.5 md:gap-2 flex-1 sm:flex-none">
              <label
                htmlFor="students-sort"
                className="text-[17px] md:text-sm font-semibold text-slate-700 whitespace-nowrap"
              >
                {t.sortLabel}
              </label>
              <select
                id="students-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="min-h-[52px] md:min-h-[40px] w-full md:w-auto rounded-xl border border-slate-200 bg-white px-3.5 py-2 md:py-1.5 text-[17px] md:text-sm font-semibold text-slate-800 shadow-sm lg:shadow-none focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
              >
                <option value="roll">{t.sortRoll}</option>
                <option value="name">{t.sortNameAsc}</option>
                <option value="dues_desc">{t.sortDuesHighLow}</option>
                <option value="dues_asc">{t.sortDuesLowHigh}</option>
                <option value="last_payment">{t.sortLastPaymentOldest}</option>
              </select>
            </div>

            <div className="relative" ref={exportMenuRef}>
              <button
                type="button"
                disabled={filteredStudents.length === 0 || exporting}
                aria-haspopup="menu"
                aria-expanded={exportMenuOpen}
                onClick={() => {
                  setReportsMenuOpen(false);
                  setExportMenuOpen((prev) => !prev);
                }}
                className="inline-flex min-h-[52px] md:min-h-[40px] w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 md:py-1.5 text-[16px] md:text-sm font-semibold text-slate-800 shadow-sm lg:shadow-none hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
              >
                <Download className="h-4 w-4 text-slate-600" />
                <span>{t.exportButtonLabel}</span>
                <ChevronDown className="h-4 w-4 text-slate-500" />
              </button>
              {exportMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-1.5 w-44 z-30 rounded-xl border border-slate-200 bg-white py-1 shadow-lg"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleExport('csv')}
                    className="flex w-full min-h-[44px] md:min-h-[38px] items-center px-3.5 py-2 text-left text-[15px] md:text-sm font-medium text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:bg-emerald-50"
                  >
                    {t.exportCsvOption}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleExport('xlsx')}
                    className="flex w-full min-h-[44px] md:min-h-[38px] items-center px-3.5 py-2 text-left text-[15px] md:text-sm font-medium text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:bg-emerald-50"
                  >
                    {t.exportExcelOption}
                  </button>
                </div>
              )}
            </div>

            <div className="relative" ref={reportsMenuRef}>
              <button
                type="button"
                disabled={filteredStudents.length === 0 || generatingReport}
                aria-haspopup="menu"
                aria-expanded={reportsMenuOpen}
                onClick={() => {
                  setExportMenuOpen(false);
                  setReportsMenuOpen((prev) => !prev);
                }}
                className="inline-flex min-h-[52px] md:min-h-[40px] w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 md:py-1.5 text-[16px] md:text-sm font-semibold text-slate-800 shadow-sm lg:shadow-none hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
              >
                <FileText className="h-4 w-4 text-slate-600" />
                <span>{t.reportsButtonLabel}</span>
                <ChevronDown className="h-4 w-4 text-slate-500" />
              </button>
              {reportsMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-1.5 w-60 z-30 rounded-xl border border-slate-200 bg-white py-1 shadow-lg"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handlePrintDuesReport()}
                    className="flex w-full min-h-[44px] md:min-h-[38px] items-center px-3.5 py-2 text-left text-[15px] md:text-sm font-medium text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:bg-emerald-50"
                  >
                    {t.reportDuesPdfOption}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handlePrintMonthSheet()}
                    className="flex w-full min-h-[44px] md:min-h-[38px] items-center px-3.5 py-2 text-left text-[15px] md:text-sm font-medium text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:bg-emerald-50"
                  >
                    {t.reportMonthSheetPdfOption}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {exportToast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-24 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 rounded-xl px-4 py-2.5 text-[15px] md:text-sm font-semibold shadow-lg ${
            exportToast.kind === 'ok'
              ? 'bg-slate-900 text-white'
              : 'bg-red-600 text-white'
          }`}
        >
          {exportToast.text}
        </div>
      )}

      {/* Summary Bar */}
      {!loading && (
        <div className="grid grid-cols-3 gap-2 md:gap-3 rounded-2xl bg-white p-3.5 md:p-4 shadow-sm border border-slate-100">
          <div className="min-w-0">
            <p className="text-[14px] md:text-xs font-medium text-slate-500 truncate">
              {t.summaryTotalStudents}
            </p>
            <p className="mt-0.5 text-[20px] md:text-xl font-bold text-slate-900 tabular-nums">
              {summary.totalStudents}
            </p>
          </div>
          <div className="min-w-0 border-l border-slate-100 pl-3">
            <p className="text-[14px] md:text-xs font-medium text-slate-500 truncate">
              {t.summaryStudentsWithDues}
            </p>
            <p
              className={`mt-0.5 text-[20px] md:text-xl font-bold tabular-nums ${
                summary.studentsWithDues > 0 ? 'text-red-600' : 'text-slate-900'
              }`}
            >
              {summary.studentsWithDues}
            </p>
          </div>
          <div className="min-w-0 border-l border-slate-100 pl-3">
            <p className="text-[14px] md:text-xs font-medium text-slate-500 truncate">
              {t.summaryTotalDues}
            </p>
            <p
              className={`mt-0.5 text-[20px] md:text-xl font-bold tabular-nums ${
                summary.totalDues > 0 ? 'text-red-600' : 'text-slate-900'
              }`}
            >
              {formatRupees(summary.totalDues)}
            </p>
          </div>
        </div>
      )}

      {loading ? (
        <ListSkeleton />
      ) : filteredStudents.length === 0 ? (
        <div className="rounded-2xl bg-white p-4 md:p-8 text-center shadow-sm border border-slate-100">
          <Users className="mx-auto h-10 w-10 text-slate-300" />
          <h3 className="mt-3 text-[18px] md:text-lg font-bold text-slate-800">
            {t.noStudentsTitle}
          </h3>
          <p className="mt-1 text-[17px] md:text-base text-slate-600">{t.noStudentsDesc}</p>
        </div>
      ) : (
        <>
          {/* Mobile & Tablet Card List */}
          <div className="space-y-2.5 lg:hidden">
            {filteredStudents.map((student) => {
              const cls = classMap.get(student.classId);
              const isDue = student.balance > 0;
              const isAdvance = student.balance < 0;
              const lastPaidOn = latestPaymentByStudent.get(student.id);
              const unpaidInfo = unpaidMonthlyByStudent.get(student.id);
              const unpaidMonthsText = unpaidInfo
                ? unpaidInfo.unpaidMonths.map((u) => u.month).join(', ')
                : '—';
              const selectedMonthAmt = getUnpaidAmountForSelectedMonth(student.id);

              return (
                <button
                  key={student.id}
                  type="button"
                  onClick={() => onOpenStudent(student.id)}
                  className="flex w-full min-h-[72px] md:min-h-[76px] items-center justify-between gap-3 rounded-2xl bg-white p-4 md:px-4 md:py-3.5 text-left shadow-sm border border-slate-100 hover:border-emerald-200 active:scale-[0.99] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <p className="truncate text-[18px] font-bold text-slate-900">{student.name}</p>
                      {student.monthlyFee === 0 && (
                        <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600">
                          {t.freeStudentTag}
                        </span>
                      )}
                      <SyncBadge hasPendingWrites={student.hasPendingWrites} lang={lang} />
                    </div>
                    <p className="mt-0.5 truncate text-[15px] md:text-base text-slate-600">
                      {student.guardianName}
                      <span className="mx-1.5 text-slate-300">·</span>
                      <span className="tabular-nums">
                        {t.rollLabel} {student.roll}
                      </span>
                      {selectedClassId === 'all' && cls ? (
                        <>
                          <span className="mx-1.5 text-slate-300">·</span>
                          <span>{cls.name}</span>
                        </>
                      ) : null}
                    </p>
                    <p className="mt-0.5 text-[14px] md:text-sm text-slate-500 tabular-nums">
                      {t.lastPaymentColumn}: {lastPaidOn ? formatDateDDMMYYYY(lastPaidOn) : '—'}
                    </p>
                    <p className="mt-0.5 text-[14px] md:text-sm text-slate-500 tabular-nums break-words">
                      {t.unpaidMonthsColumn}: {unpaidMonthsText}
                    </p>
                    {selectedMonthAmt !== null && (
                      <p className="mt-0.5 text-[14px] md:text-sm font-semibold text-red-600 tabular-nums">
                        {t.unpaidAmountForMonthColumn} ({selectedMonth}): {formatRupees(selectedMonthAmt)}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span
                      className={`text-[18px] font-bold tabular-nums ${
                        isDue
                          ? 'text-red-600'
                          : isAdvance
                            ? 'text-emerald-700'
                            : 'text-slate-700'
                      }`}
                    >
                      {isAdvance
                        ? `${t.advanceLabel} ${formatRupees(Math.abs(student.balance))}`
                        : formatRupees(student.balance)}
                    </span>
                    {isDue ? (
                      <span className="inline-block rounded-lg bg-red-50 px-2.5 py-0.5 text-[14px] md:text-sm font-semibold text-red-700">
                        {t.statusDue}
                      </span>
                    ) : isAdvance ? (
                      <span className="inline-block rounded-lg bg-emerald-50 px-2.5 py-0.5 text-[14px] md:text-sm font-semibold text-emerald-700">
                        {t.statusAdvance}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-0.5 text-[14px] md:text-sm font-semibold text-slate-700">
                        <Check className="h-3.5 w-3.5" />
                        <span>{t.statusPaid}</span>
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden lg:block rounded-2xl bg-white shadow-sm border border-slate-200 overflow-hidden">
            <div className="max-h-[calc(100vh-220px)] overflow-auto">
              <table className="w-full border-collapse text-left">
                <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200">
                  <tr className="text-sm font-semibold text-slate-600">
                    <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                      {t.rollLabel}
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      {t.studentNameLabel}
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      {t.guardianLabel}
                    </th>
                    <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                      {t.phoneLabel}
                    </th>
                    <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                      {t.classLabel}
                    </th>
                    <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                      {t.lastPaymentColumn}
                    </th>
                    <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                      {t.unpaidMonthsColumn}
                    </th>
                    {hasValidSelectedMonth && (
                      <th scope="col" className="px-4 py-3.5 text-right whitespace-nowrap">
                        {t.unpaidAmountForMonthColumn}
                      </th>
                    )}
                    <th scope="col" className="px-4 py-3.5 text-right whitespace-nowrap">
                      {t.duesLabel}
                    </th>
                    <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                      {t.statusColumn}
                    </th>
                    <th scope="col" className="px-4 py-3.5 text-right whitespace-nowrap">
                      {t.actionsColumn}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-base">
                  {filteredStudents.map((student) => {
                    const cls = classMap.get(student.classId);
                    const isDue = student.balance > 0;
                    const isAdvance = student.balance < 0;
                    const isSelected = selectedStudentId === student.id;
                    const lastPaidOn = latestPaymentByStudent.get(student.id);
                    const unpaidInfo = unpaidMonthlyByStudent.get(student.id);
                    const unpaidMonthsText = unpaidInfo
                      ? unpaidInfo.unpaidMonths.map((u) => u.month).join(', ')
                      : '—';
                    const selectedMonthAmt = getUnpaidAmountForSelectedMonth(student.id);

                    return (
                      <tr
                        key={student.id}
                        tabIndex={0}
                        onClick={() => onOpenStudent(student.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onOpenStudent(student.id);
                          }
                        }}
                        className={`cursor-pointer transition-colors focus-visible:outline-none focus-visible:bg-emerald-50/70 ${
                          isSelected
                            ? 'bg-emerald-50/70'
                            : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="px-4 py-3 font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                          {student.roll}
                        </td>
                        <td className="px-4 py-3 font-bold text-slate-900">
                          <div className="flex items-center gap-1.5">
                            <span>{student.name}</span>
                            {student.monthlyFee === 0 && (
                              <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600">
                                {t.freeStudentTag}
                              </span>
                            )}
                            <SyncBadge hasPendingWrites={student.hasPendingWrites} lang={lang} />
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{student.guardianName}</td>
                        <td className="px-4 py-3 text-slate-700 tabular-nums whitespace-nowrap">
                          {student.phone}
                        </td>
                        <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                          {cls?.name || '-'}
                        </td>
                        <td className="px-4 py-3 text-slate-700 tabular-nums whitespace-nowrap">
                          {lastPaidOn ? formatDateDDMMYYYY(lastPaidOn) : '—'}
                        </td>
                        <td className="px-4 py-3 text-slate-700 text-sm tabular-nums max-w-[200px]">
                          {unpaidMonthsText}
                        </td>
                        {hasValidSelectedMonth && (
                          <td className="px-4 py-3 text-right font-semibold text-red-600 tabular-nums whitespace-nowrap">
                            {selectedMonthAmt !== null ? formatRupees(selectedMonthAmt) : '—'}
                          </td>
                        )}
                        <td
                          className={`px-4 py-3 text-right font-bold tabular-nums whitespace-nowrap ${
                            isDue
                              ? 'text-red-600'
                              : isAdvance
                                ? 'text-emerald-700'
                                : 'text-slate-700'
                          }`}
                        >
                          {isAdvance
                            ? `${t.advanceLabel} ${formatRupees(Math.abs(student.balance))}`
                            : formatRupees(student.balance)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {isDue ? (
                            <span className="inline-block rounded-lg bg-red-50 px-2.5 py-0.5 text-sm font-semibold text-red-700">
                              {t.statusDue}
                            </span>
                          ) : isAdvance ? (
                            <span className="inline-block rounded-lg bg-emerald-50 px-2.5 py-0.5 text-sm font-semibold text-emerald-700">
                              {t.statusAdvance}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-0.5 text-sm font-semibold text-slate-700">
                              <Check className="h-3.5 w-3.5" />
                              <span>{t.statusPaid}</span>
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenStudent(student.id);
                            }}
                            className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-sm font-semibold text-slate-700 hover:border-[#00C896] hover:text-[#008c69] active:scale-[0.98] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
                          >
                            {t.openAction}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Mobile & Tablet Floating Add Button */}
      {role === 'admin' && activeClasses.length > 0 && (
        <button
          type="button"
          onClick={onAddStudent}
          aria-label={t.addStudent}
          className="fixed bottom-24 right-4 z-30 flex min-h-[52px] md:h-14 items-center gap-2 rounded-2xl bg-[#00C896] px-5 text-[17px] md:text-base font-bold text-white shadow-lg hover:bg-[#00b386] active:scale-[0.97] transition lg:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-2"
        >
          <Plus className="h-6 w-6" />
          <span>{t.addStudent}</span>
        </button>
      )}
    </div>
  );
};
