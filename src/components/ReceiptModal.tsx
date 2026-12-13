import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Check,
  Clock,
  Copy,
  MessageCircle,
  Printer,
  X,
} from 'lucide-react';
import { formatRupees, translations } from '../i18n/translations';
import { AppConfigDoc, ClassDoc, Language, PaymentDoc, StudentDoc } from '../types';
import { buildReceiptMessageFromTemplate } from '../utils/messageTemplates';
import {
  amountToWords,
  formatDateDDMMYYYY,
  getPaymentMethodLabel,
} from '../utils/numberToWords';

interface ReceiptModalProps {
  open: boolean;
  lang: Language;
  payment: PaymentDoc | null;
  student?: StudentDoc | null;
  classDoc?: ClassDoc | null;
  appConfig: AppConfigDoc | null;
  receivedByName: string;
  justSaved?: boolean;
  onClose: () => void;
  onShareWhatsApp: (payment: PaymentDoc) => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  open,
  lang,
  payment,
  student,
  classDoc,
  appConfig,
  receivedByName,
  justSaved = false,
  onClose,
  onShareWhatsApp,
}) => {
  const t = translations[lang];
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    setCopied(false);
  }, [payment?.id, open]);

  if (!open || !payment) return null;

  const instituteName = appConfig?.instituteName?.trim() || t.appName;
  const instituteAddress = appConfig?.address?.trim() || '';
  const institutePhone = appConfig?.phone?.trim() || '';
  const studentName = student?.name || payment.studentId;
  const guardianName = student?.guardianName || '-';
  const roll = student?.roll || '-';
  const className = classDoc?.name || '-';
  const currentBalance = student ? student.balance : 0;
  const methodLabel = getPaymentMethodLabel(payment.method, lang);
  const words = amountToWords(payment.amount, lang);
  const formattedDate = formatDateDDMMYYYY(payment.paidOn);

  const shareMessage = buildReceiptMessageFromTemplate({
    lang,
    appConfig,
    payment,
    student,
    classDoc,
    receivedByName,
  });

  const handleCopy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareMessage);
      } else {
        const ta = document.createElement('textarea');
        ta.value = shareMessage;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const renderBalanceText = () => {
    if (currentBalance > 0) {
      return (
        <span className="font-extrabold text-red-600 tabular-nums">
          {t.statusDue} {formatRupees(currentBalance)}
        </span>
      );
    }
    if (currentBalance < 0) {
      return (
        <span className="font-extrabold text-emerald-700 tabular-nums">
          {t.advanceLabel} {formatRupees(Math.abs(currentBalance))}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-0.5 text-base font-semibold text-slate-700">
        <Check className="h-4 w-4" />
        <span>
          {t.statusPaid} ({formatRupees(0)})
        </span>
      </span>
    );
  };

  const balancePlainLine =
    currentBalance > 0
      ? `${t.statusDue} ${formatRupees(currentBalance)}`
      : currentBalance < 0
        ? `${t.advanceLabel} ${formatRupees(Math.abs(currentBalance))}`
        : `${t.noDuesLabel} (${formatRupees(0)})`;

  const printPortal =
    typeof document !== 'undefined'
      ? createPortal(
          <div className="print-area">
            <div className="relative rounded-xl border border-slate-300 bg-white p-5 text-black">
              {/* Stamp */}
              <div className="flex items-start justify-between gap-4 border-b border-dashed border-slate-300 pb-3">
                <div>
                  <h1 className="text-xl font-extrabold text-black">{instituteName}</h1>
                  {instituteAddress && <p className="text-sm text-slate-700">{instituteAddress}</p>}
                  {institutePhone && (
                    <p className="text-sm text-slate-700 tabular-nums">{institutePhone}</p>
                  )}
                </div>
                <div className="shrink-0">
                  {payment.voided ? (
                    <span className="inline-block rounded-lg border-2 border-red-600 px-3 py-1 text-sm font-black tracking-wider text-red-600 uppercase">
                      {t.cancelledWatermark}
                    </span>
                  ) : (
                    <span className="inline-block rounded-lg border-2 border-emerald-600 bg-emerald-50 px-3 py-1 text-sm font-black tracking-wider text-emerald-700 uppercase">
                      {t.paidWatermark}
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between text-base">
                <span className="font-bold uppercase tracking-wide text-slate-700">
                  {t.receiptTitle}
                </span>
                <span className="font-bold tabular-nums">
                  {t.receiptNoLabel}: {payment.id}
                </span>
              </div>

              {payment.voided && payment.voidReason && (
                <div className="mt-3 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">
                  <span className="font-bold">{t.cancelledLabel}: </span>
                  <span>{payment.voidReason}</span>
                </div>
              )}

              <div className="mt-3 rounded-lg border border-slate-300 bg-slate-50 p-3 text-center">
                <p className="text-sm text-slate-600">{t.amountColumn}</p>
                <p
                  className={`mt-0.5 text-2xl font-extrabold tabular-nums ${
                    payment.voided ? 'line-through text-red-600' : 'text-black'
                  }`}
                >
                  {formatRupees(payment.amount)}
                </p>
                <p className="mt-0.5 text-sm font-medium text-slate-800">{words}</p>
              </div>

              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-slate-200 pt-3 text-sm">
                <div>
                  <dt className="text-slate-600">{t.receiptDateLabel}</dt>
                  <dd className="font-bold text-black tabular-nums">{formattedDate}</dd>
                </div>
                <div>
                  <dt className="text-slate-600">{t.methodColumn}</dt>
                  <dd className="font-bold text-black">{methodLabel}</dd>
                </div>
                <div>
                  <dt className="text-slate-600">{t.studentColumn}</dt>
                  <dd className="font-bold text-black">{studentName}</dd>
                </div>
                <div>
                  <dt className="text-slate-600">
                    {t.classLabel} / {t.rollLabel}
                  </dt>
                  <dd className="font-semibold text-black tabular-nums">
                    {className} · {t.rollLabel} {roll}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-600">{t.guardianLabel}</dt>
                  <dd className="font-semibold text-black">{guardianName}</dd>
                </div>
                <div>
                  <dt className="text-slate-600">{t.receivedByLabel}</dt>
                  <dd className="font-semibold text-black">{receivedByName}</dd>
                </div>
                <div className="col-span-2 border-t border-slate-200 pt-2 flex items-center justify-between">
                  <dt className="font-semibold text-slate-700">{t.balanceAfterPaymentLabel}</dt>
                  <dd
                    className={`font-extrabold tabular-nums ${
                      currentBalance > 0
                        ? 'text-red-600'
                        : currentBalance < 0
                          ? 'text-emerald-700'
                          : 'text-black'
                    }`}
                  >
                    {balancePlainLine}
                  </dd>
                </div>
                {payment.note && (
                  <div className="col-span-2">
                    <dt className="text-slate-600">{t.noteOptionalLabel}</dt>
                    <dd className="font-medium text-black">{payment.note}</dd>
                  </div>
                )}
              </dl>

              <p className="mt-4 border-t border-dashed border-slate-300 pt-2.5 text-center text-sm font-semibold text-slate-700">
                {t.thankYouFooter}
              </p>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex flex-col bg-slate-50 overflow-y-auto md:items-center md:justify-center md:bg-slate-900/50 md:p-6"
        role="dialog"
        aria-modal="true"
        aria-label={t.receiptTitle}
      >
        {/* Mobile full-page top bar */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 md:hidden">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[52px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[17px] font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
          >
            <ArrowLeft className="h-5 w-5" />
            <span>{t.backButton}</span>
          </button>
          <h2 className="truncate text-[22px] font-bold text-slate-900">
            {justSaved ? t.paymentSavedHeader : t.receiptTitle}
          </h2>
          <div className="w-12" aria-hidden="true" />
        </div>

        {/* Receipt container */}
        <div className="w-full px-4 py-4 md:mx-auto md:max-w-lg md:p-0">
          <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-xl md:p-6">
            {/* Desktop close X button */}
            <button
              type="button"
              onClick={onClose}
              aria-label={t.closeButton}
              className="hidden md:flex absolute right-4 top-4 h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
            >
              <X className="h-5 w-5" />
            </button>

            {/* Diagonal CANCELLED watermark if voided */}
            {payment.voided && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
              >
                <div className="-rotate-12 rounded-xl border-4 border-red-600/75 bg-white/80 px-5 py-2 text-2xl font-black tracking-widest text-red-600/80 uppercase sm:text-3xl">
                  {t.cancelledWatermark}
                </div>
              </div>
            )}

            {/* Small "Payment saved" header when just saved */}
            {justSaved && (
              <div className="mb-3 flex items-center gap-2 text-[17px] md:text-base font-bold text-emerald-700 md:pr-12">
                <Check className="h-5 w-5 shrink-0" />
                <span>{t.paymentSavedHeader}</span>
              </div>
            )}

            {/* Header: Institute profile + Sync badge */}
            <div className="border-b border-dashed border-slate-200 pb-4 md:pr-12">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#00C896] text-lg font-extrabold text-white">
                  ₹
                </div>
                <div className="min-w-0">
                  <h3 className="text-[18px] md:text-xl font-extrabold text-slate-900 break-words">
                    {instituteName}
                  </h3>
                  {instituteAddress && (
                    <p className="text-[15px] md:text-base text-slate-600 break-words">
                      {instituteAddress}
                    </p>
                  )}
                  {institutePhone && (
                    <p className="text-[15px] md:text-base text-slate-600 tabular-nums">
                      {institutePhone}
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[15px] md:text-base font-bold uppercase tracking-wide text-slate-500">
                  {t.receiptTitle}
                </span>
                {payment.hasPendingWrites ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-[15px] md:text-base font-semibold text-amber-800">
                    <Clock className="h-4 w-4 shrink-0" />
                    <span>{t.pendingSyncBadge}</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-[15px] md:text-base font-semibold text-emerald-800">
                    <Check className="h-4 w-4 shrink-0" />
                    <span>{t.savedSyncedBadge}</span>
                  </span>
                )}
              </div>
            </div>

            {/* Void reason banner */}
            {payment.voided && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[17px] md:text-base text-red-800">
                <p className="font-bold">{t.cancelledLabel}</p>
                {payment.voidReason && (
                  <p className="mt-0.5">
                    {t.voidReasonLabel}: {payment.voidReason}
                  </p>
                )}
              </div>
            )}

            {/* Amount hero box */}
            <div className="mt-4 rounded-xl bg-emerald-50/70 border border-emerald-200/80 p-4 text-center">
              <p className="text-[15px] md:text-base font-medium text-slate-600">
                {t.amountColumn}
              </p>
              <p
                className={`mt-1 text-3xl font-extrabold tabular-nums ${
                  payment.voided ? 'line-through text-red-600' : 'text-emerald-800'
                }`}
              >
                {formatRupees(payment.amount)}
              </p>
              <p className="mt-1.5 text-[15px] md:text-base font-medium text-slate-700">{words}</p>
            </div>

            {/* Receipt details */}
            <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2">
              <div>
                <dt className="text-[15px] md:text-base text-slate-500">{t.receiptNoLabel}</dt>
                <dd className="text-[17px] md:text-base font-bold text-slate-900 tabular-nums">
                  {payment.id}
                </dd>
              </div>
              <div>
                <dt className="text-[15px] md:text-base text-slate-500">{t.receiptDateLabel}</dt>
                <dd className="text-[17px] md:text-base font-bold text-slate-900 tabular-nums">
                  {formattedDate}
                </dd>
              </div>
              <div>
                <dt className="text-[15px] md:text-base text-slate-500">{t.studentColumn}</dt>
                <dd className="text-[17px] md:text-base font-bold text-slate-900">{studentName}</dd>
              </div>
              <div>
                <dt className="text-[15px] md:text-base text-slate-500">
                  {t.classLabel} / {t.rollLabel}
                </dt>
                <dd className="text-[17px] md:text-base font-semibold text-slate-900 tabular-nums">
                  {className} · {t.rollLabel} {roll}
                </dd>
              </div>
              <div>
                <dt className="text-[15px] md:text-base text-slate-500">{t.guardianLabel}</dt>
                <dd className="text-[17px] md:text-base font-semibold text-slate-900">
                  {guardianName}
                </dd>
              </div>
              <div>
                <dt className="text-[15px] md:text-base text-slate-500">{t.methodColumn}</dt>
                <dd className="text-[17px] md:text-base font-semibold text-slate-900">
                  {methodLabel}
                </dd>
              </div>
              <div>
                <dt className="text-[15px] md:text-base text-slate-500">{t.receivedByLabel}</dt>
                <dd className="text-[17px] md:text-base font-semibold text-slate-900">
                  {receivedByName}
                </dd>
              </div>
              <div>
                <dt className="text-[15px] md:text-base text-slate-500">
                  {t.balanceAfterPaymentLabel}
                </dt>
                <dd className="mt-0.5 text-[17px] md:text-base">{renderBalanceText()}</dd>
              </div>
              {payment.note && (
                <div className="sm:col-span-2">
                  <dt className="text-[15px] md:text-base text-slate-500">
                    {t.noteOptionalLabel}
                  </dt>
                  <dd className="text-[17px] md:text-base font-medium text-slate-800 break-words">
                    {payment.note}
                  </dd>
                </div>
              )}
            </dl>

            {/* Actions */}
            <div className="mt-6 space-y-2.5 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => onShareWhatsApp(payment)}
                className="flex min-h-[52px] md:min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[17px] md:text-base font-bold text-[#008c69] transition hover:bg-emerald-100 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
              >
                <MessageCircle className="h-5 w-5 shrink-0" />
                <span>{t.shareWhatsAppButton}</span>
              </button>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="flex min-h-[52px] md:min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-[17px] md:text-base font-semibold text-slate-800 transition hover:bg-slate-50 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
                >
                  {copied ? (
                    <>
                      <Check className="h-5 w-5 shrink-0 text-emerald-600" />
                      <span className="text-emerald-700">{t.copiedTextButton}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-5 w-5 shrink-0" />
                      <span>{t.copyTextButton}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex min-h-[52px] md:min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-[17px] md:text-base font-semibold text-slate-800 transition hover:bg-slate-50 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
                >
                  <Printer className="h-5 w-5 shrink-0" />
                  <span>{t.printReceiptButton}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="flex min-h-[52px] md:min-h-[48px] w-full items-center justify-center rounded-xl bg-[#00C896] px-4 py-3 text-[17px] md:text-base font-bold text-white shadow-sm transition hover:bg-[#00b386] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-2"
              >
                {t.closeButton}
              </button>
            </div>
          </div>
        </div>
      </div>

      {printPortal}
    </>
  );
};
