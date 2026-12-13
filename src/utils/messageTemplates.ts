import { formatRupees, translations } from '../i18n/translations';
import { AppConfigDoc, ClassDoc, Language, PaymentDoc, StudentDoc } from '../types';
import { amountToWords, formatDateDDMMYYYY, getPaymentMethodLabel } from './numberToWords';

export const MESSAGE_TEMPLATE_MAX_LENGTH = 1000;

export const DEFAULT_WHATSAPP_RECEIPT_TEMPLATE_EN = [
  '*{institute}*',
  'Payment receipt: {receiptNo}',
  'Date: {date}',
  'Student: {name} (Roll {roll}, {class})',
  'Amount received: {amount} ({method})',
  '{statusLine}',
  'Thank you.',
].join('\n');

export const DEFAULT_WHATSAPP_RECEIPT_TEMPLATE_BN = [
  '*{institute}*',
  'পেমেন্ট রসিদ: {receiptNo}',
  'তারিখ: {date}',
  'ছাত্র/ছাত্রী: {name} (রোল {roll}, {class})',
  'প্রাপ্ত পরিমাণ: {amount} ({method})',
  '{statusLine}',
  'ধন্যবাদ।',
].join('\n');

export const DEFAULT_DUE_REMINDER_TEMPLATE_EN = [
  '*{institute}*',
  'Fee reminder for {month}',
  'Student: {name} (Roll {roll}, {class})',
  '{statusLine}',
  'Please pay at the earliest. Thank you.',
].join('\n');

export const DEFAULT_DUE_REMINDER_TEMPLATE_BN = [
  '*{institute}*',
  '{month} মাসের ফি সংক্রান্ত বার্তা',
  'ছাত্র/ছাত্রী: {name} (রোল {roll}, {class})',
  '{statusLine}',
  'অনুগ্রহ করে দ্রুত ফি পরিশোধ করুন। ধন্যবাদ।',
].join('\n');

export const RECEIPT_TEMPLATE_VARIABLES = [
  'institute',
  'address',
  'phone',
  'receiptNo',
  'date',
  'method',
  'note',
  'receivedBy',
  'name',
  'roll',
  'class',
  'guardian',
  'monthlyFee',
  'amount',
  'amountWords',
  'dueAmount',
  'advanceAmount',
  'statusLine',
] as const;

export const DUE_REMINDER_TEMPLATE_VARIABLES = [
  'institute',
  'address',
  'phone',
  'month',
  'dueDate',
  'name',
  'roll',
  'class',
  'guardian',
  'monthlyFee',
  'previousDue',
  'thisMonthFee',
  'paidThisMonth',
  'totalDue',
  'dueAmount',
  'advanceAmount',
  'statusLine',
] as const;

export type ReceiptTemplateVariable = (typeof RECEIPT_TEMPLATE_VARIABLES)[number];
export type DueReminderTemplateVariable = (typeof DUE_REMINDER_TEMPLATE_VARIABLES)[number];

export type MessageTemplateType = 'whatsappReceipt' | 'dueReminder';

export interface MessageTemplateSpec {
  type: MessageTemplateType;
  maxLength: number;
  variables: readonly string[];
  defaults: Record<Language, string>;
}

export const MESSAGE_TEMPLATE_SPECS: Record<MessageTemplateType, MessageTemplateSpec> = {
  whatsappReceipt: {
    type: 'whatsappReceipt',
    maxLength: MESSAGE_TEMPLATE_MAX_LENGTH,
    variables: RECEIPT_TEMPLATE_VARIABLES,
    defaults: {
      en: DEFAULT_WHATSAPP_RECEIPT_TEMPLATE_EN,
      bn: DEFAULT_WHATSAPP_RECEIPT_TEMPLATE_BN,
    },
  },
  dueReminder: {
    type: 'dueReminder',
    maxLength: MESSAGE_TEMPLATE_MAX_LENGTH,
    variables: DUE_REMINDER_TEMPLATE_VARIABLES,
    defaults: {
      en: DEFAULT_DUE_REMINDER_TEMPLATE_EN,
      bn: DEFAULT_DUE_REMINDER_TEMPLATE_BN,
    },
  },
};

export function renderTemplate(template: string, values: Record<string, string>): string {
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key: string) => {
    return Object.prototype.hasOwnProperty.call(values, key) ? values[key] : match;
  });
}

