import React, { useMemo, useState } from 'react';
import { ArrowLeft, Download, FileSpreadsheet, Share2 } from 'lucide-react';
import { getCreatedAtMillis } from '../../data/ops';
import { todayISO, translations } from '../../i18n/translations';
import {
  ChargeDoc,
  ClassDoc,
  ClassLogDoc,
  Language,
  PaymentDoc,
  StudentDoc,
  TeacherDoc,
  UserRole,
} from '../../types';
import {
  ExcelSheetSpec,
  buildCsvContentWithBom,
  buildExcelWorkbookBlob,
} from '../../utils/csvAndExcel';
import { downloadOrShareBlob, shareBlobOnMobile } from '../../utils/fileDownload';
import { shiftMonthISO } from '../../utils/reportCalculations';
import {
  normalizeLogPeriods,
  sortClassLogsNewestFirst,
} from '../../utils/teacherDiaryCalculations';

type ExportDataset = 'students' | 'dues' | 'payments' | 'charges' | 'classLogs';

interface ExportDataViewProps {
  lang: Language;
  role: UserRole;
  classes: ClassDoc[];
  students: StudentDoc[];
  charges: ChargeDoc[];
  payments: PaymentDoc[];
  teachers: TeacherDoc[];
  classLogs: ClassLogDoc[];
  onBack: () => void;
}

