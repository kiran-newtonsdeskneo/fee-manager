import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Calendar,
  Check,
  CheckCircle2,
  IndianRupee,
  MessageCircle,
  Search,
  Users,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { LockedMonthBadge } from '../components/LockedMonthBadge';
import { LockedMonthOverrideDialog } from '../components/LockedMonthOverrideDialog';
import { ListSkeleton } from '../components/Skeletons';
import { SyncBadge } from '../components/SyncBadge';
import { createPayment, getCreatedAtMillis } from '../data/ops';
import { formatRupees, getFriendlyErrorMessage, todayISO, translations } from '../i18n/translations';
import {
  APP_VERSION,
  AppConfigDoc,
  ClassDoc,
  Language,
  PaymentDoc,
  PaymentMethod,
  StudentDoc,
  UserRole,
} from '../types';
import { formatDateDDMMYYYY, getPaymentMethodLabel } from '../utils/numberToWords';
import { isMonthLocked } from '../utils/reportCalculations';

interface CollectScreenProps {
  lang: Language;
  role: UserRole;
  uid: string;
  classes: ClassDoc[];
  students: StudentDoc[];
  payments: PaymentDoc[];
  appConfig: AppConfigDoc | null;
  loading: boolean;
  preselectedStudentId?: string | null;
  onClearPreselected?: () => void;
  onPaymentCreated: (payment: PaymentDoc) => void;
  onOpenReceipt: (payment: PaymentDoc) => void;
  onShareWhatsApp: (payment: PaymentDoc) => void;
}

