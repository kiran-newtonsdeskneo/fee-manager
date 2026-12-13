import React, { useEffect, useState } from 'react';
import {
  ChevronRight,
  DatabaseBackup,
  FileSpreadsheet,
  History,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { BackupDataView } from './BackupDataView';
import { ExportDataView } from './ExportDataView';
import { ImportHistoryView } from './ImportHistoryView';
import { ImportStudentsView } from './ImportStudentsView';
import { RestoreDataView } from './RestoreDataView';
import { getCreatedAtMillis } from '../../data/ops';
import { translations } from '../../i18n/translations';
import {
  AppConfigDoc,
  ChargeDoc,
  ClassDoc,
  ClassLogDoc,
  Language,
  PaymentDoc,
  StudentDoc,
  TeacherDoc,
  UserRole,
} from '../../types';

export type DataToolsSubView = 'menu' | 'import' | 'history' | 'export' | 'backup' | 'restore';

interface DataToolsSectionProps {
  lang: Language;
  role: UserRole;
  uid: string;
  appConfig: AppConfigDoc | null;
  classes: ClassDoc[];
  students: StudentDoc[];
  charges: ChargeDoc[];
  payments: PaymentDoc[];
  teachers: TeacherDoc[];
  classLogs: ClassLogDoc[];
  initialSubView?: DataToolsSubView;
  onSubViewChanged?: () => void;
  visibilityClassName?: string;
}

export const DataToolsSection: React.FC<DataToolsSectionProps> = ({
  lang,
  role,
  uid,
  appConfig,
  classes,
  students,
  charges,
  payments,
  teachers,
  classLogs,
  initialSubView,
  onSubViewChanged,
  visibilityClassName = '',
}) => {
  const t = translations[lang];
  const [subView, setSubView] = useState<DataToolsSubView>(initialSubView ?? 'menu');

  useEffect(() => {
    if (initialSubView && initialSubView !== 'menu') {
      setSubView(initialSubView);
      onSubViewChanged?.();
    }
  }, [initialSubView, onSubViewChanged]);

  if (role !== 'admin') return null;

  const lastBackupMs = appConfig?.lastBackupAt ? getCreatedAtMillis(appConfig.lastBackupAt, 0) : 0;
  const formattedLastBackup = lastBackupMs
    ? new Date(lastBackupMs).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-IN')
    : t.neverBackedUpLabel;

  const cards: Array<{
    id: DataToolsSubView;
    title: string;
    desc: string;
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'import',
      title: t.dataToolImportTitle,
      desc: t.dataToolImportDesc,
      Icon: Upload,
    },
    {
      id: 'export',
      title: t.dataToolExportTitle,
      desc: t.dataToolExportDesc,
      Icon: FileSpreadsheet,
    },
    {
      id: 'backup',
      title: t.dataToolBackupTitle,
      desc: t.dataToolBackupDesc,
      Icon: DatabaseBackup,
    },
    {
      id: 'restore',
      title: t.dataToolRestoreTitle,
      desc: t.dataToolRestoreDesc,
      Icon: RotateCcw,
    },
  ];

  return (
    <div className={visibilityClassName}>
      {subView === 'import' && (
        <ImportStudentsView
          lang={lang}
          role={role}
          uid={uid}
          appConfig={appConfig}
          onBack={() => setSubView('menu')}
          onOpenHistory={() => setSubView('history')}
        />
      )}

      {subView === 'history' && (
        <ImportHistoryView
          lang={lang}
          role={role}
          uid={uid}
          classes={classes}
          onBack={() => setSubView('menu')}
        />
      )}

      {subView === 'export' && (
        <ExportDataView
          lang={lang}
          role={role}
          classes={classes}
          students={students}
          charges={charges}
          payments={payments}
          teachers={teachers}
          classLogs={classLogs}
          onBack={() => setSubView('menu')}
        />
      )}

      {subView === 'backup' && (
        <BackupDataView
          lang={lang}
          role={role}
          uid={uid}
          appConfig={appConfig}
          onBack={() => setSubView('menu')}
        />
      )}

      {subView === 'restore' && (
        <RestoreDataView
          lang={lang}
          role={role}
          uid={uid}
          appConfig={appConfig}
          onBack={() => setSubView('menu')}
        />
      )}

      {subView === 'menu' && (
        <section className="rounded-2xl bg-white p-4 md:p-5 shadow-sm border border-slate-100 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-[18px] md:text-lg font-bold text-slate-900">
                {t.dataToolsTitle}
              </h2>
              <p className="mt-0.5 text-[15px] md:text-sm text-slate-600">{t.dataToolsSubtitle}</p>
            </div>
            <p className="text-[15px] md:text-sm text-slate-600 tabular-nums">
              <span className="font-semibold">{t.lastBackupLabel}:</span> {formattedLastBackup}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {cards.map((card) => {
              const CardIcon = card.Icon;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => setSubView(card.id)}
                  className="flex w-full min-h-[72px] items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-emerald-300 hover:bg-emerald-50/20 active:scale-[0.99] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#00A87E]">
                      <CardIcon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[17px] md:text-base font-bold text-slate-900">
                        {card.title}
                      </p>
                      <p className="mt-0.5 text-[15px] md:text-sm text-slate-600">{card.desc}</p>
                    </div>
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />
                </button>
              );
            })}
          </div>

          <div className="border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => setSubView('history')}
              className="inline-flex w-full sm:w-auto min-h-[52px] md:min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-[17px] md:text-base font-semibold text-slate-700 hover:bg-slate-50"
            >
              <History className="h-5 w-5" />
              <span>{t.dataToolImportHistoryTitle}</span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
};
