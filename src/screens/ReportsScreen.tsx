import React, { useEffect, useState } from 'react';
import {
  Banknote,
  BarChart3,
  BookOpen,
  CalendarOff,
  CalendarPlus,
  ChevronRight,
  ClipboardList,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Lock,
  PieChart,
  Users,
} from 'lucide-react';
import { AuditLogView } from '../components/AuditLogView';
import { MonthLockCard } from '../components/MonthLockCard';
import { ClassLogEntryView } from '../components/reports/ClassLogEntryView';
import { ClassShareReportView } from '../components/reports/ClassShareReportView';
import { DashboardView } from '../components/reports/DashboardView';
import { DemandBillsView } from '../components/reports/DemandBillsView';
import { GenerateMonthlyFeesView } from '../components/reports/GenerateMonthlyFeesView';
import { GenerateTeacherSalaryView } from '../components/reports/GenerateTeacherSalaryView';
import { MonthSettingsView } from '../components/reports/MonthSettingsView';
import { StatementReportView } from '../components/reports/StatementReportView';
import { TeacherLogsView } from '../components/reports/TeacherLogsView';
import { TeacherSummaryReportView } from '../components/reports/TeacherSummaryReportView';
import { ListSkeleton } from '../components/Skeletons';
import { CustomWhatsAppSharePayload } from '../components/WhatsAppShareModal';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { todayISO, translations } from '../i18n/translations';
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
  UserDoc,
  UserRole,
} from '../types';

