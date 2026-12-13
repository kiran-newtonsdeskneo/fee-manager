import React, { useEffect, useState } from 'react';
import {
  Banknote,
  BookOpen,
  CalendarPlus,
  ChevronRight,
  ClipboardList,
  FileSpreadsheet,
  FileText,
  PieChart,
  Users,
} from 'lucide-react';
import { ClassLogEntryView } from '../components/reports/ClassLogEntryView';
import { ClassShareReportView } from '../components/reports/ClassShareReportView';
import { DemandBillsView } from '../components/reports/DemandBillsView';
import { GenerateMonthlyFeesView } from '../components/reports/GenerateMonthlyFeesView';
import { GenerateTeacherSalaryView } from '../components/reports/GenerateTeacherSalaryView';
import { StatementReportView } from '../components/reports/StatementReportView';
import { TeacherLogsView } from '../components/reports/TeacherLogsView';
import { TeacherSummaryReportView } from '../components/reports/TeacherSummaryReportView';
import { CustomWhatsAppSharePayload } from '../components/WhatsAppShareModal';
import { ListSkeleton } from '../components/Skeletons';
import { translations } from '../i18n/translations';
import {
  AppConfigDoc,
  ChargeDoc,
  ClassDoc,
  ClassLogDoc,
  Language,
  MonthSkipDoc,
  PaymentDoc,
  StudentDoc,
  TeacherDoc,
  TeacherPayrollDoc,
  UserRole,
} from '../types';

export type ReportsSubView =
  | 'menu'
  | 'generate'
  | 'demand_bills'
  | 'statements'
  | 'class_log'
  | 'my_logs'
  | 'class_logs'
  | 'teacher_summary'
  | 'class_share'
  | 'teacher_salary';

interface ReportsScreenProps {
  lang: Language;
  role: UserRole;
  uid: string;
  userName: string;
  userClassIds: string[];
  classes: ClassDoc[];
  students: StudentDoc[];
  charges: ChargeDoc[];
  payments: PaymentDoc[];
  teachers: TeacherDoc[];
  classLogs: ClassLogDoc[];
  monthSkips: MonthSkipDoc[];
  teacherPayrolls: TeacherPayrollDoc[];
  appConfig: AppConfigDoc | null;
  loading?: boolean;
  requestedSubView?: ReportsSubView | null;
  onClearRequestedSubView?: () => void;
  onShareWhatsApp: (payload: CustomWhatsAppSharePayload) => void;
}

export const ReportsScreen: React.FC<ReportsScreenProps> = ({
  lang,
  role,
  uid,
  userName,
  userClassIds,
  classes,
  students,
  charges,
  payments,
  teachers,
  classLogs,
  monthSkips,
  teacherPayrolls,
  appConfig,
  loading = false,
  requestedSubView,
  onClearRequestedSubView,
  onShareWhatsApp,
}) => {
  const t = translations[lang];
  const isAdmin = role === 'admin';

  const [subView, setSubView] = useState<ReportsSubView>(requestedSubView ?? 'menu');
  const [demandBillsInitialMonth, setDemandBillsInitialMonth] = useState<string | undefined>(
    undefined
  );
  const [logsInitialFilter, setLogsInitialFilter] = useState<{
    month?: string;
    teacherId?: string;
  }>({});

  useEffect(() => {
    if (requestedSubView) {
      setSubView(requestedSubView);
      onClearRequestedSubView?.();
    }
  }, [requestedSubView, onClearRequestedSubView]);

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

  if (subView === 'class_log') {
    return (
      <ClassLogEntryView
        lang={lang}
        role={role}
        uid={uid}
        userName={userName}
        userClassIds={userClassIds}
        classes={classes}
        teachers={teachers}
        classLogs={classLogs}
        monthSkips={monthSkips}
        appConfig={appConfig}
        onBack={() => setSubView('menu')}
        onOpenMyLogs={() => {
          setLogsInitialFilter({});
          setSubView(isAdmin ? 'class_logs' : 'my_logs');
        }}
      />
    );
  }

  if (subView === 'my_logs' && !isAdmin) {
    return (
      <TeacherLogsView
        lang={lang}
        role={role}
        uid={uid}
        userName={userName}
        classes={classes}
        teachers={teachers}
        classLogs={classLogs}
        monthSkips={monthSkips}
        appConfig={appConfig}
        onBack={() => setSubView('menu')}
      />
    );
  }

  if (subView === 'class_logs' && isAdmin) {
    return (
      <TeacherLogsView
        lang={lang}
        role={role}
        uid={uid}
        userName={userName}
        classes={classes}
        teachers={teachers}
        classLogs={classLogs}
        monthSkips={monthSkips}
        appConfig={appConfig}
        initialMonth={logsInitialFilter.month}
        initialTeacherId={logsInitialFilter.teacherId}
        onBack={() => {
          setLogsInitialFilter({});
          setSubView('menu');
        }}
      />
    );
  }

  if (subView === 'teacher_summary' && isAdmin) {
    return (
      <TeacherSummaryReportView
        lang={lang}
        role={role}
        classes={classes}
        teachers={teachers}
        classLogs={classLogs}
        monthSkips={monthSkips}
        appConfig={appConfig}
        onBack={() => setSubView('menu')}
      />
    );
  }

  if (subView === 'class_share' && isAdmin) {
    return (
      <ClassShareReportView
        lang={lang}
        role={role}
        classes={classes}
        teachers={teachers}
        classLogs={classLogs}
        onBack={() => setSubView('menu')}
      />
    );
  }

  if (subView === 'teacher_salary' && isAdmin) {
    return (
      <GenerateTeacherSalaryView
        lang={lang}
        role={role}
        uid={uid}
        classes={classes}
        teachers={teachers}
        classLogs={classLogs}
        monthSkips={monthSkips}
        teacherPayrolls={teacherPayrolls}
        onBack={() => setSubView('menu')}
        onOpenTeacherLogs={(month, teacherId) => {
          setLogsInitialFilter({ month, teacherId });
          setSubView('class_logs');
        }}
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
    {
      key: 'class_log' as const,
      title: t.reportsClassLogTitle,
      desc: t.reportsClassLogDesc,
      Icon: BookOpen,
      onClick: () => setSubView('class_log'),
    },
    ...(!isAdmin
      ? [
          {
            key: 'my_logs' as const,
            title: t.reportsMyLogsTitle,
            desc: t.reportsMyLogsDesc,
            Icon: ClipboardList,
            onClick: () => {
              setLogsInitialFilter({});
              setSubView('my_logs');
            },
          },
        ]
      : [
          {
            key: 'class_logs' as const,
            title: t.reportsClassLogsAdminTitle,
            desc: t.reportsClassLogsAdminDesc,
            Icon: ClipboardList,
            onClick: () => {
              setLogsInitialFilter({});
              setSubView('class_logs');
            },
          },
          {
            key: 'teacher_summary' as const,
            title: t.reportsTeacherSummaryTitle,
            desc: t.reportsTeacherSummaryDesc,
            Icon: Users,
            onClick: () => setSubView('teacher_summary'),
          },
          {
            key: 'class_share' as const,
            title: t.reportsClassShareTitle,
            desc: t.reportsClassShareDesc,
            Icon: PieChart,
            onClick: () => setSubView('class_share'),
          },
          {
            key: 'teacher_salary' as const,
            title: t.reportsGenerateSalaryTitle,
            desc: t.reportsGenerateSalaryDesc,
            Icon: Banknote,
            onClick: () => setSubView('teacher_salary'),
          },
        ]),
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
