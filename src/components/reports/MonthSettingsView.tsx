import React, { useState } from 'react';
import { ArrowLeft, CalendarOff, Plus } from 'lucide-react';
import { createMonthSkip, setMonthSkipActive } from '../../data/ops';
import { getFriendlyErrorMessage, todayISO, translations } from '../../i18n/translations';
import { ClassDoc, Language, MonthSkipDoc, UserRole } from '../../types';
import { SyncBadge } from '../SyncBadge';

interface MonthSettingsViewProps {
  lang: Language;
  role: UserRole;
  byUid: string;
  classes: ClassDoc[];
  monthSkips: MonthSkipDoc[];
  onBack: () => void;
  onToast: (msg: string) => void;
}

export const MonthSettingsView: React.FC<MonthSettingsViewProps> = ({
  lang,
  role,
  byUid,
  classes,
  monthSkips,
  onBack,
  onToast,
}) => {
  const t = translations[lang];
  const currentMonth = todayISO().slice(0, 7);

  const [classId, setClassId] = useState('ALL');
  const [applyAllMonths, setApplyAllMonths] = useState(false);
  const [month, setMonth] = useState(currentMonth);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [error, setError] = useState('');

  if (role !== 'admin') return null;

  const activeClasses = classes.filter((c) => c.active);
  const classNameMap = new Map(classes.map((c) => [c.id, c.name]));

  const resolveClassLabel = (cid: string): string => {
    if (cid === 'ALL') return t.monthSkipAllClassesOption;
    return classNameMap.get(cid) || cid;
  };

  const handleAddSkip = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const targetMonth = applyAllMonths ? 'ALL' : month.trim();
    if (!targetMonth) {
      setError(t.errRequiredFields);
      return;
    }

    setSaving(true);
    try {
      await createMonthSkip({
        classId,
        className: resolveClassLabel(classId),
        month: targetMonth,
        reason: reason.trim(),
        byUid,
        role,
      });
      setReason('');
      onToast(t.savedToast);
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleSkip = async (skip: MonthSkipDoc) => {
    setTogglingId(skip.id);
    setError('');
    try {
      await setMonthSkipActive({
        skip,
        active: !skip.active,
        className: resolveClassLabel(skip.classId),
        byUid,
        role,
      });
      onToast(t.savedToast);
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
    } finally {
      setTogglingId(null);
    }
  };

  const sortedSkips = [...monthSkips].sort((a, b) => {
    if (a.active !== b.active) return a.active ? -1 : 1;
    return b.month.localeCompare(a.month);
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[48px] md:min-h-[38px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[16px] md:text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t.backButton}</span>
        </button>
        <div>
          <h2 className="text-[18px] md:text-lg font-bold text-slate-900">
            {t.reportsMonthSettingsTitle}
          </h2>
          <p className="text-[14px] md:text-xs text-slate-500">{t.reportsMonthSettingsDesc}</p>
        </div>
      </div>

      {/* Add new skip */}
      <form
        onSubmit={handleAddSkip}
        className="rounded-2xl border border-slate-200 bg-white p-4 md:p-5 shadow-sm space-y-4"
      >
        <div className="flex items-center gap-2">
          <CalendarOff className="h-5 w-5 text-[#00C896]" />
          <h3 className="text-[17px] md:text-base font-bold text-slate-900">
            {t.monthSkipAddTitle}
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label
              htmlFor="skip-class-select"
              className="mb-1.5 block text-[15px] md:text-xs font-semibold text-slate-700"
            >
              {t.monthSkipClassLabel}
            </label>
            <select
              id="skip-class-select"
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              className="h-[52px] md:h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-[17px] md:text-sm text-slate-900 outline-none focus:border-[#00C896]"
            >
              <option value="ALL">{t.monthSkipAllClassesOption}</option>
              {activeClasses.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="skip-month-input"
              className="mb-1.5 block text-[15px] md:text-xs font-semibold text-slate-700"
            >
              {t.monthSkipMonthLabel}
            </label>
            <input
              id="skip-month-input"
              type="month"
              disabled={applyAllMonths}
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="h-[52px] md:h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-[17px] md:text-sm text-slate-900 outline-none focus:border-[#00C896] disabled:bg-slate-100"
            />
            <label className="mt-2 inline-flex cursor-pointer items-center gap-2 text-[15px] md:text-xs text-slate-700">
              <input
                type="checkbox"
                checked={applyAllMonths}
                onChange={(e) => setApplyAllMonths(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#00C896] focus:ring-[#00C896]"
              />
              <span>{t.monthSkipAllMonthsOption}</span>
            </label>
          </div>

          <div>
            <label
              htmlFor="skip-reason-input"
              className="mb-1.5 block text-[15px] md:text-xs font-semibold text-slate-700"
            >
              {t.monthSkipReasonLabel}
            </label>
            <input
              id="skip-reason-input"
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t.monthSkipReasonPlaceholder}
              className="h-[52px] md:h-11 w-full rounded-xl border border-slate-200 px-3 text-[17px] md:text-sm text-slate-900 outline-none focus:border-[#00C896]"
            />
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[15px] md:text-xs text-red-700">
            {error}
          </div>
        )}

        <div>
          <button
            type="submit"
            disabled={saving}
            className="w-full md:w-auto min-h-[52px] md:min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#00C896] px-5 py-2.5 text-[17px] md:text-sm font-semibold text-white hover:bg-[#00b386] disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            <span>{saving ? t.savingButton : t.monthSkipAddButton}</span>
          </button>
        </div>
      </form>

      {/* List */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 md:p-5 shadow-sm">
        {sortedSkips.length === 0 ? (
          <p className="py-6 text-center text-[15px] md:text-sm text-slate-500">
            {t.monthSkipEmptyText}
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {sortedSkips.map((skip) => (
              <div
                key={skip.id}
                className="flex flex-col gap-3 py-3.5 md:flex-row md:items-center md:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[17px] md:text-sm font-bold text-slate-900">
                      {resolveClassLabel(skip.classId)}
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[14px] md:text-xs font-semibold text-slate-700">
                      {skip.month === 'ALL' ? t.monthSkipAllMonthsOption : skip.month}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[13px] md:text-xs font-semibold ${
                        skip.active
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {skip.active ? t.monthSkipActiveLabel : t.monthSkipInactiveLabel}
                    </span>
                    <SyncBadge hasPendingWrites={skip.hasPendingWrites} lang={lang} />
                  </div>
                  {skip.reason && (
                    <p className="mt-1 text-[15px] md:text-xs text-slate-600">{skip.reason}</p>
                  )}
                </div>

                <button
                  type="button"
                  disabled={togglingId === skip.id}
                  onClick={() => void handleToggleSkip(skip)}
                  className="w-full md:w-auto min-h-[48px] md:min-h-[36px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-[15px] md:text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  {skip.active ? t.deactivateButton : t.reactivateButton}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
