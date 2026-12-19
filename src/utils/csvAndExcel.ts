import { todayISO } from '../i18n/translations';
import { ClassDoc, StudentDoc, ValidatedImportStudentRow } from '../types';

export const MAX_CSV_IMPORT_ROWS = 2000;

export const STUDENT_TEMPLATE_HEADERS = [
  'name',
  'guardianName',
  'phone',
  'className',
  'roll',
  'monthlyFee',
  'joinDate',
  'openingDues',
] as const;

export function sanitizeCsvCell(value: string | number | boolean | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function buildCsvContentWithBom(
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
): string {
  const escapeCell = (raw: string | number | boolean | null | undefined): string => {
    const safe = sanitizeCsvCell(raw);
    if (/[",\r\n]/.test(safe)) {
      return `"${safe.replace(/"/g, '""')}"`;
    }
    return safe;
  };

  const lines: string[] = [];
  lines.push(headers.map((h) => escapeCell(h)).join(','));
  for (const row of rows) {
    lines.push(row.map((cell) => escapeCell(cell)).join(','));
  }
  return `\uFEFF${lines.join('\r\n')}`;
}

export function buildStudentsTemplateCsv(): string {
  return buildCsvContentWithBom(
    [...STUDENT_TEMPLATE_HEADERS],
    [
      ['অনিমেষ রায়', 'সুভাষ রায়', '01712345678', 'Class 10', '1', '1200', '2026-01-05', '0'],
      ['Riya Das', 'Suman Das', '9876543210', 'Class 10', '2', '', '15-02-2026', '500'],
    ]
  );
}

export interface ExcelColumnSpec {
  header: string;
  key: string;
  type?: 'text' | 'int' | 'signedInt';
  width?: number;
}

export interface ExcelSheetSpec {
  name: string;
  columns: ExcelColumnSpec[];
  rows: Array<Record<string, string | number>>;
}

export async function buildExcelWorkbookBlob(sheets: ExcelSheetSpec[]): Promise<Blob> {
  const mod = (await import('exceljs')) as unknown as {
    Workbook?: new () => import('exceljs').Workbook;
    default?: { Workbook?: new () => import('exceljs').Workbook };
  };
  const WorkbookCtor = mod.Workbook ?? mod.default?.Workbook;
  if (!WorkbookCtor) {
    throw new Error('EXCELJS_LOAD_FAILED');
  }

  const workbook = new WorkbookCtor();
  workbook.creator = 'Fee Manager';
  workbook.created = new Date();

  for (const sheetSpec of sheets) {
    const safeSheetName = sheetSpec.name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Sheet';
    const ws = workbook.addWorksheet(safeSheetName, {
      views: [{ state: 'frozen', ySplit: 1 }],
    });

    ws.columns = sheetSpec.columns.map((col) => {
      const maxCellLen = sheetSpec.rows.reduce((max, r) => {
        const valStr = String(r[col.key] ?? '');
        return Math.max(max, valStr.length);
      }, col.header.length);
      return {
        header: col.header,
        key: col.key,
        width: col.width ?? Math.min(42, Math.max(12, maxCellLen + 4)),
      };
    });

    const headerRow = ws.getRow(1);
    headerRow.font = { bold: true };

    for (const r of sheetSpec.rows) {
      const rowValues: Record<string, string | number> = {};
      for (const col of sheetSpec.columns) {
        const val = r[col.key];
        if (col.type === 'int') {
          const num = Math.max(0, Math.round(Number(val ?? 0)));
          rowValues[col.key] = Number.isFinite(num) ? num : 0;
        } else if (col.type === 'signedInt') {
          const num = Math.round(Number(val ?? 0));
          rowValues[col.key] = Number.isFinite(num) ? num : 0;
        } else {
          rowValues[col.key] = val === undefined || val === null ? '' : String(val);
        }
      }
      ws.addRow(rowValues);
    }

    sheetSpec.columns.forEach((col, idx) => {
      const column = ws.getColumn(idx + 1);
      if (col.type === 'text') {
        column.numFmt = '@';
      } else if (col.type === 'int' || col.type === 'signedInt') {
        column.numFmt = '0';
      }
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

function normalizePhoneDigits(phone: string): string {
  return phone.trim().replace(/[\s\-+]/g, '');
}

function parseIntegerStrict(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^\d+$/.test(trimmed)) return NaN;
  const num = Number(trimmed);
  if (!Number.isSafeInteger(num) || num < 0) return NaN;
  return num;
}

function isValidCalendarDate(y: number, m: number, d: number): boolean {
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function normalizeJoinDate(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return todayISO();

  const yyyyMmDd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (yyyyMmDd) {
    const y = Number(yyyyMmDd[1]);
    const m = Number(yyyyMmDd[2]);
    const d = Number(yyyyMmDd[3]);
    return isValidCalendarDate(y, m, d) ? trimmed : null;
  }

  const ddMmYyyy = /^(\d{2})-(\d{2})-(\d{4})$/.exec(trimmed);
  if (ddMmYyyy) {
    const d = Number(ddMmYyyy[1]);
    const m = Number(ddMmYyyy[2]);
    const y = Number(ddMmYyyy[3]);
    if (!isValidCalendarDate(y, m, d)) return null;
    return `${ddMmYyyy[3]}-${ddMmYyyy[2]}-${ddMmYyyy[1]}`;
  }

  return null;
}

export async function parseCsvRecords(fileText: string): Promise<Array<Record<string, string>>> {
  const cleaned = fileText.replace(/^\uFEFF/, '');
  const papaMod = (await import('papaparse')) as unknown as {
    default?: typeof import('papaparse');
    parse?: typeof import('papaparse').parse;
  };
  const Papa = papaMod.default ?? papaMod;
  if (!Papa?.parse) {
    throw new Error('PAPAPARSE_LOAD_FAILED');
  }

  const result = Papa.parse<Record<string, unknown>>(cleaned, {
    header: true,
    skipEmptyLines: true,
    dynamicTyping: false,
  });

  if (result.data.length > MAX_CSV_IMPORT_ROWS) {
    throw new Error('CSV_TOO_MANY_ROWS');
  }

  return result.data.map((row) => {
    const normalized: Record<string, string> = {};
    for (const [k, v] of Object.entries(row || {})) {
      const cleanKey = k.replace(/^\uFEFF/, '').trim();
      normalized[cleanKey] = v === undefined || v === null ? '' : String(v);
    }
    return normalized;
  });
}

export function validateStudentImportRows(params: {
  rawRows: Array<Record<string, string>>;
  activeClasses: ClassDoc[];
  activeStudents: StudentDoc[];
  autoCreateMissingClasses: boolean;
}): {
  rows: ValidatedImportStudentRow[];
  missingClassesToCreate: Array<{ name: string; defaultMonthlyFee: number }>;
} {
  const { rawRows, activeClasses, activeStudents, autoCreateMissingClasses } = params;

  const classByLowerName = new Map<string, ClassDoc>();
  for (const cls of activeClasses) {
    if (cls.active) {
      classByLowerName.set(cls.name.trim().toLowerCase(), cls);
    }
  }

  // Existing rolls & student duplicate keys indexed by lowercase class name
  const existingRollsByClassKey = new Map<string, Set<string>>();
  const existingStudentKeys = new Set<string>();
  const classNameById = new Map<string, string>();

  for (const cls of activeClasses) {
    classNameById.set(cls.id, cls.name.trim().toLowerCase());
  }

  for (const stu of activeStudents) {
    if (!stu.active) continue;
    const clsKey = classNameById.get(stu.classId) || stu.classId;
    if (!existingRollsByClassKey.has(clsKey)) {
      existingRollsByClassKey.set(clsKey, new Set());
    }
    existingRollsByClassKey.get(clsKey)!.add(stu.roll.trim());

    const stuPhoneNorm = normalizePhoneDigits(stu.phone || '');
    const dupKey = `${stu.name.trim().toLowerCase()}|${stuPhoneNorm}|${clsKey}`;
    existingStudentKeys.add(dupKey);
  }

  // First pass: collect defaultMonthlyFee for missing classes (from the first row of that class)
  const missingClassDefaults = new Map<string, { name: string; defaultMonthlyFee: number }>();
  if (autoCreateMissingClasses) {
    for (const raw of rawRows) {
      const className = (raw.className ?? '').trim();
      const clsKey = className.toLowerCase();
      if (!className || classByLowerName.has(clsKey) || missingClassDefaults.has(clsKey)) {
        continue;
      }
      const parsedFee = parseIntegerStrict(raw.monthlyFee ?? '');
      const defaultFee = parsedFee !== null && !Number.isNaN(parsedFee) ? parsedFee : 0;
      missingClassDefaults.set(clsKey, {
        name: className,
        defaultMonthlyFee: defaultFee,
      });
    }
  }

  const seenRollsInFileByClassKey = new Map<string, Set<string>>();
  const validated: ValidatedImportStudentRow[] = [];

  rawRows.forEach((raw, idx) => {
    const rowNumber = idx + 1;
    const name = (raw.name ?? '').trim();
    const guardianName = (raw.guardianName ?? '').trim();
    const phone = (raw.phone ?? '').trim();
    const className = (raw.className ?? '').trim();
    const roll = (raw.roll ?? '').trim();
    const monthlyFeeRaw = (raw.monthlyFee ?? '').trim();
    const joinDateRaw = (raw.joinDate ?? '').trim();
    const openingDuesRaw = (raw.openingDues ?? '').trim();

    const clsKey = className.toLowerCase();
    const existingClass = className ? classByLowerName.get(clsKey) : undefined;
    const autoClass =
      !existingClass && autoCreateMissingClasses && className
        ? missingClassDefaults.get(clsKey)
        : undefined;

    const fail = (
      reasonCode: ValidatedImportStudentRow['reasonCode'],
      extra?: Partial<ValidatedImportStudentRow>
    ) => {
      validated.push({
        rowNumber,
        raw,
        name,
        guardianName,
        phone,
        className,
        matchedClassId: existingClass?.id ?? null,
        needsClassCreation: Boolean(!existingClass && autoClass),
        roll,
        monthlyFee: 0,
        joinDate: '',
        openingDues: 0,
        status: 'error',
        reasonCode,
        ...extra,
      });
    };

    if (!name) {
      fail('missing_name');
      return;
    }
    if (name.length > 120) {
      fail('name_too_long');
      return;
    }

    if (!className) {
      fail('missing_class');
      return;
    }
    if (!existingClass && !autoClass) {
      fail('class_not_found');
      return;
    }

    if (!roll) {
      fail('missing_roll');
      return;
    }

    if (phone) {
      const digits = normalizePhoneDigits(phone);
      if (!/^\d{10,13}$/.test(digits)) {
        fail('invalid_phone');
        return;
      }
    }

    const parsedFee = parseIntegerStrict(monthlyFeeRaw);
    if (parsedFee !== null && Number.isNaN(parsedFee)) {
      fail('invalid_monthly_fee');
      return;
    }
    const resolvedFee =
      parsedFee !== null
        ? parsedFee
        : existingClass
          ? existingClass.defaultMonthlyFee
          : (autoClass?.defaultMonthlyFee ?? 0);

    const resolvedJoinDate = normalizeJoinDate(joinDateRaw);
    if (!resolvedJoinDate) {
      fail('invalid_join_date', { monthlyFee: resolvedFee });
      return;
    }

    const parsedOpening = parseIntegerStrict(openingDuesRaw);
    if (parsedOpening !== null && Number.isNaN(parsedOpening)) {
      fail('invalid_opening_dues', {
        monthlyFee: resolvedFee,
        joinDate: resolvedJoinDate,
      });
      return;
    }
    const resolvedOpening = parsedOpening ?? 0;

    // Roll uniqueness inside file
    if (!seenRollsInFileByClassKey.has(clsKey)) {
      seenRollsInFileByClassKey.set(clsKey, new Set());
    }
    const fileRolls = seenRollsInFileByClassKey.get(clsKey)!;
    if (fileRolls.has(roll)) {
      fail('duplicate_roll_in_file', {
        monthlyFee: resolvedFee,
        joinDate: resolvedJoinDate,
        openingDues: resolvedOpening,
      });
      return;
    }
    fileRolls.add(roll);

    // Roll uniqueness against existing students in that class
    if (existingClass && existingRollsByClassKey.get(clsKey)?.has(roll)) {
      fail('duplicate_roll_in_class', {
        monthlyFee: resolvedFee,
        joinDate: resolvedJoinDate,
        openingDues: resolvedOpening,
      });
      return;
    }

    // Duplicate student warning: same name + same phone + same class
    const dupKey = `${name.toLowerCase()}|${normalizePhoneDigits(phone)}|${clsKey}`;
    const isDuplicateStudent = Boolean(existingClass && existingStudentKeys.has(dupKey));

    validated.push({
      rowNumber,
      raw,
      name,
      guardianName,
      phone,
      className: existingClass ? existingClass.name : autoClass!.name,
      matchedClassId: existingClass?.id ?? null,
      needsClassCreation: Boolean(!existingClass && autoClass),
      roll,
      monthlyFee: resolvedFee,
      joinDate: resolvedJoinDate,
      openingDues: resolvedOpening,
      status: isDuplicateStudent ? 'warning' : 'ok',
      reasonCode: isDuplicateStudent ? 'duplicate_student' : undefined,
    });
  });

  // Only include missing classes that are actually used by at least one non-error row
  const usedMissingKeys = new Set<string>();
  for (const row of validated) {
    if (row.status !== 'error' && row.needsClassCreation) {
      usedMissingKeys.add(row.className.trim().toLowerCase());
    }
  }
  const missingClassesToCreate = Array.from(missingClassDefaults.entries())
    .filter(([key]) => usedMissingKeys.has(key))
    .map(([, val]) => val);

  return {
    rows: validated,
    missingClassesToCreate,
  };
}
