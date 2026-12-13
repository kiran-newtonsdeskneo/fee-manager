import React, { useEffect, useMemo, useState } from 'react';
import { Link2, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { ConfirmDialog } from './ConfirmDialog';
import { SyncBadge } from './SyncBadge';
import {
  createTeacherProfile,
  linkExistingTeacherAccounts,
  setTeacherActiveStatus,
  updateTeacherProfile,
} from '../data/ops';
import { formatRupees, getFriendlyErrorMessage, translations } from '../i18n/translations';
import { Language, TeacherDoc, TeacherPayMode, UserDoc, UserRole } from '../types';

interface TeachersSettingsSectionProps {
  lang: Language;
  role: UserRole;
  uid: string;
  teachers: TeacherDoc[];
  users: UserDoc[];
  visibilityClassName: string;
}

export const TeachersSettingsSection: React.FC<TeachersSettingsSectionProps> = ({
  lang,
  role,
  uid,
  teachers,
  users,
  visibilityClassName,
}) => {
  const t = translations[lang];

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<TeacherDoc | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [linkedUserId, setLinkedUserId] = useState('');
  const [payMode, setPayMode] = useState<TeacherPayMode>('per_class');
  const [rateInput, setRateInput] = useState('0');
  const [salaryInput, setSalaryInput] = useState('0');
  const [saving, setSaving] = useState(false);
  const [linking, setLinking] = useState(false);
  const [confirmDeactivate, setConfirmDeactivate] = useState<TeacherDoc | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) setModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, saving]);

  const teacherUsers = useMemo(
    () => users.filter((u) => u.role === 'teacher').sort((a, b) => a.name.localeCompare(b.name)),
    [users]
  );

  const userById = useMemo(() => {
    const map = new Map<string, UserDoc>();
    users.forEach((u) => map.set(u.id, u));
    return map;
  }, [users]);

  const linkedUserIdsByOtherTeachers = useMemo(() => {
    const set = new Set<string>();
    teachers.forEach((tr) => {
      if (tr.userId && tr.id !== editingTeacher?.id) {
        set.add(tr.userId);
      }
    });
    return set;
  }, [teachers, editingTeacher?.id]);

  const selectableTeacherUsers = useMemo(
    () => teacherUsers.filter((u) => !linkedUserIdsByOtherTeachers.has(u.id)),
    [teacherUsers, linkedUserIdsByOtherTeachers]
  );

  const unlinkedAccountsCount = useMemo(() => {
    const allLinked = new Set(teachers.map((tr) => tr.userId).filter(Boolean));
    return teacherUsers.filter((u) => !allLinked.has(u.id)).length;
  }, [teacherUsers, teachers]);

  const activeTeachers = useMemo(() => teachers.filter((tr) => tr.active), [teachers]);
  const inactiveTeachers = useMemo(() => teachers.filter((tr) => !tr.active), [teachers]);

  if (role !== 'admin') return null;

  const payModeLabel = (mode: TeacherPayMode): string => {
    if (mode === 'monthly') return t.payModeMonthly;
    if (mode === 'both') return t.payModeBoth;
    return t.payModePerClass;
  };

  const payAmountSummary = (tr: TeacherDoc): string => {
    if (tr.payMode === 'monthly') {
      return `${formatRupees(tr.monthlySalary)}`;
    }
    if (tr.payMode === 'both') {
      return `${formatRupees(tr.monthlySalary)} + ${formatRupees(tr.ratePerClass)}`;
    }
    return `${formatRupees(tr.ratePerClass)}`;
  };

  const openAdd = () => {
    setEditingTeacher(null);
    setNameInput('');
    setPhoneInput('');
    setLinkedUserId('');
    setPayMode('per_class');
    setRateInput('0');
    setSalaryInput('0');
    setError(null);
    setNotice(null);
    setModalOpen(true);
  };

  const openEdit = (tr: TeacherDoc) => {
    setEditingTeacher(tr);
    setNameInput(tr.name);
    setPhoneInput(tr.phone);
    setLinkedUserId(tr.userId || '');
    setPayMode(tr.payMode);
    setRateInput(String(tr.ratePerClass));
    setSalaryInput(String(tr.monthlySalary));
    setError(null);
    setNotice(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError(null);
    setNotice(null);

    if (!nameInput.trim()) {
      setError(t.errRequiredFields);
      return;
    }
    const rate = Math.max(0, Math.round(Number(rateInput || 0)));
    const salary = Math.max(0, Math.round(Number(salaryInput || 0)));
    if (!Number.isFinite(rate) || rate < 0 || !Number.isFinite(salary) || salary < 0) {
      setError(t.errInvalidAmount);
      return;
    }

    setSaving(true);
    try {
      if (editingTeacher) {
        await updateTeacherProfile({
          teacherId: editingTeacher.id,
          name: nameInput,
          phone: phoneInput,
          userId: linkedUserId,
          payMode,
          ratePerClass: rate,
          monthlySalary: salary,
          byUid: uid,
          role,
        });
      } else {
        await createTeacherProfile({
          name: nameInput,
          phone: phoneInput,
          userId: linkedUserId,
          payMode,
          ratePerClass: rate,
          monthlySalary: salary,
          byUid: uid,
          role,
        });
      }
      setModalOpen(false);
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async () => {
    if (!confirmDeactivate || saving) return;
    setSaving(true);
    setError(null);
    try {
      await setTeacherActiveStatus({
        teacherId: confirmDeactivate.id,
        name: confirmDeactivate.name,
        active: false,
        byUid: uid,
        role,
      });
      setConfirmDeactivate(null);
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
      setConfirmDeactivate(null);
    } finally {
      setSaving(false);
    }
  };

  const handleReactivate = async (tr: TeacherDoc) => {
    setError(null);
    try {
      await setTeacherActiveStatus({
        teacherId: tr.id,
        name: tr.name,
        active: true,
        byUid: uid,
        role,
      });
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
    }
  };

  const handleLinkExisting = async () => {
    if (linking) return;
    setError(null);
    setNotice(null);
    setLinking(true);
    try {
      const created = await linkExistingTeacherAccounts({
        users,
        teachers,
        byUid: uid,
        role,
      });
      if (created > 0) {
        setNotice(t.linkExistingDoneMsg.replace('{count}', String(created)));
      } else {
        setNotice(t.linkExistingNoneMsg);
      }
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
    } finally {
      setLinking(false);
    }
  };

  return (
    <section
      className={`rounded-2xl bg-white p-4 md:p-5 shadow-sm border border-slate-100 space-y-4 ${visibilityClassName}`}
    >
      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:justify-between">
        <div>
          <h2 className="text-[18px] md:text-lg font-bold text-slate-900">
            {t.teachersSectionTitle}
          </h2>
          <p className="mt-0.5 text-[15px] md:text-sm text-slate-600">{t.teachersSectionSubtitle}</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <button
            type="button"
            disabled={linking}
            onClick={() => void handleLinkExisting()}
            className="inline-flex w-full sm:w-auto min-h-[52px] md:min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[16px] md:text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
          >
            <Link2 className="h-4 w-4 shrink-0" />
            <span>
              {t.linkExistingTeachersButton}
              {unlinkedAccountsCount > 0 ? ` (${unlinkedAccountsCount})` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={openAdd}
            className="inline-flex w-full sm:w-auto min-h-[52px] md:min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#00C896] px-3.5 py-2 text-[17px] md:text-base font-semibold text-white hover:bg-[#00b386] active:scale-[0.98] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
          >
            <Plus className="h-5 w-5" />
            <span>{t.addTeacherProfileButton}</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[16px] md:text-sm font-medium text-red-700"
        >
          {error}
        </div>
      )}

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[16px] md:text-sm font-medium text-emerald-800">
          {notice}
        </div>
      )}

      {activeTeachers.length === 0 && inactiveTeachers.length === 0 ? (
        <p className="text-[17px] md:text-base text-slate-500">{t.noTeachersText}</p>
      ) : (
        <div className="divide-y divide-slate-100">
          {activeTeachers.map((tr) => {
            const linkedUser = tr.userId ? userById.get(tr.userId) : undefined;
            const loginDisplay = linkedUser
              ? linkedUser.email || linkedUser.name
              : tr.userId
                ? tr.userId
                : t.noLoginLinkedBadge;

            return (
              <div key={tr.id} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <p className="truncate text-[17px] md:text-base font-bold text-slate-900">
                      {tr.name}
                    </p>
                    <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                      {t.activeLabel}
                    </span>
                    <SyncBadge hasPendingWrites={tr.hasPendingWrites} lang={lang} />
                  </div>
                  <p className="mt-0.5 text-[15px] md:text-sm text-slate-600 tabular-nums">
                    {payModeLabel(tr.payMode)} · {payAmountSummary(tr)}
                  </p>
                  <p className="mt-0.5 text-[14px] md:text-xs text-slate-500 truncate">
                    {loginDisplay}
                    {tr.phone ? ` · ${tr.phone}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(tr)}
                    aria-label={t.editButton}
                    className="flex h-12 w-12 md:h-11 md:w-11 items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
                  >
                    <Pencil className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeactivate(tr)}
                    aria-label={t.deactivateButton}
                    className="flex h-12 w-12 md:h-11 md:w-11 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                  >
                    <Trash2 className="h-5 w-5" />
                  </button>
                </div>
              </div>
            );
          })}

          {inactiveTeachers.map((tr) => (
            <div
              key={tr.id}
              className="flex items-center justify-between gap-3 py-3 opacity-75"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <p className="truncate text-[17px] md:text-base font-bold text-slate-700">
                    {tr.name}
                  </p>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                    {t.inactiveLabel}
                  </span>
                  <SyncBadge hasPendingWrites={tr.hasPendingWrites} lang={lang} />
                </div>
                <p className="mt-0.5 text-[15px] md:text-sm text-slate-500 tabular-nums">
                  {payModeLabel(tr.payMode)} · {payAmountSummary(tr)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleReactivate(tr)}
                className="inline-flex min-h-[52px] md:min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-[16px] md:text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-4 w-4" />
                <span>{t.reactivateButton}</span>
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Teacher Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-white overflow-y-auto md:items-center md:justify-center md:bg-slate-900/50 md:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) setModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full min-h-full px-4 py-4 md:min-h-0 md:max-w-[560px] md:rounded-2xl md:bg-white md:p-6 md:shadow-xl md:my-auto"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-[22px] md:text-xl font-bold text-slate-900">
                {editingTeacher ? t.editTeacherProfileTitle : t.addTeacherProfileButton}
              </h3>
              <button
                type="button"
                disabled={saving}
                onClick={() => setModalOpen(false)}
                aria-label={t.closeButton}
                className="flex h-12 w-12 md:h-11 md:w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="tr-name"
                  className="block text-[17px] md:text-base font-semibold text-slate-800"
                >
                  {t.teacherNameLabel} *
                </label>
                <input
                  id="tr-name"
                  type="text"
                  required
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
                />
              </div>

              <div>
                <label
                  htmlFor="tr-phone"
                  className="block text-[17px] md:text-base font-semibold text-slate-800"
                >
                  {t.phoneLabel}
                </label>
                <input
                  id="tr-phone"
                  type="tel"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 tabular-nums focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
                />
              </div>

              <div>
                <label
                  htmlFor="tr-user"
                  className="block text-[17px] md:text-base font-semibold text-slate-800"
                >
                  {t.teacherLinkedLoginLabel}
                </label>
                <select
                  id="tr-user"
                  value={linkedUserId}
                  onChange={(e) => {
                    const nextUid = e.target.value;
                    setLinkedUserId(nextUid);
                    if (!editingTeacher && !nameInput.trim() && nextUid) {
                      const matched = selectableTeacherUsers.find((u) => u.id === nextUid);
                      if (matched) setNameInput(matched.name);
                    }
                  }}
                  className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
                >
                  <option value="">{t.noLinkedLoginOption}</option>
                  {selectableTeacherUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                      {u.email ? ` (${u.email})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="tr-mode"
                  className="block text-[17px] md:text-base font-semibold text-slate-800"
                >
                  {t.payModeLabel}
                </label>
                <select
                  id="tr-mode"
                  value={payMode}
                  onChange={(e) => setPayMode(e.target.value as TeacherPayMode)}
                  className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
                >
                  <option value="per_class">{t.payModePerClass}</option>
                  <option value="monthly">{t.payModeMonthly}</option>
                  <option value="both">{t.payModeBoth}</option>
                </select>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="tr-rate"
                    className="block text-[17px] md:text-base font-semibold text-slate-800"
                  >
                    {t.ratePerClassLabel}
                  </label>
                  <input
                    id="tr-rate"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    value={rateInput}
                    onChange={(e) => setRateInput(e.target.value)}
                    className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 tabular-nums focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
                  />
                </div>

                <div>
                  <label
                    htmlFor="tr-salary"
                    className="block text-[17px] md:text-base font-semibold text-slate-800"
                  >
                    {t.monthlySalaryLabel}
                  </label>
                  <input
                    id="tr-salary"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    value={salaryInput}
                    onChange={(e) => setSalaryInput(e.target.value)}
                    className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 tabular-nums focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
                  />
                </div>
              </div>

              <div className="flex flex-col-reverse gap-3 pt-2 md:flex-row">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setModalOpen(false)}
                  className="w-full md:flex-1 min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-4 py-3 text-[17px] md:text-base font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {t.cancelButton}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full md:flex-1 min-h-[52px] md:min-h-[48px] rounded-xl bg-[#00C896] px-4 py-3 text-[17px] md:text-base font-bold text-white hover:bg-[#00b386] disabled:opacity-60"
                >
                  {saving ? t.savingButton : t.saveButton}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDeactivate)}
        title={t.deactivateTeacherTitle}
        description={t.deactivateTeacherDesc}
        confirmLabel={t.deactivateButton}
        cancelLabel={t.cancelButton}
        destructive
        loading={saving}
        onConfirm={() => void handleDeactivate()}
        onCancel={() => setConfirmDeactivate(null)}
      />
    </section>
  );
};
