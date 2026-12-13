import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRightLeft, Maximize2, Minimize2, Pencil, Trash2, X } from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ListSkeleton } from '../components/Skeletons';
import { SyncBadge } from '../components/SyncBadge';
import { deactivateStudent, subscribeStudentCharges } from '../data/ops';
import { formatRupees, getFriendlyErrorMessage, translations } from '../i18n/translations';
import { ChargeDoc, ClassDoc, Language, StudentDoc, UserRole } from '../types';

interface StudentDetailScreenProps {
  lang: Language;
  role: UserRole;
  uid: string;
  student: StudentDoc;
  classDoc?: ClassDoc;
  isSidePanel?: boolean;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
  onBack: () => void;
  onEdit: () => void;
  onMoveClass: () => void;
  onDeactivated: () => void;
}

export const StudentDetailScreen: React.FC<StudentDetailScreenProps> = ({
  lang,
  role,
  uid,
  student,
  classDoc,
  isSidePanel = false,
  isExpanded = false,
  onToggleExpand,
  onBack,
  onEdit,
  onMoveClass,
  onDeactivated,
}) => {
  const t = translations[lang];
  const [charges, setCharges] = useState<ChargeDoc[]>([]);
  const [loadingCharges, setLoadingCharges] = useState(true);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const [deactivating, setDeactivating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoadingCharges(true);
    const unsub = subscribeStudentCharges(
      student.id,
      (list) => {
        setCharges(list);
        setLoadingCharges(false);
      },
      (err) => {
        setError(getFriendlyErrorMessage(err, lang));
        setLoadingCharges(false);
      }
    );
    return unsub;
  }, [student.id, lang]);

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

  const isPaid = student.balance <= 0;

  return (
    <div className="@container space-y-5 pb-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className={`${
              isSidePanel ? 'inline-flex lg:hidden' : 'inline-flex'
            } min-h-[44px] items-center gap-2 rounded-xl bg-white px-3.5 py-2 text-base font-semibold text-slate-700 shadow-sm border border-slate-200 hover:bg-slate-50 active:scale-[0.98] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]`}
          >
            <ArrowLeft className="h-5 w-5" />
            <span>{t.backButton}</span>
          </button>
          <h2 className="truncate text-xl font-bold text-slate-900">{t.studentDetails}</h2>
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
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-base font-medium text-red-700">
          {error}
        </div>
      )}

      {/* Two columns when full width (@2xl / desktop full view), stacked in 480px side panel and mobile */}
      <div className="grid grid-cols-1 gap-5 @2xl:grid-cols-2 @2xl:items-start">
        <div className="rounded-2xl bg-white p-5 shadow-sm border border-slate-100">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h3 className="text-2xl font-bold text-slate-900 break-words">{student.name}</h3>
                <SyncBadge hasPendingWrites={student.hasPendingWrites} lang={lang} />
              </div>
              <p className="mt-1 text-base text-slate-600">
                {classDoc?.name || '-'}
                <span className="mx-2 text-slate-300">·</span>
                <span className="tabular-nums">
                  {t.rollLabel} {student.roll}
                </span>
              </p>
            </div>

            <div className="text-right shrink-0">
              <p className="text-sm font-medium text-slate-500">{t.currentBalance}</p>
              <p
                className={`text-2xl font-extrabold tabular-nums ${
                  isPaid ? 'text-emerald-700' : 'text-red-600'
                }`}
              >
                {formatRupees(student.balance)}
              </p>
            </div>
          </div>

          <dl className="mt-5 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2">
            <div>
              <dt className="text-sm font-medium text-slate-500">{t.guardianNameLabel}</dt>
              <dd className="mt-0.5 text-base font-semibold text-slate-900">
                {student.guardianName}
              </dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-slate-500">{t.phoneLabel}</dt>
              <dd className="mt-0.5 text-base font-semibold text-slate-900 tabular-nums">
                {student.phone}
              </dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-slate-500">{t.monthlyFeeLabel}</dt>
              <dd className="mt-0.5 text-base font-semibold text-slate-900 tabular-nums">
                {formatRupees(student.monthlyFee)}
              </dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-slate-500">{t.joinDateLabel}</dt>
              <dd className="mt-0.5 text-base font-semibold text-slate-900 tabular-nums">
                {student.joinDate}
              </dd>
            </div>
          </dl>

          {role === 'admin' && (
            <div className="mt-5 flex flex-wrap gap-2.5 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={onEdit}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#00C896] px-4 py-2.5 text-base font-semibold text-white hover:bg-[#00b386] active:scale-[0.98] transition whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-2"
              >
                <Pencil className="h-4 w-4" />
                <span>{t.editButton}</span>
              </button>

              <button
                type="button"
                onClick={onMoveClass}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-base font-semibold text-slate-800 hover:bg-slate-50 active:scale-[0.98] transition whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
              >
                <ArrowRightLeft className="h-4 w-4" />
                <span>{t.moveClassButton}</span>
              </button>

              <button
                type="button"
                onClick={() => setConfirmDeactivate(true)}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-base font-semibold text-red-700 hover:bg-red-100 active:scale-[0.98] transition whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
              >
                <Trash2 className="h-4 w-4" />
                <span>{t.deactivateButton}</span>
              </button>
            </div>
          )}
        </div>

        <section className="rounded-2xl bg-white p-5 shadow-sm border border-slate-100">
          <h3 className="text-lg font-bold text-slate-900">{t.statementHeading}</h3>

          {loadingCharges ? (
            <div className="mt-3">
              <ListSkeleton />
            </div>
          ) : charges.length === 0 ? (
            <p className="mt-3 text-base text-slate-500">{t.noChargesText}</p>
          ) : (
            <div className="mt-3 divide-y divide-slate-100">
              {charges.map((ch) => (
                <div key={ch.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-base font-semibold text-slate-900">
                        {chargeTypeLabel(ch.type)}
                        {ch.month ? ` (${ch.month})` : ''}
                      </p>
                      <SyncBadge hasPendingWrites={ch.hasPendingWrites} lang={lang} />
                    </div>
                    {ch.note ? <p className="truncate text-sm text-slate-500">{ch.note}</p> : null}
                  </div>
                  <span
                    className={`text-base font-bold tabular-nums shrink-0 ${
                      ch.amount > 0 ? 'text-red-600' : 'text-emerald-700'
                    }`}
                  >
                    {ch.amount > 0 ? `+${formatRupees(ch.amount)}` : formatRupees(ch.amount)}
                  </span>
                </div>
              ))}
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
    </div>
  );
};
