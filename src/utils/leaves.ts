import type { LeaveRecord, LeaveStatus, LeaveType, Person } from '../types';

export const ANNUAL_LIMIT_DAYS = 30;
export const ANNUAL_MAX_PARTS = 2;
export const FAMILY_LIMIT_DAYS = 15;
export const MAX_TRAVEL_DAYS = 4;

export const UK_MONTHS_SHORT = [
  'Січ',
  'Лют',
  'Бер',
  'Кві',
  'Тра',
  'Чер',
  'Лип',
  'Сер',
  'Вер',
  'Жов',
  'Лис',
  'Гру',
];

export const UK_MONTHS_FULL = [
  'Січень',
  'Лютий',
  'Березень',
  'Квітень',
  'Травень',
  'Червень',
  'Липень',
  'Серпень',
  'Вересень',
  'Жовтень',
  'Листопад',
  'Грудень',
];

export const LEAVE_TYPE_LABEL: Record<LeaveType, string> = {
  ANNUAL: 'Щорічна основна',
  FAMILY: 'За сімейними обставинами',
};

export const LEAVE_TYPE_SHORT: Record<LeaveType, string> = {
  ANNUAL: 'Щорічна',
  FAMILY: 'Сімейна',
};

export const LEAVE_STATUS_LABEL: Record<LeaveStatus, string> = {
  PLANNED: 'Заплановано',
  ACTIVE: 'Триває',
  COMPLETED: 'Використано',
  CANCELLED: 'Скасовано',
};

export function parseIsoDateUtc(iso: string): Date | null {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== mo - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return dt;
}

export function formatIsoUtc(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(iso: string, days: number): string {
  const dt = parseIsoDateUtc(iso);
  if (!dt) return iso;
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatIsoUtc(dt);
}

/**
 * Total calendar absence days including travel time (0..4 days).
 */
export function getTotalAbsenceDays(leave: Pick<LeaveRecord, 'leaveDays' | 'travelDays'>): number {
  return Math.max(0, leave.leaveDays) + Math.max(0, leave.travelDays);
}

/**
 * Inclusive last day of absence (e.g. start 2026-06-01, 15 + 2 = 17 days -> end 2026-06-17).
 */
export function computeLeaveEndDate(
  startDate: string,
  leaveDays: number,
  travelDays: number,
): string {
  const total = Math.max(1, Math.max(0, leaveDays) + Math.max(0, travelDays));
  return addDaysIso(startDate, total - 1);
}

/**
 * First day back on duty after leave and travel days.
 */
export function computeLeaveReturnDate(
  startDate: string,
  leaveDays: number,
  travelDays: number,
): string {
  const total = Math.max(1, Math.max(0, leaveDays) + Math.max(0, travelDays));
  return addDaysIso(startDate, total);
}

export function datesOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string,
): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

export function formatLeaveDaysBreakdown(
  leave: Pick<LeaveRecord, 'leaveDays' | 'travelDays'>,
): string {
  const total = getTotalAbsenceDays(leave);
  if (leave.travelDays > 0) {
    return `${leave.leaveDays} + ${leave.travelDays} дор. = ${total} діб`;
  }
  return `${leave.leaveDays} діб`;
}

export function getPersonLeaves(person: Pick<Person, 'leaves'>): LeaveRecord[] {
  return Array.isArray(person.leaves) ? person.leaves : [];
}

export interface PersonYearLeaveSummary {
  year: number;
  annualUsedDays: number;
  annualPlannedDays: number;
  annualUsedParts: number;
  annualPlannedParts: number;
  annualTotalDays: number;
  annualTotalParts: number;
  annualRemainingDays: number;
  annualRemainingParts: number;
  familyUsedDays: number;
  familyPlannedDays: number;
  familyTotalDays: number;
  familyRemainingDays: number;
  travelDaysTotal: number;
  activeLeave: LeaveRecord | null;
  plannedLeaves: LeaveRecord[];
  usedOrActiveLeaves: LeaveRecord[];
  allYearLeaves: LeaveRecord[];
}

