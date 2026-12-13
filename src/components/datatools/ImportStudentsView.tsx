import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  History,
  Upload,
  WifiOff,
} from 'lucide-react';
import { ConfirmDialog } from '../ConfirmDialog';
import {
  StudentCsvImportResult,
  executeStudentsCsvImport,
  refreshServerStudentsAndClassesForImport,
} from '../../data/ops';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { formatRupees, getFriendlyErrorMessage, translations } from '../../i18n/translations';
import {
  APP_VERSION,
  AppConfigDoc,
  ClassDoc,
  Language,
  StudentDoc,
  UserRole,
  ValidatedImportStudentRow,
} from '../../types';
import {
  buildCsvContentWithBom,
  buildStudentsTemplateCsv,
  parseCsvRecords,
  validateStudentImportRows,
} from '../../utils/csvAndExcel';
import { downloadOrShareBlob } from '../../utils/fileDownload';

interface ImportStudentsViewProps {
  lang: Language;
  role: UserRole;
  uid: string;
  appConfig: AppConfigDoc | null;
  onBack: () => void;
  onOpenHistory: () => void;
}

export const ImportStudentsView: React.FC<ImportStudentsViewProps> = ({
  lang,
  role,
  uid,
  appConfig,
  onBack,
  onOpenHistory,
}) => {
  const t = translations[lang];
  const isOnline = useOnlineStatus();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [autoCreateClasses, setAutoCreateClasses] = useState(false);
  const [importDuplicatesAnyway, setImportDuplicatesAnyway] = useState(false);

  const [fileName, setFileName] = useState('');
  const [rawRows, setRawRows] = useState<Array<Record<string, string>> | null>(null);
  const [serverSnapshot, setServerSnapshot] = useState<{
    classes: ClassDoc[];
    students: StudentDoc[];
  } | null>(null);

  const [loadingPreview, setLoadingPreview] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const [result, setResult] = useState<StudentCsvImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (role !== 'admin') return null;

  const versionBlocked = Boolean(appConfig && APP_VERSION < appConfig.minVersion);

  const reasonLabel = (code?: ValidatedImportStudentRow['reasonCode']): string => {
    switch (code) {
      case 'missing_name':
        return t.importReasonMissingName;
      case 'name_too_long':
        return t.importReasonNameTooLong;
      case 'missing_class':
        return t.importReasonMissingClass;
      case 'class_not_found':
        return t.importReasonClassNotFound;
      case 'missing_roll':
        return t.importReasonMissingRoll;
      case 'duplicate_roll_in_file':
        return t.importReasonDuplicateRollFile;
      case 'duplicate_roll_in_class':
        return t.importReasonDuplicateRollClass;
      case 'invalid_phone':
        return t.importReasonInvalidPhone;
      case 'invalid_monthly_fee':
        return t.importReasonInvalidFee;
      case 'invalid_join_date':
        return t.importReasonInvalidDate;
      case 'invalid_opening_dues':
        return t.importReasonInvalidOpeningDues;
      case 'duplicate_student':
        return t.importReasonDuplicateStudent;
      default:
        return '';
    }
  };

  const validation = useMemo(() => {
    if (!rawRows || !serverSnapshot) return null;
    return validateStudentImportRows({
      rawRows,
      activeClasses: serverSnapshot.classes.filter((c) => c.active),
      activeStudents: serverSnapshot.students.filter((s) => s.active),
      autoCreateMissingClasses: autoCreateClasses,
    });
  }, [rawRows, serverSnapshot, autoCreateClasses]);

  const rowsToImport = useMemo(() => {
    if (!validation) return [];
    return validation.rows.filter(
      (r) => r.status === 'ok' || (importDuplicatesAnyway && r.status === 'warning')
    );
  }, [validation, importDuplicatesAnyway]);

  const missingClassesUsed = useMemo(() => {
    if (!validation || !autoCreateClasses) return [];
    const usedNames = new Set(
      rowsToImport.filter((r) => r.needsClassCreation).map((r) => r.className.trim().toLowerCase())
    );
    return validation.missingClassesToCreate.filter((mc) =>
      usedNames.has(mc.name.trim().toLowerCase())
    );
  }, [validation, autoCreateClasses, rowsToImport]);

  const summary = useMemo(() => {
    if (!validation) return null;
    let validCount = 0;
    let errorCount = 0;
    let warningCount = 0;
    for (const r of validation.rows) {
      if (r.status === 'ok') validCount += 1;
      else if (r.status === 'warning') warningCount += 1;
      else errorCount += 1;
    }
    const totalOpeningDues = rowsToImport.reduce((sum, r) => sum + r.openingDues, 0);
    return {
      total: validation.rows.length,
      validCount,
      errorCount,
      warningCount,
      willImportCount: rowsToImport.length,
      totalOpeningDues,
    };
  }, [validation, rowsToImport]);

  const handleDownloadTemplate = async () => {
    const csv = buildStudentsTemplateCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    await downloadOrShareBlob({
      blob,
      filename: 'students-template.csv',
      mimeType: 'text/csv',
      shareTitle: 'students-template.csv',
    });
  };

  const handleDownloadErrorsCsv = async () => {
    if (!validation) return;
    const issueRows = validation.rows.filter((r) => r.status !== 'ok');
    if (issueRows.length === 0) return;

    const headers = [
      'rowNumber',
      'status',
      'reason',
      'name',
      'guardianName',
      'phone',
      'className',
      'roll',
      'monthlyFee',
      'joinDate',
      'openingDues',
    ];
    const rows = issueRows.map((r) => [
      r.rowNumber,
      r.status === 'error' ? 'Error' : 'Warning',
      reasonLabel(r.reasonCode),
      r.raw.name ?? r.name,
      r.raw.guardianName ?? r.guardianName,
      r.raw.phone ?? r.phone,
      r.raw.className ?? r.className,
      r.raw.roll ?? r.roll,
      r.raw.monthlyFee ?? '',
      r.raw.joinDate ?? '',
      r.raw.openingDues ?? '',
    ]);

    const csv = buildCsvContentWithBom(headers, rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    await downloadOrShareBlob({
      blob,
      filename: 'errors.csv',
      mimeType: 'text/csv',
      shareTitle: 'errors.csv',
    });
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setResult(null);

    if (!isOnline) {
      setError(t.errNeedsInternet);
      return;
    }
    if (versionBlocked) {
      setError(t.errUpdateRequired);
      return;
    }
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setError(t.importErrCsvOnly);
      return;
    }

    setLoadingPreview(true);
    try {
      const text = await file.text();
      const parsed = await parseCsvRecords(text);
      if (parsed.length === 0) {
        setError(t.importErrEmptyFile);
        setRawRows(null);
        return;
      }

      const fresh = await refreshServerStudentsAndClassesForImport(role);
      setFileName(file.name);
      setRawRows(parsed);
      setServerSnapshot(fresh);
      setImportDuplicatesAnyway(false);
    } catch (err) {
      setRawRows(null);
      setError(getFriendlyErrorMessage(err, lang));
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleConfirmImport = async () => {
    if (
      !validation ||
      rowsToImport.length === 0 ||
      importing ||
      !isOnline ||
      versionBlocked
    ) {
      return;
    }
    setConfirmOpen(false);
    setImporting(true);
    setError(null);
    setResult(null);
    setProgress({ current: 1, total: Math.ceil(rowsToImport.length / 100) });

    try {
      const res = await executeStudentsCsvImport({
        fileName,
        totalRowCount: validation.rows.length,
        rowsToImport,
        skippedCount: validation.rows.length - rowsToImport.length,
        missingClassesToCreate: missingClassesUsed,
        byUid: uid,
        role,
        onProgress: (current, total) => setProgress({ current, total }),
      });
      setResult(res);
      if (res.failedChunkIndex !== null && res.error) {
        setError(getFriendlyErrorMessage(res.error, lang));
      } else {
        setRawRows(null);
        setServerSnapshot(null);
      }
    } catch (err) {
      setError(getFriendlyErrorMessage(err, lang));
    } finally {
      setImporting(false);
      setProgress(null);
    }
  };

  const previewRows = validation ? validation.rows.slice(0, 50) : [];
  const hasIssueRows = Boolean(
    validation && validation.rows.some((r) => r.status === 'error' || r.status === 'warning')
  );

  return (
    <div className="space-y-5 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            disabled={importing}
            className="inline-flex min-h-[52px] md:min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[17px] md:text-base font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
          >
            <ArrowLeft className="h-5 w-5" />
            <span>{t.backButton}</span>
          </button>
          <h2 className="truncate text-[22px] md:text-xl font-bold text-slate-900">
            {t.dataToolImportTitle}
          </h2>
        </div>

        <button
          type="button"
          onClick={onOpenHistory}
          disabled={importing}
          className="inline-flex w-full sm:w-auto min-h-[52px] md:min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-[17px] md:text-base font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <History className="h-5 w-5" />
          <span>{t.openImportHistoryButton}</span>
        </button>
      </div>

      {!isOnline && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-[17px] md:text-base font-semibold text-amber-900"
        >
          <WifiOff className="h-5 w-5 shrink-0 text-amber-700" />
          <span>{t.needsInternetLabel}</span>
        </div>
      )}

      {versionBlocked && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5 text-[17px] md:text-base font-semibold text-red-700"
        >
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <span>{t.errUpdateRequired}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[17px] md:text-base font-medium text-red-700"
        >
          {error}
        </div>
      )}

      {/* Step 1: Template & Choose file */}
      <section className="rounded-2xl border border-slate-100 bg-white p-4 md:p-5 shadow-sm space-y-4">
        <h3 className="text-[18px] md:text-lg font-bold text-slate-900">{t.importStep1Title}</h3>

        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <button
            type="button"
            onClick={() => void handleDownloadTemplate()}
            className="inline-flex w-full sm:w-auto min-h-[52px] md:min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-[17px] md:text-base font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Download className="h-5 w-5 shrink-0" />
            <span>{t.downloadTemplateButton}</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => void handleFileSelected(e)}
            className="sr-only"
          />
          <button
            type="button"
            disabled={!isOnline || loadingPreview || importing || versionBlocked}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex w-full sm:w-auto min-h-[52px] md:min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#00C896] px-5 py-2.5 text-[17px] md:text-base font-bold text-white shadow-sm hover:bg-[#00b386] disabled:opacity-50"
          >
            <Upload className="h-5 w-5 shrink-0" />
            <span>
              {!isOnline
                ? t.needsInternetLabel
                : loadingPreview
                  ? t.loadingPreviewLabel
                  : t.chooseCsvFileLabel}
            </span>
          </button>
        </div>

        <label className="flex min-h-[48px] items-start gap-3 cursor-pointer rounded-xl border border-slate-200 p-3.5 hover:bg-slate-50">
          <input
            type="checkbox"
            checked={autoCreateClasses}
            disabled={importing}
            onChange={(e) => setAutoCreateClasses(e.target.checked)}
            className="mt-1 h-5 w-5 shrink-0 rounded border-slate-300 text-[#00C896] focus:ring-[#00C896]"
          />
          <div>
            <p className="text-[17px] md:text-base font-semibold text-slate-900">
              {t.autoCreateClassesLabel}
            </p>
            <p className="text-[15px] md:text-sm text-slate-600">{t.autoCreateClassesHint}</p>
          </div>
        </label>

        {fileName && validation && (
          <p className="text-[15px] md:text-sm font-medium text-slate-600">
            {t.importFileNameLabel}: <span className="font-bold text-slate-900">{fileName}</span>
          </p>
        )}
      </section>

      {/* Progress */}
      {importing && progress && (
        <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 md:p-5">
          <p className="text-[17px] md:text-base font-bold text-emerald-900 tabular-nums">
            {t.importProgressLabel
              .replace('{current}', String(progress.current))
              .replace('{total}', String(progress.total))}
          </p>
        </section>
      )}

      {/* Result Banner */}
      {result && result.failedChunkIndex !== null && (
        <section className="rounded-2xl border border-amber-300 bg-amber-50 p-4 md:p-5 space-y-2">
          <h3 className="text-[18px] md:text-lg font-bold text-amber-950">
            {t.importPartialTitle}
          </h3>
          <p className="text-[17px] md:text-base text-amber-900">
            {t.importPartialDesc
              .replace('{id}', result.importBatchId)
              .replace('{succeeded}', String(result.succeededChunks))
              .replace('{total}', String(result.totalChunks))
              .replace('{failed}', String(result.failedChunkIndex))}
          </p>
        </section>
      )}

      {result && result.failedChunkIndex === null && (
        <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 md:p-5 space-y-3">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700" />
            <div>
              <h3 className="text-[18px] md:text-lg font-bold text-emerald-950">
                {t.importSuccessTitle}
              </h3>
              <p className="mt-1 text-[17px] md:text-base text-emerald-900">
                {t.importSuccessDesc
                  .replace('{id}', result.importBatchId)
                  .replace('{count}', String(result.importedCount))}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={onOpenHistory}
              className="inline-flex w-full sm:w-auto min-h-[52px] md:min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#00C896] px-4 py-2.5 text-[17px] md:text-base font-bold text-white hover:bg-[#00b386]"
            >
              <History className="h-5 w-5" />
              <span>{t.openImportHistoryButton}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setResult(null);
                setFileName('');
                fileInputRef.current?.click();
              }}
              className="inline-flex w-full sm:w-auto min-h-[52px] md:min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-[17px] md:text-base font-semibold text-slate-800 hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-5 w-5" />
              <span>{t.chooseAnotherFileButton}</span>
            </button>
          </div>
        </section>
      )}

      {/* Step 2: Preview & Validation */}
      {validation && summary && (
        <section className="rounded-2xl border border-slate-100 bg-white p-4 md:p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-[18px] md:text-lg font-bold text-slate-900">
              {t.importStep2Title}
            </h3>
            {hasIssueRows && (
              <button
                type="button"
                onClick={() => void handleDownloadErrorsCsv()}
                className="inline-flex w-full sm:w-auto min-h-[52px] md:min-h-[44px] items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-[17px] md:text-base font-semibold text-red-700 hover:bg-red-100"
              >
                <Download className="h-5 w-5 shrink-0" />
                <span>{t.downloadErrorsCsvButton}</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[14px] text-slate-600">{t.importSummaryTotal}</p>
              <p className="text-[22px] font-bold text-slate-900 tabular-nums">{summary.total}</p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
              <p className="text-[14px] text-emerald-800">{t.importSummaryValid}</p>
              <p className="text-[22px] font-bold text-emerald-900 tabular-nums">
                {summary.validCount}
              </p>
            </div>
            <div className="rounded-xl border border-red-200 bg-red-50 p-3">
              <p className="text-[14px] text-red-800">{t.importSummaryErrors}</p>
              <p className="text-[22px] font-bold text-red-700 tabular-nums">
                {summary.errorCount}
              </p>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
              <p className="text-[14px] text-amber-800">{t.importSummaryWarnings}</p>
              <p className="text-[22px] font-bold text-amber-900 tabular-nums">
                {summary.warningCount}
              </p>
            </div>
            <div className="col-span-2 sm:col-span-1 rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[14px] text-slate-600">{t.importSummaryOpeningDues}</p>
              <p className="text-[22px] font-bold text-slate-900 tabular-nums">
                {formatRupees(summary.totalOpeningDues)}
              </p>
            </div>
          </div>

          {summary.warningCount > 0 && (
            <label className="flex min-h-[48px] items-center gap-3 cursor-pointer rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-[17px] md:text-base font-medium text-amber-950">
              <input
                type="checkbox"
                checked={importDuplicatesAnyway}
                disabled={importing}
                onChange={(e) => setImportDuplicatesAnyway(e.target.checked)}
                className="h-5 w-5 shrink-0 rounded border-amber-400 text-[#00C896] focus:ring-[#00C896]"
              />
              <span>{t.importDuplicatesAnywayLabel}</span>
            </label>
          )}

          {missingClassesUsed.length > 0 && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[15px] md:text-sm font-medium text-emerald-900">
              {t.importAutoCreateSummaryNote.replace(
                '{classes}',
                missingClassesUsed
                  .map((c) => `${c.name} (${formatRupees(c.defaultMonthlyFee)})`)
                  .join(', ')
              )}
            </div>
          )}

          {validation.rows.length > 50 && (
            <p className="text-[15px] md:text-sm text-slate-600">
              {t.importPreviewFirst50Note.replace('{total}', String(validation.rows.length))}
            </p>
          )}

          {/* Scrollable Preview Table (first 50 rows) */}
          <div className="max-h-[420px] overflow-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 font-semibold text-slate-700">
                <tr>
                  <th className="px-3 py-2.5">#</th>
                  <th className="px-3 py-2.5">{t.statusColumn}</th>
                  <th className="px-3 py-2.5">{t.studentColumn}</th>
                  <th className="px-3 py-2.5">{t.classLabel}</th>
                  <th className="px-3 py-2.5">{t.rollLabel}</th>
                  <th className="px-3 py-2.5">{t.phoneLabel}</th>
                  <th className="px-3 py-2.5 text-right">{t.monthlyFeeLabel}</th>
                  <th className="px-3 py-2.5 text-right">{t.duesLabel}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {previewRows.map((row) => (
                  <tr
                    key={row.rowNumber}
                    className={
                      row.status === 'error'
                        ? 'bg-red-50/60'
                        : row.status === 'warning'
                          ? 'bg-amber-50/60'
                          : 'bg-white'
                    }
                  >
                    <td className="px-3 py-2.5 tabular-nums text-slate-500">{row.rowNumber}</td>
                    <td className="px-3 py-2.5">
                      {row.status === 'ok' ? (
                        <span className="font-bold text-emerald-700">{t.importStatusOk}</span>
                      ) : row.status === 'warning' ? (
                        <div>
                          <p className="font-bold text-amber-800">{t.importStatusWarning}</p>
                          <p className="text-xs text-amber-800">{reasonLabel(row.reasonCode)}</p>
                        </div>
                      ) : (
                        <div>
                          <p className="font-bold text-red-700">{t.importStatusError}</p>
                          <p className="text-xs text-red-700">{reasonLabel(row.reasonCode)}</p>
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-slate-900">
                      {row.name || row.raw.name || '-'}
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">
                      {row.className || row.raw.className || '-'}
                    </td>
                    <td className="px-3 py-2.5 tabular-nums text-slate-700">
                      {row.roll || row.raw.roll || '-'}
                    </td>
                    <td className="px-3 py-2.5 tabular-nums text-slate-700">
                      {row.phone || row.raw.phone || '-'}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {formatRupees(row.monthlyFee)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {formatRupees(row.openingDues)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <button
            type="button"
            disabled={
              !isOnline || importing || versionBlocked || summary.willImportCount === 0
            }
            onClick={() => setConfirmOpen(true)}
            className="w-full min-h-[52px] md:min-h-[48px] rounded-xl bg-[#00C896] px-5 py-3 text-[17px] md:text-base font-bold text-white shadow-sm hover:bg-[#00b386] disabled:opacity-50"
          >
            {!isOnline
              ? t.needsInternetLabel
              : t.importStartButton.replace('{count}', String(summary.willImportCount))}
          </button>
        </section>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title={t.importConfirmTitle}
        description={
          summary
            ? t.importConfirmDesc
                .replace('{count}', String(summary.willImportCount))
                .replace('{amount}', formatRupees(summary.totalOpeningDues))
            : ''
        }
        confirmLabel={t.confirmButton}
        cancelLabel={t.cancelButton}
        loading={importing}
        onConfirm={() => void handleConfirmImport()}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
};
