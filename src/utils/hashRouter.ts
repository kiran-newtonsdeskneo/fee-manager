import { TabKey } from '../types';

export type StudentSubView =
  | { mode: 'list' }
  | { mode: 'detail'; studentId: string }
  | { mode: 'add' }
  | { mode: 'edit'; studentId: string; fromDetail?: boolean };

export interface HashRouteState {
  activeTab: TabKey;
  selectedClassId: string;
  studentView: StudentSubView;
}

const VALID_TABS: readonly TabKey[] = [
  'home',
  'students',
  'collect',
  'reports',
  'settings',
];

export function parseHashRoute(rawHash: string): HashRouteState {
  const cleaned = rawHash.replace(/^#/, '');
  if (!cleaned || cleaned === '/') {
    return {
      activeTab: 'home',
      selectedClassId: 'all',
      studentView: { mode: 'list' },
    };
  }

  const [rawPath, rawQuery = ''] = cleaned.split('?');
  const segments = rawPath
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);

  const params = new URLSearchParams(rawQuery);
  const classParam = params.get('class');
  const selectedClassId = classParam && classParam.trim() ? classParam.trim() : 'all';

  const first = segments[0] as TabKey | undefined;
  const activeTab: TabKey =
    first && VALID_TABS.includes(first) ? first : 'home';

  if (activeTab !== 'students') {
    return {
      activeTab,
      selectedClassId: 'all',
      studentView: { mode: 'list' },
    };
  }

  if (segments.length === 1) {
    return {
      activeTab: 'students',
      selectedClassId,
      studentView: { mode: 'list' },
    };
  }

  const second = decodeURIComponent(segments[1]);
  if (second === 'new') {
    return {
      activeTab: 'students',
      selectedClassId,
      studentView: { mode: 'add' },
    };
  }

  if (segments[2] === 'edit') {
    return {
      activeTab: 'students',
      selectedClassId,
      studentView: { mode: 'edit', studentId: second, fromDetail: true },
    };
  }

  return {
    activeTab: 'students',
    selectedClassId,
    studentView: { mode: 'detail', studentId: second },
  };
}

export function formatHashRoute(route: HashRouteState): string {
  if (route.activeTab !== 'students') {
    return `#/${route.activeTab}`;
  }

  let path = '#/students';
  if (route.studentView.mode === 'add') {
    path = '#/students/new';
  } else if (route.studentView.mode === 'detail') {
    path = `#/students/${encodeURIComponent(route.studentView.studentId)}`;
  } else if (route.studentView.mode === 'edit') {
    path = `#/students/${encodeURIComponent(route.studentView.studentId)}/edit`;
  }

  if (route.selectedClassId && route.selectedClassId !== 'all') {
    path += `?class=${encodeURIComponent(route.selectedClassId)}`;
  }

  return path;
}
