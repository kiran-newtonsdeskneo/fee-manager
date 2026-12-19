import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRightLeft,
  Ban,
  Check,
  IndianRupee,
  Maximize2,
  MessageCircle,
  Minimize2,
  Pencil,
  Percent,
  Receipt,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DiscountModal } from '../components/DiscountModal';
import { LockedMonthBadge } from '../components/LockedMonthBadge';
import { ListSkeleton } from '../components/Skeletons';
import { SyncBadge } from '../components/SyncBadge';
import { deactivateStudent, getCreatedAtMillis } from '../data/ops';
import { formatRupees, getFriendlyErrorMessage, translations } from '../i18n/translations';
import { AppConfigDoc, ChargeDoc, ClassDoc, Language, PaymentDoc, StudentDoc, UserRole } from '../types';
import { formatDateDDMMYYYY, getPaymentMethodLabel } from '../utils/numberToWords';
import { isMonthLocked } from '../utils/reportCalculations';

interface StudentDetailScreenProps {
  lang: Language;
  role: UserRole;
  uid: string;
  student: StudentDoc;
  classDoc?: ClassDoc;
  charges: ChargeDoc[];
  payments: PaymentDoc[];
  appConfig?: AppConfigDoc | null;
  loadingLedger?: boolean;
  isSidePanel?: boolean;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
  onBack: () => void;
  onEdit: () => void;
  onMoveClass: () => void;
  onCollectPayment: () => void;
  onOpenReceipt: (payment: PaymentDoc) => void;
  onShareWhatsApp: (payment: PaymentDoc) => void;
  onVoidPayment: (payment: PaymentDoc) => void;
  onVoidCharge: (charge: ChargeDoc) => void;
  onDeactivated: () => void;
}

type StatementRow =
  | {
      kind: 'charge';
      id: string;
      date: string;
      sortMs: number;
      description: string;
      subtext: string;
      delta: number; // +amount adds to dues
      voided: boolean;
      voidReason: string;
      hasPendingWrites?: boolean;
      runningBalance: number;
      charge: ChargeDoc;
    }
  | {
      kind: 'payment';
      id: string;
      date: string;
      sortMs: number;
      description: string;
      subtext: string;
      delta: number; // -amount reduces dues
      amount: number;
      voided: boolean;
      voidReason: string;
      hasPendingWrites?: boolean;
      runningBalance: number;
      payment: PaymentDoc;
    };