export type ReportsSubView =
  | 'menu'
  | 'dashboard'
  | 'generate'
  | 'month_settings'
  | 'demand_bills'
  | 'statements'
  | 'class_log'
  | 'my_logs'
  | 'class_logs'
  | 'teacher_summary'
  | 'class_share'
  | 'teacher_salary'
  | 'audit_log'
  | 'month_lock';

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
  users: UserDoc[];
  appConfig: AppConfigDoc | null;
  loading?: boolean;
  requestedSubView?: ReportsSubView | null;
  onClearRequestedSubView?: () => void;
  onShareWhatsApp: (payload: CustomWhatsAppSharePayload) => void;
  onOpenStudent: (studentId: string) => void;
  onOpenReceipt: (payment: PaymentDoc) => void;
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
  users,
  appConfig,
  loading = false,
  requestedSubView,
  onClearRequestedSubView,
  onShareWhatsApp,
  onOpenStudent,
  onOpenReceipt,
}) => {
  const t = translations[lang];
  const isAdmin = role === 'admin';
  const isOnline = useOnlineStatus();

  const [subView, setSubView] = useState<ReportsSubView>(requestedSubView ?? 'menu');
  const [demandBillsInitialMonth, setDemandBillsInitialMonth] = useState<string | undefined>(
    undefined
  );
  const [demandBillsInitialSelectedIds, setDemandBillsInitialSelectedIds] = useState<
    string[] | undefined
  >(undefined);
  const [logsInitialFilter, setLogsInitialFilter] = useState<{
    month?: string;
    teacherId?: string;
  }>({});
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    if (requestedSubView) {
      setSubView(requestedSubView);
      onClearRequestedSubView?.();
    }
  }, [requestedSubView, onClearRequestedSubView]);

  if (loading) {
    return <ListSkeleton />;
  }

  if (subView === 'dashboard' && isAdmin) {
    return (
      <DashboardView
        lang={lang}
        role={role}
        classes={classes}
        students={students}
        charges={charges}
        payments={payments}
        appConfig={appConfig}
        onBack={() => setSubView('menu')}
        onOpenStudent={onOpenStudent}
        onOpenDemandBills={(preselectedIds) => {
          setDemandBillsInitialMonth(todayISO().slice(0, 7));
          setDemandBillsInitialSelectedIds(preselectedIds);
          setSubView('demand_bills');
        }}
        onShareWhatsApp={onShareWhatsApp}
      />
    );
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
          setDemandBillsInitialSelectedIds(undefined);
          setSubView('demand_bills');
        }}
      />
    );
  }

  if (subView === 'month_settings' && isAdmin) {
    return (
      <MonthSettingsView
        lang={lang}
        role={role}
        byUid={uid}
        classes={classes}
        monthSkips={monthSkips}
        onBack={() => setSubView('menu')}
        onToast={(msg) => {
          setToastMsg(msg);
          window.setTimeout(() => setToastMsg(null), 3500);
        }}
      />
    );
  }

  if (subView === 'demand_bills') {
    return (
      <DemandBillsView
        lang={lang}
        initialMonth={demandBillsInitialMonth}
        initialSelectedIds={demandBillsInitialSelectedIds}
        onClearInitialSelection={() => setDemandBillsInitialSelectedIds(undefined)}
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
        appConfig={appConfig}
        onBack={() => setSubView('menu')}
        onOpenTeacherLogs={(month, teacherId) => {
          setLogsInitialFilter({ month, teacherId });
          setSubView('class_logs');
        }}
      />
    );
  }

  if (subView === 'audit_log' && isAdmin) {
    return (
      <AuditLogView
        lang={lang}
        users={users}
        students={students}
        payments={payments}
        charges={charges}
        showBackButton
        onBack={() => setSubView('menu')}
        onOpenStudent={onOpenStudent}
        onOpenReceipt={onOpenReceipt}
      />
    );
  }

  if (subView === 'month_lock' && isAdmin) {
    return (
      <div className="space-y-4 pb-6">
        {toastMsg && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[16px] md:text-sm font-semibold text-emerald-800">
            {toastMsg}
          </div>
        )}
        <MonthLockCard
          lang={lang}
          role={role}
          byUid={uid}
          isOnline={isOnline}
          appConfig={appConfig}
          showBackButton
          onBack={() => setSubView('menu')}
          onSavedToast={(msg) => {
            setToastMsg(msg);
            window.setTimeout(() => setToastMsg(null), 3500);
          }}
        />
      </div>
    );
  }

  type MenuCard = {
    key: ReportsSubView;
    title: string;
    desc: string;
    Icon: React.ComponentType<{ className?: string }>;
    onClick: () => void;
  };

  type MenuSection = {
    heading: string;
    cards: MenuCard[];
  };

  const sections: MenuSection[] = [
    {
      heading: t.reportsSectionCollection,
      cards: [
        ...(isAdmin
          ? [
              {
                key: 'dashboard' as const,
                title: t.reportsDashboardTitle,
                desc: t.reportsDashboardDesc,
                Icon: BarChart3,
                onClick: () => setSubView('dashboard'),
              },
            ]
          : []),
        {
          key: 'demand_bills',
          title: t.reportsDemandBillsTitle,
          desc: t.reportsDemandBillsDesc,
          Icon: FileSpreadsheet,
          onClick: () => {
            setDemandBillsInitialMonth(undefined);
            setDemandBillsInitialSelectedIds(undefined);
            setSubView('demand_bills');
          },
        },
        {
          key: 'statements',
          title: t.reportsStatementsTitle,
          desc: t.reportsStatementsDesc,
          Icon: FileText,
          onClick: () => setSubView('statements'),
        },
      ],
    },
    ...(isAdmin
      ? [
          {
            heading: t.reportsSectionFees,
            cards: [
              {
                key: 'generate' as const,
                title: t.reportsGenerateFeesTitle,
                desc: t.reportsGenerateFeesDesc,
                Icon: CalendarPlus,
                onClick: () => setSubView('generate'),
              },
              {
                key: 'month_settings' as const,
                title: t.reportsMonthSettingsTitle,
                desc: t.reportsMonthSettingsDesc,
                Icon: CalendarOff,
                onClick: () => setSubView('month_settings'),
              },
            ],
          },
        ]
      : []),
    {
      heading: t.reportsSectionTeachers,
      cards: [
        {
          key: 'class_log',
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
      ],
    },
    ...(isAdmin
      ? [
          {
            heading: t.reportsSectionAdmin,
            cards: [
              {
                key: 'audit_log' as const,
                title: t.reportsAuditLogTitle,
                desc: t.reportsAuditLogDesc,
                Icon: FileCheck2,
                onClick: () => setSubView('audit_log'),
              },
              {
                key: 'month_lock' as const,
                title: t.reportsMonthLockTitle,
                desc: t.reportsMonthLockDesc,
                Icon: Lock,
                onClick: () => setSubView('month_lock'),
              },
            ],
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6 pb-6">
      <h2 className="text-[22px] md:text-xl font-bold text-slate-900">{t.reportsTitle}</h2>

      {sections.map((section) => (
        <section key={section.heading} className="space-y-3">
          <h3 className="text-[18px] md:text-base font-bold text-slate-700">{section.heading}</h3>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 lg:gap-4">
            {section.cards.map((card) => {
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
        </section>
      ))}
    </div>
  );
};