export function summarizePersonLeavesForYear(
  person: Pick<Person, 'leaves'>,
  year: number,
): PersonYearLeaveSummary {
  const allYearLeaves = getPersonLeaves(person)
    .filter((l) => l.year === year)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));

  let annualUsedDays = 0;
  let annualPlannedDays = 0;
  let annualUsedParts = 0;
  let annualPlannedParts = 0;
  let familyUsedDays = 0;
  let familyPlannedDays = 0;
  let travelDaysTotal = 0;
  let activeLeave: LeaveRecord | null = null;
  const plannedLeaves: LeaveRecord[] = [];
  const usedOrActiveLeaves: LeaveRecord[] = [];

  for (const leave of allYearLeaves) {
    if (leave.status === 'CANCELLED') continue;
    travelDaysTotal += Math.max(0, leave.travelDays);

    if (leave.status === 'ACTIVE' && !activeLeave) {
      activeLeave = leave;
    }

    if (leave.status === 'PLANNED') {
      plannedLeaves.push(leave);
      if (leave.type === 'ANNUAL') {
        annualPlannedDays += leave.leaveDays;
        annualPlannedParts += 1;
      } else {
        familyPlannedDays += leave.leaveDays;
      }
    } else {
      usedOrActiveLeaves.push(leave);
      if (leave.type === 'ANNUAL') {
        annualUsedDays += leave.leaveDays;
        annualUsedParts += 1;
      } else {
        familyUsedDays += leave.leaveDays;
      }
    }
  }

  const annualTotalDays = annualUsedDays + annualPlannedDays;
  const annualTotalParts = annualUsedParts + annualPlannedParts;
  const familyTotalDays = familyUsedDays + familyPlannedDays;

  return {
    year,
    annualUsedDays,
    annualPlannedDays,
    annualUsedParts,
    annualPlannedParts,
    annualTotalDays,
    annualTotalParts,
    annualRemainingDays: Math.max(0, ANNUAL_LIMIT_DAYS - annualTotalDays),
    annualRemainingParts: Math.max(0, ANNUAL_MAX_PARTS - annualTotalParts),
    familyUsedDays,
    familyPlannedDays,
    familyTotalDays,
    familyRemainingDays: Math.max(0, FAMILY_LIMIT_DAYS - familyTotalDays),
    travelDaysTotal,
    activeLeave,
    plannedLeaves,
    usedOrActiveLeaves,
    allYearLeaves,
  };
}

export interface LeaveDraftInput {
  id?: string;
  year: number;
  type: LeaveType;
  status: LeaveStatus;
  startDate: string;
  leaveDays: number;
  travelDays: number;
}

export interface LeaveValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  endDate: string;
  returnDate: string;
}

