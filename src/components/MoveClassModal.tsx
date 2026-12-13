import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { moveStudent } from '../data/ops';
import { getFriendlyErrorMessage, translations } from '../i18n/translations';
import { ClassDoc, Language, StudentDoc } from '../types';

interface MoveClassModalProps {
  open: boolean;
  lang: Language;
  uid: string;
  student: StudentDoc;
  classes: ClassDoc[];
  existingStudents: StudentDoc[];
  onClose: () => void;
  onMoved: () => void;
}

export const MoveClassModal: React.FC<MoveClassModalProps> = ({
  open,
  lang,
  uid,
  student,
  classes,
  existingStudents,
  onClose,
  onMoved,
}) => {
  const t = translations[lang];
  const targetClasses = useMemo(
    () => classes.filter((c) => c.active && c.id !== student.classId),
    [classes, student.classId]
  );

  const [targetClassId, setTargetClassId] = useState(targetClasses[0]?.id || '');
  const [newRoll, setNewRoll] = useState(student.roll);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, saving, onClose]);

  if (!open) return null;

  const currentClass = classes.find((c) => c.id === student.classId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const chosenClassId = targetClassId || targetClasses[0]?.id || '';
    const trimmedRoll = newRoll.trim();
    if (!chosenClassId || !trimmedRoll) {
      setError(t.errRequiredFields);
      return;
    }

    const localDuplicate = existingStudents.some(
      (s) =>
        s.active &&
        s.classId === chosenClassId &&
        s.roll.trim() === trimmedRoll &&
        s.id !== student.id
    );
    if (localDuplicate) {
      setError(t.errDuplicateRoll);
      return;
    }

    setSaving(true);
    try {
      await moveStudent({
        studentId: student.id,
        studentName: student.name,
        fromClassId: student.classId,
        toClassId: chosenClassId,
        newRoll: trimmedRoll,
        currentBalance: student.balance,
        byUid: uid,
      });
      onMoved();
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-white px-4 py-4 md:items-center md:justify-center md:bg-slate-900/50 md:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full md:max-w-[560px] md:rounded-2xl md:bg-white md:p-6 md:shadow-xl"
      >
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-[22px] md:text-xl font-bold text-slate-900">{t.moveClassTitle}</h3>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label={t.closeButton}
            className="flex h-12 w-12 md:h-11 md:w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
          >
            <X className="h-6 w-6 md:h-5 md:w-5" />
          </button>
        </div>

        {error && (
          <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[17px] md:text-base font-medium text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <p className="text-[15px] md:text-sm font-medium text-slate-500">
              {t.currentClassLabel}
            </p>
            <p className="mt-0.5 text-[17px] md:text-base font-semibold text-slate-900">
              {currentClass?.name || '-'}
            </p>
          </div>

          {targetClasses.length === 0 ? (
            <p className="text-[17px] md:text-base text-slate-600">{t.noClassesTitle}</p>
          ) : (
            <>
              <div>
                <label
                  htmlFor="move-target-class"
                  className="block text-[17px] md:text-base font-semibold text-slate-800"
                >
                  {t.targetClassLabel}
                </label>
                <select
                  id="move-target-class"
                  value={targetClassId || targetClasses[0]?.id || ''}
                  onChange={(e) => setTargetClassId(e.target.value)}
                  className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
                >
                  {targetClasses.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="move-new-roll"
                  className="block text-[17px] md:text-base font-semibold text-slate-800"
                >
                  {t.newRollLabel}
                </label>
                <input
                  id="move-new-roll"
                  type="text"
                  required
                  value={newRoll}
                  onChange={(e) => setNewRoll(e.target.value)}
                  className="mt-1.5 w-full min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 px-3.5 py-2.5 text-[17px] md:text-base text-slate-900 tabular-nums focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
                />
              </div>
            </>
          )}

          <div className="flex flex-col-reverse gap-2.5 pt-2 md:flex-row md:gap-3">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="w-full md:flex-1 min-h-[52px] md:min-h-[48px] rounded-xl border border-slate-200 bg-white px-4 py-3 text-[17px] md:text-base font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
            >
              {t.cancelButton}
            </button>
            {targetClasses.length > 0 && (
              <button
                type="submit"
                disabled={saving}
                className="w-full md:flex-1 min-h-[52px] md:min-h-[48px] rounded-xl bg-[#00C896] px-4 py-3 text-[17px] md:text-base font-bold text-white hover:bg-[#00b386] active:scale-[0.99] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-2"
              >
                {saving ? t.savingButton : t.moveConfirmButton}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
