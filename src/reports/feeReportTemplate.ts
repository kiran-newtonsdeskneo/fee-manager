import { ChargeDoc, Language, PaymentDoc, StudentDoc } from '../types';

export interface DuesReportRow {
  roll: string;
  name: string;
  unpaidMonths: string;
  lastPaymentDate: string; // dd-mm-yyyy or "—"
  lastPaymentOld: boolean; // true if older than 30 days
  dueAmount: number;
}

export interface DuesReportFilterState {
  search?: string;
  selectedMonth?: string; // YYYY-MM or ""
  noPayment30Days?: boolean;
}

export interface DuesReportInput {
  lang: Language;
  instituteName: string;
  className: string;
  asOfDate: string; // dd-mm-yyyy
  generatedDate: string; // dd-mm-yyyy
  totalStudentsCount?: number;
  studentsWithDuesCount?: number;
  totalBilled: number;
  totalCollected: number;
  totalDue?: number;
  fullyPaidNames?: string[];
  advanceNames?: string[];
  appliedFilters?: string[];
  rows: DuesReportRow[];
}

export type MonthCellStatus =
  | { kind: 'none' }
  | { kind: 'paid' }
  | { kind: 'due'; unpaidAmount: number; partial: boolean };

export interface MonthSheetColumn {
  month: string; // YYYY-MM
  label: string; // e.g., "Apr"
}

export interface MonthSheetRow {
  roll: string;
  name: string;
  cells: Record<string, MonthCellStatus>;
  billed: number;
  paid: number;
  due: number;
}

export interface MonthSheetInput {
  lang: Language;
  instituteName: string;
  className: string;
  asOfDate: string; // dd-mm-yyyy
  generatedDate: string; // dd-mm-yyyy
  months: MonthSheetColumn[];
  rows: MonthSheetRow[];
  skippedMonthNames?: string[];
  appliedFilters?: string[];
}

const SHORT_MONTHS_EN = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const SHORT_MONTHS_BN = [
  'জানু',
  'ফেব',
  'মার্চ',
  'এপ্রি',
  'মে',
  'জুন',
  'জুলাই',
  'আগ',
  'সেপ্টে',
  'অক্টো',
  'নভে',
  'ডিসে',
];

const FULL_MONTHS_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const FULL_MONTHS_BN = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

export function formatShortMonthLabel(
  yyyyMm: string,
  lang: Language,
  includeYear = false
): string {
  const match = /^(\d{4})-(\d{2})$/.exec(yyyyMm);
  if (!match) return yyyyMm;
  const idx = Number(match[2]) - 1;
  const names = lang === 'bn' ? SHORT_MONTHS_BN : SHORT_MONTHS_EN;
  const base = names[idx] ?? yyyyMm;
  return includeYear ? `${base} '${match[1].slice(2)}` : base;
}

export function formatFullMonthLabel(yyyyMm: string, lang: Language): string {
  const match = /^(\d{4})-(\d{2})$/.exec(yyyyMm);
  if (!match) return yyyyMm;
  const idx = Number(match[2]) - 1;
  const names = lang === 'bn' ? FULL_MONTHS_BN : FULL_MONTHS_EN;
  return names[idx] ?? yyyyMm;
}

export function escapeHtml(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeCssString(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r?\n/g, ' ');
}

function formatIndianInt(value: number): string {
  const safe = Math.round(Number.isFinite(value) ? value : 0);
  return Math.abs(safe).toLocaleString('en-IN');
}

