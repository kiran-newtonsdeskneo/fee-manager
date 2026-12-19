import React, { useEffect, useMemo, useState } from 'react';
import type { QueryDocumentSnapshot } from 'firebase/firestore';
import { ArrowLeft, ChevronRight, RefreshCw, Search } from 'lucide-react';
import { fetchAuditLogsPage } from '../data/ops';
import { getFriendlyErrorMessage, translations } from '../i18n/translations';
import { AuditLogDoc, ChargeDoc, Language, PaymentDoc, StudentDoc, UserDoc } from '../types';
import { SyncBadge } from './SyncBadge';

interface AuditLogViewProps {
  lang: Language;
  users: UserDoc[];
  students: StudentDoc[];
  payments: PaymentDoc[];
  charges: ChargeDoc[];
  showBackButton?: boolean;
  onBack?: () => void;
  onOpenStudent: (studentId: string) => void;
  onOpenReceipt: (payment: PaymentDoc) => void;
  visibilityClassName?: string;
}

function formatAuditTimestamp(ts: unknown, lang: Language): string {
  if (!ts) return '—';
  let date: Date | null = null;
  if (ts instanceof Date) date = ts;
  else if (typeof ts === 'object') {
    const obj = ts as { toDate?: () => Date; seconds?: number };
    if (typeof obj.toDate === 'function') date = obj.toDate();
    else if (typeof obj.seconds === 'number') date = new Date(obj.seconds * 1000);
  }
  if (!date || Number.isNaN(date.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-IN' : 'en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

export const AuditLogView: React.FC<AuditLogViewProps> = ({
  lang,
  users,
  students,
  payments,
  charges,
  showBackButton = false,
  onBack,
  onOpenStudent,
  onOpenReceipt,
  visibilityClassName = '',
}) => {
  const t = translations[lang];

  const [logs, setLogs] = useState<AuditLogDoc[]>([]);
  const [cursorDoc, setCursorDoc] = useState<QueryDocumentSnapshot | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');

  const [entityFilter, setEntityFilter] = useState('all');
  const [actionFilter, setActionFilter] = useState('all');
  const [userFilter, setUserFilter] = useState('all');
  const [search, setSearch] = useState('');

  const loadInitial = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchAuditLogsPage({ limitCount: 100 });
      setLogs(res.items);
      setCursorDoc(res.lastDoc);
      setHasMore(res.hasMore);
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadInitial();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLoadMore = async () => {
    if (!cursorDoc || loadingMore) return;
    setLoadingMore(true);
    setError('');
    try {
      const res = await fetchAuditLogsPage({ limitCount: 100, cursorDoc });
      setLogs((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        const merged = [...prev];
        for (const item of res.items) {
          if (!seen.has(item.id)) merged.push(item);
        }
        return merged;
      });
      setCursorDoc(res.lastDoc);
      setHasMore(res.hasMore);
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
    } finally {
      setLoadingMore(false);
    }
  };

  const userNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of users) {
      map.set(u.id, u.name || u.email || u.id);
    }
    return map;
  }, [users]);

  const studentSet = useMemo(() => new Set(students.map((s) => s.id)), [students]);
  const paymentById = useMemo(() => new Map(payments.map((p) => [p.id, p])), [payments]);
  const chargeById = useMemo(() => new Map(charges.map((c) => [c.id, c])), [charges]);

  const entityOptions = useMemo(() => {
    return Array.from(new Set(logs.map((l) => l.entity).filter(Boolean))).sort();
  }, [logs]);

  const actionOptions = useMemo(() => {
    return Array.from(new Set(logs.map((l) => l.action).filter(Boolean))).sort();
  }, [logs]);

  const userOptions = useMemo(() => {
    const ids = Array.from(new Set(logs.map((l) => l.by).filter(Boolean)));
    return ids
      .map((id) => ({ id, name: userNameById.get(id) || id }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [logs, userNameById]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((log) => {
      if (entityFilter !== 'all' && log.entity !== entityFilter) return false;
      if (actionFilter !== 'all' && log.action !== actionFilter) return false;
      if (userFilter !== 'all' && log.by !== userFilter) return false;
      if (q) {
        const actorName = (userNameById.get(log.by) || log.by).toLowerCase();
        const matches =
          log.summary.toLowerCase().includes(q) ||
          log.entityId.toLowerCase().includes(q) ||
          log.entity.toLowerCase().includes(q) ||
          actorName.includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [logs, entityFilter, actionFilter, userFilter, search, userNameById]);

  const resolveRowTarget = (log: AuditLogDoc): (() => void) | null => {
    if (log.entity === 'student' && studentSet.has(log.entityId)) {
      return () => onOpenStudent(log.entityId);
    }
    if (log.entity === 'payment') {
      const p = paymentById.get(log.entityId);
      if (p) return () => onOpenReceipt(p);
    }
    if (log.entity === 'charge' || log.entity === 'discount') {
      const ch = chargeById.get(log.entityId);
      if (ch && studentSet.has(ch.studentId)) {
        return () => onOpenStudent(ch.studentId);
      }
    }
    return null;
  };

  return (
    <div className={`space-y-4 ${visibilityClassName}`}>
      {showBackButton && onBack && (
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[48px] md:min-h-[38px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[16px] md:text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t.backButton}</span>
        </button>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-4 md:p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[18px] md:text-lg font-bold text-slate-900">{t.auditLogTitle}</h2>
            <p className="mt-1 text-[15px] md:text-sm text-slate-500">{t.auditLogDesc}</p>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadInitial()}
            aria-label="Refresh audit log"
            className="inline-flex h-12 w-12 md:h-10 md:w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Client filters */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-[14px] md:text-xs font-semibold text-slate-600">
              {t.auditFilterEntity}
            </label>
            <select
              value={entityFilter}
              onChange={(e) => setEntityFilter(e.target.value)}
              className="h-[52px] md:h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-[16px] md:text-sm text-slate-800 outline-none focus:border-[#00C896]"
            >
              <option value="all">{t.auditAllEntities}</option>
              {entityOptions.map((ent) => (
                <option key={ent} value={ent}>
                  {ent}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[14px] md:text-xs font-semibold text-slate-600">
              {t.auditFilterAction}
            </label>
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="h-[52px] md:h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-[16px] md:text-sm text-slate-800 outline-none focus:border-[#00C896]"
            >
              <option value="all">{t.auditAllActions}</option>
              {actionOptions.map((act) => (
                <option key={act} value={act}>
                  {act}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[14px] md:text-xs font-semibold text-slate-600">
              {t.auditFilterUser}
            </label>
            <select
              value={userFilter}
              onChange={(e) => setUserFilter(e.target.value)}
              className="h-[52px] md:h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-[16px] md:text-sm text-slate-800 outline-none focus:border-[#00C896]"
            >
              <option value="all">{t.auditAllUsers}</option>
              {userOptions.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[14px] md:text-xs font-semibold text-slate-600">
              {t.searchLabel}
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.auditSearchPlaceholder}
                className="h-[52px] md:h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-[16px] md:text-sm text-slate-800 outline-none focus:border-[#00C896]"
              />
            </div>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[15px] md:text-sm text-red-700">
            {error}
          </div>
        )}

        {loading && logs.length === 0 ? (
          <div className="mt-6 space-y-2">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-slate-200 py-10 text-center text-[15px] md:text-sm text-slate-500">
            {t.auditNoLogsFound}
          </div>
        ) : (
          <>
            {/* Mobile card list */}
            <div className="mt-4 space-y-2.5 md:hidden">
              {filteredLogs.map((log) => {
                const openTarget = resolveRowTarget(log);
                const actorName = userNameById.get(log.by) || log.by || '—';
                const Tag = openTarget ? 'button' : 'div';
                return (
                  <Tag
                    key={log.id}
                    type={openTarget ? 'button' : undefined}
                    onClick={openTarget || undefined}
                    className={`w-full rounded-xl border border-slate-200 bg-white p-4 text-left ${
                      openTarget ? 'hover:bg-slate-50 active:bg-slate-100' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[14px] font-semibold text-slate-800">
                          {log.action}
                        </span>
                        <span className="text-[14px] font-medium text-slate-600">
                          {log.entity}
                        </span>
                        <SyncBadge hasPendingWrites={log.hasPendingWrites} lang={lang} />
                      </div>
                      {openTarget && <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />}
                    </div>
                    <p className="mt-2 text-[16px] font-medium text-slate-900 break-words">
                      {log.summary}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[14px] text-slate-500">
                      <span>{actorName}</span>
                      <span>
                        {log.hasPendingWrites
                          ? t.auditPendingSyncLabel
                          : formatAuditTimestamp(log.at, lang)}
                      </span>
                    </div>
                  </Tag>
                );
              })}
            </div>

            {/* Desktop table */}
            <div className="mt-4 hidden overflow-x-auto md:block">
              <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th className="py-2.5 pr-3">{t.dateColumn}</th>
                    <th className="py-2.5 px-3">{t.auditFilterUser}</th>
                    <th className="py-2.5 px-3">{t.auditFilterAction}</th>
                    <th className="py-2.5 px-3">{t.auditFilterEntity}</th>
                    <th className="py-2.5 px-3">Summary</th>
                    <th className="py-2.5 pl-3 text-right">Sync</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLogs.map((log) => {
                    const openTarget = resolveRowTarget(log);
                    const actorName = userNameById.get(log.by) || log.by || '—';
                    return (
                      <tr
                        key={log.id}
                        onClick={openTarget || undefined}
                        title={openTarget ? t.auditTapToOpenHint : undefined}
                        className={openTarget ? 'cursor-pointer hover:bg-slate-50' : ''}
                      >
                        <td className="whitespace-nowrap py-2.5 pr-3 text-xs text-slate-600">
                          {log.hasPendingWrites
                            ? t.auditPendingSyncLabel
                            : formatAuditTimestamp(log.at, lang)}
                        </td>
                        <td className="py-2.5 px-3 text-xs font-medium text-slate-800">
                          {actorName}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                            {log.action}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-xs text-slate-600">{log.entity}</td>
                        <td className="py-2.5 px-3 text-xs text-slate-900">
                          <div className="flex items-center gap-1.5">
                            <span>{log.summary}</span>
                            {openTarget && (
                              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 pl-3 text-right">
                          <SyncBadge hasPendingWrites={log.hasPendingWrites} lang={lang} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {hasMore && (
              <div className="mt-4 flex justify-center">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() => void handleLoadMore()}
                  className="w-full md:w-auto min-h-[52px] md:min-h-[40px] rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-[16px] md:text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  {loadingMore ? t.savingButton : t.auditLoadMoreBtn}
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
};