export function findUnknownVariables(template: string, allowedKeys: readonly string[]): string[] {
  const allowedSet = new Set(allowedKeys);
  const found: string[] = [];
  const seen = new Set<string>();
  const regex = /\{([^{}\r\n]*)\}/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(template)) !== null) {
    const rawToken = match[0];
    const key = match[1];
    if (!allowedSet.has(key) && !seen.has(rawToken)) {
      seen.add(rawToken);
      found.push(rawToken);
    }
  }
  return found;
}

export function getSavedReceiptTemplate(
  appConfig: AppConfigDoc | null | undefined,
  lang: Language
): string {
  const raw =
    lang === 'bn' ? appConfig?.whatsappReceiptTemplateBn : appConfig?.whatsappReceiptTemplateEn;
  if (typeof raw === 'string' && raw.length > 0) {
    return raw;
  }
  return MESSAGE_TEMPLATE_SPECS.whatsappReceipt.defaults[lang];
}

export function getSavedDueReminderTemplate(
  appConfig: AppConfigDoc | null | undefined,
  lang: Language
): string {
  const raw = lang === 'bn' ? appConfig?.dueReminderTemplateBn : appConfig?.dueReminderTemplateEn;
  if (typeof raw === 'string' && raw.length > 0) {
    return raw;
  }
  return MESSAGE_TEMPLATE_SPECS.dueReminder.defaults[lang];
}

export function formatMonthLabel(yyyyMm: string, lang: Language): string {
  if (!/^\d{4}-\d{2}$/.test(yyyyMm)) return yyyyMm;
  const [yStr, mStr] = yyyyMm.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1, 1);
  if (Number.isNaN(d.getTime())) return yyyyMm;
  return d.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-IN', {
    month: 'long',
    year: 'numeric',
  });
}

export function formatBalanceText(balance: number, lang: Language): string {
  const t = translations[lang];
  if (balance > 0) return `${t.statusDue} ${formatRupees(balance)}`;
  if (balance < 0) return `${t.advanceLabel} ${formatRupees(Math.abs(balance))}`;
  return `${t.statusPaid} (${formatRupees(0)})`;
}

export function buildStatusLine(balance: number, lang: Language): string {
  if (lang === 'bn') {
    if (balance > 0) return `বকেয়া বাকি: ${formatRupees(balance)}`;
    if (balance < 0) return `অগ্রিম: ${formatRupees(Math.abs(balance))}`;
    return 'কোনো বকেয়া নেই';
  }
  if (balance > 0) return `Balance due: ${formatRupees(balance)}`;
  if (balance < 0) return `Advance: ${formatRupees(Math.abs(balance))}`;
  return 'No dues';
}

export function buildReceiptTemplateValues(params: {
  lang: Language;
  appConfig?: AppConfigDoc | null;
  payment: PaymentDoc;
  student?: StudentDoc | null;
  classDoc?: ClassDoc | null;
  receivedByName?: string;
}): Record<string, string> {
  const { lang, appConfig, payment, student, classDoc, receivedByName } = params;
  const balance = student ? Math.round(student.balance) : 0;
  const dueAmount = balance > 0 ? balance : 0;
  const advanceAmount = balance < 0 ? Math.abs(balance) : 0;
  const monthlyFee = Math.max(0, Math.round(student?.monthlyFee ?? 0));
  const amount = Math.max(0, Math.round(payment.amount));

  return {
    institute: appConfig?.instituteName?.trim() || translations[lang].appName,
    address: appConfig?.address?.trim() || '',
    phone: appConfig?.phone?.trim() || '',
    receiptNo: payment.id,
    date: formatDateDDMMYYYY(payment.paidOn),
    method: getPaymentMethodLabel(payment.method, lang),
    note: payment.note?.trim() || '',
    receivedBy: receivedByName?.trim() || '',
    name: student?.name || payment.studentId,
    roll: student?.roll || '',
    class: classDoc?.name || '',
    guardian: student?.guardianName || '',
    monthlyFee: formatRupees(monthlyFee),
    amount: formatRupees(amount),
    amountWords: amountToWords(amount, lang),
    dueAmount: formatRupees(dueAmount),
    advanceAmount: formatRupees(advanceAmount),
    statusLine: buildStatusLine(balance, lang),
  };
}

