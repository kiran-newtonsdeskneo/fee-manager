import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ChargeDoc, PaymentDoc, StudentDoc } from '../types';
import {
  buildAppliedFilterLabels,
  buildDuesReportHtml,
  buildMonthSheetHtml,
  prepareDuesReportInput,
} from './feeReportTemplate';

const AS_OF_ISO = '2026-12-21';
const AS_OF_DATE = '21-12-2026';

function formatDDMMYYYY(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}-${m}-${y}`;
}

function daysBetween(fromISO: string, toISO: string): number {
  const [y1, m1, d1] = fromISO.split('-').map(Number);
  const [y2, m2, d2] = toISO.split('-').map(Number);
  return Math.floor((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

/** Pure FIFO allocation matching computeUnpaidMonthlyChargesMap in reportCalculations.ts */
function buildFifoUnpaidMap(
  charges: ChargeDoc[],
  payments: PaymentDoc[]
): Map<string, { unpaidMonths: Array<{ month: string; amount: number }> }> {
  const byStudent = new Map<string, Array<{ month: string; amount: number; id: string }>>();
  for (const ch of charges) {
    if (ch.voided || ch.type !== 'monthly' || !ch.month || ch.amount <= 0) continue;
    const list = byStudent.get(ch.studentId) ?? [];
    list.push({ month: ch.month, amount: Math.round(ch.amount), id: ch.id });
    byStudent.set(ch.studentId, list);
  }
  const paidByStudent = new Map<string, number>();
  for (const p of payments) {
    if (p.voided || p.amount <= 0) continue;
    paidByStudent.set(p.studentId, (paidByStudent.get(p.studentId) ?? 0) + Math.round(p.amount));
  }
  const result = new Map<string, { unpaidMonths: Array<{ month: string; amount: number }> }>();
  for (const [studentId, list] of byStudent.entries()) {
    list.sort((a, b) => a.month.localeCompare(b.month) || a.id.localeCompare(b.id));
    let credit = paidByStudent.get(studentId) ?? 0;
    const unpaidMonths: Array<{ month: string; amount: number }> = [];
    for (const mc of list) {
      if (credit >= mc.amount) {
        credit -= mc.amount;
        continue;
      }
      unpaidMonths.push({ month: mc.month, amount: mc.amount - credit });
      credit = 0;
    }
    if (unpaidMonths.length > 0) {
      result.set(studentId, { unpaidMonths });
    }
  }
  return result;
}

function buildLatestPaymentMap(payments: PaymentDoc[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const p of payments) {
    if (p.voided || !p.paidOn) continue;
    const prev = map.get(p.studentId);
    if (!prev || p.paidOn > prev) map.set(p.studentId, p.paidOn);
  }
  return map;
}

function makeStudent(
  id: string,
  roll: string,
  name: string,
  balance: number,
  classId = 'nmmse-2026',
  active = true
): StudentDoc {
  return {
    id,
    name,
    guardianName: `${name} Guardian`,
    phone: '9000000000',
    classId,
    roll,
    monthlyFee: 500,
    balance,
    active,
    joinDate: '2026-06-01',
    schemaVersion: 1,
  };
}

function makeMonthlyCharge(
  id: string,
  studentId: string,
  month: string,
  amount: number,
  classId = 'nmmse-2026',
  voided = false
): ChargeDoc {
  return {
    id,
    studentId,
    classId,
    type: 'monthly',
    month,
    amount,
    note: '',
    voided,
    voidReason: '',
    createdBy: 'admin',
    schemaVersion: 1,
  };
}

function makePayment(
  id: string,
  studentId: string,
  amount: number,
  paidOn: string,
  classId = 'nmmse-2026',
  voided = false
): PaymentDoc {
  return {
    id,
    studentId,
    classId,
    amount,
    method: 'cash',
    paidOn,
    note: '',
    voided,
    voidReason: '',
    createdBy: 'admin',
    schemaVersion: 1,
  };
}

function createSampleData() {
  // Billed / Paid / Due:
  // Joyshree 2500 / 2000 / 500  -> months Jul..Nov (500 each), paid 2000 -> unpaid Nov
  // Munna    3000 / 2000 / 1000 -> months Jun..Nov (500 each), paid 2000 -> unpaid Oct, Nov
  // Arpita   3000 / 2000 / 1000 -> months Jun..Nov (500 each), paid 2000 -> unpaid Oct, Nov (last payment >30 days ago)
  // Boni     3000 / 3000 / 0    -> months Jun..Nov (500 each), paid 3000 -> fully paid
  // Rama     3000 / 2500 / 500  -> months Jun..Nov (500 each), paid 2500 -> unpaid Nov
  // Partha   3000 / 2000 / 1000 -> months Jun..Nov (500 each), paid 2000 -> unpaid Oct, Nov
  // Sonali   1000 / 1000 / 0    -> months Oct..Nov (500 each), paid 1000 -> fully paid
  const students: StudentDoc[] = [
    makeStudent('s1', '1', 'Joyshree', 500),
    makeStudent('s2', '2', 'Munna', 1000),
    makeStudent('s3', '3', 'Arpita', 1000),
    makeStudent('s4', '4', 'Boni', 0),
    makeStudent('s5', '5', 'Rama', 500),
    makeStudent('s6', '6', 'Partha', 1000),
    makeStudent('s7', '7', 'Sonali', 0),
  ];

  const allMonths = ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'];
  const charges: ChargeDoc[] = [
    ...['2026-07', '2026-08', '2026-09', '2026-10', '2026-11'].map((m, i) =>
      makeMonthlyCharge(`c-s1-${i}`, 's1', m, 500)
    ),
    ...allMonths.map((m, i) => makeMonthlyCharge(`c-s2-${i}`, 's2', m, 500)),
    ...allMonths.map((m, i) => makeMonthlyCharge(`c-s3-${i}`, 's3', m, 500)),
    ...allMonths.map((m, i) => makeMonthlyCharge(`c-s4-${i}`, 's4', m, 500)),
    ...allMonths.map((m, i) => makeMonthlyCharge(`c-s5-${i}`, 's5', m, 500)),
    ...allMonths.map((m, i) => makeMonthlyCharge(`c-s6-${i}`, 's6', m, 500)),
    ...['2026-10', '2026-11'].map((m, i) => makeMonthlyCharge(`c-s7-${i}`, 's7', m, 500)),
  ];

  const payments: PaymentDoc[] = [
    makePayment('p-s1', 's1', 2000, '2026-12-10'),
    makePayment('p-s2', 's2', 2000, '2026-12-05'),
    makePayment('p-s3', 's3', 2000, '2026-10-15'), // >30 days old on 2026-12-21
    makePayment('p-s4', 's4', 3000, '2026-12-12'),
    makePayment('p-s5', 's5', 2500, '2026-12-15'),
    makePayment('p-s6', 's6', 2000, '2026-12-01'),
    makePayment('p-s7', 's7', 1000, '2026-12-18'),
  ];

  return {
    students,
    charges,
    payments,
    unpaidMonthlyByStudent: buildFifoUnpaidMap(charges, payments),
    latestPaymentByStudent: buildLatestPaymentMap(payments),
  };
}

describe('Dues Report scope vs listed summary', () => {
  it('(a) no filters: cards use all 7 scope students, 5 rows, fully paid line, no filters note, Total ₹4,000', () => {
    const sample = createSampleData();
    const input = prepareDuesReportInput({
      lang: 'en',
      instituteName: 'Test Academy',
      className: 'NMMSE 2026',
      selectedClassId: 'nmmse-2026',
      asOfISO: AS_OF_ISO,
      asOfDate: AS_OF_DATE,
      generatedDate: AS_OF_DATE,
      ...sample,
      filters: {},
      formatDate: formatDDMMYYYY,
      daysBetween,
    });

    assert.equal(input.studentsWithDuesCount, 5);
    assert.equal(input.totalStudentsCount, 7);
    assert.equal(input.totalBilled, 18500);
    assert.equal(input.totalCollected, 14500);
    assert.equal(input.totalDue, 4000);
    assert.deepEqual(input.fullyPaidNames, ['Boni', 'Sonali']);
    assert.deepEqual(input.advanceNames, []);
    assert.equal(input.appliedFilters, undefined);
    assert.equal(input.rows.length, 5);

    const html = buildDuesReportHtml(input);
    assert.match(html, />5 <small>of 7<\/small>/);
    assert.match(html, /&#8377;18,500 <small>\/ &#8377;14,500<\/small>/);
    assert.match(html, /<div class="card alert">.*&#8377;4,000<\/div>/);
    assert.match(html, /Fully paid: <b style="color:var\(--brand\)">Boni, Sonali<\/b>/);
    assert.doesNotMatch(html, /Advance:/);
    assert.doesNotMatch(html, /Filters applied:/);
    assert.match(html, /<tfoot><tr><td><br><\/td><td>Total<\/td>.*&#8377;4,000<\/td><\/tr><\/tfoot>/);
  });

  it('(b) status chip "Due" alone produces exact same output as (a)', () => {
    const sample = createSampleData();
    // Status chip is intentionally excluded from DuesReportFilterState
    const inputA = prepareDuesReportInput({
      lang: 'en',
      instituteName: 'Test Academy',
      className: 'NMMSE 2026',
      selectedClassId: 'nmmse-2026',
      asOfISO: AS_OF_ISO,
      asOfDate: AS_OF_DATE,
      generatedDate: AS_OF_DATE,
      ...sample,
      filters: {},
      formatDate: formatDDMMYYYY,
      daysBetween,
    });
    const inputB = prepareDuesReportInput({
      lang: 'en',
      instituteName: 'Test Academy',
      className: 'NMMSE 2026',
      selectedClassId: 'nmmse-2026',
      asOfISO: AS_OF_ISO,
      asOfDate: AS_OF_DATE,
      generatedDate: AS_OF_DATE,
      ...sample,
      filters: { search: '', selectedMonth: '', noPayment30Days: false },
      formatDate: formatDDMMYYYY,
      daysBetween,
    });

    assert.equal(buildDuesReportHtml(inputB), buildDuesReportHtml(inputA));
  });

  it('(c) month filter 2026-10: cards stay scope-based, 3 rows (Munna, Arpita, Partha), Listed total ₹3,000, filters note shown', () => {
    const sample = createSampleData();
    const input = prepareDuesReportInput({
      lang: 'en',
      instituteName: 'Test Academy',
      className: 'NMMSE 2026',
      selectedClassId: 'nmmse-2026',
      asOfISO: AS_OF_ISO,
      asOfDate: AS_OF_DATE,
      generatedDate: AS_OF_DATE,
      ...sample,
      filters: { selectedMonth: '2026-10' },
      formatDate: formatDDMMYYYY,
      daysBetween,
    });

    assert.equal(input.studentsWithDuesCount, 5);
    assert.equal(input.totalStudentsCount, 7);
    assert.equal(input.totalBilled, 18500);
    assert.equal(input.totalCollected, 14500);
    assert.equal(input.totalDue, 4000);
    assert.deepEqual(input.fullyPaidNames, ['Boni', 'Sonali']);
    assert.deepEqual(
      input.rows.map((r) => r.name),
      ['Munna', 'Arpita', 'Partha']
    );

    const html = buildDuesReportHtml(input);
    assert.match(html, />5 <small>of 7<\/small>/);
    assert.match(html, /&#8377;18,500 <small>\/ &#8377;14,500<\/small>/);
    assert.match(html, /<div class="card alert">.*&#8377;4,000<\/div>/);
    assert.match(html, /Filters applied: Unpaid for month 2026-10/);
    assert.match(html, /Fully paid: <b style="color:var\(--brand\)">Boni, Sonali<\/b>/);
    assert.match(
      html,
      /<tfoot><tr><td><br><\/td><td>Listed total<\/td>.*&#8377;3,000<\/td><\/tr><\/tfoot>/
    );
  });

  it('(d) 30-day no-payment toggle: cards stay scope-based, only Arpita listed, filters note present', () => {
    const sample = createSampleData();
    const input = prepareDuesReportInput({
      lang: 'en',
      instituteName: 'Test Academy',
      className: 'NMMSE 2026',
      selectedClassId: 'nmmse-2026',
      asOfISO: AS_OF_ISO,
      asOfDate: AS_OF_DATE,
      generatedDate: AS_OF_DATE,
      ...sample,
      filters: { noPayment30Days: true },
      formatDate: formatDDMMYYYY,
      daysBetween,
    });

    assert.equal(input.studentsWithDuesCount, 5);
    assert.equal(input.totalStudentsCount, 7);
    assert.equal(input.totalBilled, 18500);
    assert.equal(input.totalCollected, 14500);
    assert.equal(input.totalDue, 4000);
    assert.deepEqual(
      input.rows.map((r) => r.name),
      ['Arpita']
    );
    assert.equal(input.rows[0].lastPaymentOld, true);

    const html = buildDuesReportHtml(input);
    assert.match(html, />5 <small>of 7<\/small>/);
    assert.match(html, /&#8377;18,500 <small>\/ &#8377;14,500<\/small>/);
    assert.match(html, /<div class="card alert">.*&#8377;4,000<\/div>/);
    assert.match(html, /Filters applied: No payment in last 30 days/);
    assert.match(
      html,
      /<tfoot><tr><td><br><\/td><td>Listed total<\/td>.*&#8377;1,000<\/td><\/tr><\/tfoot>/
    );
  });

  it('handles advance balances, inactive students, voided docs, Bengali labels, and HTML escaping', () => {
    const sample = createSampleData();
    const students = [
      ...sample.students,
      makeStudent('s8', '8', 'Aarav <Adv>', -500),
      makeStudent('s9', '9', 'Inactive Kid', 9999, 'nmmse-2026', false),
      makeStudent('s10', '10', 'Other Class', 5000, 'other-class', true),
    ];
    const charges = [
      ...sample.charges,
      makeMonthlyCharge('c-s8', 's8', '2026-11', 500),
      makeMonthlyCharge('c-void', 's1', '2026-12', 9999, 'nmmse-2026', true),
      makeMonthlyCharge('c-s9', 's9', '2026-11', 9999),
    ];
    const payments = [
      ...sample.payments,
      makePayment('p-s8', 's8', 1000, '2026-12-19'),
      makePayment('p-void', 's1', 9999, '2026-12-19', 'nmmse-2026', true),
    ];

    const inputBn = prepareDuesReportInput({
      lang: 'bn',
      instituteName: 'Test <Academy>',
      className: 'NMMSE 2026',
      selectedClassId: 'nmmse-2026',
      asOfISO: AS_OF_ISO,
      asOfDate: AS_OF_DATE,
      generatedDate: AS_OF_DATE,
      students,
      charges,
      payments,
      unpaidMonthlyByStudent: buildFifoUnpaidMap(charges, payments),
      latestPaymentByStudent: buildLatestPaymentMap(payments),
      filters: { selectedMonth: '2026-10', search: '<b>Munna</b>' },
      formatDate: formatDDMMYYYY,
      daysBetween,
    });

    assert.equal(inputBn.totalStudentsCount, 8);
    assert.equal(inputBn.studentsWithDuesCount, 5);
    assert.equal(inputBn.totalBilled, 19000);
    assert.equal(inputBn.totalCollected, 15500);
    // Advance (-500) must NOT be subtracted from Total due (4000)
    assert.equal(inputBn.totalDue, 4000);
    assert.deepEqual(inputBn.advanceNames, ['Aarav <Adv>']);

    const htmlBn = buildDuesReportHtml(inputBn);
    assert.match(htmlBn, /প্রযুক্ত ফিল্টার:/);
    assert.match(htmlBn, /বকেয়া মাস 2026-10/);
    assert.match(htmlBn, /&lt;b&gt;Munna&lt;\/b&gt;/);
    assert.doesNotMatch(htmlBn, /<b>Munna<\/b>/);
    assert.match(htmlBn, /সম্পূর্ণ পরিশোধিত: <b style="color:var\(--brand\)">Boni, Sonali<\/b>/);
    assert.match(htmlBn, /অগ্রিম: <b style="color:var\(--brand\)">Aarav &lt;Adv&gt;<\/b>/);
    assert.match(htmlBn, /তালিকার মোট/);
  });

  it('adds Filters applied line to Month-wise fee sheet only when filters are active', () => {
    const base = {
      lang: 'en' as const,
      instituteName: 'Test Academy',
      className: 'NMMSE 2026',
      asOfDate: AS_OF_DATE,
      generatedDate: AS_OF_DATE,
      months: [{ month: '2026-10', label: 'Oct' }],
      rows: [
        {
          roll: '1',
          name: 'Joyshree',
          cells: { '2026-10': { kind: 'paid' as const } },
          billed: 500,
          paid: 500,
          due: 0,
        },
      ],
    };

    const htmlNoFilter = buildMonthSheetHtml({
      ...base,
      appliedFilters: buildAppliedFilterLabels({}, 'en'),
    });
    assert.doesNotMatch(htmlNoFilter, /Filters applied:/);

    const htmlFiltered = buildMonthSheetHtml({
      ...base,
      appliedFilters: buildAppliedFilterLabels(
        { selectedMonth: '2026-10', noPayment30Days: true },
        'en'
      ),
    });
    assert.match(
      htmlFiltered,
      /Filters applied: Unpaid for month 2026-10, No payment in last 30 days/
    );
  });
});