function buildReportStyles(params: {
  lang: Language;
  generatedDate: string;
}): string {
  const { lang, generatedDate } = params;
  const gen = escapeCssString(generatedDate);
  const duesFooterLeft =
    lang === 'bn'
      ? `তৈরি হয়েছে ${gen} · Fee Manager থেকে`
      : `Generated on ${gen} from Fee Manager`;
  const sheetFooterLeft =
    lang === 'bn'
      ? `তৈরি হয়েছে ${gen} · Fee Manager থেকে - পেমেন্ট পুরনো মাস থেকে সমন্বয় করা হয়`
      : `Generated on ${gen} from Fee Manager - payments are applied to the oldest month first`;
  const pageLeft = lang === 'bn' ? 'পৃষ্ঠা ' : 'Page ';
  const pageMid = lang === 'bn' ? ' / ' : ' of ';

  return `:root{--ink:#1B2430;--muted:#5B6675;--line:#DDE3EA;--soft:#E8EDF2;--head:#F2F5F8;--brand:#0B7A5A;--due:#B3261E;--due-bg:#FDECEA}
*{box-sizing:border-box}
html{font-family:Inter,"Noto Sans Bengali",Arial,sans-serif;color:var(--ink);font-size:10.5pt;line-height:1.4;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;background:#fff}
@page dues{size:A4 portrait;margin:14mm 14mm 18mm;@bottom-left{content:"${duesFooterLeft}";font:8pt Inter,"Noto Sans Bengali",Arial,sans-serif;color:#5B6675}@bottom-right{content:"${pageLeft}" counter(page) "${pageMid}" counter(pages);font:8pt Inter,"Noto Sans Bengali",Arial,sans-serif;color:#5B6675}}
@page sheet{size:A4 landscape;margin:12mm 14mm 16mm;@bottom-left{content:"${sheetFooterLeft}";font:8pt Inter,"Noto Sans Bengali",Arial,sans-serif;color:#5B6675}@bottom-right{content:"${pageLeft}" counter(page) "${pageMid}" counter(pages);font:8pt Inter,"Noto Sans Bengali",Arial,sans-serif;color:#5B6675}}
.report.dues{page:dues}
.report.sheet{page:sheet}
.report{break-after:page}
.report:last-child{break-after:auto}
@media screen{body{background:#E9EDF1;padding:24px}.report{background:#fff;margin:0 auto 24px;padding:14mm;box-shadow:0 2px 12px rgba(0,0,0,.12)}.report.dues{width:210mm}.report.sheet{width:297mm}}
.hd{display:flex;justify-content:space-between;align-items:flex-end;padding-bottom:12px;border-bottom:3px solid var(--brand);margin-bottom:16px}
.inst{font-size:16pt;font-weight:700}
.sub{font-size:9.5pt;color:var(--muted)}
h1{margin:0;font-size:20pt;font-weight:700;text-align:right}
.meta{font-size:9.5pt;color:var(--muted);text-align:right;margin-top:3px}
.cards{display:flex;gap:10px;margin-bottom:16px}
.card{flex:1;border:1px solid var(--line);border-radius:8px;padding:12px 14px;break-inside:avoid}
.card .lb{font-size:9pt;color:var(--muted)}
.card .v{font-size:19pt;font-weight:700;margin-top:2px}
.card .v small{font-size:10pt;font-weight:500;color:var(--muted)}
.card.alert{border-color:#F0C4C0;background:#FDF3F2}
.card.alert .lb,.card.alert .v{color:var(--due)}
.card.alert .lb{font-weight:600}
h2{font-size:11.5pt;font-weight:600;margin:0 0 8px}
.t{width:100%;border-collapse:separate;border-spacing:0;border:1px solid var(--line);border-radius:8px;overflow:clip;font-size:10.5pt}
.t thead{display:table-header-group}
.t tfoot{display:table-row-group}
.t tr{break-inside:avoid}
.t th,.t td{padding:9px 10px;text-align:left;border-bottom:1px solid var(--soft);font-weight:400}
.t thead th{background:var(--head);color:var(--muted);font-size:8.5pt;font-weight:600;letter-spacing:.04em;text-transform:uppercase;border-bottom:1px solid var(--line)}
.t tbody th{font-weight:600}
.t tbody tr:last-child th,.t tbody tr:last-child td{border-bottom:0}
.t tfoot td{background:var(--head);font-weight:700;border-bottom:0;border-top:1px solid var(--line)}
.num{text-align:right!important}
.c{text-align:center!important}
.muted{color:var(--muted)}
.old{color:var(--due);font-weight:600}
.due-amt{color:var(--due);font-weight:700}
.ok-amt{color:var(--brand);font-weight:600}
.pill{display:inline-block;background:var(--due-bg);color:var(--due);font-weight:600;font-size:8.5pt;padding:2px 8px;border-radius:999px;white-space:nowrap}
.tick{vertical-align:middle}
.note{font-size:9.5pt;color:var(--muted);margin-top:12px}
.legend{display:flex;gap:18px;align-items:center;font-size:9.5pt;color:var(--muted);margin-top:12px}
.legend .right{margin-left:auto}`;
}

