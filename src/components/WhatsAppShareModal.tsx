import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, MessageCircle, RotateCcw, X } from 'lucide-react';
import { translations } from '../i18n/translations';
import { AppConfigDoc, ClassDoc, Language, PaymentDoc, StudentDoc } from '../types';
import { buildWhatsAppReceiptText, buildWhatsAppShareUrl } from '../utils/numberToWords';

interface WhatsAppShareModalProps {
  open: boolean;
  lang: Language;
  payment: PaymentDoc | null;
  student?: StudentDoc | null;
  classDoc?: ClassDoc | null;
  appConfig: AppConfigDoc | null;
  onClose: () => void;
}

export const WhatsAppShareModal: React.FC<WhatsAppShareModalProps> = ({
  open,
  lang,
  payment,
  student,
  classDoc,
  appConfig,
  onClose,
}) => {
  const t = translations[lang];

  const defaultMessage = useMemo(() => {
    if (!payment) return '';
    return buildWhatsAppReceiptText({
      lang,
      instituteName: appConfig?.instituteName?.trim() || t.appName,
      receiptId: payment.id,
      paidOn: payment.paidOn,
      studentName: student?.name || payment.studentId,
      roll: student?.roll,
      className: classDoc?.name,
      amount: payment.amount,
      method: payment.method,
      balanceDue: student ? student.balance : 0,
      voided: payment.voided,
    });
  }, [lang, appConfig?.instituteName, t.appName, payment, student, classDoc?.name]);

  const [message, setMessage] = useState(defaultMessage);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setMessage(defaultMessage);
      setCopied(false);
    }
  }, [open, defaultMessage]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !payment) return null;

  const whatsappUrl = buildWhatsAppShareUrl(student?.phone || '', message);

  const handleCopy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(message);
      } else {
        const ta = document.createElement('textarea');
        ta.value = message;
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

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t.whatsappEditorTitle}
    >
      <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-xl font-bold text-slate-900">{t.whatsappEditorTitle}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeButton}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4">
          <label
            htmlFor="whatsapp-message-input"
            className="block text-base font-semibold text-slate-800"
          >
            {t.whatsappMessageLabel}
          </label>
          <textarea
            id="whatsapp-message-input"
            rows={8}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-base leading-relaxed text-slate-900 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/30"
          />
        </div>

        <div className="mt-4 space-y-2.5">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#00C896] px-4 py-3 text-base font-bold text-white shadow-sm transition hover:bg-[#00b386] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-2"
          >
            <MessageCircle className="h-5 w-5 shrink-0" />
            <span>{t.sendOnWhatsAppButton}</span>
          </a>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setMessage(defaultMessage)}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-base font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
            >
              <RotateCcw className="h-4 w-4 shrink-0" />
              <span className="truncate">{t.resetToDefaultButton}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopy()}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-base font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span className="truncate text-emerald-700">{t.copiedTextButton}</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 shrink-0" />
                  <span className="truncate">{t.copyShortButton}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-base font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
            >
              {t.cancelButton}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
