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

export const FeesVsCollectionChart: React.FC<{
  title: string;
  feesLegend: string;
  collectedLegend: string;
  data: FeesVsCollectionDatum[];
}> = ({ title, feesLegend, collectedLegend, data }) => {
  const maxVal = Math.max(1, ...data.flatMap((d) => [d.fees, d.collected]));
  const slotWidth = 68;
  const paddingX = 14;
  const chartWidth = Math.max(336, paddingX * 2 + data.length * slotWidth);
  const chartHeight = 216;
  const topPad = 38;
  const bottomPad = 36;
  const plotHeight = chartHeight - topPad - bottomPad;

  return (
    <section className="rounded-2xl border border-slate-100 bg-white p-4 md:p-5 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[18px] md:text-lg font-bold text-slate-900">{title}</h3>
        <div className="flex flex-wrap items-center gap-3 text-[14px] md:text-xs font-semibold text-slate-700">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-slate-500" />
            <span>{feesLegend}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#00C896]" />
            <span>{collectedLegend}</span>
          </span>
        </div>
      </div>

      <div className="overflow-x-auto pb-1">
        <svg
          role="img"
          aria-label={title}
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          className="w-full h-[216px] min-w-[300px]"
          style={{ minWidth: data.length > 6 ? `${chartWidth}px` : undefined }}
        >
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
            const barW = 18;
            const gap = 4;
            const feeH = d.fees > 0 ? Math.max(4, Math.round((d.fees / maxVal) * plotHeight)) : 2;
            const colH =
              d.collected > 0 ? Math.max(4, Math.round((d.collected / maxVal) * plotHeight)) : 2;
            const feeY = topPad + plotHeight - feeH;
            const colY = topPad + plotHeight - colH;
            const feeX = xCenter - barW - gap / 2;
            const colX = xCenter + gap / 2;

            return (
              <g key={d.month}>
                {d.isCurrent && (
                  <rect
                    x={xCenter - slotWidth / 2 + 3}
                    y={4}
                    width={slotWidth - 6}
                    height={chartHeight - 8}
                    rx={8}
                    fill="#F8FAFC"
                  />
                )}
                <text
                  x={xCenter}
                  y={14}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="600"
                  fill="#475569"
                >
                  {formatCompactRupees(d.fees)}
                </text>
                <text
                  x={xCenter}
                  y={26}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="700"
                  fill="#008c69"
                >
                  {formatCompactRupees(d.collected)}
                </text>
                <rect x={feeX} y={feeY} width={barW} height={feeH} rx={4} fill="#64748B" />
                <rect x={colX} y={colY} width={barW} height={colH} rx={4} fill="#00C896" />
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

export const ClassDuesHorizontalChart: React.FC<{
  title: string;
  emptyText: string;
  studentsSuffix: string;
  data: ClassDuesDatum[];
}> = ({ title, emptyText, studentsSuffix, data }) => {
  const maxDue = Math.max(1, ...data.map((d) => d.totalDue));

  return (
    <section className="rounded-2xl border border-slate-100 bg-white p-4 md:p-5 shadow-sm space-y-3">
      <h3 className="text-[18px] md:text-lg font-bold text-slate-900">{title}</h3>

      {data.length === 0 ? (
        <p className="text-[16px] md:text-sm text-slate-500">{emptyText}</p>
      ) : (
        <div className="space-y-3">
          {data.map((row) => {
            const pct = row.totalDue > 0 ? Math.max(4, Math.round((row.totalDue / maxDue) * 100)) : 0;
            return (
              <div key={row.classId} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[16px] md:text-sm font-bold text-slate-900">
                    {row.className}{' '}
                    <span className="font-normal text-[14px] md:text-xs text-slate-500 tabular-nums">
                      ({row.studentCount} {studentsSuffix})
                    </span>
                  </span>
                  <span className="shrink-0 text-[16px] md:text-sm font-bold text-red-600 tabular-nums">
                    {formatRupees(row.totalDue)}
                  </span>
                </div>
                <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-red-500 transition-all"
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