function toISODateFromTimestamp(ts: unknown, fallback: string): string {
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

export const StudentDetailScreen: React.FC<StudentDetailScreenProps> = ({
  lang,
  role,
  uid,
  student,
  classDoc,
  charges,
  payments,
  appConfig,
  loadingLedger = false,
  isSidePanel = false,
  isExpanded = false,
  onToggleExpand,
  onBack,
  onEdit,
  onMoveClass,
  onCollectPayment,
  onOpenReceipt,
  onShareWhatsApp,
  onVoidPayment,
  onVoidCharge,
  onDeactivated,
}) => {
  const t = translations[lang];
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const [deactivating, setDeactivating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [discountMode, setDiscountMode] = useState<null | 'discount' | 'waive'>(null);
  const [discountToast, setDiscountToast] = useState<string | null>(null);

  const handleDeactivate = async () => {
    setDeactivating(true);
    setError(null);
    try {
      await deactivateStudent({
        studentId: student.id,
        studentName: student.name,
        classId: student.classId,
        currentBalance: student.balance,
        byUid: uid,
      });
      setConfirmDeactivate(false);
      onDeactivated();
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
      setConfirmDeactivate(false);
    } finally {
      setDeactivating(false);
    }
  };

  const chargeTypeLabel = (type: ChargeDoc['type']) => {
    switch (type) {
      case 'opening':
        return t.chargeOpening;
      case 'monthly':
        return t.chargeMonthly;
      case 'discount':
        return t.chargeDiscount;
      default:
        return t.chargeAdjustment;
    }
  };

  const statementRows = useMemo<StatementRow[]>(() => {
    const studentCharges = charges.filter((c) => c.studentId === student.id);
    const studentPayments = payments.filter((p) => p.studentId === student.id);

    type RawStatementRow =
      | Omit<Extract<StatementRow, { kind: 'charge' }>, 'runningBalance'>
      | Omit<Extract<StatementRow, { kind: 'payment' }>, 'runningBalance'>;

    const rawItems: RawStatementRow[] = [];

    studentCharges.forEach((ch) => {
      let dateStr: string;
      if (ch.type === 'monthly') {
        dateStr = ch.month
          ? `${ch.month}-01`
          : toISODateFromTimestamp(ch.createdAt, student.joinDate || '0000-01-01');
      } else if (ch.type === 'opening') {
        dateStr = student.joinDate || toISODateFromTimestamp(ch.createdAt, '0000-01-01');
      } else {
        const fallbackDate = ch.month
          ? `${ch.month}-01`
          : student.joinDate || '0000-01-01';
        dateStr = toISODateFromTimestamp(ch.createdAt, fallbackDate);
      }
      const sortMs = getCreatedAtMillis(ch.createdAt);
      const label = `${chargeTypeLabel(ch.type)}${ch.month ? ` (${ch.month})` : ''}`;
      rawItems.push({
        kind: 'charge',
        id: ch.id,
        date: dateStr,
        sortMs,
        description: label,
        subtext: ch.note && ch.note !== 'Opening dues' ? ch.note : '',
        delta: ch.amount,
        voided: ch.voided,
        voidReason: ch.voidReason,
        hasPendingWrites: ch.hasPendingWrites,
        charge: ch,
      });
    });

    studentPayments.forEach((p) => {
      const dateStr = p.paidOn || toISODateFromTimestamp(p.createdAt, '0000-01-01');
      const sortMs = getCreatedAtMillis(p.createdAt);
      const methodText = getPaymentMethodLabel(p.method, lang);
      rawItems.push({
        kind: 'payment',
        id: p.id,
        date: dateStr,
        sortMs,
        description: `${t.paymentPrefix} ${p.id}`,
        subtext: p.note ? `${methodText} · ${p.note}` : methodText,
        delta: -p.amount,
        amount: p.amount,
        voided: p.voided,
        voidReason: p.voidReason,
        hasPendingWrites: p.hasPendingWrites,
        payment: p,
      });
    });

    // Sort newest first
    rawItems.sort((a, b) => {
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      if (b.sortMs !== a.sortMs) return b.sortMs - a.sortMs;
      if (a.kind !== b.kind) return a.kind === 'payment' ? -1 : 1;
      return b.id.localeCompare(a.id);
    });

    // Compute running balance backward from student.balance so newest row equals current balance
    let cursor = student.balance;
    return rawItems.map((item) => {
      const rowBalance = cursor;
      if (!item.voided) {
        cursor -= item.delta;
      }
      return {
        ...item,
        runningBalance: rowBalance,
      } as StatementRow;
    });
  }, [charges, payments, student.id, student.balance, student.joinDate, lang, t]);

  const isDue = student.balance > 0;
  const isAdvance = student.balance < 0;

  const renderRunningBalance = (bal: number) => {
    if (bal > 0) {
      return (
        <span className="text-[15px] md:text-sm font-semibold text-red-600 tabular-nums">
          {t.runningBalanceShort}: {t.statusDue} {formatRupees(bal)}
        </span>
      );
    }
    if (bal < 0) {
      return (
        <span className="text-[15px] md:text-sm font-semibold text-emerald-700 tabular-nums">
          {t.runningBalanceShort}: {t.advanceLabel} {formatRupees(Math.abs(bal))}
        </span>
      );
    }
    return (
      <span className="text-[15px] md:text-sm font-medium text-slate-600 tabular-nums">
        {t.runningBalanceShort}: {formatRupees(0)}
      </span>
    );
  };

  return (
    <div className="@container space-y-5 pb-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className={`${
              isSidePanel ? 'inline-flex lg:hidden' : 'inline-flex'
            } min-h-[52px] md:min-h-[44px] items-center gap-2 rounded-xl bg-white px-3.5 py-2 text-[17px] md:text-base font-semibold text-slate-700 shadow-sm border border-slate-200 hover:bg-slate-50 active:scale-[0.98] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]`}
          >
            <ArrowLeft className="h-5 w-5" />
            <span>{t.backButton}</span>
          </button>
          <h2 className="truncate text-[22px] md:text-xl font-bold text-slate-900">
            {t.studentDetails}
          </h2>
        </div>

        {(isSidePanel || isExpanded) && (
          <div className="flex items-center gap-1.5 shrink-0">
            {onToggleExpand && (
              <button
                type="button"
                onClick={onToggleExpand}
                aria-label={isExpanded ? t.collapseView : t.expandView}
                title={isExpanded ? t.collapseView : t.expandView}
                className="hidden lg:flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
              >
                {isExpanded ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
              </button>
            )}
            {isSidePanel && (
              <button
                type="button"
                onClick={onBack}
                aria-label={t.closeButton}
                className="hidden lg:flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[17px] md:text-base font-medium text-red-700">
          {error}
        </div>
      )}

      {discountToast && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[17px] md:text-base font-semibold text-emerald-800">
          {discountToast}
        </div>
      )}

      {/* Two columns when full width (@2xl / desktop full view), stacked in 480px side panel and mobile */}
      <div className="grid grid-cols-1 gap-5 @2xl:grid-cols-2 @2xl:items-start">
        <div className="rounded-2xl bg-white p-4 md:p-5 shadow-sm border border-slate-100">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h3 className="text-[22px] md:text-2xl font-bold text-slate-900 break-words">
                  {student.name}
                </h3>
                <SyncBadge hasPendingWrites={student.hasPendingWrites} lang={lang} />
              </div>
              <p className="mt-1 text-[15px] md:text-base text-slate-600">
                {classDoc?.name || '-'}
                <span className="mx-2 text-slate-300">·</span>
                <span className="tabular-nums">
                  {t.rollLabel} {student.roll}
                </span>
              </p>
            </div>

            <div className="text-right shrink-0 flex flex-col items-end gap-1">
              <p className="text-[15px] md:text-sm font-medium text-slate-500">
                {t.currentBalance}
              </p>
              {isDue ? (
                <>
                  <p className="text-[22px] md:text-2xl font-extrabold text-red-600 tabular-nums">
                    {formatRupees(student.balance)}
                  </p>
                  <span className="rounded-lg bg-red-50 px-2.5 py-0.5 text-[14px] md:text-sm font-semibold text-red-700">
                    {t.statusDue}
                  </span>
                </>
              ) : isAdvance ? (
                <>
                  <p className="text-[22px] md:text-2xl font-extrabold text-emerald-700 tabular-nums">
                    {t.advanceLabel} {formatRupees(Math.abs(student.balance))}
                  </p>
                  <span className="rounded-lg bg-emerald-50 px-2.5 py-0.5 text-[14px] md:text-sm font-semibold text-emerald-700">
                    {t.statusAdvance}
                  </span>
                </>
              ) : (
                <>
                  <p className="text-[22px] md:text-2xl font-bold text-slate-700 tabular-nums">
                    {formatRupees(0)}
                  </p>
                  <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-0.5 text-[14px] md:text-sm font-semibold text-slate-700">
                    <Check className="h-3.5 w-3.5" />
                    <span>{t.statusPaid}</span>
                  </span>
                </>
              )}
            </div>
          </div>

          <dl className="mt-5 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2">
            <div>
              <dt className="text-[15px] md:text-sm font-medium text-slate-500">
                {t.guardianNameLabel}
              </dt>
              <dd className="mt-0.5 text-[17px] md:text-base font-semibold text-slate-900">
                {student.guardianName}
              </dd>
            </div>
            <div>
              <dt className="text-[15px] md:text-sm font-medium text-slate-500">{t.phoneLabel}</dt>
              <dd className="mt-0.5 text-[17px] md:text-base font-semibold text-slate-900 tabular-nums">
                {student.phone}
              </dd>
            </div>
            <div>
              <dt className="text-[15px] md:text-sm font-medium text-slate-500">
                {t.monthlyFeeLabel}
              </dt>
              <dd className="mt-0.5 text-[17px] md:text-base font-semibold text-slate-900 tabular-nums">
                {formatRupees(student.monthlyFee)}
              </dd>
            </div>
            <div>
              <dt className="text-[15px] md:text-sm font-medium text-slate-500">
                {t.joinDateLabel}
              </dt>
              <dd className="mt-0.5 text-[17px] md:text-base font-semibold text-slate-900 tabular-nums">
                {student.joinDate}
              </dd>
            </div>
          </dl>

          <div className="mt-5 space-y-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onCollectPayment}
              className="flex min-h-[52px] md:min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#00C896] px-4 py-2.5 text-[17px] md:text-base font-bold text-white shadow-sm hover:bg-[#00b386] active:scale-[0.98] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-2"
            >
              <IndianRupee className="h-5 w-5" />
              <span>{t.collectPaymentButton}</span>
            </button>

            {role === 'admin' && (
              <>
                <div className="flex flex-col gap-2.5 md:flex-row md:flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      setDiscountToast(null);
                      setDiscountMode('discount');
                    }}
                    className="w-full md:flex-1 min-h-[52px] md:min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[17px] md:text-base font-semibold text-emerald-800 hover:bg-emerald-100 active:scale-[0.98] transition whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
                  >
                    <Percent className="h-4 w-4" />
                    <span>{t.giveDiscountButton}</span>
                  </button>

                  {isDue && (
                    <button
                      type="button"
                      onClick={() => {
                        setDiscountToast(null);
                        setDiscountMode('waive');
                      }}
                      className="w-full md:flex-1 min-h-[52px] md:min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-[17px] md:text-base font-semibold text-amber-800 hover:bg-amber-100 active:scale-[0.98] transition whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                    >
                      <Sparkles className="h-4 w-4" />
                      <span>{t.waiveFullDueButton}</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-col gap-2.5 md:flex-row md:flex-wrap">
                  <button
                    type="button"
                    onClick={onEdit}
                    className="w-full md:flex-1 min-h-[52px] md:min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-[17px] md:text-base font-semibold text-slate-800 hover:bg-slate-50 active:scale-[0.98] transition whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
                  >
                    <Pencil className="h-4 w-4" />
                    <span>{t.editButton}</span>
                  </button>

                  <button
                    type="button"
                    onClick={onMoveClass}
                    className="w-full md:flex-1 min-h-[52px] md:min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-[17px] md:text-base font-semibold text-slate-800 hover:bg-slate-50 active:scale-[0.98] transition whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
                  >
                    <ArrowRightLeft className="h-4 w-4" />
                    <span>{t.moveClassButton}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setConfirmDeactivate(true)}
                    className="w-full md:w-auto min-h-[52px] md:min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-[17px] md:text-base font-semibold text-red-700 hover:bg-red-100 active:scale-[0.98] transition whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                  >
                    <Trash2 className="h-4 w-4" />
                    <span>{t.deactivateButton}</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        <section className="rounded-2xl bg-white p-4 md:p-5 shadow-sm border border-slate-100">
          <h3 className="text-[18px] md:text-lg font-bold text-slate-900">
            {t.statementHeading}
          </h3>

          {loadingLedger ? (
            <div className="mt-3">
              <ListSkeleton />
            </div>
          ) : statementRows.length === 0 ? (
            <p className="mt-3 text-[17px] md:text-base text-slate-500">{t.noChargesText}</p>
          ) : (
            <div className="mt-3 divide-y divide-slate-100">
              {statementRows.map((row) => {
                const isPayment = row.kind === 'payment';
                const amountDisplay = isPayment
                  ? formatRupees(row.amount)
                  : row.delta > 0
                    ? `+${formatRupees(row.delta)}`
                    : formatRupees(Math.abs(row.delta));
                const amountColor = row.voided
                  ? 'line-through text-slate-400'
                  : isPayment || row.delta < 0
                    ? 'text-emerald-700'
                    : 'text-red-600';

                return (
                  <div key={`${row.kind}:${row.id}`} className={`py-3 ${isPayment ? 'group' : ''}`}>
                    <div className="flex items-start justify-between gap-3">
                      {isPayment ? (
                        <button
                          type="button"
                          onClick={() => onOpenReceipt(row.payment)}
                          className="min-w-0 flex-1 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Receipt className="h-4 w-4 shrink-0 text-[#00A87E]" />
                            <span
                              className={`text-[17px] md:text-base font-bold ${
                                row.voided
                                  ? 'line-through text-slate-400'
                                  : 'text-slate-900 group-hover:text-[#008c69]'
                              }`}
                            >
                              {row.description}
                            </span>
                            <SyncBadge hasPendingWrites={row.hasPendingWrites} lang={lang} />
                            {isMonthLocked(row.date, appConfig?.lockedUntilMonth) && (
                              <LockedMonthBadge lang={lang} />
                            )}
                            {row.voided && (
                              <span className="rounded-md bg-red-100 px-2 py-0.5 text-[14px] md:text-sm font-bold text-red-700">
                                {t.cancelledLabel}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[15px] md:text-sm text-slate-600 tabular-nums">
                            {formatDateDDMMYYYY(row.date)}
                            {row.subtext ? ` · ${row.subtext}` : ''}
                          </p>
                          {row.voided && row.voidReason && (
                            <p className="mt-0.5 text-[15px] md:text-sm text-red-600">
                              {t.voidReasonLabel}: {row.voidReason}
                            </p>
                          )}
                        </button>
                      ) : (
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`text-[17px] md:text-base font-semibold ${
                                row.voided ? 'line-through text-slate-400' : 'text-slate-900'
                              }`}
                            >
                              {row.description}
                            </span>
                            <SyncBadge hasPendingWrites={row.hasPendingWrites} lang={lang} />
                            {isMonthLocked(
                              row.charge.month ? `${row.charge.month}-01` : row.date,
                              appConfig?.lockedUntilMonth
                            ) && <LockedMonthBadge lang={lang} />}
                            {row.voided && (
                              <span className="rounded-md bg-red-100 px-2 py-0.5 text-[14px] md:text-sm font-bold text-red-700">
                                {t.cancelledLabel}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[15px] md:text-sm text-slate-500 tabular-nums">
                            {formatDateDDMMYYYY(row.date)}
                            {row.subtext ? ` · ${row.subtext}` : ''}
                          </p>
                          {row.voided && row.voidReason && (
                            <p className="mt-0.5 text-[15px] md:text-sm text-red-600">
                              {t.voidReasonLabel}: {row.voidReason}
                            </p>
                          )}
                        </div>
                      )}

                      <div className="shrink-0 text-right">
                        <p className={`text-[17px] md:text-base font-bold tabular-nums ${amountColor}`}>
                          {amountDisplay}
                        </p>
                        <p>{renderRunningBalance(row.runningBalance)}</p>
                      </div>
                    </div>

                    {isPayment ? (
                      <div className="mt-2 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onShareWhatsApp(row.payment);
                          }}
                          aria-label={t.shareWhatsAppButton}
                          title={t.shareWhatsAppButton}
                          className="inline-flex h-12 w-12 md:h-11 md:w-11 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-[#008c69] hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
                        >
                          <MessageCircle className="h-5 w-5" />
                        </button>

                        {role === 'admin' && !row.voided && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onVoidPayment(row.payment);
                            }}
                            className="inline-flex min-h-[52px] md:min-h-[44px] items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-[17px] md:text-base font-semibold text-red-700 hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                          >
                            <Ban className="h-4 w-4" />
                            <span>{t.voidButton}</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      role === 'admin' &&
                      !row.voided && (
                        <div className="mt-2 flex items-center justify-end">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onVoidCharge(row.charge);
                            }}
                            className="inline-flex min-h-[52px] md:min-h-[44px] items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-[17px] md:text-base font-semibold text-red-700 hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                          >
                            <Ban className="h-4 w-4" />
                            <span>{t.voidButton}</span>
                          </button>
                        </div>
                      )
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={confirmDeactivate}
        title={t.deactivateStudentTitle}
        description={t.deactivateStudentDesc}
        confirmLabel={t.deactivateButton}
        cancelLabel={t.cancelButton}
        destructive
        loading={deactivating}
        onConfirm={() => void handleDeactivate()}
        onCancel={() => setConfirmDeactivate(false)}
      />

      <DiscountModal
        open={discountMode !== null}
        mode={discountMode || 'discount'}
        lang={lang}
        student={student}
        byUid={uid}
        role={role}
        lockedUntilMonth={appConfig?.lockedUntilMonth}
        onSaved={(msg) => setDiscountToast(msg)}
        onClose={() => setDiscountMode(null)}
      />
    </div>
  );
};
