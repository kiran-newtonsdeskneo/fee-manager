import React, { useMemo, useState } from 'react';
import { Check, Plus, Search, Users } from 'lucide-react';
import { ListSkeleton } from '../components/Skeletons';
import { SyncBadge } from '../components/SyncBadge';
import { formatRupees, todayISO, translations } from '../i18n/translations';
import { ChargeDoc, ClassDoc, Language, PaymentDoc, StudentDoc, UserRole } from '../types';
import { formatDateDDMMYYYY } from '../utils/numberToWords';
import { calendarDaysBetween } from '../utils/reportCalculations';

type StatusFilter = 'all' | 'due' | 'paid' | 'advance';
type SortOption = 'roll' | 'name' | 'dues_desc' | 'dues_asc' | 'last_payment';

interface StudentsScreenProps {
  lang: Language;
  role: UserRole;
  classes: ClassDoc[];
  students: StudentDoc[];
  charges: ChargeDoc[];
  payments: PaymentDoc[];
  loading: boolean;
  selectedClassId: string;
  selectedStudentId?: string | null;
  onSelectClassId: (classId: string) => void;
  onOpenStudent: (studentId: string) => void;
  onAddStudent: () => void;
}

export const StudentsScreen: React.FC<StudentsScreenProps> = ({
  lang,
  role,
  classes,
  students,
  payments,
  loading,
  selectedClassId,
  selectedStudentId,
  onSelectClassId,
  onOpenStudent,
  onAddStudent,
}) => {
  const t = translations[lang];
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('roll');
  const [noPayment30Days, setNoPayment30Days] = useState(false);

  const activeClasses = useMemo(() => classes.filter((c) => c.active), [classes]);

  const classMap = useMemo(() => {
    const m = new Map<string, ClassDoc>();
    classes.forEach((c) => m.set(c.id, c));
    return m;
  }, [classes]);

  const latestPaymentByStudent = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of payments) {
      if (p.voided || !p.studentId || !p.paidOn) continue;
      const prev = map.get(p.studentId);
      if (!prev || p.paidOn > prev) {
        map.set(p.studentId, p.paidOn);
      }
    }
    return map;
  }, [payments]);

  const today = todayISO();

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    const compareRoll = (a: StudentDoc, b: StudentDoc) =>
      a.roll.localeCompare(b.roll, undefined, { numeric: true }) || a.name.localeCompare(b.name);

    return students
      .filter((s) => {
        if (selectedClassId !== 'all' && s.classId !== selectedClassId) {
          return false;
        }
        if (statusFilter === 'due' && !(s.balance > 0)) return false;
        if (statusFilter === 'paid' && s.balance !== 0) return false;
        if (statusFilter === 'advance' && !(s.balance < 0)) return false;

        if (noPayment30Days) {
          const lastPaidOn = latestPaymentByStudent.get(s.id);
          if (lastPaidOn && calendarDaysBetween(lastPaidOn, today) <= 30) {
            return false;
          }
        }

        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.guardianName.toLowerCase().includes(q) ||
          s.phone.toLowerCase().includes(q) ||
          s.roll.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        switch (sortBy) {
          case 'name':
            return a.name.localeCompare(b.name) || compareRoll(a, b);
          case 'dues_desc':
            return b.balance - a.balance || compareRoll(a, b);
          case 'dues_asc':
            return a.balance - b.balance || compareRoll(a, b);
          case 'last_payment': {
            const paidA = latestPaymentByStudent.get(a.id) || '';
            const paidB = latestPaymentByStudent.get(b.id) || '';
            if (!paidA && paidB) return -1;
            if (paidA && !paidB) return 1;
            if (paidA !== paidB) return paidA.localeCompare(paidB);
            return compareRoll(a, b);
          }
          case 'roll':
          default:
            return compareRoll(a, b);
        }
      });
  }, [
    students,
    selectedClassId,
    statusFilter,
    noPayment30Days,
    search,
    sortBy,
    latestPaymentByStudent,
    today,
  ]);

  const summary = useMemo(() => {
    let studentsWithDues = 0;
    let totalDues = 0;
    for (const s of filteredStudents) {
      if (s.balance > 0) {
        studentsWithDues += 1;
        totalDues += s.balance;
      }
    }
    return {
      totalStudents: filteredStudents.length,
      studentsWithDues,
      totalDues,
    };
  }, [filteredStudents]);

  const statusChips: { key: StatusFilter; label: string }[] = [
    { key: 'all', label: t.statusAll },
    { key: 'due', label: t.statusDue },
    { key: 'paid', label: t.statusPaid },
    { key: 'advance', label: t.statusAdvance },
  ];

  return (
    <div className="space-y-4 pb-20 lg:pb-6">
      {role === 'teacher' && (
        <div className="rounded-xl bg-slate-100 px-4 py-2.5 text-[17px] md:text-base font-medium text-slate-700">
          {t.readOnlyBadge}
        </div>
      )}

      {/* Toolbar: stacked on mobile/tablet, unified toolbar on desktop */}
      <div className="space-y-3 lg:rounded-2xl lg:bg-white lg:p-3.5 lg:shadow-sm lg:border lg:border-slate-100">
        <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
          <div className="w-full lg:max-w-xs">
            <label
              htmlFor="students-search"
              className="block mb-1.5 text-[17px] font-semibold text-slate-800 md:sr-only"
            >
              {t.searchLabel}
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input
                id="students-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="w-full min-h-[52px] md:min-h-[48px] rounded-2xl border border-slate-200 bg-white pl-11 pr-4 py-2.5 text-[17px] md:text-base text-slate-900 placeholder:text-slate-400 shadow-sm lg:min-h-[44px] lg:rounded-xl lg:shadow-none focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:flex-1 lg:flex-wrap lg:overflow-visible lg:pb-0">
            <button
              type="button"
              onClick={() => onSelectClassId('all')}
              className={`min-h-[52px] md:min-h-[44px] shrink-0 rounded-xl px-4 py-2 text-[17px] md:text-base font-semibold transition whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-1 ${
                selectedClassId === 'all'
                  ? 'bg-[#00C896] text-white shadow-sm'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {t.allClasses}
            </button>

            {activeClasses.map((cls) => (
              <button
                key={cls.id}
                type="button"
                onClick={() => onSelectClassId(cls.id)}
                className={`min-h-[52px] md:min-h-[44px] shrink-0 rounded-xl px-4 py-2 text-[17px] md:text-base font-semibold transition whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-1 ${
                  selectedClassId === cls.id
                    ? 'bg-[#00C896] text-white shadow-sm'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                {cls.name}
              </button>
            ))}
          </div>

          {role === 'admin' && activeClasses.length > 0 && (
            <button
              type="button"
              onClick={onAddStudent}
              className="hidden lg:inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl bg-[#00C896] px-4 py-2 text-base font-bold text-white shadow-sm hover:bg-[#00b386] active:scale-[0.98] transition whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-2"
            >
              <Plus className="h-5 w-5" />
              <span>{t.addStudent}</span>
            </button>
          )}
        </div>

        {/* Status filter chips, 30-day toggle, and Sort dropdown */}
        <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between lg:border-t lg:border-slate-100 lg:pt-3">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:flex-wrap lg:overflow-visible lg:pb-0">
            {statusChips.map((chip) => {
              const active = statusFilter === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setStatusFilter(chip.key)}
                  className={`min-h-[52px] md:min-h-[40px] shrink-0 rounded-xl px-4 py-2 md:py-1.5 text-[17px] md:text-sm font-semibold transition whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-1 ${
                    active
                      ? 'bg-[#00C896] text-white shadow-sm'
                      : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}

            <button
              type="button"
              aria-pressed={noPayment30Days}
              onClick={() => setNoPayment30Days((prev) => !prev)}
              className={`min-h-[52px] md:min-h-[40px] shrink-0 rounded-xl px-4 py-2 md:py-1.5 text-[16px] md:text-sm font-semibold transition whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-1 ${
                noPayment30Days
                  ? 'bg-amber-100 text-amber-900 border border-amber-300 shadow-sm'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {t.noPaymentLast30Days}
            </button>
          </div>

          <div className="flex flex-col md:flex-row md:items-center gap-1.5 md:gap-2 shrink-0">
            <label
              htmlFor="students-sort"
              className="text-[17px] md:text-sm font-semibold text-slate-700 whitespace-nowrap"
            >
              {t.sortLabel}
            </label>
            <select
              id="students-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="min-h-[52px] md:min-h-[40px] w-full md:w-auto rounded-xl border border-slate-200 bg-white px-3.5 py-2 md:py-1.5 text-[17px] md:text-sm font-semibold text-slate-800 shadow-sm lg:shadow-none focus:border-[#00C896] focus:outline-none focus:ring-2 focus:ring-[#00C896]/25"
            >
              <option value="roll">{t.sortRoll}</option>
              <option value="name">{t.sortNameAsc}</option>
              <option value="dues_desc">{t.sortDuesHighLow}</option>
              <option value="dues_asc">{t.sortDuesLowHigh}</option>
              <option value="last_payment">{t.sortLastPaymentOldest}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Summary Bar */}
      {!loading && (
        <div className="grid grid-cols-3 gap-2 md:gap-3 rounded-2xl bg-white p-3.5 md:p-4 shadow-sm border border-slate-100">
          <div className="min-w-0">
            <p className="text-[14px] md:text-xs font-medium text-slate-500 truncate">
              {t.summaryTotalStudents}
            </p>
            <p className="mt-0.5 text-[20px] md:text-xl font-bold text-slate-900 tabular-nums">
              {summary.totalStudents}
            </p>
          </div>
          <div className="min-w-0 border-l border-slate-100 pl-3">
            <p className="text-[14px] md:text-xs font-medium text-slate-500 truncate">
              {t.summaryStudentsWithDues}
            </p>
            <p
              className={`mt-0.5 text-[20px] md:text-xl font-bold tabular-nums ${
                summary.studentsWithDues > 0 ? 'text-red-600' : 'text-slate-900'
              }`}
            >
              {summary.studentsWithDues}
            </p>
          </div>
          <div className="min-w-0 border-l border-slate-100 pl-3">
            <p className="text-[14px] md:text-xs font-medium text-slate-500 truncate">
              {t.summaryTotalDues}
            </p>
            <p
              className={`mt-0.5 text-[20px] md:text-xl font-bold tabular-nums ${
                summary.totalDues > 0 ? 'text-red-600' : 'text-slate-900'
              }`}
            >
              {formatRupees(summary.totalDues)}
            </p>
          </div>
        </div>
      )}

      {loading ? (
        <ListSkeleton />
      ) : filteredStudents.length === 0 ? (
        <div className="rounded-2xl bg-white p-4 md:p-8 text-center shadow-sm border border-slate-100">
          <Users className="mx-auto h-10 w-10 text-slate-300" />
          <h3 className="mt-3 text-[18px] md:text-lg font-bold text-slate-800">
            {t.noStudentsTitle}
          </h3>
          <p className="mt-1 text-[17px] md:text-base text-slate-600">{t.noStudentsDesc}</p>
        </div>
      ) : (
        <>
          {/* Mobile & Tablet Card List */}
          <div className="space-y-2.5 lg:hidden">
            {filteredStudents.map((student) => {
              const cls = classMap.get(student.classId);
              const isDue = student.balance > 0;
              const isAdvance = student.balance < 0;
              const lastPaidOn = latestPaymentByStudent.get(student.id);

              return (
                <button
                  key={student.id}
                  type="button"
                  onClick={() => onOpenStudent(student.id)}
                  className="flex w-full min-h-[72px] md:min-h-[76px] items-center justify-between gap-3 rounded-2xl bg-white p-4 md:px-4 md:py-3.5 text-left shadow-sm border border-slate-100 hover:border-emerald-200 active:scale-[0.99] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <p className="truncate text-[18px] font-bold text-slate-900">{student.name}</p>
                      <SyncBadge hasPendingWrites={student.hasPendingWrites} lang={lang} />
                    </div>
                    <p className="mt-0.5 truncate text-[15px] md:text-base text-slate-600">
                      {student.guardianName}
                      <span className="mx-1.5 text-slate-300">·</span>
                      <span className="tabular-nums">
                        {t.rollLabel} {student.roll}
                      </span>
                      {selectedClassId === 'all' && cls ? (
                        <>
                          <span className="mx-1.5 text-slate-300">·</span>
                          <span>{cls.name}</span>
                        </>
                      ) : null}
                    </p>
                    <p className="mt-0.5 text-[14px] md:text-sm text-slate-500 tabular-nums">
                      {t.lastPaymentColumn}: {lastPaidOn ? formatDateDDMMYYYY(lastPaidOn) : '—'}
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span
                      className={`text-[18px] font-bold tabular-nums ${
                        isDue
                          ? 'text-red-600'
                          : isAdvance
                            ? 'text-emerald-700'
                            : 'text-slate-700'
                      }`}
                    >
                      {isAdvance
                        ? `${t.advanceLabel} ${formatRupees(Math.abs(student.balance))}`
                        : formatRupees(student.balance)}
                    </span>
                    {isDue ? (
                      <span className="inline-block rounded-lg bg-red-50 px-2.5 py-0.5 text-[14px] md:text-sm font-semibold text-red-700">
                        {t.statusDue}
                      </span>
                    ) : isAdvance ? (
                      <span className="inline-block rounded-lg bg-emerald-50 px-2.5 py-0.5 text-[14px] md:text-sm font-semibold text-emerald-700">
                        {t.statusAdvance}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-0.5 text-[14px] md:text-sm font-semibold text-slate-700">
                        <Check className="h-3.5 w-3.5" />
                        <span>{t.statusPaid}</span>
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden lg:block rounded-2xl bg-white shadow-sm border border-slate-200 overflow-hidden">
            <div className="max-h-[calc(100vh-220px)] overflow-auto">
              <table className="w-full border-collapse text-left">
                <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200">
                  <tr className="text-sm font-semibold text-slate-600">
                    <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                      {t.rollLabel}
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      {t.studentNameLabel}
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      {t.guardianLabel}
                    </th>
                    <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                      {t.phoneLabel}
                    </th>
                    <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                      {t.classLabel}
                    </th>
                    <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                      {t.lastPaymentColumn}
                    </th>
                    <th scope="col" className="px-4 py-3.5 text-right whitespace-nowrap">
                      {t.duesLabel}
                    </th>
                    <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                      {t.statusColumn}
                    </th>
                    <th scope="col" className="px-4 py-3.5 text-right whitespace-nowrap">
                      {t.actionsColumn}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-base">
                  {filteredStudents.map((student) => {
                    const cls = classMap.get(student.classId);
                    const isDue = student.balance > 0;
                    const isAdvance = student.balance < 0;
                    const isSelected = selectedStudentId === student.id;
                    const lastPaidOn = latestPaymentByStudent.get(student.id);

                    return (
                      <tr
                        key={student.id}
                        tabIndex={0}
                        onClick={() => onOpenStudent(student.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onOpenStudent(student.id);
                          }
                        }}
                        className={`cursor-pointer transition-colors focus-visible:outline-none focus-visible:bg-emerald-50/70 ${
                          isSelected
                            ? 'bg-emerald-50/70'
                            : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="px-4 py-3 font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                          {student.roll}
                        </td>
                        <td className="px-4 py-3 font-bold text-slate-900">
                          <div className="flex items-center gap-1.5">
                            <span>{student.name}</span>
                            <SyncBadge hasPendingWrites={student.hasPendingWrites} lang={lang} />
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{student.guardianName}</td>
                        <td className="px-4 py-3 text-slate-700 tabular-nums whitespace-nowrap">
                          {student.phone}
                        </td>
                        <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                          {cls?.name || '-'}
                        </td>
                        <td className="px-4 py-3 text-slate-700 tabular-nums whitespace-nowrap">
                          {lastPaidOn ? formatDateDDMMYYYY(lastPaidOn) : '—'}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-bold tabular-nums whitespace-nowrap ${
                            isDue
                              ? 'text-red-600'
                              : isAdvance
                                ? 'text-emerald-700'
                                : 'text-slate-700'
                          }`}
                        >
                          {isAdvance
                            ? `${t.advanceLabel} ${formatRupees(Math.abs(student.balance))}`
                            : formatRupees(student.balance)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {isDue ? (
                            <span className="inline-block rounded-lg bg-red-50 px-2.5 py-0.5 text-sm font-semibold text-red-700">
                              {t.statusDue}
                            </span>
                          ) : isAdvance ? (
                            <span className="inline-block rounded-lg bg-emerald-50 px-2.5 py-0.5 text-sm font-semibold text-emerald-700">
                              {t.statusAdvance}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-0.5 text-sm font-semibold text-slate-700">
                              <Check className="h-3.5 w-3.5" />
                              <span>{t.statusPaid}</span>
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenStudent(student.id);
                            }}
                            className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-sm font-semibold text-slate-700 hover:border-[#00C896] hover:text-[#008c69] active:scale-[0.98] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
                          >
                            {t.openAction}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Mobile & Tablet Floating Add Button */}
      {role === 'admin' && activeClasses.length > 0 && (
        <button
          type="button"
          onClick={onAddStudent}
          aria-label={t.addStudent}
          className="fixed bottom-24 right-4 z-30 flex min-h-[52px] md:h-14 items-center gap-2 rounded-2xl bg-[#00C896] px-5 text-[17px] md:text-base font-bold text-white shadow-lg hover:bg-[#00b386] active:scale-[0.97] transition lg:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896] focus-visible:ring-offset-2"
        >
          <Plus className="h-6 w-6" />
          <span>{t.addStudent}</span>
        </button>
      )}
    </div>
  );
};
