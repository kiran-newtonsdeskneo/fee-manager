import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, MessageCircle, RotateCcw, X } from 'lucide-react';
import { translations } from '../i18n/translations';
import { AppConfigDoc, ClassDoc, Language, PaymentDoc, StudentDoc } from '../types';
import { buildReceiptMessageFromTemplate } from '../utils/messageTemplates';
import { buildWhatsAppShareUrl } from '../utils/numberToWords';

export interface CustomWhatsAppSharePayload {
  title?: string;
  phone: string;
  defaultMessage: string;
}

interface WhatsAppShareModalProps {
  open: boolean;
  lang: Language;
  payment: PaymentDoc | null;
  student?: StudentDoc | null;
  classDoc?: ClassDoc | null;
  appConfig: AppConfigDoc | null;
  receivedByName?: string;
  customShare?: CustomWhatsAppSharePayload | null;
  onClose: () => void;
}

export const WhatsAppShareModal: React.FC<WhatsAppShareModalProps> = ({
  open,
  lang,
  payment,
  student,
  classDoc,
  appConfig,
  receivedByName = '',
  customShare = null,
  onClose,
}) => {
  const t = translations[lang];

  const defaultMessage = useMemo(() => {
    if (customShare) return customShare.defaultMessage;
    if (!payment) return '';
    return buildReceiptMessageFromTemplate({
      lang,
      appConfig,
      payment,
      student,
      classDoc,
      receivedByName,
    });
  }, [customShare, lang, appConfig, payment, student, classDoc, receivedByName]);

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

  if (!open || (!payment && !customShare)) return null;

  const targetPhone = customShare ? customShare.phone : student?.phone || '';
  const modalTitle = customShare?.title || t.whatsappEditorTitle;
  const whatsappUrl = buildWhatsAppShareUrl(targetPhone, message);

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
      className="fixed inset-0 z-[60] flex flex-col bg-white overflow-y-auto md:items-center md:justify-center md:bg-slate-900/50 md:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={modalTitle}
    >
      <div className="w-full min-h-full px-4 py-4 md:min-h-0 md:max-w-md md:rounded-2xl md:bg-white md:p-6 md:shadow-2xl">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-[22px] md:text-xl font-bold text-slate-900">{modalTitle}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeButton}
            className="flex h-12 w-12 md:h-11 md:w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4">
          <label
            htmlFor="whatsapp-message-input"
            className="block text-[17px] md:text-base font-semibold text-slate-800"
          >
            {t.whatsappMessageLabel}
          </label>
          <textarea
            id="whatsapp-message-input"
            rows={8}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-[17px] md:text-base leading-relaxed text-slate-900 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/30"
          />
        </div>

        <div className="mt-4 space-y-2.5">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[52px] md:min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#00C896] px-4 py-3 text-[17px] md:text-base font-bold text-white shadow-sm transition hover:bg-[#00b386] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-2"
          >
            <MessageCircle className="h-5 w-5 shrink-0" />
            <span>{t.sendOnWhatsAppButton}</span>
          </a>

          <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
            <button
              type="button"
              onClick={() => setMessage(defaultMessage)}
              className="flex min-h-[52px] md:min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-[17px] md:text-base font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
            >
              <RotateCcw className="h-4 w-4 shrink-0" />
              <span className="truncate">{t.resetToDefaultButton}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopy()}
              className="flex min-h-[52px] md:min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-[17px] md:text-base font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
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
              className="flex min-h-[52px] md:min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-[17px] md:text-base font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
            >
              {t.cancelButton}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
