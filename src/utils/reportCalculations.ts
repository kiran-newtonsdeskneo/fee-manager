import { getCreatedAtMillis } from '../data/ops';
import { translations } from '../i18n/translations';
import { ChargeDoc, ClassDoc, Language, PaymentDoc, StudentDoc } from '../types';
import { getPaymentMethodLabel } from './numberToWords';

export function getEndOfMonthISO(yyyyMm: string): string {
  if (!/^\d{4}-\d{2}$/.test(yyyyMm)) return `${yyyyMm}-31`;
  const [yStr, mStr] = yyyyMm.split('-');
  const lastDay = new Date(Number(yStr), Number(mStr), 0).getDate();
  return `${yStr}-${mStr}-${String(lastDay).padStart(2, '0')}`;
}

export function shiftMonthISO(yyyyMm: string, deltaMonths: number): string {
  if (!/^\d{4}-\d{2}$/.test(yyyyMm)) return yyyyMm;
  const [yStr, mStr] = yyyyMm.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1 + deltaMonths, 1);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${yyyy}-${mm}`;
}

export function toISODateFromTimestamp(ts: unknown, fallback: string): string {
  if (!ts) return fallback;
  let date: Date | null = null;
  if (ts instanceof Date) date = ts;
  else if (typeof ts === 'object') {
    const obj = ts as { toDate?: () => Date; seconds?: number };
    if (typeof obj.toDate === 'function') date = obj.toDate();
    else if (typeof obj.seconds === 'number') date = new Date(obj.seconds * 1000);
  }
  if (!date || Number.isNaN(date.getTime())) return fallback;
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export interface DemandBillRow {
  student: StudentDoc;
  classDoc: ClassDoc | null;
  previousDues: number;
  thisMonthFee: number;
  paidThisMonth: number;
  totalPayableNow: number;
}

export function computeDemandBillForStudent(params: {
  student: StudentDoc;
  classDoc: ClassDoc | null;
  month: string;
  charges: ChargeDoc[];
  payments: PaymentDoc[];
}): DemandBillRow {
  const { student, classDoc, month, charges, payments } = params;

  const thisMonthFee = charges
    .filter(
      (c) =>
        c.studentId === student.id &&
        !c.voided &&
        c.type === 'monthly' &&
        c.month === month
    )
    .reduce((sum, c) => sum + c.amount, 0);

  const paidThisMonth = payments
    .filter(
      (p) =>
        p.studentId === student.id &&
        !p.voided &&
        typeof p.paidOn === 'string' &&
        p.paidOn.slice(0, 7) === month
    )
    .reduce((sum, p) => sum + p.amount, 0);

  const totalPayableNow = student.balance;
  const previousDues = totalPayableNow - thisMonthFee + paidThisMonth;

  return {
    student,
    classDoc,
    previousDues,
    thisMonthFee,
    paidThisMonth,
    totalPayableNow,
  };
}

export interface PeriodStatementEntry {
  id: string;
  kind: 'charge' | 'payment';
  date: string;
  sortMs: number;
  description: string;
  debit: number;
  credit: number;
  delta: number;
  runningBalance: number;
}

export interface StudentPeriodStatement {
  student: StudentDoc;
  classDoc: ClassDoc | null;
  fromMonth: string;
  toMonth: string;
  openingBalance: number;
  entries: PeriodStatementEntry[];
  totalFees: number;
  totalPaid: number;
  closingBalance: number;
}

export function computeStudentPeriodStatement(params: {
  student: StudentDoc;
  classDoc: ClassDoc | null;
  fromMonth: string;
  toMonth: string;
  charges: ChargeDoc[];
  payments: PaymentDoc[];
  lang: Language;
}): StudentPeriodStatement {
  const { student, classDoc, fromMonth, toMonth, charges, payments, lang } = params;
  const t = translations[lang];
  const periodStart = `${fromMonth}-01`;
  const periodEnd = getEndOfMonthISO(toMonth);

  const chargeLabel = (ch: ChargeDoc): string => {
    const base =
      ch.type === 'opening'
        ? t.chargeOpening
        : ch.type === 'monthly'
          ? t.chargeMonthly
          : ch.type === 'discount'
            ? t.chargeDiscount
            : t.chargeAdjustment;
    const monthPart = ch.month ? ` (${ch.month})` : '';
    const notePart = ch.note && ch.note !== 'Opening dues' ? ` · ${ch.note}` : '';
    return `${base}${monthPart}${notePart}`;
  };

  interface RawEntry {
    id: string;
    kind: 'charge' | 'payment';
    date: string;
    sortMs: number;
    description: string;
    debit: number;
    credit: number;
    delta: number;
  }

  let openingBalance = 0;
  const periodRaw: RawEntry[] = [];

  charges.forEach((ch) => {
    if (ch.studentId !== student.id || ch.voided) return;
    // Charge date: first day of its month for monthly charges, otherwise its createdAt date
    const date =
      ch.type === 'monthly' && ch.month
        ? `${ch.month}-01`
        : toISODateFromTimestamp(ch.createdAt, student.joinDate || '0000-01-01');

    if (date < periodStart) {
      openingBalance += ch.amount;
      return;
    }
    if (date > periodEnd) {
      return;
    }

    periodRaw.push({
      id: ch.id,
      kind: 'charge',
      date,
      sortMs: getCreatedAtMillis(ch.createdAt, 0),
      description: chargeLabel(ch),
      debit: ch.amount >= 0 ? ch.amount : 0,
      credit: ch.amount < 0 ? Math.abs(ch.amount) : 0,
      delta: ch.amount,
    });
  });

  payments.forEach((p) => {
    if (p.studentId !== student.id || p.voided) return;
    const date = p.paidOn || toISODateFromTimestamp(p.createdAt, '0000-01-01');

    if (date < periodStart) {
      openingBalance -= p.amount;
      return;
    }
    if (date > periodEnd) {
      return;
    }

    const methodText = getPaymentMethodLabel(p.method, lang);
    const notePart = p.note ? ` · ${p.note}` : '';
    periodRaw.push({
      id: p.id,
      kind: 'payment',
      date,
      sortMs: getCreatedAtMillis(p.createdAt, 0),
      description: `${t.paymentPrefix} ${p.id} (${methodText}${notePart})`,
      debit: 0,
      credit: p.amount,
      delta: -p.amount,
    });
  });

  periodRaw.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    if (a.sortMs !== b.sortMs) return a.sortMs - b.sortMs;
    if (a.kind !== b.kind) return a.kind === 'charge' ? -1 : 1;
    return a.id.localeCompare(b.id);
  });

  let cursor = openingBalance;
  let totalFees = 0;
  let totalPaid = 0;

  const entries: PeriodStatementEntry[] = periodRaw.map((item) => {
    cursor += item.delta;
    if (item.kind === 'charge') {
      totalFees += item.delta;
    } else {
      totalPaid += item.credit;
    }
    return {
      ...item,
      runningBalance: cursor,
    };
  });

  return {
    student,
    classDoc,
    fromMonth,
    toMonth,
    openingBalance,
    entries,
    totalFees,
    totalPaid,
    closingBalance: cursor,
  };
}
