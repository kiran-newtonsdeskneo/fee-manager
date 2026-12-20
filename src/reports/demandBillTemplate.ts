import { Language } from '../types';
import { escapeHtml } from './feeReportTemplate';

export interface DemandBillMonthItem {
  label: string;
  amount: number;
}

export interface DemandBillTemplateItem {
  billNo: string; // e.g. DB-202612-1002
  name: string;
  roll: string;
  className?: string;
  months: DemandBillMonthItem[];
  total: number;
}

export interface DemandBillsTemplateInput {
  lang: Language;
  instituteName: string;
  className: string;
  billDate: string; // dd-mm-yyyy
  payBy: string; // dd-mm-yyyy
  generatedDate: string; // dd-mm-yyyy
  bills: DemandBillTemplateItem[];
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

function formatClassSubtitle(rawClassName: string, lang: Language): string {
  const trimmed = rawClassName.trim();
  if (!trimmed) return '';
  if (lang === 'bn') {
    return /^ক্লাস\s/i.test(trimmed) ? trimmed : `ক্লাস ${trimmed}`;
  }
  return /^class\s/i.test(trimmed) ? trimmed : `Class ${trimmed}`;
}

function buildDemandBillStyles(params: { lang: Language; generatedDate: string }): string {
  const { lang, generatedDate } = params;
  const gen = escapeCssString(generatedDate);
  const footerLeft =
    lang === 'bn'
      ? `তৈরি হয়েছে ${gen} তারিখে Fee Manager থেকে - ডটেড লাইন বরাবর কাটুন`
      : `Generated on ${gen} from Fee Manager - cut along the dotted lines`;
  const pageLeft = lang === 'bn' ? 'পৃষ্ঠা ' : 'Page ';
  const pageMid = lang === 'bn' ? ' / ' : ' of ';

  return `:root{--ink:#1B2430;--muted:#5B6675;--line:#DDE3EA;--soft:#E8EDF2;--head:#F2F5F8;--brand:#0B7A5A;--due:#B3261E}
*{box-sizing:border-box}
html{font-family:Inter,"Noto Sans Bengali",Arial,sans-serif;color:var(--ink);font-size:10pt;line-height:1.35;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;background:#fff}
@page bills{size:A4 portrait;margin:10mm 12mm 14mm;@bottom-left{content:"${footerLeft}";font:8pt Inter,"Noto Sans Bengali",Arial,sans-serif;color:#5B6675}@bottom-right{content:"${pageLeft}" counter(page) "${pageMid}" counter(pages);font:8pt Inter,"Noto Sans Bengali",Arial,sans-serif;color:#5B6675}}
.sheet{page:bills;break-after:page}
.sheet:last-child{break-after:auto}
@media screen{body{background:#E9EDF1;padding:24px}.sheet{background:#fff;margin:0 auto 24px;padding:10mm 12mm;width:210mm;box-shadow:0 2px 12px rgba(0,0,0,.12)}}
.bill{height:86mm;border:1px solid var(--ink);border-radius:2mm;padding:4mm 5mm;display:flex;flex-direction:column;gap:2.2mm;break-inside:avoid}
.cut{border-top:1px dashed #8A94A1;margin:2mm 0}
.bh{display:flex;justify-content:space-between;align-items:flex-start}
.inst{font-size:12pt;font-weight:700}.ttl{font-size:11.5pt;font-weight:700}
.r{text-align:right}.sm{font-size:8.5pt}.muted{color:var(--muted)}
.who{display:flex;gap:8mm;font-size:10pt}
.t{width:100%;border-collapse:separate;border-spacing:0;border:1px solid var(--line);border-radius:2mm;overflow:clip;font-size:9.5pt}
.t th,.t td{padding:4px 8px;text-align:left;border-bottom:1px solid var(--soft);font-weight:400}
.t thead th{background:var(--head);color:var(--muted);font-size:8pt;font-weight:600;letter-spacing:.04em;text-transform:uppercase;border-bottom:1px solid var(--line)}
.t tbody tr:last-child td{border-bottom:0}
.t tfoot td{background:var(--head);font-weight:700;border-bottom:0;border-top:1px solid var(--line)}
.num{text-align:right!important}.due-amt{color:var(--due);font-weight:700}
.bf{margin-top:auto;display:flex;justify-content:space-between;align-items:flex-end;font-size:9pt}
.sig{border-top:1px solid var(--muted);padding-top:2px;width:42mm;text-align:center;color:var(--muted);font-size:8pt}`;
}

export function buildDemandBillsHtml(input: DemandBillsTemplateInput): string {
  const { lang, instituteName, className, billDate, payBy, generatedDate, bills } = input;
  const isBn = lang === 'bn';

  const labels = isBn
    ? {
        docTitle: 'ফি ডিমান্ড বিল',
        title: 'ফি ডিমান্ড বিল',
        billNoPrefix: 'বিল নং',
        student: 'ছাত্রছাত্রী',
        roll: 'রোল',
        colUnpaidMonth: 'বকেয়া মাস',
        colAmount: 'পরিমাণ',
        totalPayable: 'মোট প্রদেয়',
        moreMonths: (n: number) => `আরও ${n} মাস`,
        payByHtml: (dateEscaped: string) =>
          `অনুগ্রহ করে <b>${dateEscaped}</b> তারিখের মধ্যে পরিশোধ করুন। ধন্যবাদ।`,
        signature: 'গ্রহণকারীর স্বাক্ষর',
      }
    : {
        docTitle: 'Fee Demand Bill',
        title: 'Fee Demand Bill',
        billNoPrefix: 'Bill no.',
        student: 'Student',
        roll: 'Roll',
        colUnpaidMonth: 'Unpaid month',
        colAmount: 'Amount',
        totalPayable: 'Total payable',
        moreMonths: (n: number) => `${n} more months`,
        payByHtml: (dateEscaped: string) => `Please pay by <b>${dateEscaped}</b>. Thank you.`,
        signature: 'Received by / sign',
      };

  const renderBill = (bill: DemandBillTemplateItem): string => {
    const resolvedClassLine = formatClassSubtitle(bill.className ?? className, lang);

    const displayRows: DemandBillMonthItem[] =
      bill.months.length > 4
        ? [
            ...bill.months.slice(0, 3),
            {
              label: labels.moreMonths(bill.months.length - 3),
              amount: bill.months.slice(3).reduce((sum, item) => sum + item.amount, 0),
            },
          ]
        : bill.months;

    const rowsHtml = displayRows
      .map(
        (row) =>
          `<tr><td>${escapeHtml(row.label)}</td><td class="num">&#8377;${formatIndianInt(row.amount)}</td></tr>`
      )
      .join('');

    return `<div class="bill">
<div class="bh"><div><div class="inst">${escapeHtml(instituteName)}</div><div class="muted sm">${escapeHtml(resolvedClassLine)}</div></div><div class="r"><div class="ttl">${escapeHtml(labels.title)}</div><div class="muted sm">${escapeHtml(labels.billNoPrefix)} ${escapeHtml(bill.billNo)} &middot; ${escapeHtml(billDate)}</div></div></div>
<div class="who"><span><span class="muted">${escapeHtml(labels.student)}</span> <b>${escapeHtml(bill.name)}</b></span><span><span class="muted">${escapeHtml(labels.roll)}</span> <b>${escapeHtml(bill.roll)}</b></span></div>
<table class="t"><thead><tr><th scope="col" style="width:70%">${escapeHtml(labels.colUnpaidMonth)}</th><th scope="col" class="num" style="width:30%">${escapeHtml(labels.colAmount)}</th></tr></thead><tbody>${rowsHtml}</tbody><tfoot><tr><td>${escapeHtml(labels.totalPayable)}</td><td class="num due-amt">&#8377;${formatIndianInt(bill.total)}</td></tr></tfoot></table>
<div class="bf"><span>${labels.payByHtml(escapeHtml(payBy))}</span><span class="sig">${escapeHtml(labels.signature)}</span></div>
</div>`;
  };

  const sheets: string[] = [];
  for (let i = 0; i < bills.length; i += 3) {
    const chunk = bills.slice(i, i + 3);
    sheets.push(`<section class="sheet">${chunk.map(renderBill).join('<div class="cut"></div>')}</section>`);
  }

  return `<!doctype html>
<html lang="${isBn ? 'bn' : 'en'}">
<head>
<meta charset="utf-8">
<title>${escapeHtml(labels.docTitle)}</title>
<style>
${buildDemandBillStyles({ lang, generatedDate })}
</style>
</head>
<body>
${sheets.join('\n')}
</body>
</html>`;
}
