import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, MessageSquareText, RotateCcw } from 'lucide-react';
import { getCreatedAtMillis, saveMessageTemplates } from '../data/ops';
import { getFriendlyErrorMessage, translations } from '../i18n/translations';
import {
  APP_VERSION,
  AppConfigDoc,
  ClassDoc,
  Language,
  PaymentDoc,
  StudentDoc,
  UserDoc,
  UserRole,
} from '../types';
import {
  MESSAGE_TEMPLATE_SPECS,
  MessageTemplateType,
  buildReceiptTemplateValues,
  findUnknownVariables,
  getSampleDueReminderTemplateValues,
  getSampleReceiptTemplateValues,
  getSavedDueReminderTemplate,
  getSavedReceiptTemplate,
  renderTemplate,
} from '../utils/messageTemplates';

interface MessageTemplatesCardProps {
  lang: Language;
  role: UserRole;
  uid: string;
  appConfig: AppConfigDoc | null;
  payments: PaymentDoc[];
  students: StudentDoc[];
  classes: ClassDoc[];
  users: UserDoc[];
  visibilityClassName?: string;
}

function renderFormattedLine(line: string, lineIndex: number): React.ReactNode {
  if (!line) {
    return (
      <div key={lineIndex} aria-hidden="true">
        {'\u00A0'}
      </div>
    );
  }
  const tokenRegex = /(\{[^{}\r\n]*\}|\*[^*\r\n]+\*|_[^_\r\n]+_)/g;
  const parts: React.ReactNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let partIdx = 0;

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIdx) {
      parts.push(line.slice(lastIdx, match.index));
    }
    const token = match[0];
    if (token.startsWith('{') && token.endsWith('}')) {
      parts.push(
        <span
          key={`${lineIndex}-${partIdx++}`}
          className="rounded bg-red-100 px-1 font-bold text-red-700"
        >
          {token}
        </span>
      );
    } else if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      parts.push(
        <strong key={`${lineIndex}-${partIdx++}`} className="font-bold text-slate-950">
          {token.slice(1, -1)}
        </strong>
      );
    } else if (token.startsWith('_') && token.endsWith('_') && token.length > 2) {
      parts.push(
        <em key={`${lineIndex}-${partIdx++}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else {
      parts.push(token);
    }
    lastIdx = tokenRegex.lastIndex;
  }

  if (lastIdx < line.length) {
    parts.push(line.slice(lastIdx));
  }

  return <div key={lineIndex}>{parts}</div>;
}

export const MessageTemplatesCard: React.FC<MessageTemplatesCardProps> = ({
  lang,
  role,
  uid,
  appConfig,
  payments,
  students,
  classes,
  users,
  visibilityClassName = '',
}) => {
  const t = translations[lang];
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [templateType, setTemplateType] = useState<MessageTemplateType>('whatsappReceipt');
  const [activeLangTab, setActiveLangTab] = useState<Language>('en');

  const [receiptEn, setReceiptEn] = useState(() => getSavedReceiptTemplate(appConfig, 'en'));
  const [receiptBn, setReceiptBn] = useState(() => getSavedReceiptTemplate(appConfig, 'bn'));
  const [reminderEn, setReminderEn] = useState(() => getSavedDueReminderTemplate(appConfig, 'en'));
  const [reminderBn, setReminderBn] = useState(() => getSavedDueReminderTemplate(appConfig, 'bn'));

  const [dirty, setDirty] = useState({
    receiptEn: false,
    receiptBn: false,
    reminderEn: false,
    reminderBn: false,
  });
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!appConfig) return;
    if (!dirty.receiptEn) setReceiptEn(getSavedReceiptTemplate(appConfig, 'en'));
    if (!dirty.receiptBn) setReceiptBn(getSavedReceiptTemplate(appConfig, 'bn'));
    if (!dirty.reminderEn) setReminderEn(getSavedDueReminderTemplate(appConfig, 'en'));
    if (!dirty.reminderBn) setReminderBn(getSavedDueReminderTemplate(appConfig, 'bn'));
  }, [appConfig, dirty]);

  const spec = MESSAGE_TEMPLATE_SPECS[templateType];

  const latestRealPayment = useMemo(() => {
    if (payments.length === 0) return null;
    const sorted = [...payments].sort((a, b) => {
      if (b.paidOn !== a.paidOn) return b.paidOn.localeCompare(a.paidOn);
      const msDiff = getCreatedAtMillis(b.createdAt) - getCreatedAtMillis(a.createdAt);
      if (msDiff !== 0) return msDiff;
      return b.id.localeCompare(a.id);
    });
    return sorted.find((p) => !p.voided) || sorted[0];
  }, [payments]);

  const activeText =
    templateType === 'whatsappReceipt'
      ? activeLangTab === 'en'
        ? receiptEn
        : receiptBn
      : activeLangTab === 'en'
        ? reminderEn
        : reminderBn;

  const setActiveText = (next: string) => {
    setSavedToast(false);
    setError(null);
    if (templateType === 'whatsappReceipt') {
      if (activeLangTab === 'en') {
        setDirty((p) => ({ ...p, receiptEn: true }));
        setReceiptEn(next);
      } else {
        setDirty((p) => ({ ...p, receiptBn: true }));
        setReceiptBn(next);
      }
    } else {
      if (activeLangTab === 'en') {
        setDirty((p) => ({ ...p, reminderEn: true }));
        setReminderEn(next);
      } else {
        setDirty((p) => ({ ...p, reminderBn: true }));
        setReminderBn(next);
      }
    }
  };

  const receiptUnknownEn = useMemo(
    () =>
      findUnknownVariables(receiptEn, MESSAGE_TEMPLATE_SPECS.whatsappReceipt.variables),
    [receiptEn]
  );
  const receiptUnknownBn = useMemo(
    () =>
      findUnknownVariables(receiptBn, MESSAGE_TEMPLATE_SPECS.whatsappReceipt.variables),
    [receiptBn]
  );
  const reminderUnknownEn = useMemo(
    () =>
      findUnknownVariables(reminderEn, MESSAGE_TEMPLATE_SPECS.dueReminder.variables),
    [reminderEn]
  );
  const reminderUnknownBn = useMemo(
    () =>
      findUnknownVariables(reminderBn, MESSAGE_TEMPLATE_SPECS.dueReminder.variables),
    [reminderBn]
  );

  const activeUnknownVars =
    templateType === 'whatsappReceipt'
      ? activeLangTab === 'en'
        ? receiptUnknownEn
        : receiptUnknownBn
      : activeLangTab === 'en'
        ? reminderUnknownEn
        : reminderUnknownBn;

  const otherTabUnknownVars =
    templateType === 'whatsappReceipt'
      ? activeLangTab === 'en'
        ? receiptUnknownBn
        : receiptUnknownEn
      : activeLangTab === 'en'
        ? reminderUnknownBn
        : reminderUnknownEn;

  const activeTooLong = activeText.length > spec.maxLength;
  const anyTooLong =
    receiptEn.length > spec.maxLength ||
    receiptBn.length > spec.maxLength ||
    reminderEn.length > spec.maxLength ||
    reminderBn.length > spec.maxLength;
  const hasValidationError =
    receiptUnknownEn.length > 0 ||
    receiptUnknownBn.length > 0 ||
    reminderUnknownEn.length > 0 ||
    reminderUnknownBn.length > 0 ||
    anyTooLong;
  const versionBlocked = Boolean(appConfig && APP_VERSION < appConfig.minVersion);

  const previewValues = useMemo(() => {
    if (templateType === 'dueReminder') {
      return getSampleDueReminderTemplateValues(activeLangTab, appConfig);
    }
    if (latestRealPayment) {
      const stu = students.find((s) => s.id === latestRealPayment.studentId) || null;
      const cls =
        classes.find((c) => c.id === (stu?.classId || latestRealPayment.classId)) || null;
      const recUser = users.find((u) => u.id === latestRealPayment.createdBy);
      return buildReceiptTemplateValues({
        lang: activeLangTab,
        appConfig,
        payment: latestRealPayment,
        student: stu,
        classDoc: cls,
        receivedByName: recUser?.name || latestRealPayment.createdBy,
      });
    }
    return getSampleReceiptTemplateValues(activeLangTab, appConfig);
  }, [templateType, latestRealPayment, students, classes, users, activeLangTab, appConfig]);

  const renderedPreview = useMemo(
    () => renderTemplate(activeText, previewValues),
    [activeText, previewValues]
  );

  if (role !== 'admin') return null;

  const handleInsertVariable = (varName: string) => {
    const token = `{${varName}}`;
    const el = textareaRef.current;
    const start = el && typeof el.selectionStart === 'number' ? el.selectionStart : activeText.length;
    const end = el && typeof el.selectionEnd === 'number' ? el.selectionEnd : activeText.length;
    const next = activeText.slice(0, start) + token + activeText.slice(end);
    setActiveText(next);
    window.requestAnimationFrame(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        const cursor = start + token.length;
        textareaRef.current.setSelectionRange(cursor, cursor);
      }
    });
  };

  const handleResetToDefault = () => {
    setActiveText(spec.defaults[activeLangTab]);
  };

  const handleSave = async () => {
    if (saving || hasValidationError || versionBlocked) return;
    setError(null);
    setSavedToast(false);
    setSaving(true);
    try {
      await saveMessageTemplates({
        whatsappReceiptTemplateEn: receiptEn,
        whatsappReceiptTemplateBn: receiptBn,
        dueReminderTemplateEn: reminderEn,
        dueReminderTemplateBn: reminderBn,
        currentConfig: appConfig,
        byUid: uid,
        role,
      });
      setDirty({
        receiptEn: false,
        receiptBn: false,
        reminderEn: false,
        reminderBn: false,
      });
      setSavedToast(true);
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      className={`rounded-2xl bg-white p-4 md:p-5 shadow-sm border border-slate-100 space-y-4 ${visibilityClassName}`}
    >
      <div className="flex items-center gap-2.5">
        <MessageSquareText className="h-5 w-5 text-[#00A87E] shrink-0" />
        <h2 className="text-[18px] md:text-lg font-bold text-slate-900">
          {t.messageTemplatesTitle}
        </h2>
      </div>

      {/* Template Type Selector */}
      <div className="grid grid-cols-1 gap-2 rounded-xl bg-slate-100 p-1 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => setTemplateType('whatsappReceipt')}
          className={`min-h-[52px] md:min-h-[44px] rounded-lg px-3 py-2 text-[17px] md:text-base font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] ${
            templateType === 'whatsappReceipt'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-700 hover:text-slate-900'
          }`}
        >
          {t.templateTypeReceipt}
        </button>
        <button
          type="button"
          onClick={() => setTemplateType('dueReminder')}
          className={`min-h-[52px] md:min-h-[44px] rounded-lg px-3 py-2 text-[17px] md:text-base font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] ${
            templateType === 'dueReminder'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-700 hover:text-slate-900'
          }`}
        >
          {t.templateTypeDueReminder}
        </button>
      </div>

      {/* Language Template Tabs */}
      <div
        role="tablist"
        aria-label={t.messageTemplatesTitle}
        className="grid grid-cols-1 gap-2 rounded-xl bg-slate-100 p-1 sm:grid-cols-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeLangTab === 'en'}
          onClick={() => setActiveLangTab('en')}
          className={`min-h-[52px] md:min-h-[44px] rounded-lg px-3 py-2 text-[17px] md:text-base font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] ${
            activeLangTab === 'en'
              ? 'bg-[#00C896] text-white shadow-sm'
              : 'text-slate-700 hover:text-slate-900'
          }`}
        >
          {templateType === 'whatsappReceipt' ? t.receiptTemplateEnTab : t.dueReminderEnTab}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeLangTab === 'bn'}
          onClick={() => setActiveLangTab('bn')}
          className={`min-h-[52px] md:min-h-[44px] rounded-lg px-3 py-2 text-[17px] md:text-base font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] ${
            activeLangTab === 'bn'
              ? 'bg-[#00C896] text-white shadow-sm'
              : 'text-slate-700 hover:text-slate-900'
          }`}
        >
          {templateType === 'whatsappReceipt' ? t.receiptTemplateBnTab : t.dueReminderBnTab}
        </button>
      </div>

      {/* Template Textarea */}
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <label
            htmlFor="whatsapp-template-editor"
            className="block text-[17px] md:text-base font-semibold text-slate-800"
          >
            {t.templateTextLabel}
          </label>
          <span
            className={`text-[15px] md:text-sm font-semibold tabular-nums ${
              activeTooLong ? 'text-red-600' : 'text-slate-500'
            }`}
          >
            {t.templateCharCount.replace('{count}', String(activeText.length))}
          </span>
        </div>

        <textarea
          ref={textareaRef}
          id="whatsapp-template-editor"
          rows={8}
          value={activeText}
          onChange={(e) => setActiveText(e.target.value)}
          className={`mt-1.5 w-full rounded-xl border bg-white px-3.5 py-3 text-[17px] md:text-base leading-relaxed text-slate-900 focus:outline-none focus:ring-2 ${
            activeUnknownVars.length > 0 || activeTooLong
              ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
              : 'border-slate-200 focus:border-[#00C896] focus:ring-[#00C896]/25'
          }`}
        />
        <p className="mt-1 text-[15px] md:text-sm text-slate-500">{t.templateFormattingHint}</p>
      </div>

      {/* Unknown Variable / Max Length Errors */}
      {activeUnknownVars.length > 0 && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[15px] md:text-sm font-semibold text-red-700"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <span>{t.unknownVariableWarning.replace('{vars}', activeUnknownVars.join(', '))}</span>
        </div>
      )}

      {otherTabUnknownVars.length > 0 && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[15px] md:text-sm font-semibold text-red-700"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <span>{t.unknownVariableOtherTabWarning}</span>
        </div>
      )}

      {activeTooLong && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[15px] md:text-sm font-semibold text-red-700"
        >
          {t.templateTooLongError}
        </div>
      )}

      {/* Tappable Variable Chips */}
      <div>
        <p className="text-[15px] md:text-sm font-semibold text-slate-700">
          {t.templateVariablesHint}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {spec.variables.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => handleInsertVariable(v)}
              className="inline-flex min-h-[52px] md:min-h-[36px] items-center rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-1.5 font-mono text-[15px] md:text-sm font-semibold text-[#007a5c] hover:bg-emerald-100 active:scale-[0.98] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
            >
              {`{${v}}`}
            </button>
          ))}
        </div>
      </div>

      {/* Live Preview */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[18px] md:text-base font-bold text-slate-900">
            {t.templatePreviewHeading}
          </h3>
          <span className="text-[15px] md:text-sm text-slate-500">
            {templateType === 'whatsappReceipt' && latestRealPayment
              ? t.templatePreviewRealNote.replace('{id}', latestRealPayment.id)
              : t.templatePreviewSampleNote}
          </span>
        </div>
        <div className="mt-2.5 rounded-xl border border-emerald-200 bg-[#E7FFDB] p-3.5 text-[17px] md:text-base leading-relaxed text-slate-900 break-words">
          {renderedPreview.split(/\r?\n/).map((line, idx) => renderFormattedLine(line, idx))}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[17px] md:text-base font-medium text-red-700"
        >
          {error}
        </div>
      )}

      {savedToast && (
        <div className="flex items-center gap-2 text-[17px] md:text-base font-semibold text-emerald-700">
          <Check className="h-5 w-5 shrink-0" />
          <span>{t.savedToast}</span>
        </div>
      )}

      {/* Save / Reset Actions */}
      <div className="flex flex-col gap-2.5 md:flex-row">
        <button
          type="button"
          onClick={handleResetToDefault}
          disabled={saving}
          className="inline-flex w-full md:flex-1 min-h-[52px] md:min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-[17px] md:text-base font-semibold text-slate-700 hover:bg-slate-50 active:scale-[0.99] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
        >
          <RotateCcw className="h-5 w-5 shrink-0" />
          <span>{t.resetToDefaultButton}</span>
        </button>

        <button
          type="button"
          disabled={saving || hasValidationError || versionBlocked}
          onClick={() => void handleSave()}
          className="w-full md:flex-1 min-h-[52px] md:min-h-[48px] rounded-xl bg-[#00C896] px-4 py-3 text-[17px] md:text-base font-bold text-white shadow-sm hover:bg-[#00b386] active:scale-[0.99] transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-2"
        >
          {saving ? t.savingButton : t.saveButton}
        </button>
      </div>
    </section>
  );
};
