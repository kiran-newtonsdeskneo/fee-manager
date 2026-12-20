import { Language } from '../types';
import { escapeHtml } from './feeReportTemplate';

export interface StatementTransactionRow {
  date: string; // dd-mm-yyyy
  description: string;
  charge: number | null; // positive integer rupees, or null for empty cell
  payment: number | null; // positive integer rupees, or null for empty cell
  balance: number; // signed running balance; negative shown as Advance without minus sign
}

export interface StudentStatementTemplateItem {
  name: string;
  roll: string;
  className: string;
  monthlyFee: number;
  joinDate: string; // dd-mm-yyyy
  opening: number;
  rows: StatementTransactionRow[];
  totalCharged: number;
  totalPaid: number;
  closing: number;
}

export interface StatementsTemplateInput {
  lang: Language;
  instituteName: string;
  fromDate: string; // dd-mm-yyyy
  toDate: string; // dd-mm-yyyy
  generatedDate: string; // dd-mm-yyyy
  statements: StudentStatementTemplateItem[];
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

function formatMoneyText(value: number, advanceLabel: string): string {
  const safe = Math.round(Number.isFinite(value) ? value : 0);
  if (safe < 0) {
    return `${escapeHtml(advanceLabel)} &#8377;${formatIndianInt(safe)}`;
  }
  return `&#8377;${formatIndianInt(safe)}`;
}

function buildStatementStyles(params: { lang: Language; generatedDate: string }): string {
  const { lang, generatedDate } = params;
  const gen = escapeCssString(generatedDate);
  const footerLeft =
    lang === 'bn'
      ? `তৈরি হয়েছে ${gen} · Fee Manager থেকে`
      : `Generated on ${gen} from Fee Manager`;
  const pageLeft = lang === 'bn' ? 'পৃষ্ঠা ' : 'Page ';
  const pageMid = lang === 'bn' ? ' / ' : ' of ';

  return `:root{--ink:#1B2430;--muted:#5B6675;--line:#DDE3EA;--soft:#E8EDF2;--head:#F2F5F8;--brand:#0B7A5A;--due:#B3261E}
*{box-sizing:border-box}
html{font-family:Inter,"Noto Sans Bengali",Arial,sans-serif;color:var(--ink);font-size:10.5pt;line-height:1.4;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;background:#fff}
@page stmt{size:A4 portrait;margin:14mm 14mm 18mm;@bottom-left{content:"${footerLeft}";font:8pt Inter,"Noto Sans Bengali",Arial,sans-serif;color:#5B6675}@bottom-right{content:"${pageLeft}" counter(page) "${pageMid}" counter(pages);font:8pt Inter,"Noto Sans Bengali",Arial,sans-serif;color:#5B6675}}
.report.stmt{page:stmt;break-after:page}
.report.stmt:last-child{break-after:auto}
@media screen{body{background:#E9EDF1;padding:24px}.report{background:#fff;margin:0 auto 24px;padding:14mm;width:210mm;box-shadow:0 2px 12px rgba(0,0,0,.12)}}
.hd{display:flex;justify-content:space-between;align-items:flex-end;padding-bottom:12px;border-bottom:3px solid var(--brand);margin-bottom:16px}
.inst{font-size:16pt;font-weight:700}.sub{font-size:9.5pt;color:var(--muted)}
h1{margin:0;font-size:20pt;font-weight:700;text-align:right}
.meta{font-size:9.5pt;color:var(--muted);text-align:right;margin-top:3px}
.stu{display:flex;gap:28px;margin-bottom:14px;font-size:10.5pt;flex-wrap:wrap}
.stu .k{font-size:9pt;color:var(--muted)}.stu .name{font-size:15pt;font-weight:700}
.cards{display:flex;gap:10px;margin-bottom:16px}
.card{flex:1;border:1px solid var(--line);border-radius:8px;padding:10px 12px;break-inside:avoid}
.card .lb{font-size:9pt;color:var(--muted)}.card .v{font-size:15pt;font-weight:700;margin-top:2px}
h2{font-size:11.5pt;font-weight:600;margin:0 0 8px}
.t{width:100%;border-collapse:separate;border-spacing:0;border:1px solid var(--line);border-radius:8px;overflow:clip;font-size:10.5pt}
.t thead{display:table-header-group}.t tfoot{display:table-row-group}.t tr{break-inside:avoid}
.t th,.t td{padding:8px 10px;text-align:left;border-bottom:1px solid var(--soft);font-weight:400}
.t thead th{background:var(--head);color:var(--muted);font-size:8.5pt;font-weight:600;letter-spacing:.04em;text-transform:uppercase;border-bottom:1px solid var(--line)}
.t tbody tr:last-child td{border-bottom:0}
.t tfoot td{background:var(--head);font-weight:700;border-bottom:0;border-top:1px solid var(--line)}
.num{text-align:right!important}.muted{color:var(--muted)}
.due-amt{color:var(--due);font-weight:700}.ok-amt{color:var(--brand);font-weight:600}
.note{font-size:9.5pt;color:var(--muted);margin-top:12px}
.sign{margin-top:36px;display:flex;justify-content:flex-end;break-inside:avoid}
.sign span{border-top:1px solid var(--muted);padding-top:4px;width:60mm;text-align:center;font-size:9pt;color:var(--muted)}`;
}

export function buildStatementsHtml(input: StatementsTemplateInput): string {
  const { lang, instituteName, fromDate, toDate, generatedDate, statements } = input;
  const isBn = lang === 'bn';

  const labels = isBn
    ? {
        docTitle: 'হিসাব বিবরণী',
        title: 'হিসাব বিবরণী',
        toJoiner: 'থেকে',
        student: 'ছাত্রছাত্রী',
        roll: 'রোল',
        classLabel: 'ক্লাস',
        monthlyFee: 'মাসিক ফি',
        joined: 'ভর্তির তারিখ',
        openingBalance: 'প্রারম্ভিক জের',
        totalCharged: 'মোট চার্জ',
        totalPaid: 'মোট জমা',
        closingBalance: 'সমাপনী জের',
        closingBalanceDue: 'সমাপনী জের (বকেয়া)',
        closingBalanceAdvance: 'সমাপনী জের (অগ্রিম)',
        advance: 'অগ্রিম',
        transactions: 'লেনদেনসমূহ',
        colDate: 'তারিখ',
        colDescription: 'বিবরণ',
        colCharge: 'চার্জ',
        colPayment: 'জমা',
        colBalance: 'জের',
        totals: 'মোট',
        note: 'প্রতিটি লেনদেনের পর জের হল অবশিষ্ট প্রদেয় পরিমাণ। ₹০ মানে ওই তারিখ পর্যন্ত সম্পূর্ণ পরিশোধিত।',
        signature: 'অনুমোদিত স্বাক্ষর',
      }
    : {
        docTitle: 'Statement of Account',
        title: 'Statement of Account',
        toJoiner: 'to',
        student: 'Student',
        roll: 'Roll',
        classLabel: 'Class',
        monthlyFee: 'Monthly fee',
        joined: 'Joined',
        openingBalance: 'Opening balance',
        totalCharged: 'Total charged',
        totalPaid: 'Total paid',
        closingBalance: 'Closing balance',
        closingBalanceDue: 'Closing balance (due)',
        closingBalanceAdvance: 'Closing balance (advance)',
        advance: 'Advance',
        transactions: 'Transactions',
        colDate: 'Date',
        colDescription: 'Description',
        colCharge: 'Charge',
        colPayment: 'Payment',
        colBalance: 'Balance',
        totals: 'Totals',
        note: 'Balance is the running amount owed after each entry. ₹0 means fully paid up to that date.',
        signature: 'Authorised signature',
      };

  const sectionsHtml = statements
    .map((stmt) => {
      const openingRounded = Math.round(stmt.opening);
      const closingRounded = Math.round(stmt.closing);
      const openingClass = openingRounded < 0 ? 'ok-amt' : '';
      const closingClass = closingRounded > 0 ? 'due-amt' : 'ok-amt';
      const closingLabel =
        closingRounded > 0
          ? labels.closingBalanceDue
          : closingRounded < 0
            ? labels.closingBalanceAdvance
            : labels.closingBalance;

      const openingRowHtml = `<tr><td class="muted">${escapeHtml(fromDate)}</td><td>${escapeHtml(labels.openingBalance)}</td><td class="num"><br></td><td class="num"><br></td><td class="num${openingRounded < 0 ? ' ok-amt' : ''}"><b>${formatMoneyText(openingRounded, labels.advance)}</b></td></tr>`;

      const txRowsHtml = stmt.rows
        .map((row) => {
          const chargeAmt = row.charge !== null && row.charge > 0 ? Math.round(row.charge) : 0;
          const paymentAmt = row.payment !== null && row.payment > 0 ? Math.round(row.payment) : 0;
          const balRounded = Math.round(row.balance);

          const chargeCell =
            chargeAmt > 0 ? `<td class="num">&#8377;${formatIndianInt(chargeAmt)}</td>` : `<td class="num"><br></td>`;
          const paymentCell =
            paymentAmt > 0
              ? `<td class="num ok-amt">&#8377;${formatIndianInt(paymentAmt)}</td>`
              : `<td class="num ok-amt"><br></td>`;
          const balCell = `<td class="num${balRounded < 0 ? ' ok-amt' : ''}"><b>${formatMoneyText(balRounded, labels.advance)}</b></td>`;

          return `<tr><td class="muted">${escapeHtml(row.date)}</td><td>${escapeHtml(row.description)}</td>${chargeCell}${paymentCell}${balCell}</tr>`;
        })
        .join('\n');

      const joinDisplay = stmt.joinDate.trim() || '—';

      return `<section class="report stmt">
<div class="hd">
<div><div class="inst">${escapeHtml(instituteName)}</div><div class="sub">Fee Manager</div></div>
<div><h1>${escapeHtml(labels.title)}</h1><div class="meta">${escapeHtml(fromDate)} ${escapeHtml(labels.toJoiner)} ${escapeHtml(toDate)}</div></div>
</div>
<div class="stu">
<div><div class="k">${escapeHtml(labels.student)}</div><div class="name">${escapeHtml(stmt.name)}</div></div>
<div><div class="k">${escapeHtml(labels.roll)}</div><b>${escapeHtml(stmt.roll)}</b></div>
<div><div class="k">${escapeHtml(labels.classLabel)}</div><b>${escapeHtml(stmt.className)}</b></div>
<div><div class="k">${escapeHtml(labels.monthlyFee)}</div><b>&#8377;${formatIndianInt(stmt.monthlyFee)}</b></div>
<div><div class="k">${escapeHtml(labels.joined)}</div><b>${escapeHtml(joinDisplay)}</b></div>
</div>
<div class="cards"><div class="card"><div class="lb">${escapeHtml(labels.openingBalance)}</div><div class="v ${openingClass}">${formatMoneyText(openingRounded, labels.advance)}</div></div><div class="card"><div class="lb">${escapeHtml(labels.totalCharged)}</div><div class="v ">&#8377;${formatIndianInt(stmt.totalCharged)}</div></div><div class="card"><div class="lb">${escapeHtml(labels.totalPaid)}</div><div class="v ok-amt">&#8377;${formatIndianInt(stmt.totalPaid)}</div></div><div class="card"><div class="lb">${escapeHtml(closingLabel)}</div><div class="v ${closingClass}">${formatMoneyText(closingRounded, labels.advance)}</div></div></div>
<h2>${escapeHtml(labels.transactions)}</h2>
<table class="t">
<thead><tr><th scope="col" style="width:16%">${escapeHtml(labels.colDate)}</th><th scope="col" style="width:36%">${escapeHtml(labels.colDescription)}</th><th scope="col" class="num" style="width:15%">${escapeHtml(labels.colCharge)}</th><th scope="col" class="num" style="width:16%">${escapeHtml(labels.colPayment)}</th><th scope="col" class="num" style="width:17%">${escapeHtml(labels.colBalance)}</th></tr></thead>
<tbody>
${openingRowHtml}${txRowsHtml ? `\n${txRowsHtml}` : ''}
</tbody>
<tfoot><tr><td><br></td><td>${escapeHtml(labels.totals)}</td><td class="num">&#8377;${formatIndianInt(stmt.totalCharged)}</td><td class="num">&#8377;${formatIndianInt(stmt.totalPaid)}</td><td class="num ${closingClass}">${formatMoneyText(closingRounded, labels.advance)}</td></tr></tfoot>
</table>
<div class="note">${escapeHtml(labels.note)}</div>
<div class="sign"><span>${escapeHtml(labels.signature)}</span></div>
</section>`;
    })
    .join('\n\n');

  const styles = buildStatementStyles({ lang, generatedDate });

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