const PAID_TICK_SVG = (label: string) =>
  `<svg class="tick" viewBox="0 0 16 16" width="15" height="15" role="img" aria-label="${escapeHtml(label)}"><path d="M3 8.5l3.2 3.2L13 5" fill="none" stroke="#0B7A5A" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

function chunkArray<T>(items: T[], maxSize: number): T[][] {
  if (items.length === 0) return [[]];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += maxSize) {
    chunks.push(items.slice(i, i + maxSize));
  }
  return chunks;
}

export function buildAppliedFilterLabels(
  filters: DuesReportFilterState,
  lang: Language
): string[] {
  const isBn = lang === 'bn';
  const applied: string[] = [];
  const q = (filters.search ?? '').trim();
  if (q) {
    applied.push(isBn ? `খোঁজ "${q}"` : `Search "${q}"`);
  }
  const month = (filters.selectedMonth ?? '').trim();
  if (/^\d{4}-\d{2}$/.test(month)) {
    applied.push(isBn ? `বকেয়া মাস ${month}` : `Unpaid for month ${month}`);
  }
  if (filters.noPayment30Days) {
    applied.push(isBn ? 'গত ৩০ দিনে পেমেন্ট নেই' : 'No payment in last 30 days');
  }
  return applied;
}

export interface PrepareDuesReportParams {
  lang: Language;
  instituteName: string;
  className: string;
  selectedClassId: string; // 'all' or specific classId
  asOfISO: string; // YYYY-MM-DD
  asOfDate: string; // dd-mm-yyyy
  generatedDate: string; // dd-mm-yyyy
  students: StudentDoc[];
  charges: ChargeDoc[];
  payments: PaymentDoc[];
  unpaidMonthlyByStudent: Map<string, { unpaidMonths: Array<{ month: string; amount: number }> }>;
  latestPaymentByStudent: Map<string, string>;
  filters: DuesReportFilterState;
  formatDate: (iso: string) => string;
  daysBetween: (fromISO: string, toISO: string) => number;
}

export function prepareDuesReportInput(params: PrepareDuesReportParams): DuesReportInput {
  const scopeStudents = params.students.filter(
    (s) => s.active && (params.selectedClassId === 'all' || s.classId === params.selectedClassId)
  );
  const scopeIds = new Set(scopeStudents.map((s) => s.id));

  let totalBilled = 0;
  for (const ch of params.charges) {
    if (ch.voided || !scopeIds.has(ch.studentId)) continue;
    totalBilled += Math.round(ch.amount);
  }

  let totalCollected = 0;
  for (const p of params.payments) {
    if (p.voided || !scopeIds.has(p.studentId)) continue;
    totalCollected += Math.round(p.amount);
  }

  let studentsWithDuesCount = 0;
  let totalDue = 0;
  const fullyPaidNames: string[] = [];
  const advanceNames: string[] = [];
  for (const s of scopeStudents) {
    if (s.balance > 0) {
      studentsWithDuesCount += 1;
      totalDue += Math.round(s.balance);
    } else if (s.balance === 0) {
      fullyPaidNames.push(s.name);
    } else {
      advanceNames.push(s.name);
    }
  }

  const q = (params.filters.search ?? '').trim().toLowerCase();
  const monthFilter = (params.filters.selectedMonth ?? '').trim();
  const hasMonthFilter = /^\d{4}-\d{2}$/.test(monthFilter);
  const noPayment30 = Boolean(params.filters.noPayment30Days);

  const dueStudents = scopeStudents
    .filter((s) => {
      if (!(s.balance > 0)) return false;

      if (noPayment30) {
        const lastPaidOn = params.latestPaymentByStudent.get(s.id);
        if (lastPaidOn && params.daysBetween(lastPaidOn, params.asOfISO) <= 30) {
          return false;
        }
      }

      if (hasMonthFilter) {
        const info = params.unpaidMonthlyByStudent.get(s.id);
        if (!info || !info.unpaidMonths.some((u) => u.month === monthFilter)) {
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
    .sort(
      (a, b) =>
        b.balance - a.balance ||
        a.roll.localeCompare(b.roll, undefined, { numeric: true }) ||
        a.name.localeCompare(b.name)
    );

  const unpaidYearSet = new Set<string>();
  for (const s of dueStudents) {
    const info = params.unpaidMonthlyByStudent.get(s.id);
    if (!info) continue;
    for (const u of info.unpaidMonths) {
      unpaidYearSet.add(u.month.slice(0, 4));
    }
  }
  const includeYear = unpaidYearSet.size > 1;

  const rows: DuesReportRow[] = dueStudents.map((s) => {
    const unpaidInfo = params.unpaidMonthlyByStudent.get(s.id);
    const unpaidMonths = unpaidInfo
      ? unpaidInfo.unpaidMonths
          .map((u) => formatShortMonthLabel(u.month, params.lang, includeYear))
          .join(', ')
      : '—';
    const lastPaidOn = params.latestPaymentByStudent.get(s.id);
    const lastPaymentDate = lastPaidOn ? params.formatDate(lastPaidOn) : '—';
    const lastPaymentOld = Boolean(
      lastPaidOn && params.daysBetween(lastPaidOn, params.asOfISO) > 30
    );
    return {
      roll: s.roll,
      name: s.name,
      unpaidMonths,
      lastPaymentDate,
      lastPaymentOld,
      dueAmount: Math.round(s.balance),
    };
  });

  const appliedFilters = buildAppliedFilterLabels(params.filters, params.lang);

  return {
    lang: params.lang,
    instituteName: params.instituteName,
    className: params.className,
    asOfDate: params.asOfDate,
    generatedDate: params.generatedDate,
    totalStudentsCount: scopeStudents.length,
    studentsWithDuesCount,
    totalBilled,
    totalCollected,
    totalDue,
    fullyPaidNames,
    advanceNames,
    appliedFilters: appliedFilters.length > 0 ? appliedFilters : undefined,
    rows,
  };
}

export function buildDuesReportHtml(input: DuesReportInput): string {
  const {
    lang,
    instituteName,
    className,
    asOfDate,
    generatedDate,
    totalBilled,
    totalCollected,
    rows,
  } = input;

  const isBn = lang === 'bn';
  const fullyPaidNames = input.fullyPaidNames ?? [];
  const advanceNames = input.advanceNames ?? [];
  const studentsWithDuesCount = input.studentsWithDuesCount ?? rows.length;
  const totalStudentsCount =
    input.totalStudentsCount ??
    studentsWithDuesCount + fullyPaidNames.length + advanceNames.length;
  const listedTotalDue = rows.reduce((sum, r) => sum + Math.max(0, Math.round(r.dueAmount)), 0);
  const cardTotalDue =
    input.totalDue !== undefined ? Math.max(0, Math.round(input.totalDue)) : listedTotalDue;
  const appliedFilters = (input.appliedFilters ?? []).map((f) => f.trim()).filter(Boolean);

  const labels = isBn
    ? {
        docTitle: 'বকেয়া রিপোর্ট',
        title: 'বকেয়া রিপোর্ট',
        asOf: 'তারিখ',
        filtersAppliedPrefix: 'প্রযুক্ত ফিল্টার:',
        studentsWithDues: 'বকেয়া থাকা ছাত্রছাত্রী',
        of: 'মোট',
        totalBilledCollected: 'মোট বিল / আদায়',
        totalDue: 'মোট বকেয়া',
        tableHeading: 'বকেয়া তালিকা (বেশি থেকে কম)',
        colRoll: 'রোল',
        colStudent: 'ছাত্রছাত্রী',
        colUnpaidMonths: 'বকেয়া মাস',
        colLastPayment: 'শেষ পেমেন্ট',
        colDue: 'বকেয়া',
        total: 'মোট',
        listedTotal: 'তালিকার মোট',
        fullyPaidPrefix: 'সম্পূর্ণ পরিশোধিত:',
        advancePrefix: 'অগ্রিম:',
        oldNote: 'লাল রঙের শেষ পেমেন্ট তারিখ মানে ৩০ দিনের বেশি পেমেন্ট নেই।',
        noDuesRow: 'কোনো বকেয়া নেই।',
      }
    : {
        docTitle: 'Dues Report',
        title: 'Dues Report',
        asOf: 'As of',
        filtersAppliedPrefix: 'Filters applied:',
        studentsWithDues: 'Students with dues',
        of: 'of',
        totalBilledCollected: 'Total billed / collected',
        totalDue: 'Total due',
        tableHeading: 'Pending dues, highest first',
        colRoll: 'Roll',
        colStudent: 'Student',
        colUnpaidMonths: 'Unpaid months',
        colLastPayment: 'Last payment',
        colDue: 'Due',
        total: 'Total',
        listedTotal: 'Listed total',
        fullyPaidPrefix: 'Fully paid:',
        advancePrefix: 'Advance:',
        oldNote: 'A last-payment date in red means no payment for over 30 days.',
        noDuesRow: 'No pending dues.',
      };

  const footerLabel = listedTotalDue !== cardTotalDue ? labels.listedTotal : labels.total;

  const filtersNoteHtml =
    appliedFilters.length > 0
      ? `<div class="meta">${escapeHtml(labels.filtersAppliedPrefix)} ${escapeHtml(appliedFilters.join(', '))}</div>`
      : '';

  const rowsHtml =
    rows.length === 0
      ? `<tr><td colspan="5" class="c muted">${escapeHtml(labels.noDuesRow)}</td></tr>`
      : rows
          .map((row) => {
            const lastClass = row.lastPaymentOld ? 'old' : '';
            const unpaidText = row.unpaidMonths.trim() || '—';
            const lastPayText = row.lastPaymentDate.trim() || '—';
            return `<tr><td class="muted">${escapeHtml(row.roll)}</td><th scope="row">${escapeHtml(row.name)}</th><td>${escapeHtml(unpaidText)}</td><td class="${lastClass}">${escapeHtml(lastPayText)}</td><td class="num due-amt">&#8377;${formatIndianInt(Math.max(0, row.dueAmount))}</td></tr>`;
          })
          .join('\n');

  const noteLines: string[] = [];
  if (fullyPaidNames.length > 0) {
    noteLines.push(
      `${escapeHtml(labels.fullyPaidPrefix)} <b style="color:var(--brand)">${escapeHtml(fullyPaidNames.join(', '))}</b>.`
    );
  }
  if (advanceNames.length > 0) {
    noteLines.push(
      `${escapeHtml(labels.advancePrefix)} <b style="color:var(--brand)">${escapeHtml(advanceNames.join(', '))}</b>.`
    );
  }
  noteLines.push(escapeHtml(labels.oldNote));
  const noteHtml = noteLines.join('<br>');

  const countSubHtml = isBn
    ? `<small>(${labels.of} ${totalStudentsCount})</small>`
    : `<small>${labels.of} ${totalStudentsCount}</small>`;

  const styles = buildReportStyles({ lang, generatedDate });

  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<title>${escapeHtml(labels.docTitle)} - ${escapeHtml(instituteName)}</title>
