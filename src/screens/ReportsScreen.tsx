import React, { useState } from 'react';
import { CalendarPlus, ChevronRight, FileSpreadsheet, FileText } from 'lucide-react';
import { DemandBillsView } from '../components/reports/DemandBillsView';
import { GenerateMonthlyFeesView } from '../components/reports/GenerateMonthlyFeesView';
import { StatementReportView } from '../components/reports/StatementReportView';
import { CustomWhatsAppSharePayload } from '../components/WhatsAppShareModal';
import { ListSkeleton } from '../components/Skeletons';
import { translations } from '../i18n/translations';
import {
  AppConfigDoc,
  ChargeDoc,
  ClassDoc,
  Language,
  PaymentDoc,
  StudentDoc,
  UserRole,
} from '../types';

type ReportsSubView = 'menu' | 'generate' | 'demand_bills' | 'statements';

interface ReportsScreenProps {
  lang: Language;
  role: UserRole;
  uid: string;
  classes: ClassDoc[];
  students: StudentDoc[];
  charges: ChargeDoc[];
  payments: PaymentDoc[];
  appConfig: AppConfigDoc | null;
  loading?: boolean;
  onShareWhatsApp: (payload: CustomWhatsAppSharePayload) => void;
}

export const ReportsScreen: React.FC<ReportsScreenProps> = ({
  lang,
  role,
  uid,
  classes,
  students,
  charges,
  payments,
  appConfig,
  loading = false,
  onShareWhatsApp,
}) => {
  const t = translations[lang];
  const isAdmin = role === 'admin';

  const [subView, setSubView] = useState<ReportsSubView>('menu');
  const [demandBillsInitialMonth, setDemandBillsInitialMonth] = useState<string | undefined>(
    undefined
  );

  if (loading) {
    return <ListSkeleton />;
  }

  if (subView === 'generate' && isAdmin) {
    return (
      <GenerateMonthlyFeesView
        lang={lang}
        role={role}
        uid={uid}
        classes={classes}
        appConfig={appConfig}
        onBack={() => setSubView('menu')}
        onOpenDemandBills={(month) => {
          setDemandBillsInitialMonth(month);
          setSubView('demand_bills');
        }}
      />
    );
  }

  if (subView === 'demand_bills') {
    return (
      <DemandBillsView
        lang={lang}
        initialMonth={demandBillsInitialMonth}
        classes={classes}
        students={students}
        charges={charges}
        payments={payments}
        appConfig={appConfig}
        onBack={() => setSubView('menu')}
        onShareWhatsApp={onShareWhatsApp}
      />
    );
  }

  if (subView === 'statements') {
    return (
      <StatementReportView
        lang={lang}
        classes={classes}
        students={students}
        charges={charges}
        payments={payments}
        appConfig={appConfig}
        onBack={() => setSubView('menu')}
        onShareWhatsApp={onShareWhatsApp}
      />
    );
  }

  const cards = [
    ...(isAdmin
      ? [
          {
            key: 'generate' as const,
            title: t.reportsGenerateFeesTitle,
            desc: t.reportsGenerateFeesDesc,
            Icon: CalendarPlus,
            onClick: () => setSubView('generate'),
          },
        ]
      : []),
    {
      key: 'demand_bills' as const,
      title: t.reportsDemandBillsTitle,
      desc: t.reportsDemandBillsDesc,
      Icon: FileSpreadsheet,
      onClick: () => {
        setDemandBillsInitialMonth(undefined);
        setSubView('demand_bills');
      },
    },
    {
      key: 'statements' as const,
      title: t.reportsStatementsTitle,
      desc: t.reportsStatementsDesc,
      Icon: FileText,
      onClick: () => setSubView('statements'),
    },
  ];

  return (
    <div className="space-y-4 pb-6">
      <h2 className="text-[22px] md:text-xl font-bold text-slate-900">{t.reportsTitle}</h2>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 lg:gap-4">
        {cards.map((card) => {
          const Icon = card.Icon;
          return (
            <button
              key={card.key}
              type="button"
              onClick={card.onClick}
              className="flex w-full min-h-[96px] items-center justify-between gap-4 rounded-2xl border border-slate-100 bg-white p-4 md:p-5 text-left shadow-sm transition hover:border-emerald-200 hover:bg-emerald-50/30 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C896]"
            >
              <div className="flex min-w-0 items-start gap-3.5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#00A87E]">
                  <Icon className="h-6 w-6" />
                </div>
                <div className="min-w-0">
                  <p className="text-[18px] md:text-lg font-bold text-slate-900">{card.title}</p>
                  <p className="mt-1 text-[15px] md:text-sm leading-relaxed text-slate-600">
                    {card.desc}
                  </p>
                </div>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />
            </button>
          );
        })}
      </div>
    </div>
  );
};