function formatPaymentTime(createdAt: unknown, lang: Language): string {
  if (!createdAt) return '';
  let date: Date | null = null;
  if (createdAt instanceof Date) {
    date = createdAt;
  } else if (typeof createdAt === 'object') {
    const obj = createdAt as { toDate?: () => Date; seconds?: number };
    if (typeof obj.toDate === 'function') date = obj.toDate();
    else if (typeof obj.seconds === 'number') date = new Date(obj.seconds * 1000);
  }
  if (!date || Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString(lang === 'bn' ? 'bn-IN' : 'en-IN', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export const CollectScreen: React.FC<CollectScreenProps> = ({
  lang,
  role,
  uid,
  classes,
  students,
  payments,
  appConfig,
  loading,
  preselectedStudentId,
  onClearPreselected,
  onPaymentCreated,
  onOpenReceipt,
  onShareWhatsApp,
}) => {
  const t = translations[lang];

  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(
    preselectedStudentId || null
  );
  const [search, setSearch] = useState('');
  const [amountInput, setAmountInput] = useState(() => {
    if (!preselectedStudentId) return '';
    const pre = students.find((s) => s.id === preselectedStudentId);
    return pre && pre.monthlyFee > 0 ? String(pre.monthlyFee) : '';
  });
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [paidOn, setPaidOn] = useState(todayISO);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [confirmStep, setConfirmStep] = useState<null | 'lockedMonth' | 'overpayment'>(null);
  const [lockedOverrideApproved, setLockedOverrideApproved] = useState(false);
  const [lockedOverrideReason, setLockedOverrideReason] = useState('');
  const appliedPreselectRef = useRef<string | null>(null);

  useEffect(() => {
    if (!preselectedStudentId) {
      appliedPreselectRef.current = null;
      return;
    }
    if (appliedPreselectRef.current === preselectedStudentId) return;
    const stu = students.find((s) => s.id === preselectedStudentId);
    if (!stu) return;
    appliedPreselectRef.current = preselectedStudentId;
    setSelectedStudentId(preselectedStudentId);
    setAmountInput(stu.monthlyFee > 0 ? String(stu.monthlyFee) : '');
    setNote('');
    setPaidOn(todayISO());
    setError(null);
    setLockedOverrideApproved(false);
  }, [preselectedStudentId, students]);

  const classMap = useMemo(() => {
    const m = new Map<string, ClassDoc>();
    classes.forEach((c) => m.set(c.id, c));
    return m;
  }, [classes]);

  const studentMap = useMemo(() => {
    const m = new Map<string, StudentDoc>();
    students.forEach((s) => m.set(s.id, s));
    return m;
  }, [students]);

  const selectedStudent = useMemo(
    () => (selectedStudentId ? students.find((s) => s.id === selectedStudentId) || null : null),
    [selectedStudentId, students]
  );

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => {
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.roll.toLowerCase().includes(q) ||
          s.guardianName.toLowerCase().includes(q) ||
          s.phone.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (b.balance !== a.balance) return b.balance - a.balance;
        return a.name.localeCompare(b.name);
      });
  }, [students, search]);

  const recentPayments = useMemo(() => {
    return [...payments]
      .sort((a, b) => {
        const msDiff = getCreatedAtMillis(b.createdAt) - getCreatedAtMillis(a.createdAt);
        if (msDiff !== 0) return msDiff;
        if (b.paidOn !== a.paidOn) return b.paidOn.localeCompare(a.paidOn);
        return b.id.localeCompare(a.id);
      })
      .slice(0, 20);
  }, [payments]);

  if (loading) {
    return <ListSkeleton />;
  }

  const versionBlocked = Boolean(appConfig && APP_VERSION < appConfig.minVersion);
  const lockedUntilMonth = appConfig?.lockedUntilMonth?.trim() || '';

  const parseValidIntegerRupees = (): number | null => {
    const trimmed = amountInput.trim();
    if (!/^\d+$/.test(trimmed)) return null;
    const n = Number(trimmed);
    if (!Number.isInteger(n) || n <= 0) return null;
    return n;
  };

  const executeSave = async (allowLockedOverride: boolean, overrideReason?: string) => {
    if (!selectedStudent || saving) return;
    const parsedAmount = parseValidIntegerRupees();
    if (parsedAmount === null) {
      setError(t.errInvalidAmount);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const created = await createPayment({
        student: selectedStudent,
        amount: parsedAmount,
        method,
        paidOn,
        note,
        byUid: uid,
        role,
        lockedUntilMonth,
        allowLockedMonthOverride: allowLockedOverride,
        lockedMonthOverrideReason: overrideReason ?? lockedOverrideReason,
      });
      setAmountInput('');
      setNote('');
      setPaidOn(todayISO());
      setLockedOverrideApproved(false);
      setLockedOverrideReason('');
      onPaymentCreated(created);
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudent || saving) return;

    if (versionBlocked) {
      setError(t.errUpdateRequired);
      return;
    }

    const parsedAmount = parseValidIntegerRupees();
    if (parsedAmount === null) {
      setError(t.errInvalidAmount);
      return;
    }

    if (!paidOn || !/^\d{4}-\d{2}-\d{2}$/.test(paidOn)) {
      setError(t.errRequiredFields);
      return;
    }

    setError(null);

    const paidOnMonth = paidOn.slice(0, 7);
    const isLocked = Boolean(
      lockedUntilMonth && /^\d{4}-\d{2}$/.test(lockedUntilMonth) && paidOnMonth <= lockedUntilMonth
    );

    if (isLocked) {
      if (role !== 'admin') {
        setError(t.errMonthLocked.replace('{month}', lockedUntilMonth));
        return;
      }
      if (!lockedOverrideApproved) {
        setConfirmStep('lockedMonth');
        return;
      }
    }

    if (parsedAmount > selectedStudent.balance) {
      setConfirmStep('overpayment');
      return;
    }

    void executeSave(lockedOverrideApproved);
  };

  const handleSelectStudent = (student: StudentDoc) => {
    setSelectedStudentId(student.id);
    setAmountInput(student.monthlyFee > 0 ? String(student.monthlyFee) : '');
    setNote('');
    setPaidOn(todayISO());
    setError(null);
    setLockedOverrideApproved(false);
    setLockedOverrideReason('');
  };

  const handleChangeStudent = () => {
    setSelectedStudentId(null);
    setAmountInput('');
    setNote('');
    setError(null);
    setLockedOverrideApproved(false);
    setLockedOverrideReason('');
    onClearPreselected?.();
  };

  const methodOptions: { key: PaymentMethod; label: string }[] = [
    { key: 'cash', label: t.methodCash },
    { key: 'upi', label: t.methodUpi },
    { key: 'other', label: t.methodOther },
  ];

  const renderBalanceBannerValue = (balance: number) => {
    if (balance > 0) {
      return (
        <span className="text-2xl font-extrabold text-red-600 tabular-nums">
          {formatRupees(balance)}
        </span>
      );
    }
    if (balance < 0) {
      return (
        <span className="inline-flex items-center gap-2 text-2xl font-extrabold text-emerald-700 tabular-nums">
          {t.advanceLabel} {formatRupees(Math.abs(balance))}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-200/70 px-3 py-1 text-base font-semibold text-slate-700">
        <Check className="h-4 w-4" />
        <span>
          {t.statusPaid} ({formatRupees(0)})
        </span>
      </span>
    );
  };

  const showFullDueLink = Boolean(
    selectedStudent &&
      selectedStudent.balance > 0 &&
      selectedStudent.balance !== selectedStudent.monthlyFee
  );

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Payment Collection Section */}
      {!selectedStudent ? (
        <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-100 md:p-5">
          <div>
            <p className="text-[15px] md:text-sm font-bold uppercase tracking-wide text-[#008c69]">
              {t.collectStep1Badge}
            </p>
            <h2 className="mt-0.5 text-[18px] md:text-xl font-bold text-slate-900">
              {t.collectChooseStudentTitle}
            </h2>
          </div>

          <div className="mt-4">
            <label
              htmlFor="collect-search"
              className="block mb-1.5 text-[17px] font-semibold text-slate-800 md:sr-only"
            >
              {t.searchLabel}
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input
                id="collect-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.collectSearchPlaceholder}
                className="min-h-[52px] md:min-h-[48px] w-full rounded-xl border border-slate-200 bg-white pl-11 pr-4 py-2.5 text-[17px] md:text-base text-slate-900 placeholder:text-slate-400 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/30"
              />
            </div>
          </div>

          {filteredStudents.length === 0 ? (
            <div className="mt-5 rounded-xl bg-slate-50 p-4 md:p-6 text-center">
              <Users className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-2 text-[17px] md:text-base font-semibold text-slate-700">
                {t.noStudentsTitle}
              </p>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {filteredStudents.map((stu) => {
                const cls = classMap.get(stu.classId);
                return (
                  <button
                    key={stu.id}
                    type="button"
                    onClick={() => handleSelectStudent(stu)}
                    className="flex min-h-[72px] md:min-h-[68px] w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 md:px-4 md:py-3 text-left transition hover:border-[#00C896] hover:bg-emerald-50/30 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[18px] md:text-base font-bold text-slate-900">
                        {stu.name}
                      </p>
                      <p className="mt-0.5 truncate text-[15px] md:text-base text-slate-600">
                        {cls?.name || '-'} · {t.rollLabel} {stu.roll}
                      </p>
                      <p className="truncate text-[15px] md:text-sm text-slate-500">
                        {stu.guardianName} · {stu.phone}
                      </p>
                    </div>
                    <div className="shrink-0 text-right flex flex-col items-end gap-1">
                      {stu.balance > 0 ? (
                        <>
                          <span className="text-[18px] font-extrabold text-red-600 tabular-nums">
                            {formatRupees(stu.balance)}
                          </span>
                          <span className="rounded-lg bg-red-50 px-2.5 py-0.5 text-[14px] md:text-sm font-semibold text-red-700">
                            {t.statusDue}
                          </span>
                        </>
                      ) : stu.balance < 0 ? (
                        <>
                          <span className="text-[18px] md:text-base font-extrabold text-emerald-700 tabular-nums">
                            {t.advanceLabel} {formatRupees(Math.abs(stu.balance))}
                          </span>
                          <span className="rounded-lg bg-emerald-50 px-2.5 py-0.5 text-[14px] md:text-sm font-semibold text-emerald-700">
                            {t.statusAdvance}
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="text-[18px] md:text-base font-bold text-slate-700 tabular-nums">
                            {formatRupees(0)}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-0.5 text-[14px] md:text-sm font-semibold text-slate-700">
                            <Check className="h-3.5 w-3.5" />
                            <span>{t.statusPaid}</span>
                          </span>
                        </>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <section className="mx-auto w-full max-w-2xl rounded-2xl bg-white p-4 shadow-sm border border-slate-100 md:p-6">
          <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-start md:justify-between">
            <div>
              <p className="text-[15px] md:text-sm font-bold uppercase tracking-wide text-[#008c69]">
                {t.collectStep2Badge}
              </p>
              <h2 className="mt-0.5 text-[18px] md:text-xl font-bold text-slate-900">
                {selectedStudent.name}
              </h2>
              <p className="text-[15px] md:text-base text-slate-600">
                {classMap.get(selectedStudent.classId)?.name || '-'} · {t.rollLabel}{' '}
                {selectedStudent.roll} · {selectedStudent.guardianName}
              </p>
            </div>
            <button
              type="button"
              onClick={handleChangeStudent}
              className="inline-flex w-full md:w-auto min-h-[52px] md:min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[17px] md:text-base font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
            >
              <ArrowLeftRight className="h-4 w-4" />
              <span>{t.changeStudentButton}</span>
            </button>
          </div>

          {/* Current dues banner above the form */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <span className="text-[17px] md:text-base font-semibold text-slate-700">
              {t.currentBalance}
            </span>
            {renderBalanceBannerValue(selectedStudent.balance)}
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[17px] md:text-base font-medium text-red-700"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
            <div>
              <label
                htmlFor="collect-amount"
                className="block text-[17px] md:text-base font-semibold text-slate-800"
              >
                {t.amountRupeesLabel} *
              </label>
              <div className="relative mt-1.5">
                <IndianRupee className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input
                  id="collect-amount"
                  type="number"
                  inputMode="numeric"
                  step="1"
                  min="1"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder={t.amountPlaceholder}
                  className="min-h-[52px] w-full rounded-xl border border-slate-200 bg-white pl-11 pr-4 py-2.5 text-xl font-bold text-slate-900 tabular-nums placeholder:text-[17px] md:placeholder:text-base placeholder:font-normal placeholder:text-slate-400 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/30"
                />
              </div>

              {showFullDueLink && (
                <div className="mt-1">
                  <button
                    type="button"
                    onClick={() => setAmountInput(String(selectedStudent.balance))}
                    className="inline-flex min-h-[52px] md:min-h-[44px] items-center text-[17px] md:text-base font-semibold text-[#008c69] underline underline-offset-4 hover:text-[#006b4f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] rounded-lg px-1"
                  >
                    {t.useFullDueLink.replace('{amount}', formatRupees(selectedStudent.balance))}
                  </button>
                </div>
              )}
            </div>

            <div>
              <span className="block text-[17px] md:text-base font-semibold text-slate-800">
                {t.paymentMethodLabel} *
              </span>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                {methodOptions.map((opt) => {
                  const active = method === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setMethod(opt.key)}
                      aria-pressed={active}
                      className={`min-h-[52px] md:min-h-[48px] rounded-xl border px-3 py-2 text-[17px] md:text-base font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] ${
                        active
                          ? 'border-[#00C896] bg-[#00C896] text-white shadow-sm'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="collect-date"
                  className="block text-[17px] md:text-base font-semibold text-slate-800"
                >
                  {t.paymentDateLabel} *
                </label>
                {isMonthLocked(paidOn, lockedUntilMonth) && <LockedMonthBadge lang={lang} />}
              </div>
              <div className="relative mt-1.5">
                <Calendar className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input
                  id="collect-date"
                  type="date"
                  value={paidOn}
                  onChange={(e) => {
                    setPaidOn(e.target.value);
                    setLockedOverrideApproved(false);
                    setLockedOverrideReason('');
                  }}
                  className="min-h-[52px] md:min-h-[48px] w-full rounded-xl border border-slate-200 bg-white pl-11 pr-4 py-2.5 text-[17px] md:text-base text-slate-900 tabular-nums focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/30"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="collect-note"
                className="block text-[17px] md:text-base font-semibold text-slate-800"
              >
                {t.noteOptionalLabel}
              </label>
              <input
                id="collect-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t.notePlaceholder}
                className="mt-1.5 min-h-[52px] md:min-h-[48px] w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-[17px] md:text-base text-slate-900 placeholder:text-slate-400 focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/30"
              />
            </div>

            <button
              type="submit"
              disabled={saving || versionBlocked}
              className="mt-2 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#00C896] px-4 py-3 text-[17px] md:text-base font-bold text-white shadow-sm transition hover:bg-[#00b386] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-2 disabled:opacity-50"
            >
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <span>{saving ? t.savingButton : t.savePaymentButton}</span>
            </button>
          </form>
        </section>
      )}

      {/* Recent payments (latest 20) */}
      <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-100 md:p-5">
        <h3 className="text-[18px] md:text-lg font-bold text-slate-900">
          {t.recentPaymentsHeading}
        </h3>

        {recentPayments.length === 0 ? (
          <p className="mt-3 text-[17px] md:text-base text-slate-500">{t.noPaymentsYet}</p>
        ) : (
          <>
            {/* Mobile & tablet list */}
            <div className="mt-3 divide-y divide-slate-100 lg:hidden">
              {recentPayments.map((p) => {
                const stu = studentMap.get(p.studentId);
                const timeStr = formatPaymentTime(p.createdAt, lang);
                return (
                  <div key={p.id} className="flex items-center justify-between gap-2 py-2.5">
                    <button
                      type="button"
                      onClick={() => onOpenReceipt(p)}
                      className="min-w-0 flex-1 min-h-[72px] md:min-h-[48px] text-left rounded-lg py-2 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p
                          className={`truncate text-[18px] md:text-base font-bold ${
                            p.voided ? 'line-through text-slate-400' : 'text-slate-900'
                          }`}
                        >
                          {stu?.name || p.studentId}
                        </p>
                        <SyncBadge hasPendingWrites={p.hasPendingWrites} lang={lang} />
                        {p.voided && (
                          <span className="rounded-md bg-red-100 px-2 py-0.5 text-[14px] md:text-sm font-bold text-red-700">
                            {t.cancelledLabel}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[15px] md:text-base text-slate-600 tabular-nums">
                        {getPaymentMethodLabel(p.method, lang)} · {formatDateDDMMYYYY(p.paidOn)}
                        {timeStr ? ` ${timeStr}` : ''}
                      </p>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-[18px] md:text-base font-extrabold tabular-nums ${
                          p.voided ? 'line-through text-slate-400' : 'text-emerald-700'
                        }`}
                      >
                        {formatRupees(p.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onShareWhatsApp(p);
                        }}
                        aria-label={t.shareWhatsAppButton}
                        title={t.shareWhatsAppButton}
                        className="flex h-12 w-12 md:h-11 md:w-11 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-[#008c69] hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
                      >
                        <MessageCircle className="h-5 w-5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop table */}
            <div className="mt-3 hidden lg:block overflow-x-auto rounded-xl border border-slate-100">
              <table className="w-full border-collapse text-left">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 text-base font-bold text-slate-700">
                      {t.studentColumn}
                    </th>
                    <th className="px-4 py-3 text-base font-bold text-slate-700">
                      {t.receiptNoLabel}
                    </th>
                    <th className="px-4 py-3 text-base font-bold text-slate-700">
                      {t.methodColumn}
                    </th>
                    <th className="px-4 py-3 text-base font-bold text-slate-700">{t.dateColumn}</th>
                    <th className="px-4 py-3 text-base font-bold text-slate-700 text-right">
                      {t.amountColumn}
                    </th>
                    <th className="px-4 py-3 text-base font-bold text-slate-700 text-center">
                      {t.statusColumn}
                    </th>
                    <th className="px-4 py-3 text-base font-bold text-slate-700 text-right">
                      {t.actionsColumn}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentPayments.map((p) => {
                    const stu = studentMap.get(p.studentId);
                    const cls = stu ? classMap.get(stu.classId) : classMap.get(p.classId);
                    const timeStr = formatPaymentTime(p.createdAt, lang);
                    return (
                      <tr
                        key={p.id}
                        onClick={() => onOpenReceipt(p)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onOpenReceipt(p);
                          }
                        }}
                        tabIndex={0}
                        className="cursor-pointer transition hover:bg-emerald-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#00C896]"
                      >
                        <td className="px-4 py-3">
                          <p
                            className={`text-base font-bold ${
                              p.voided ? 'line-through text-slate-400' : 'text-slate-900'
                            }`}
                          >
                            {stu?.name || p.studentId}
                          </p>
                          {cls && (
                            <p className="text-sm text-slate-500">
                              {cls.name}
                              {stu ? ` · ${t.rollLabel} ${stu.roll}` : ''}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-base font-medium text-slate-700 tabular-nums">
                          {p.id}
                        </td>
                        <td className="px-4 py-3 text-base text-slate-700">
                          {getPaymentMethodLabel(p.method, lang)}
                        </td>
                        <td className="px-4 py-3 text-base text-slate-600 tabular-nums">
                          {formatDateDDMMYYYY(p.paidOn)}
                          {timeStr ? ` · ${timeStr}` : ''}
                        </td>
                        <td
                          className={`px-4 py-3 text-right text-base font-extrabold tabular-nums ${
                            p.voided ? 'line-through text-slate-400' : 'text-emerald-700'
                          }`}
                        >
                          {formatRupees(p.amount)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <div className="inline-flex items-center gap-1.5">
                            <SyncBadge hasPendingWrites={p.hasPendingWrites} lang={lang} />
                            {p.voided && (
                              <span className="rounded-md bg-red-100 px-2 py-0.5 text-sm font-bold text-red-700">
                                {t.cancelledLabel}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onShareWhatsApp(p);
                            }}
                            aria-label={t.shareWhatsAppButton}
                            title={t.shareWhatsAppButton}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-[#008c69] hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
                          >
                            <MessageCircle className="h-5 w-5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* Locked-month admin override dialog with mandatory reason */}
      <LockedMonthOverrideDialog
        open={confirmStep === 'lockedMonth'}
        lang={lang}
        lockedUntilMonth={lockedUntilMonth}
        description={t.lockedMonthOverrideDesc.replace('{month}', lockedUntilMonth)}
        loading={saving}
        onConfirm={(overrideReasonText) => {
          setConfirmStep(null);
          setLockedOverrideApproved(true);
          setLockedOverrideReason(overrideReasonText);
          const parsedAmount = parseValidIntegerRupees();
          if (selectedStudent && parsedAmount !== null && parsedAmount > selectedStudent.balance) {
            setConfirmStep('overpayment');
          } else {
            void executeSave(true, overrideReasonText);
          }
        }}
        onCancel={() => setConfirmStep(null)}
      />

      {/* Overpayment confirmation dialog */}
      <ConfirmDialog
        open={confirmStep === 'overpayment'}
        title={t.overpaymentTitle}
        description={t.overpaymentDesc}
        confirmLabel={t.confirmButton}
        cancelLabel={t.cancelButton}
        onConfirm={() => {
          setConfirmStep(null);
          void executeSave(lockedOverrideApproved, lockedOverrideReason);
        }}
        onCancel={() => setConfirmStep(null)}
      />
    </div>
  );
};