<style>
${styles}
</style>
</head>
<body>
<section class="report dues">
<div class="hd">
<div><div class="inst">${escapeHtml(instituteName)}</div><div class="sub">Fee Manager</div></div>
<div><h1>${escapeHtml(labels.title)}</h1><div class="meta">${escapeHtml(className)} &middot; ${escapeHtml(labels.asOf)} ${escapeHtml(asOfDate)}</div>${filtersNoteHtml}</div>
</div>
<div class="cards">
<div class="card"><div class="lb">${escapeHtml(labels.studentsWithDues)}</div><div class="v">${studentsWithDuesCount} ${countSubHtml}</div></div>
<div class="card"><div class="lb">${escapeHtml(labels.totalBilledCollected)}</div><div class="v">&#8377;${formatIndianInt(totalBilled)} <small>/ &#8377;${formatIndianInt(totalCollected)}</small></div></div>
<div class="card alert"><div class="lb">${escapeHtml(labels.totalDue)}</div><div class="v">&#8377;${formatIndianInt(cardTotalDue)}</div></div>
</div>
<h2>${escapeHtml(labels.tableHeading)}</h2>
<table class="t">
<thead><tr><th scope="col" style="width:11%">${escapeHtml(labels.colRoll)}</th><th scope="col" style="width:24%">${escapeHtml(labels.colStudent)}</th><th scope="col" style="width:25%">${escapeHtml(labels.colUnpaidMonths)}</th><th scope="col" style="width:22%">${escapeHtml(labels.colLastPayment)}</th><th scope="col" class="num" style="width:18%">${escapeHtml(labels.colDue)}</th></tr></thead>
<tbody>
${rowsHtml}
</tbody>
<tfoot><tr><td><br></td><td>${escapeHtml(footerLabel)}</td><td><br></td><td><br></td><td class="num due-amt">&#8377;${formatIndianInt(listedTotalDue)}</td></tr></tfoot>
</table>
<div class="note">${noteHtml}</div>
</section>
</body>
</html>`;
}

export function buildMonthSheetHtml(input: MonthSheetInput): string {
  const {
    lang,
    instituteName,
    className,
    asOfDate,
    generatedDate,
    months,
    rows,
    skippedMonthNames,
  } = input;

  const isBn = lang === 'bn';
  const appliedFilters = (input.appliedFilters ?? []).map((f) => f.trim()).filter(Boolean);
  const labels = isBn
    ? {
        docTitle: 'মাসভিত্তিক ফি শিট',
        title: 'মাসভিত্তিক ফি শিট',
        allStudents: 'সকল ছাত্রছাত্রী',
        asOf: 'তারিখ',
        filtersAppliedPrefix: 'প্রযুক্ত ফিল্টার:',
        colRoll: 'রোল',
        colStudent: 'ছাত্রছাত্রী',
        colBilled: 'বিল',
        colPaid: 'আদায়',
        colDue: 'বকেয়া',
        total: 'মোট',
        paidAria: 'পরিশোধিত',
        duePill: 'বকেয়া',
        advanceShort: 'অগ্রিম',
        legendPaid: 'পরিশোধিত',
        legendDue: 'বকেয়া রয়েছে',
        legendNone: 'এই মাসে ফি নেই',
        noMonthlyFee: 'মাসিক ফি নেই:',
        partLabel: 'অংশ',
      }
    : {
        docTitle: 'Month-wise Fee Sheet',
        title: 'Month-wise Fee Sheet',
        allStudents: 'All students',
        asOf: 'As of',
        filtersAppliedPrefix: 'Filters applied:',
        colRoll: 'Roll',
        colStudent: 'Student',
        colBilled: 'Billed',
        colPaid: 'Paid',
        colDue: 'Due',
        total: 'Total',
        paidAria: 'Paid',
        duePill: 'Due',
        advanceShort: 'Adv',
        legendPaid: 'Paid',
        legendDue: 'Not yet paid',
        legendNone: 'No fee that month',
        noMonthlyFee: 'No monthly fee:',
        partLabel: 'Part',
      };

  const monthChunks = chunkArray(months, 8);
  const totalChunks = monthChunks.length;

  const totalBilled = rows.reduce((sum, r) => sum + Math.round(r.billed), 0);
  const totalPaid = rows.reduce((sum, r) => sum + Math.round(r.paid), 0);
  const totalDue = rows.reduce((sum, r) => sum + Math.max(0, Math.round(r.due)), 0);

  const filtersNoteHtml =
    appliedFilters.length > 0
      ? `<div class="meta">${escapeHtml(labels.filtersAppliedPrefix)} ${escapeHtml(appliedFilters.join(', '))}</div>`
      : '';

  const skippedRightHtml =
    skippedMonthNames && skippedMonthNames.length > 0
      ? `<span class="right">${escapeHtml(labels.noMonthlyFee)} ${escapeHtml(skippedMonthNames.join(', '))}</span>`
      : '';

  const sectionsHtml = monthChunks
    .map((chunk, chunkIdx) => {
      const isLast = chunkIdx === totalChunks - 1;
      const rollWidth = isLast ? 7 : 8;
      const studentWidth = isLast ? 15 : 18;
      const summaryWidth = isLast ? 30 : 0; // 10% each for Billed, Paid, Due
      const remainingWidth = 100 - rollWidth - studentWidth - summaryWidth;
      const monthWidth =
        chunk.length > 0 ? Math.max(6, Math.round((remainingWidth / chunk.length) * 10) / 10) : 0;

      const partSuffix =
        totalChunks > 1 ? ` &middot; ${escapeHtml(labels.partLabel)} ${chunkIdx + 1}/${totalChunks}` : '';

      const monthHeadersHtml = chunk
        .map(
          (m) =>
            `<th scope="col" class="c" style="width:${monthWidth}%">${escapeHtml(m.label)}</th>`
        )
        .join('');

      const summaryHeadersHtml = isLast
        ? `<th scope="col" class="num" style="width:10%">${escapeHtml(labels.colBilled)}</th><th scope="col" class="num" style="width:10%">${escapeHtml(labels.colPaid)}</th><th scope="col" class="num" style="width:10%">${escapeHtml(labels.colDue)}</th>`
        : '';

      const bodyRowsHtml = rows
        .map((row) => {
          const monthCellsHtml = chunk
            .map((m) => {
              const cell = row.cells[m.month] ?? { kind: 'none' };
              if (cell.kind === 'paid') {
                return `<td class="c">${PAID_TICK_SVG(labels.paidAria)}</td>`;
              }
              if (cell.kind === 'due') {
                if (cell.partial) {
                  const pillText = isBn
                    ? `&#8377;${formatIndianInt(cell.unpaidAmount)} ${escapeHtml(labels.duePill)}`
                    : `&#8377;${formatIndianInt(cell.unpaidAmount)} due`;
                  return `<td class="c"><span class="pill">${pillText}</span></td>`;
                }
                return `<td class="c"><span class="pill">${escapeHtml(labels.duePill)}</span></td>`;
              }
              return `<td class="c"><span class="muted">&mdash;</span></td>`;
            })
            .join('');

          let summaryCellsHtml = '';
          if (isLast) {
            const roundedDue = Math.round(row.due);
            const dueCellHtml =
              roundedDue > 0
                ? `<td class="num due-amt">&#8377;${formatIndianInt(roundedDue)}</td>`
                : roundedDue < 0
                  ? `<td class="num ok-amt">${escapeHtml(labels.advanceShort)} &#8377;${formatIndianInt(Math.abs(roundedDue))}</td>`
                  : `<td class="num ok-amt">&#8377;0</td>`;
            summaryCellsHtml = `<td class="num">&#8377;${formatIndianInt(row.billed)}</td><td class="num">&#8377;${formatIndianInt(row.paid)}</td>${dueCellHtml}`;
          }

          return `<tr><td class="muted">${escapeHtml(row.roll)}</td><th scope="row">${escapeHtml(row.name)}</th>${monthCellsHtml}${summaryCellsHtml}</tr>`;
        })
        .join('\n');

      const footerBlanks = chunk.map(() => `<td><br></td>`).join('');
      const totalDueClass = totalDue > 0 ? 'due-amt' : 'ok-amt';
      const tfootHtml = isLast
        ? `<tfoot><tr><td><br></td><td>${escapeHtml(labels.total)}</td>${footerBlanks}<td class="num">&#8377;${formatIndianInt(totalBilled)}</td><td class="num">&#8377;${formatIndianInt(totalPaid)}</td><td class="num ${totalDueClass}">&#8377;${formatIndianInt(totalDue)}</td></tr></tfoot>`
        : '';

      return `<section class="report sheet">
<div class="hd">
<div><div class="inst">${escapeHtml(instituteName)}</div><div class="sub">Fee Manager</div></div>
<div><h1>${escapeHtml(labels.title)}</h1><div class="meta">${escapeHtml(className)} &middot; ${escapeHtml(labels.allStudents)} &middot; ${escapeHtml(labels.asOf)} ${escapeHtml(asOfDate)}${partSuffix}</div>${filtersNoteHtml}</div>
</div>
<table class="t">
<thead><tr><th scope="col" style="width:${rollWidth}%">${escapeHtml(labels.colRoll)}</th><th scope="col" style="width:${studentWidth}%">${escapeHtml(labels.colStudent)}</th>${monthHeadersHtml}${summaryHeadersHtml}</tr></thead>
<tbody>
${bodyRowsHtml}
</tbody>
${tfootHtml}
</table>
<div class="legend"><span>${PAID_TICK_SVG(labels.paidAria)} ${escapeHtml(labels.legendPaid)}</span><span><span class="pill">${escapeHtml(labels.duePill)}</span> ${escapeHtml(labels.legendDue)}</span><span><span class="muted">&mdash;</span> ${escapeHtml(labels.legendNone)}</span>${skippedRightHtml}</div>
</section>`;
    })
    .join('\n\n');

  const styles = buildReportStyles({ lang, generatedDate });

  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<title>${escapeHtml(labels.docTitle)} - ${escapeHtml(instituteName)}</title>
<style>
${styles}
</style>
</head>
<body>
${sectionsHtml}
</body>
</html>`;
}
