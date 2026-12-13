import { formatRupees, translations } from '../i18n/translations';
import { Language, PaymentMethod } from '../types';

const EN_ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const EN_TENS = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
];

function twoDigitsEn(n: number): string {
  if (n < 20) return EN_ONES[n];
  const ten = Math.floor(n / 10);
  const one = n % 10;
  return one ? `${EN_TENS[ten]} ${EN_ONES[one]}` : EN_TENS[ten];
}

function threeDigitsEn(n: number): string {
  const hundred = Math.floor(n / 100);
  const rest = n % 100;
  const parts: string[] = [];
  if (hundred > 0) parts.push(`${EN_ONES[hundred]} Hundred`);
  if (rest > 0) parts.push(twoDigitsEn(rest));
  return parts.join(' ');
}

export function amountToEnglishWords(amount: number): string {
  const n = Math.max(0, Math.round(amount));
  if (n === 0) return 'Rupees Zero Only';

  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const remainder = n % 1000;

  const parts: string[] = [];
  if (crore > 0) parts.push(`${amountToIndianGroupEn(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitsEn(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitsEn(thousand)} Thousand`);
  if (remainder > 0) parts.push(threeDigitsEn(remainder));

  return `Rupees ${parts.join(' ')} Only`;
}

function amountToIndianGroupEn(n: number): string {
  if (n < 100) return twoDigitsEn(n);
  if (n < 1000) return threeDigitsEn(n);
  return String(n);
}

const BN_0_TO_99: readonly string[] = [
  'শূন্য',
  'এক',
  'দুই',
  'তিন',
  'চার',
  'পাঁচ',
  'ছয়',
  'সাত',
  'আট',
  'নয়',
  'দশ',
  'এগারো',
  'বারো',
  'তেরো',
  'চৌদ্দ',
  'পনেরো',
  'ষোলো',
  'সতেরো',
  'আঠারো',
  'উনিশ',
  'বিশ',
  'একুশ',
  'বাইশ',
  'তেইশ',
  'চব্বিশ',
  'পঁচিশ',
  'ছাব্বিশ',
  'সাতাশ',
  'আটাশ',
  'ঊনত্রিশ',
  'ত্রিশ',
  'একত্রিশ',
  'বত্রিশ',
  'তেত্রিশ',
  'চৌত্রিশ',
  'পঁয়ত্রিশ',
  'ছত্রিশ',
  'সাঁইত্রিশ',
  'আটত্রিশ',
  'ঊনচল্লিশ',
  'চল্লিশ',
  'একচল্লিশ',
  'বিয়াল্লিশ',
  'তেতাল্লিশ',
  'চুয়াল্লিশ',
  'পঁয়তাল্লিশ',
  'ছেচল্লিশ',
  'সাতচল্লিশ',
  'আটচল্লিশ',
  'ঊনপঞ্চাশ',
  'পঞ্চাশ',
  'একান্ন',
  'বাহান্ন',
  'তিপ্পান্ন',
  'চুয়ান্ন',
  'পঞ্চান্ন',
  'ছাপ্পান্ন',
  'সাতান্ন',
  'আটান্ন',
  'ঊনষাট',
  'ষাট',
  'একষট্টি',
  'বাষট্টি',
  'তেষট্টি',
  'চৌষট্টি',
  'পঁয়ষট্টি',
  'ছেষট্টি',
  'সাতষট্টি',
  'আটষট্টি',
  'ঊনসত্তর',
  'সত্তর',
  'একাত্তর',
  'বাহাত্তর',
  'তিয়াত্তর',
  'চুয়াত্তর',
  'পঁচাত্তর',
  'ছিয়াত্তর',
  'সাতাত্তর',
  'আটাত্তর',
  'ঊনআশি',
  'আশি',
  'একাশি',
  'বিরাশি',
  'তিরাশি',
  'চুরাশি',
  'পঁচাশি',
  'ছিয়াশি',
  'সাতাশি',
  'আটাশি',
  'ঊননব্বই',
  'নব্বই',
  'একানব্বই',
  'বিরানব্বই',
  'তিরানব্বই',
  'চুরানব্বই',
  'পঁচানব্বই',
  'ছিয়ানব্বই',
  'সাতানব্বই',
  'আটানব্বই',
  'নিরানব্বই',
];

function threeDigitsBn(n: number): string {
  const hundred = Math.floor(n / 100);
  const rest = n % 100;
  const parts: string[] = [];
  if (hundred > 0) parts.push(`${BN_0_TO_99[hundred]} শত`);
  if (rest > 0) parts.push(BN_0_TO_99[rest]);
  return parts.join(' ');
}

