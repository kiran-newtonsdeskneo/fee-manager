import React from 'react';
import { formatRupees } from '../../i18n/translations';

export interface MonthlyBarDatum {
  month: string; // YYYY-MM
  label: string;
  amount: number;
  isCurrent?: boolean;
}

export interface FeesVsCollectionDatum {
  month: string; // YYYY-MM
  label: string;
  fees: number;
  collected: number;
  isCurrent?: boolean;
}

export interface ClassDuesDatum {
  classId: string;
  className: string;
  studentCount: number;
  totalDue: number;
}

function formatCompactRupees(amount: number): string {
  const n = Math.max(0, Math.round(amount));
  if (n >= 100000) {
    const lakh = (n / 100000).toFixed(n % 100000 === 0 ? 0 : 1);
    return `₹${lakh}L`;
  }
  return formatRupees(n);
}

export const MonthCollectionBarChart: React.FC<{
  title: string;
  currentMonthTag: string;
  data: MonthlyBarDatum[];
}> = ({ title, currentMonthTag, data }) => {
  const maxVal = Math.max(1, ...data.map((d) => d.amount));
  const slotWidth = 60;
  const paddingX = 16;
  const chartWidth = Math.max(320, paddingX * 2 + data.length * slotWidth);
  const chartHeight = 200;
  const topPad = 30;
  const bottomPad = 36;
  const plotHeight = chartHeight - topPad - bottomPad;

  return (
    <section className="rounded-2xl border border-slate-100 bg-white p-4 md:p-5 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[18px] md:text-lg font-bold text-slate-900">{title}</h3>
        <span className="inline-flex items-center gap-1.5 text-[14px] md:text-xs font-semibold text-[#008c69]">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#00A87E]" />
          <span>{currentMonthTag}</span>
        </span>
      </div>

      <div className="overflow-x-auto pb-1">
        <svg
          role="img"
          aria-label={title}
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          className="w-full h-[200px] min-w-[300px]"
          style={{ minWidth: data.length > 6 ? `${chartWidth}px` : undefined }}
        >
          {/* Baseline */}
          <line
            x1={paddingX}
            y1={topPad + plotHeight}
            x2={chartWidth - paddingX}
            y2={topPad + plotHeight}
            stroke="#E2E8F0"
            strokeWidth={1}
          />
          {data.map((d, idx) => {
            const xCenter = paddingX + idx * slotWidth + slotWidth / 2;
            const barWidth = 28;
            const barHeight =
              d.amount > 0 ? Math.max(4, Math.round((d.amount / maxVal) * plotHeight)) : 2;
            const y = topPad + plotHeight - barHeight;
            const fill = d.isCurrent ? '#00A87E' : '#99E6D0';
            const valueColor = d.isCurrent ? '#007A5B' : '#334155';

            return (
              <g key={d.month}>
                {d.isCurrent && (
                  <rect
                    x={xCenter - slotWidth / 2 + 4}
                    y={4}
                    width={slotWidth - 8}
                    height={chartHeight - 8}
                    rx={8}
                    fill="#ECFDF5"
                  />
                )}
                <text
                  x={xCenter}
                  y={Math.max(14, y - 6)}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight={d.isCurrent ? '700' : '600'}
                  fill={valueColor}
                >
                  {formatCompactRupees(d.amount)}
                </text>
                <rect
                  x={xCenter - barWidth / 2}
                  y={y}
                  width={barWidth}
                  height={barHeight}
                  rx={5}
                  fill={fill}
                />
                <text
                  x={xCenter}
                  y={topPad + plotHeight + 18}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight={d.isCurrent ? '700' : '500'}
                  fill={d.isCurrent ? '#007A5B' : '#475569'}
                >
                  {d.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
};

function formatShortBarValue(amount: number): string {
  const n = Math.max(0, Math.round(amount));
  if (n === 0) return '0';
  if (n >= 100000) {
    const lakh = Math.round((n / 100000) * 10) / 10;
    return `${Number.isInteger(lakh) ? lakh : lakh.toFixed(1)}L`;
  }
  if (n >= 1000) {
    const k = Math.round((n / 1000) * 10) / 10;
    return `${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  return String(n);
}

export const FeesVsCollectionChart: React.FC<{
  title: string;
  feesLegend: string;
  collectedLegend: string;
  monthHeader: string;
  data: FeesVsCollectionDatum[];
}> = ({ title, feesLegend, collectedLegend, monthHeader, data }) => {
  const maxVal = Math.max(1, ...data.flatMap((d) => [d.fees, d.collected]));
  const plotHeightPx = 176;

  return (
    <section className="rounded-[10px] border border-[#DDE3EA] bg-white p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[16px] md:text-[15px] font-bold text-[#1B2430]">{title}</h3>
        <div className="flex flex-wrap items-center gap-4 text-[13px] md:text-xs font-medium text-[#5B6675]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-[#B9C4D0]" aria-hidden="true" />
            <span>{feesLegend}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-[#0B7A5A]" aria-hidden="true" />
            <span>{collectedLegend}</span>
          </span>
        </div>
      </div>

      {/* Visually hidden accessible table for screen readers */}
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">{monthHeader}</th>
            <th scope="col">{feesLegend}</th>
            <th scope="col">{collectedLegend}</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.month}>
              <th scope="row">{d.label}</th>
              <td>{formatRupees(d.fees)}</td>
              <td>{formatRupees(d.collected)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="overflow-x-auto pb-1">
        <div
          className="flex items-end justify-between gap-2 sm:gap-3 pt-6 min-w-max sm:min-w-0"
          role="img"
          aria-label={title}
        >
          {data.map((d) => {
            const feeHeightPx =
              d.fees > 0 ? Math.max(2, Math.round((d.fees / maxVal) * plotHeightPx)) : 0;
            const colHeightPx =
              d.collected > 0 ? Math.max(2, Math.round((d.collected / maxVal) * plotHeightPx)) : 0;

            return (
              <div
                key={d.month}
                className="flex flex-1 flex-col items-center min-w-[56px] sm:min-w-[44px]"
              >
                <div
                  className="flex w-full items-end justify-center gap-1 border-b border-[#DDE3EA] px-1 pt-5"
                  style={{ height: `${plotHeightPx + 20}px` }}
                >
                  {/* Billed bar */}
                  <div className="flex flex-col items-center justify-end">
                    <span className="mb-1 text-[10.5px] leading-none font-medium text-[#5B6675] tabular-nums whitespace-nowrap">
                      {formatShortBarValue(d.fees)}
                    </span>
                    <div
                      title={`${d.label} — ${feesLegend}: ${formatRupees(d.fees)}`}
                      className="w-[16px] sm:w-[18px] rounded-t-[3px] bg-[#B9C4D0] transition-all"
                      style={{ height: `${feeHeightPx}px` }}
                    />
                  </div>

                  {/* Collected bar */}
                  <div className="flex flex-col items-center justify-end">
                    <span className="mb-1 text-[10.5px] leading-none font-semibold text-[#0B7A5A] tabular-nums whitespace-nowrap">
                      {formatShortBarValue(d.collected)}
                    </span>
                    <div
                      title={`${d.label} — ${collectedLegend}: ${formatRupees(d.collected)}`}
                      className="w-[16px] sm:w-[18px] rounded-t-[3px] bg-[#0B7A5A] transition-all"
                      style={{ height: `${colHeightPx}px` }}
                    />
                  </div>
                </div>

                <span
                  className={`mt-2 text-[12px] md:text-[11.5px] whitespace-nowrap ${
                    d.isCurrent ? 'font-bold text-[#1B2430]' : 'font-medium text-[#5B6675]'
                  }`}
                >
                  {d.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export const ClassDuesHorizontalChart: React.FC<{
  title: string;
  emptyText: string;
  studentsSuffix: string;
  data: ClassDuesDatum[];
}> = ({ title, emptyText, studentsSuffix, data }) => {
  const maxDue = Math.max(1, ...data.map((d) => d.totalDue));

  return (
    <section className="rounded-[10px] border border-[#DDE3EA] bg-white p-4 space-y-3">
      <h3 className="text-[16px] md:text-[15px] font-bold text-[#1B2430]">{title}</h3>

      {data.length === 0 ? (
        <p className="text-[15px] md:text-sm text-[#5B6675]">{emptyText}</p>
      ) : (
        <div className="space-y-3">
          {data.map((row) => {
            const pct = row.totalDue > 0 ? Math.max(4, Math.round((row.totalDue / maxDue) * 100)) : 0;
            return (
              <div key={row.classId} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[15px] md:text-sm font-bold text-[#1B2430]">
                    {row.className}{' '}
                    <span className="font-normal text-[13px] md:text-xs text-[#5B6675] tabular-nums">
                      ({row.studentCount} {studentsSuffix})
                    </span>
                  </span>
                  <span className="shrink-0 text-[15px] md:text-sm font-bold text-[#B3261E] tabular-nums">
                    {formatRupees(row.totalDue)}
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-[#EEF2F6] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#B3261E] transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