export const ExportDataView: React.FC<ExportDataViewProps> = ({
  lang,
  role,
  classes,
  students,
  charges,
  payments,
  teachers,
  classLogs,
  onBack,
}) => {
  const t = translations[lang];
  const today = todayISO();
  const currentMonth = today.slice(0, 7);

  const [dataset, setDataset] = useState<ExportDataset>('students');
  const [payFromDate, setPayFromDate] = useState(() => `${currentMonth}-01`);
  const [payToDate, setPayToDate] = useState(() => today);
  const [payClassId, setPayClassId] = useState('all');
  const [chargeFromMonth, setChargeFromMonth] = useState(() => shiftMonthISO(currentMonth, -2));
  const [chargeToMonth, setChargeToMonth] = useState(() => currentMonth);

  const [exporting, setExporting] = useState<'csv' | 'xlsx' | null>(null);
  const [lastExportFile, setLastExportFile] = useState<{
    blob: Blob;
    filename: string;
    mimeType: string;
    blocked: boolean;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const classMap = useMemo(() => {
    const map = new Map<string, ClassDoc>();
    classes.forEach((c) => map.set(c.id, c));
    return map;
  }, [classes]);

  const studentMap = useMemo(() => {
    const map = new Map<string, StudentDoc>();
    students.forEach((s) => map.set(s.id, s));
    return map;
  }, [students]);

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

  const activeClasses = useMemo(
    () => classes.filter((c) => c.active).sort((a, b) => a.name.localeCompare(b.name)),
    [classes]
  );

  const canShareFiles = useMemo(() => {
    try {
      return typeof navigator !== 'undefined' && typeof navigator.canShare === 'function';
    } catch {
      return false;
    }
  }, []);

  if (role !== 'admin') return null;

  const getChargeMonthISO = (ch: ChargeDoc): string => {
    if (ch.month && /^\d{4}-\d{2}$/.test(ch.month)) return ch.month;
    const ms = getCreatedAtMillis(ch.createdAt, 0);
    if (!ms) return currentMonth;
    const d = new Date(ms);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  };

  const getChargeDateISO = (ch: ChargeDoc): string => {
    if (ch.type === 'monthly' && ch.month) return `${ch.month}-01`;
    const ms = getCreatedAtMillis(ch.createdAt, 0);
    if (!ms) return '';
    const d = new Date(ms);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  };

  const sortedStudents = useMemo(
    () =>
      [...students].sort((a, b) => {
        const cA = classMap.get(a.classId)?.name || '';
        const cB = classMap.get(b.classId)?.name || '';
        if (cA !== cB) return cA.localeCompare(cB);
        return a.roll.localeCompare(b.roll, undefined, { numeric: true });
      }),
    [students, classMap]
  );

  const filteredPayments = useMemo(
    () =>
      payments.filter((p) => {
        if (payClassId !== 'all' && p.classId !== payClassId) return false;
        if (payFromDate && p.paidOn < payFromDate) return false;
        if (payToDate && p.paidOn > payToDate) return false;
        return true;
      }),
    [payments, payClassId, payFromDate, payToDate]
  );

  const filteredCharges = useMemo(
    () =>
      charges.filter((ch) => {
        const m = getChargeMonthISO(ch);
        if (chargeFromMonth && m < chargeFromMonth) return false;
        if (chargeToMonth && m > chargeToMonth) return false;
        return true;
      }),
    [charges, chargeFromMonth, chargeToMonth]
  );

  const filteredClassLogs = useMemo(() => {
    const list = classLogs.filter((log) => {
      const m = log.date ? log.date.slice(0, 7) : '';
      if (chargeFromMonth && m < chargeFromMonth) return false;
      if (chargeToMonth && m > chargeToMonth) return false;
      return true;
    });
    return sortClassLogsNewestFirst(list);
  }, [classLogs, chargeFromMonth, chargeToMonth]);

  const duesStudents = useMemo(
    () => sortedStudents.filter((s) => s.active && s.balance > 0),
    [sortedStudents]
  );

  const classDuesSummaryRows = useMemo(() => {
    const map = new Map<string, { className: string; count: number; totalDue: number }>();
    for (const stu of duesStudents) {
      const clsName = classMap.get(stu.classId)?.name || '-';
      const cur = map.get(stu.classId);
      if (cur) {
        cur.count += 1;
        cur.totalDue += Math.round(stu.balance);
      } else {
        map.set(stu.classId, {
          className: clsName,
          count: 1,
          totalDue: Math.round(stu.balance),
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.className.localeCompare(b.className));
  }, [duesStudents, classMap]);

  const rowCountForSelection = useMemo(() => {
    switch (dataset) {
      case 'students':
        return sortedStudents.length;
      case 'dues':
        return duesStudents.length;
      case 'payments':
        return filteredPayments.length;
      case 'charges':
        return filteredCharges.length;
      case 'classLogs':
        return filteredClassLogs.length;
    }
  }, [
    dataset,
    sortedStudents.length,
    duesStudents.length,
    filteredPayments.length,
    filteredCharges.length,
    filteredClassLogs.length,
  ]);

  const buildPayloadForDownload = (): {
    filenameBase: string;
    csvContent: string;
    excelSheets: ExcelSheetSpec[];
  } => {
    if (dataset === 'students') {
      const headers = [
        'Name',
        'Class',
        'Roll',
        'Guardian',
        'Phone',
        'Monthly Fee',
        'Join Date',
        'Active',
        'Status',
        'Due',
        'Advance',
      ];
      const csvRows: Array<Array<string | number>> = [];
      const xlRows: Array<Record<string, string | number>> = [];

      for (const stu of sortedStudents) {
        const clsName = classMap.get(stu.classId)?.name || '';
        const bal = Math.round(stu.balance);
        const status = bal > 0 ? 'Due' : bal < 0 ? 'Advance' : 'Paid';
        const due = bal > 0 ? bal : 0;
        const advance = bal < 0 ? Math.abs(bal) : 0;
        const fee = Math.max(0, Math.round(stu.monthlyFee));
        const activeStr = stu.active ? 'Active' : 'Inactive';

        csvRows.push([
          stu.name,
          clsName,
          stu.roll,
          stu.guardianName,
          stu.phone,
          fee,
          stu.joinDate,
          activeStr,
          status,
          due,
          advance,
        ]);
        xlRows.push({
          name: stu.name,
          className: clsName,
          roll: stu.roll,
          guardianName: stu.guardianName,
          phone: stu.phone,
          monthlyFee: fee,
          joinDate: stu.joinDate,
          active: activeStr,
          status,
          due,
          advance,
        });
      }

      return {
        filenameBase: `fee-manager-students-${today}`,
        csvContent: buildCsvContentWithBom(headers, csvRows),
        excelSheets: [
          {
            name: 'Students',
            columns: [
              { header: 'Name', key: 'name', type: 'text' },
              { header: 'Class', key: 'className', type: 'text' },
              { header: 'Roll', key: 'roll', type: 'text' },
              { header: 'Guardian', key: 'guardianName', type: 'text' },
              { header: 'Phone', key: 'phone', type: 'text', width: 16 },
              { header: 'Monthly Fee', key: 'monthlyFee', type: 'int' },
              { header: 'Join Date', key: 'joinDate', type: 'text', width: 14 },
              { header: 'Active', key: 'active', type: 'text' },
              { header: 'Status', key: 'status', type: 'text' },
              { header: 'Due', key: 'due', type: 'int' },
              { header: 'Advance', key: 'advance', type: 'int' },
            ],
            rows: xlRows,
          },
        ],
      };
    }

    if (dataset === 'dues') {
      const classSummaryHeaders = ['Class', 'Students With Dues', 'Status', 'Due', 'Advance'];
      const studentDuesHeaders = [
        'Class',
        'Roll',
        'Student',
        'Guardian',
        'Phone',
        'Monthly Fee',
        'Status',
        'Due',
        'Advance',
      ];

      const csvRows: Array<Array<string | number>> = [];
      const classXlRows: Array<Record<string, string | number>> = [];
      for (const cs of classDuesSummaryRows) {
        csvRows.push([cs.className, cs.count, 'Due', cs.totalDue, 0]);
        classXlRows.push({
          className: cs.className,
          count: cs.count,
          status: 'Due',
          due: cs.totalDue,
          advance: 0,
        });
      }
      csvRows.push([]);
      csvRows.push(studentDuesHeaders);

      const studentXlRows: Array<Record<string, string | number>> = [];
      for (const stu of duesStudents) {
        const clsName = classMap.get(stu.classId)?.name || '';
        const due = Math.max(0, Math.round(stu.balance));
        const fee = Math.max(0, Math.round(stu.monthlyFee));
        csvRows.push([
          clsName,
          stu.roll,
          stu.name,
          stu.guardianName,
          stu.phone,
          fee,
          'Due',
          due,
          0,
        ]);
        studentXlRows.push({
          className: clsName,
          roll: stu.roll,
          name: stu.name,
          guardianName: stu.guardianName,
          phone: stu.phone,
          monthlyFee: fee,
          status: 'Due',
          due,
          advance: 0,
        });
      }

      return {
        filenameBase: `fee-manager-dues-${today}`,
        csvContent: buildCsvContentWithBom(classSummaryHeaders, csvRows),
        excelSheets: [
          {
            name: 'Students Due',
            columns: [
              { header: 'Class', key: 'className', type: 'text' },
              { header: 'Roll', key: 'roll', type: 'text' },
              { header: 'Student', key: 'name', type: 'text' },
              { header: 'Guardian', key: 'guardianName', type: 'text' },
              { header: 'Phone', key: 'phone', type: 'text', width: 16 },
              { header: 'Monthly Fee', key: 'monthlyFee', type: 'int' },
              { header: 'Status', key: 'status', type: 'text' },
              { header: 'Due', key: 'due', type: 'int' },
              { header: 'Advance', key: 'advance', type: 'int' },
            ],
            rows: studentXlRows,
          },
          {
            name: 'Class Summary',
            columns: [
              { header: 'Class', key: 'className', type: 'text' },
              { header: 'Students With Dues', key: 'count', type: 'int' },
              { header: 'Status', key: 'status', type: 'text' },
              { header: 'Due', key: 'due', type: 'int' },
              { header: 'Advance', key: 'advance', type: 'int' },
            ],
            rows: classXlRows,
          },
        ],
      };
    }

    if (dataset === 'payments') {
      const headers = [
        'Receipt No',
        'Paid On',
        'Student',
        'Class',
        'Roll',
        'Phone',
        'Method',
        'Amount',
        'Status',
        'Void Reason',
        'Note',
      ];
      const csvRows: Array<Array<string | number>> = [];
      const xlRows: Array<Record<string, string | number>> = [];

      for (const p of filteredPayments) {
        const stu = studentMap.get(p.studentId);
        const clsName = classMap.get(p.classId)?.name || '';
        const status = p.voided ? 'Voided' : 'Paid';
        const amt = Math.max(0, Math.round(p.amount));
        const methodLabel = p.method.toUpperCase();

        csvRows.push([
          p.id,
          p.paidOn,
          stu?.name || p.studentId,
          clsName,
          stu?.roll || '',
          stu?.phone || '',
          methodLabel,
          amt,
          status,
          p.voidReason || '',
          p.note || '',
        ]);
        xlRows.push({
          id: p.id,
          paidOn: p.paidOn,
          studentName: stu?.name || p.studentId,
          className: clsName,
          roll: stu?.roll || '',
          phone: stu?.phone || '',
          method: methodLabel,
          amount: amt,
          status,
          voidReason: p.voidReason || '',
          note: p.note || '',
        });
      }

      return {
        filenameBase: `fee-manager-payments-${today}`,
        csvContent: buildCsvContentWithBom(headers, csvRows),
        excelSheets: [
          {
            name: 'Payments',
            columns: [
              { header: 'Receipt No', key: 'id', type: 'text', width: 18 },
              { header: 'Paid On', key: 'paidOn', type: 'text', width: 14 },
              { header: 'Student', key: 'studentName', type: 'text' },
              { header: 'Class', key: 'className', type: 'text' },
              { header: 'Roll', key: 'roll', type: 'text' },
              { header: 'Phone', key: 'phone', type: 'text', width: 16 },
              { header: 'Method', key: 'method', type: 'text' },
              { header: 'Amount', key: 'amount', type: 'int' },
              { header: 'Status', key: 'status', type: 'text' },
              { header: 'Void Reason', key: 'voidReason', type: 'text' },
              { header: 'Note', key: 'note', type: 'text' },
            ],
            rows: xlRows,
          },
        ],
      };
    }

    if (dataset === 'classLogs') {
      const headers = [
        'Date',
        'Class',
        'Teacher',
        'Subject',
        'Periods',
        'Status',
        'Note',
      ];
      const csvRows: Array<Array<string | number>> = [];
      const xlRows: Array<Record<string, string | number>> = [];

      for (const log of filteredClassLogs) {
        const clsName = classMap.get(log.classId)?.name || '';
        const teacherName =
          (log.teacherId ? teacherById.get(log.teacherId)?.name : undefined) ||
          (log.teacherUserId ? teacherByUid.get(log.teacherUserId)?.name : undefined) ||
          log.teacherUserId ||
          '';
        const periodsVal = normalizeLogPeriods(log.periods);
        const status = log.voided ? 'Voided' : 'Active';
        const noteText =
          log.voided && log.voidReason
            ? [log.note, `Voided: ${log.voidReason}`].filter(Boolean).join(' | ')
            : log.note || '';

        csvRows.push([
          log.date,
          clsName,
          teacherName,
          log.subject || '',
          periodsVal,
          status,
          noteText,
        ]);
        xlRows.push({
          date: log.date,
          className: clsName,
          teacherName,
          subject: log.subject || '',
          periods: periodsVal,
          status,
          note: noteText,
        });
      }

      return {
        filenameBase: `fee-manager-class-logs-${today}`,
        csvContent: buildCsvContentWithBom(headers, csvRows),
        excelSheets: [
          {
            name: 'Class Logs',
            columns: [
              { header: 'Date', key: 'date', type: 'text', width: 14 },
              { header: 'Class', key: 'className', type: 'text' },
              { header: 'Teacher', key: 'teacherName', type: 'text' },
              { header: 'Subject', key: 'subject', type: 'text' },
              { header: 'Periods', key: 'periods', type: 'int' },
              { header: 'Status', key: 'status', type: 'text' },
              { header: 'Note', key: 'note', type: 'text' },
            ],
            rows: xlRows,
          },
        ],
      };
    }

    // Charges
    const headers = [
      'Charge ID',
      'Date',
      'Month',
      'Type',
      'Student',
      'Class',
      'Roll',
      'Status',
      'Due',
      'Advance',
      'Void Reason',
      'Note',
    ];
    const csvRows: Array<Array<string | number>> = [];
    const xlRows: Array<Record<string, string | number>> = [];

    for (const ch of filteredCharges) {
      const stu = studentMap.get(ch.studentId);
      const clsName = classMap.get(ch.classId)?.name || '';
      const amt = Math.round(ch.amount);
      const due = amt > 0 ? amt : 0;
      const advance = amt < 0 ? Math.abs(amt) : 0;
      const status = ch.voided
        ? 'Voided'
        : ch.type === 'discount'
          ? 'Discount'
          : amt < 0
            ? 'Credit'
            : amt > 0
              ? 'Due'
              : 'Paid';
      const monthStr = getChargeMonthISO(ch);
      const dateStr = getChargeDateISO(ch);

      csvRows.push([
        ch.id,
        dateStr,
        monthStr,
        ch.type,
        stu?.name || ch.studentId,
        clsName,
        stu?.roll || '',
        status,
        due,
        advance,
        ch.voidReason || '',
        ch.note || '',
      ]);
      xlRows.push({
        id: ch.id,
        date: dateStr,
        month: monthStr,
        type: ch.type,
        studentName: stu?.name || ch.studentId,
        className: clsName,
        roll: stu?.roll || '',
        status,
        due,
        advance,
        voidReason: ch.voidReason || '',
        note: ch.note || '',
      });
    }

    return {
      filenameBase: `fee-manager-charges-${today}`,
      csvContent: buildCsvContentWithBom(headers, csvRows),
      excelSheets: [
        {
          name: 'Charges',
          columns: [
            { header: 'Charge ID', key: 'id', type: 'text', width: 24 },
            { header: 'Date', key: 'date', type: 'text', width: 14 },
            { header: 'Month', key: 'month', type: 'text', width: 12 },
            { header: 'Type', key: 'type', type: 'text' },
            { header: 'Student', key: 'studentName', type: 'text' },
            { header: 'Class', key: 'className', type: 'text' },
            { header: 'Roll', key: 'roll', type: 'text' },
            { header: 'Status', key: 'status', type: 'text' },
            { header: 'Due', key: 'due', type: 'int' },
            { header: 'Advance', key: 'advance', type: 'int' },
            { header: 'Void Reason', key: 'voidReason', type: 'text' },
            { header: 'Note', key: 'note', type: 'text' },
          ],
          rows: xlRows,
        },
      ],
    };
  };

  const handleDownload = async (format: 'csv' | 'xlsx') => {
    if (exporting) return;
    setError(null);
    setExporting(format);
    try {
      const payload = buildPayloadForDownload();
      let blob: Blob;
      let filename: string;
      let mimeType: string;

      if (format === 'csv') {
        blob = new Blob([payload.csvContent], { type: 'text/csv;charset=utf-8' });
        filename = `${payload.filenameBase}.csv`;
        mimeType = 'text/csv';
      } else {
        blob = await buildExcelWorkbookBlob(payload.excelSheets);
        filename = `${payload.filenameBase}.xlsx`;
        mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      }

      const res = await downloadOrShareBlob({
        blob,
        filename,
        mimeType,
        shareTitle: filename,
      });

      setLastExportFile({
        blob,
        filename,
        mimeType,
        blocked: res.method === 'blocked',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errGeneric);
    } finally {
      setExporting(null);
    }
  };

  const datasetOptions: { id: ExportDataset; label: string }[] = [
    { id: 'students', label: t.exportTypeStudents },
    { id: 'dues', label: t.exportTypeDues },
    { id: 'payments', label: t.exportTypePayments },
    { id: 'charges', label: t.exportTypeCharges },
    { id: 'classLogs', label: t.exportTypeClassLogs },
  ];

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
          {t.dataToolExportTitle}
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

      <section className="rounded-2xl border border-slate-100 bg-white p-4 md:p-5 shadow-sm space-y-4">
        <div>
          <p className="text-[17px] md:text-base font-semibold text-slate-800">
            {t.exportDataTypeLabel}
          </p>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {datasetOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setDataset(opt.id);
                  setLastExportFile(null);
                }}
                className={`min-h-[52px] md:min-h-[44px] rounded-xl border px-4 py-2.5 text-left text-[17px] md:text-base font-semibold transition ${
                  dataset === opt.id
                    ? 'border-[#00C896] bg-emerald-50 text-[#008c69]'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {dataset === 'payments' && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3 border-t border-slate-100 pt-4">
            <div>
              <label
                htmlFor="exp-pay-from"
                className="block text-[17px] md:text-base font-semibold text-slate-800"
              >
                {t.exportFromDateLabel}
              </label>
              <input
                id="exp-pay-from"
                type="date"
                value={payFromDate}
                onChange={(e) => setPayFromDate(e.target.value)}
                className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2.5 text-[17px] md:text-base tabular-nums focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
              />
            </div>

            <div>
              <label
                htmlFor="exp-pay-to"
                className="block text-[17px] md:text-base font-semibold text-slate-800"
              >
                {t.exportToDateLabel}
              </label>
              <input
                id="exp-pay-to"
                type="date"
                value={payToDate}
                onChange={(e) => setPayToDate(e.target.value)}
                className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2.5 text-[17px] md:text-base tabular-nums focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
              />
            </div>

            <div>
              <label
                htmlFor="exp-pay-cls"
                className="block text-[17px] md:text-base font-semibold text-slate-800"
              >
                {t.exportClassOptionalLabel}
              </label>
              <select
                id="exp-pay-cls"
                value={payClassId}
                onChange={(e) => setPayClassId(e.target.value)}
                className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[17px] md:text-base focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
              >
                <option value="all">{t.allClasses}</option>
                {activeClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {(dataset === 'charges' || dataset === 'classLogs') && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 border-t border-slate-100 pt-4">
            <div>
              <label
                htmlFor="exp-chg-from"
                className="block text-[17px] md:text-base font-semibold text-slate-800"
              >
                {t.fromMonthLabel}
              </label>
              <input
                id="exp-chg-from"
                type="month"
                value={chargeFromMonth}
                onChange={(e) => setChargeFromMonth(e.target.value)}
                className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2.5 text-[17px] md:text-base tabular-nums focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
              />
            </div>

            <div>
              <label
                htmlFor="exp-chg-to"
                className="block text-[17px] md:text-base font-semibold text-slate-800"
              >
                {t.toMonthLabel}
              </label>
              <input
                id="exp-chg-to"
                type="month"
                value={chargeToMonth}
                onChange={(e) => setChargeToMonth(e.target.value)}
                className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2.5 text-[17px] md:text-base tabular-nums focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
              />
            </div>
          </div>
        )}

        {rowCountForSelection === 0 && (
          <p className="text-[15px] md:text-sm text-amber-800">{t.exportNoRowsNote}</p>
        )}

        <div className="flex flex-col gap-3 pt-1 sm:flex-row">
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => void handleDownload('csv')}
            className="inline-flex w-full sm:flex-1 min-h-[52px] md:min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-[17px] md:text-base font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="h-5 w-5 shrink-0" />
            <span>{exporting === 'csv' ? t.exportPreparingLabel : t.exportDownloadCsvButton}</span>
          </button>

          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => void handleDownload('xlsx')}
            className="inline-flex w-full sm:flex-1 min-h-[52px] md:min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#00C896] px-5 py-3 text-[17px] md:text-base font-bold text-white shadow-sm hover:bg-[#00b386] disabled:opacity-50"
          >
            <FileSpreadsheet className="h-5 w-5 shrink-0" />
            <span>
              {exporting === 'xlsx' ? t.exportPreparingLabel : t.exportDownloadExcelButton}
            </span>
          </button>
        </div>
      </section>

      {lastExportFile && (
        <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 space-y-3">
          <p className="text-[17px] md:text-base font-semibold text-emerald-950 break-all">
            {t.exportSuccessMsg.replace('{file}', lastExportFile.filename)}
          </p>
          {lastExportFile.blocked && (
            <p className="text-[15px] md:text-sm text-amber-900">{t.exportMobileHintMsg}</p>
          )}
          {canShareFiles && (
            <button
              type="button"
              onClick={() =>
                void shareBlobOnMobile({
                  blob: lastExportFile.blob,
                  filename: lastExportFile.filename,
                  mimeType: lastExportFile.mimeType,
                  shareTitle: lastExportFile.filename,
                })
              }
              className="inline-flex w-full sm:w-auto min-h-[52px] md:min-h-[44px] items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-white px-4 py-2 text-[17px] md:text-base font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <Share2 className="h-5 w-5" />
              <span>{t.exportShareFileButton}</span>
            </button>
          )}
        </section>
      )}
    </div>
  );
};