export function amountToBengaliWords(amount: number): string {
  const n = Math.max(0, Math.round(amount));
  if (n === 0) return 'শূন্য টাকা মাত্র';

  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const remainder = n % 1000;

  const parts: string[] = [];
  if (crore > 0) {
    parts.push(`${crore < 100 ? BN_0_TO_99[crore] : threeDigitsBn(crore)} কোটি`);
  }
  if (lakh > 0) parts.push(`${BN_0_TO_99[lakh]} লক্ষ`);
  if (thousand > 0) parts.push(`${BN_0_TO_99[thousand]} হাজার`);
  if (remainder > 0) parts.push(threeDigitsBn(remainder));

  return `${parts.join(' ')} টাকা মাত্র`;
}

export function amountToWords(amount: number, lang: Language): string {
  return lang === 'bn' ? amountToBengaliWords(amount) : amountToEnglishWords(amount);
}

/**
 * Normalizes a guardian phone number for wa.me links:
 * strips spaces, dashes and leading 0 or +; prefixes 91 if 10 digits.
 * Returns empty string if no usable digits exist.
 */
export function normalizeWhatsAppPhone(rawPhone: string): string {
  if (!rawPhone) return '';
  const stripped = rawPhone
    .trim()
    .replace(/[\s\-()]/g, '')
    .replace(/^[+]+/, '')
    .replace(/^0+/, '')
    .replace(/\D/g, '');
  if (!stripped) return '';
  if (stripped.length === 10) return `91${stripped}`;
  if (stripped.length < 7) return '';
  return stripped;
}

export function getPaymentMethodLabel(method: PaymentMethod, lang: Language): string {
  const t = translations[lang];
  switch (method) {
    case 'cash':
      return t.methodCash;
    case 'upi':
      return t.methodUpi;
    default:
      return t.methodOther;
  }
}

export function formatDateDDMMYYYY(isoDate: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    const [yyyy, mm, dd] = isoDate.split('-');
    return `${dd}-${mm}-${yyyy}`;
  }
  return isoDate;
}

export function buildWhatsAppReceiptText(params: {
  lang: Language;
  instituteName: string;
  receiptId: string;
  paidOn: string;
  studentName: string;
  roll?: string;
  className?: string;
  amount: number;
  method: PaymentMethod;
  balanceDue: number;
  voided?: boolean;
}): string {
  const {
    lang,
    instituteName,
    receiptId,
    paidOn,
    studentName,
    roll,
    className,
    amount,
    method,
    balanceDue,
    voided,
  } = params;
  const methodLabel = getPaymentMethodLabel(method, lang);
  const header = instituteName.trim() || translations[lang].appName;
  const dateFormatted = formatDateDDMMYYYY(paidOn);

  const studentLineDetail = [
    roll ? `${translations[lang].rollLabel} ${roll}` : '',
    className || '',
  ]
    .filter(Boolean)
    .join(', ');
  const studentDisplay = studentLineDetail ? `${studentName} (${studentLineDetail})` : studentName;

  if (lang === 'bn') {
    const balanceLine =
      balanceDue > 0
        ? `বকেয়া বাকি: ${formatRupees(balanceDue)}`
        : balanceDue < 0
          ? `অগ্রিম: ${formatRupees(Math.abs(balanceDue))}`
          : 'কোনো বকেয়া নেই';

    return [
      `*${header}*`,
      voided ? `পেমেন্ট রসিদ (বাতিল): ${receiptId}` : `পেমেন্ট রসিদ: ${receiptId}`,
      `তারিখ: ${dateFormatted}`,
      `ছাত্র/ছাত্রী: ${studentDisplay}`,
      `প্রাপ্ত পরিমাণ: ${formatRupees(amount)} (${methodLabel})`,
      balanceLine,
      'ধন্যবাদ।',
    ].join('\n');
  }

  const balanceLine =
    balanceDue > 0
      ? `Balance due: ${formatRupees(balanceDue)}`
      : balanceDue < 0
        ? `Advance: ${formatRupees(Math.abs(balanceDue))}`
        : 'No dues';

  return [
    `*${header}*`,
    voided ? `Payment receipt (CANCELLED): ${receiptId}` : `Payment receipt: ${receiptId}`,
    `Date: ${dateFormatted}`,
    `Student: ${studentDisplay}`,
    `Amount received: ${formatRupees(amount)} (${methodLabel})`,
    balanceLine,
    'Thank you.',
  ].join('\n');
}

export function buildWhatsAppShareUrl(phone: string, text: string): string {
  const normalized = normalizeWhatsAppPhone(phone);
  const encoded = encodeURIComponent(text);
  return normalized ? `https://wa.me/${normalized}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}
