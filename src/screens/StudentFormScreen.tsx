import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import { createStudent, updateStudent } from '../data/ops';
import { getFriendlyErrorMessage, todayISO, translations } from '../i18n/translations';
import { ClassDoc, Language, StudentDoc } from '../types';

interface StudentFormScreenProps {
  lang: Language;
  uid: string;
  classes: ClassDoc[];
  existingStudents: StudentDoc[];
  editingStudent?: StudentDoc | null;
  defaultClassId?: string;
  onCancel: () => void;
  onSaved: (studentId: string) => void;
}

export const StudentFormScreen: React.FC<StudentFormScreenProps> = ({
  lang,
  uid,
  classes,
  existingStudents,
  editingStudent,
  defaultClassId,
  onCancel,
  onSaved,
}) => {
  const t = translations[lang];
  const isEditing = Boolean(editingStudent);
  const activeClasses = useMemo(() => classes.filter((c) => c.active), [classes]);

  const initialClassId =
    editingStudent?.classId ||
    (defaultClassId && defaultClassId !== 'all' ? defaultClassId : activeClasses[0]?.id || '');

  const initialClass = activeClasses.find((c) => c.id === initialClassId);

  const [name, setName] = useState(editingStudent?.name || '');
  const [guardianName, setGuardianName] = useState(editingStudent?.guardianName || '');
  const [phone, setPhone] = useState(editingStudent?.phone || '');
  const [classId, setClassId] = useState(initialClassId);
  const [roll, setRoll] = useState(editingStudent?.roll || '');
  const [monthlyFee, setMonthlyFee] = useState(
    editingStudent ? String(editingStudent.monthlyFee) : String(initialClass?.defaultMonthlyFee ?? 0)
  );
  const [joinDate, setJoinDate] = useState(editingStudent?.joinDate || todayISO());
  const [openingDues, setOpeningDues] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submittingRef = useRef(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [saving, onCancel]);

  const handleClassChange = (newClassId: string) => {
    setClassId(newClassId);
    if (!isEditing) {
      const selected = activeClasses.find((c) => c.id === newClassId);
      if (selected) {
        setMonthlyFee(String(selected.defaultMonthlyFee));
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setError(null);

    const trimmedName = name.trim();
    const trimmedGuardian = guardianName.trim();
    const trimmedPhone = phone.trim();
    const trimmedRoll = roll.trim();
    const parsedFee = Math.round(Number(monthlyFee));
    const parsedOpening = openingDues.trim() === '' ? 0 : Math.round(Number(openingDues));

    if (
      !trimmedName ||
      !trimmedGuardian ||
      !trimmedPhone ||
      !classId ||
      !trimmedRoll ||
      !joinDate ||
      !Number.isFinite(parsedFee) ||
      parsedFee < 0 ||
      (!isEditing && (!Number.isFinite(parsedOpening) || parsedOpening < 0))
    ) {
      setError(t.errRequiredFields);
      return;
    }

    const localDuplicate = existingStudents.some(
      (s) =>
        s.active &&
        s.classId === classId &&
        s.roll.trim() === trimmedRoll &&
        s.id !== editingStudent?.id
    );
    if (localDuplicate) {
      setError(t.errDuplicateRoll);
      return;
    }

    submittingRef.current = true;
    setSaving(true);
    try {
      if (editingStudent) {
        await updateStudent({
          studentId: editingStudent.id,
          name: trimmedName,
          guardianName: trimmedGuardian,
          phone: trimmedPhone,
          oldClassId: editingStudent.classId,
          newClassId: classId,
          currentBalance: editingStudent.balance,
          roll: trimmedRoll,
          monthlyFee: parsedFee,
          joinDate,
          byUid: uid,
        });
        onSaved(editingStudent.id);
      } else {
        const newId = await createStudent({
          name: trimmedName,
          guardianName: trimmedGuardian,
          phone: trimmedPhone,
          classId,
          roll: trimmedRoll,
          monthlyFee: parsedFee,
          joinDate,
          openingDues: parsedOpening,
          byUid: uid,
        });
        onSaved(newId);
      }
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
    } finally {
      submittingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-50 px-4 py-4 md:flex md:items-center md:justify-center md:bg-slate-900/50 md:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="space-y-4 pb-6 md:w-full md:max-w-[560px] md:max-h-[90vh] md:overflow-y-auto md:rounded-2xl md:bg-white md:p-6 md:shadow-xl md:pb-6"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex min-h-[52px] items-center gap-2 rounded-xl bg-white px-3.5 py-2 text-[17px] font-semibold text-slate-700 shadow-sm border border-slate-200 hover:bg-slate-50 md:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
            >
              <ArrowLeft className="h-5 w-5" />
              <span>{t.backButton}</span>
            </button>
            <h2 className="truncate text-[22px] md:text-xl font-bold text-slate-900">
              {isEditing ? t.editStudentTitle : t.addStudentTitle}
            </h2>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            aria-label={t.closeButton}
            className="hidden md:flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="space-y-4 rounded-2xl bg-white p-4 shadow-sm border border-slate-100 md:rounded-none md:bg-transparent md:p-0 md:shadow-none md:border-0"
        >
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[17px] md:text-base font-medium text-red-700"
            >
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="st-name"
              className="block text-[17px] md:text-base font-semibold text-slate-800"
            >
              {t.studentNameLabel} *
            </label>
            <input
              id="st-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
            />
          </div>

          <div>
            <label
              htmlFor="st-guardian"
              className="block text-[17px] md:text-base font-semibold text-slate-800"
            >
              {t.guardianNameLabel} *
            </label>
            <input
              id="st-guardian"
              type="text"
              required
              value={guardianName}
              onChange={(e) => setGuardianName(e.target.value)}
              className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
            />
          </div>

          <div>
            <label
              htmlFor="st-phone"
              className="block text-[17px] md:text-base font-semibold text-slate-800"
            >
              {t.phoneLabel} *
            </label>
            <input
              id="st-phone"
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 tabular-nums focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="st-class"
                className="block text-[17px] md:text-base font-semibold text-slate-800"
              >
                {t.selectClassLabel} *
              </label>
              <select
                id="st-class"
                value={classId}
                disabled={isEditing}
                onChange={(e) => handleClassChange(e.target.value)}
                className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 disabled:bg-slate-100 disabled:text-slate-600 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
              >
                {activeClasses.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="st-roll"
                className="block text-[17px] md:text-base font-semibold text-slate-800"
              >
                {t.rollNumberLabel} *
              </label>
              <input
                id="st-roll"
                type="text"
                required
                value={roll}
                onChange={(e) => setRoll(e.target.value)}
                className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 tabular-nums focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="st-fee"
                className="block text-[17px] md:text-base font-semibold text-slate-800"
              >
                {t.monthlyFeeLabel} (₹) *
              </label>
              <input
                id="st-fee"
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                required
                value={monthlyFee}
                onChange={(e) => setMonthlyFee(e.target.value)}
                className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 tabular-nums focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
              />
            </div>

            <div>
              <label
                htmlFor="st-join"
                className="block text-[17px] md:text-base font-semibold text-slate-800"
              >
                {t.joinDateLabel} *
              </label>
              <input
                id="st-join"
                type="date"
                required
                value={joinDate}
                onChange={(e) => setJoinDate(e.target.value)}
                className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 tabular-nums focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
              />
            </div>
          </div>

          {!isEditing && (
            <div>
              <label
                htmlFor="st-opening"
                className="block text-[17px] md:text-base font-semibold text-slate-800"
              >
                {t.openingDuesLabel}
              </label>
              <input
                id="st-opening"
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                value={openingDues}
                onChange={(e) => setOpeningDues(e.target.value)}
                placeholder="0"
                className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 tabular-nums focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
              />
              <p className="mt-1 text-[15px] md:text-sm text-slate-500">{t.openingDuesHint}</p>
            </div>
          )}

          <div className="flex flex-col-reverse gap-2.5 pt-2 md:flex-row md:gap-3">
            <button
              type="button"
              disabled={saving}
              onClick={onCancel}
              className="w-full md:flex-1 min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-4 py-3 text-[17px] md:text-base font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
            >
              {t.cancelButton}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="w-full md:flex-1 min-h-[52px] md:min-h-[48px] rounded-xl bg-[#00C896] px-4 py-3 text-[17px] md:text-base font-bold text-white shadow-sm hover:bg-[#00b386] active:scale-[0.99] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-2"
            >
              {saving ? t.savingButton : t.saveButton}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