export function validateLeaveDraft(
  person: Pick<Person, 'leaves'>,
  draft: LeaveDraftInput,
): LeaveValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!parseIsoDateUtc(draft.startDate)) {
    errors.push('Оберіть коректну дату початку відпустки');
  }

  if (!Number.isInteger(draft.leaveDays) || draft.leaveDays < 1) {
    errors.push('Основна тривалість має бути не менше 1 доби');
  }

  if (
    !Number.isInteger(draft.travelDays) ||
    draft.travelDays < 0 ||
    draft.travelDays > MAX_TRAVEL_DAYS
  ) {
    errors.push(`Час на дорогу має бути в межах від 0 до ${MAX_TRAVEL_DAYS} діб`);
  }

  const endDate = computeLeaveEndDate(draft.startDate, draft.leaveDays, draft.travelDays);
  const returnDate = computeLeaveReturnDate(draft.startDate, draft.leaveDays, draft.travelDays);

  if (draft.status !== 'CANCELLED' && errors.length === 0) {
    const existing = getPersonLeaves(person).filter(
      (l) => l.status !== 'CANCELLED' && l.id !== draft.id,
    );

    const selfOverlap = existing.find((l) => {
      const lEnd = computeLeaveEndDate(l.startDate, l.leaveDays, l.travelDays);
      return datesOverlap(draft.startDate, endDate, l.startDate, lEnd);
    });
    if (selfOverlap) {
      errors.push('Ця відпустка перетинається з іншою відпусткою цієї особи');
    }

    const sameYear = existing.filter((l) => l.year === draft.year);
    if (draft.type === 'ANNUAL') {
      const usedAnnualDays = sameYear
        .filter((l) => l.type === 'ANNUAL')
        .reduce((acc, l) => acc + l.leaveDays, 0);
      const usedAnnualParts = sameYear.filter((l) => l.type === 'ANNUAL').length;

      if (usedAnnualDays + draft.leaveDays > ANNUAL_LIMIT_DAYS) {
        errors.push(
          `Перевищено річний ліміт щорічної відпустки (${usedAnnualDays + draft.leaveDays} / ${ANNUAL_LIMIT_DAYS} діб без урахування дороги)`,
        );
      }
      if (usedAnnualParts + 1 > ANNUAL_MAX_PARTS) {
        errors.push(
          `Щорічну відпустку можна ділити максимум на ${ANNUAL_MAX_PARTS} частини на рік (вже використано/заплановано: ${usedAnnualParts})`,
        );
      }
      if (draft.leaveDays > 15 && usedAnnualParts === 0) {
        warnings.push('Разова тривалість перевищує типову частину 15 діб — перевірте погодження командира');
      }
    } else {
      const usedFamilyDays = sameYear
        .filter((l) => l.type === 'FAMILY')
        .reduce((acc, l) => acc + l.leaveDays, 0);
      if (usedFamilyDays + draft.leaveDays > FAMILY_LIMIT_DAYS) {
        errors.push(
          `Перевищено річний ліміт за сімейними обставинами (${usedFamilyDays + draft.leaveDays} / ${FAMILY_LIMIT_DAYS} діб без урахування дороги)`,
        );
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    endDate,
    returnDate,
  };
}

export interface LeaveOverlapMatch {
  personKey: string;
  leaveId: string;
  startDate: string;
  endDate: string;
  type: LeaveType;
  status: LeaveStatus;
}

export function findLeaveOverlaps(
  targetPersonKey: string,
  targetStart: string,
  targetEnd: string,
  allPersons: Person[],
  ignoreLeaveId?: string,
): LeaveOverlapMatch[] {
  const matches: LeaveOverlapMatch[] = [];
  for (const person of allPersons) {
    if (!person.isActive) continue;
    for (const leave of getPersonLeaves(person)) {
      if (leave.status === 'CANCELLED') continue;
      if (leave.id === ignoreLeaveId) continue;
      if (person.personKey === targetPersonKey) continue;
      const end = computeLeaveEndDate(leave.startDate, leave.leaveDays, leave.travelDays);
      if (datesOverlap(targetStart, targetEnd, leave.startDate, end)) {
        matches.push({
          personKey: person.personKey,
          leaveId: leave.id,
          startDate: leave.startDate,
          endDate: end,
          type: leave.type,
          status: leave.status,
        });
      }
    }
  }
  return matches;
}

export interface CalendarLeaveEntry {
  person: Person;
  leave: LeaveRecord;
  endDate: string;
  returnDate: string;
  overlapCount: number;
}

export function getYearLeaveEntries(allPersons: Person[], year: number): CalendarLeaveEntry[] {
  const entries: CalendarLeaveEntry[] = [];
  for (const person of allPersons) {
    if (!person.isActive) continue;
    for (const leave of getPersonLeaves(person)) {
      if (leave.status === 'CANCELLED') continue;
      const endDate = computeLeaveEndDate(leave.startDate, leave.leaveDays, leave.travelDays);
      const returnDate = computeLeaveReturnDate(leave.startDate, leave.leaveDays, leave.travelDays);
      const startYear = Number(leave.startDate.slice(0, 4));
      const endYear = Number(endDate.slice(0, 4));
      if (leave.year !== year && startYear !== year && endYear !== year) continue;
      const overlapCount = findLeaveOverlaps(
        person.personKey,
        leave.startDate,
        endDate,
        allPersons,
        leave.id,
      ).length;
      entries.push({ person, leave, endDate, returnDate, overlapCount });
    }
  }
  return entries.sort((a, b) => a.leave.startDate.localeCompare(b.leave.startDate));
}

export function entryTouchesMonth(
  entry: Pick<CalendarLeaveEntry, 'leave' | 'endDate'>,
  year: number,
  monthIndex0: number,
): boolean {
  const lastDay = new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
  const mStart = `${year}-${String(monthIndex0 + 1).padStart(2, '0')}-01`;
  const mEnd = `${year}-${String(monthIndex0 + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  return datesOverlap(entry.leave.startDate, entry.endDate, mStart, mEnd);
}

export function getAvailableLeaveYears(allPersons: Person[], baseYear = 2026): number[] {
  const set = new Set<number>([baseYear - 1, baseYear, baseYear + 1]);
  for (const p of allPersons) {
    for (const l of getPersonLeaves(p)) {
      set.add(l.year);
    }
  }
  return Array.from(set).sort((a, b) => a - b);
}

export function getDefaultLeaveYear(allPersons: Person[]): number {
  const current = new Date().getFullYear();
  if (current >= 2025 && current <= 2030) return current;
  const years = getAvailableLeaveYears(allPersons, 2026);
  return years.includes(2026) ? 2026 : years[years.length - 1];
}