export function buildDueReminderTemplateValues(params: {
  lang: Language;
  appConfig?: AppConfigDoc | null;
  month: string;
  dueDate?: string;
  student: StudentDoc;
  classDoc?: ClassDoc | null;
  previousDue: number;
  thisMonthFee: number;
  paidThisMonth: number;
}): Record<string, string> {
  const {
    lang,
    appConfig,
    month,
    dueDate,
    student,
    classDoc,
    previousDue,
    thisMonthFee,
    paidThisMonth,
  } = params;
  const t = translations[lang];
  const balance = Math.round(student.balance);
  const dueAmount = balance > 0 ? balance : 0;
  const advanceAmount = balance < 0 ? Math.abs(balance) : 0;
  const monthlyFee = Math.max(0, Math.round(student.monthlyFee));

  const previousDueStr =
    previousDue < 0
      ? `${t.advanceLabel} ${formatRupees(Math.abs(previousDue))}`
      : formatRupees(previousDue);

  const totalDueStr =
    balance > 0
      ? formatRupees(balance)
      : balance < 0
        ? `${t.advanceLabel} ${formatRupees(Math.abs(balance))}`
        : formatRupees(0);

  return {
    institute: appConfig?.instituteName?.trim() || t.appName,
    address: appConfig?.address?.trim() || '',
    phone: appConfig?.phone?.trim() || '',
    month: formatMonthLabel(month, lang),
    dueDate: dueDate?.trim() ? formatDateDDMMYYYY(dueDate.trim()) : '',
    name: student.name,
    roll: student.roll,
    class: classDoc?.name || '',
    guardian: student.guardianName,
    monthlyFee: formatRupees(monthlyFee),
    previousDue: previousDueStr,
    thisMonthFee: formatRupees(thisMonthFee),
    paidThisMonth: formatRupees(paidThisMonth),
    totalDue: totalDueStr,
    dueAmount: formatRupees(dueAmount),
    advanceAmount: formatRupees(advanceAmount),
    statusLine: buildStatusLine(balance, lang),
  };
}

export function getSampleReceiptTemplateValues(
  lang: Language,
  appConfig?: AppConfigDoc | null
): Record<string, string> {
  const amount = 1500;
  const due = 500;
  if (lang === 'bn') {
    return {
      institute: appConfig?.instituteName?.trim() || 'বিদ্যাসাগর কোচিং সেন্টার',
      address: appConfig?.address?.trim() || 'কলেজ রোড, বর্ধমান',
      phone: appConfig?.phone?.trim() || '9876543210',
      receiptNo: 'R-261213-A1B2',
      date: '13-12-2026',
      method: getPaymentMethodLabel('cash', 'bn'),
      note: 'ডিসেম্বর মাসের বেতন',
      receivedBy: 'রহিম স্যার',
      name: 'অনিমেষ রায়',
      roll: '12',
      class: 'দশম শ্রেণি',
      guardian: 'সুভাষ রায়',
      monthlyFee: formatRupees(1500),
      amount: formatRupees(amount),
      amountWords: amountToWords(amount, 'bn'),
      dueAmount: formatRupees(due),
      advanceAmount: formatRupees(0),
      statusLine: buildStatusLine(due, 'bn'),
    };
  }
  return {
    institute: appConfig?.instituteName?.trim() || 'Vidyasagar Coaching Center',
    address: appConfig?.address?.trim() || 'College Road, Burdwan',
    phone: appConfig?.phone?.trim() || '9876543210',
    receiptNo: 'R-261213-A1B2',
    date: '13-12-2026',
    method: getPaymentMethodLabel('cash', 'en'),
    note: 'December tuition fee',
    receivedBy: 'Rahim Sir',
    name: 'Animesh Roy',
    roll: '12',
    class: 'Class 10',
    guardian: 'Subhash Roy',
    monthlyFee: formatRupees(1500),
    amount: formatRupees(amount),
    amountWords: amountToWords(amount, 'en'),
    dueAmount: formatRupees(due),
    advanceAmount: formatRupees(0),
    statusLine: buildStatusLine(due, 'en'),
  };
}

export function getSampleDueReminderTemplateValues(
  lang: Language,
  appConfig?: AppConfigDoc | null
): Record<string, string> {
  const due = 2000;
  if (lang === 'bn') {
    return {
      institute: appConfig?.instituteName?.trim() || 'বিদ্যাসাগর কোচিং সেন্টার',
      address: appConfig?.address?.trim() || 'কলেজ রোড, বর্ধমান',
      phone: appConfig?.phone?.trim() || '9876543210',
      month: 'ডিসেম্বর ২০২৬',
      dueDate: '20-12-2026',
      name: 'অনিমেষ রায়',
      roll: '12',
      class: 'দশম শ্রেণি',
      guardian: 'সুভাষ রায়',
      monthlyFee: formatRupees(1500),
      previousDue: formatRupees(500),
      thisMonthFee: formatRupees(1500),
      paidThisMonth: formatRupees(0),
      totalDue: formatRupees(due),
      dueAmount: formatRupees(due),
      advanceAmount: formatRupees(0),
      statusLine: buildStatusLine(due, 'bn'),
    };
  }
  return {
    institute: appConfig?.instituteName?.trim() || 'Vidyasagar Coaching Center',
    address: appConfig?.address?.trim() || 'College Road, Burdwan',
    phone: appConfig?.phone?.trim() || '9876543210',
    month: 'December 2026',
    dueDate: '20-12-2026',
    name: 'Animesh Roy',
    roll: '12',
    class: 'Class 10',
    guardian: 'Subhash Roy',
    monthlyFee: formatRupees(1500),
    previousDue: formatRupees(500),
    thisMonthFee: formatRupees(1500),
    paidThisMonth: formatRupees(0),
    totalDue: formatRupees(due),
    dueAmount: formatRupees(due),
    advanceAmount: formatRupees(0),
    statusLine: buildStatusLine(due, 'en'),
  };
}

export function buildReceiptMessageFromTemplate(params: {
  lang: Language;
  appConfig?: AppConfigDoc | null;
  payment: PaymentDoc;
  student?: StudentDoc | null;
  classDoc?: ClassDoc | null;
  receivedByName?: string;
}): string {
  const template = getSavedReceiptTemplate(params.appConfig, params.lang);
  const values = buildReceiptTemplateValues(params);
  return renderTemplate(template, values);
}

export function buildDueReminderMessageFromTemplate(params: {
  lang: Language;
  appConfig?: AppConfigDoc | null;
  month: string;
  dueDate?: string;
  student: StudentDoc;
  classDoc?: ClassDoc | null;
  previousDue: number;
  thisMonthFee: number;
  paidThisMonth: number;
}): string {
  const template = getSavedDueReminderTemplate(params.appConfig, params.lang);
  const values = buildDueReminderTemplateValues(params);
  return renderTemplate(template, values);
}

export function buildStatementWhatsAppSummary(params: {
  lang: Language;
  appConfig?: AppConfigDoc | null;
  student: StudentDoc;
  classDoc?: ClassDoc | null;
  fromMonth: string;
  toMonth: string;
  openingBalance: number;
  totalFees: number;
  totalPaid: number;
  closingBalance: number;
}): string {
  const {
    lang,
    appConfig,
    student,
    classDoc,
    fromMonth,
    toMonth,
    openingBalance,
    totalFees,
    totalPaid,
    closingBalance,
  } = params;
  const institute = appConfig?.instituteName?.trim() || translations[lang].appName;
  const periodStr = `${formatMonthLabel(fromMonth, lang)} - ${formatMonthLabel(toMonth, lang)}`;
  const openStr = formatBalanceText(openingBalance, lang);
  const closeStr = formatBalanceText(closingBalance, lang);
  const classPart = classDoc?.name ? `, ${classDoc.name}` : '';

  if (lang === 'bn') {
    return [
      `*${institute}*`,
      `হিসাব বিবরণী: ${student.name} (রোল ${student.roll}${classPart})`,
      `সময়কাল: ${periodStr}`,
      `প্রারম্ভিক জের: ${openStr}`,
      `মোট চার্জ: ${formatRupees(totalFees)}`,
      `মোট জমা: ${formatRupees(totalPaid)}`,
      `সমাপনী জের: ${closeStr}`,
    ].join('\n');
  }

  return [
    `*${institute}*`,
    `Fee statement: ${student.name} (Roll ${student.roll}${classPart})`,
    `Period: ${periodStr}`,
    `Opening balance: ${openStr}`,
    `Total fees: ${formatRupees(totalFees)}`,
    `Total paid: ${formatRupees(totalPaid)}`,
    `Closing balance: ${closeStr}`,
  ].join('\n');
}
