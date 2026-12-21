import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  ChevronRight,
  List,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { LeaveRecord, LeaveStatus, LeaveType, Person, UnitSlot } from '../types';
import { formatDateUa, formatFullName, matchesPersonQuery } from '../utils/rnokpp';
import {
  ANNUAL_LIMIT_DAYS,
  ANNUAL_MAX_PARTS,
  FAMILY_LIMIT_DAYS,
  LEAVE_STATUS_LABEL,
  LEAVE_TYPE_LABEL,
  LEAVE_TYPE_SHORT,
  MAX_TRAVEL_DAYS,
  UK_MONTHS_FULL,
  computeLeaveEndDate,
  entryTouchesMonth,
  findLeaveOverlaps,
  formatLeaveDaysBreakdown,
  getAvailableLeaveYears,
  getDefaultLeaveYear,
  getYearLeaveEntries,
  summarizePersonLeavesForYear,
  validateLeaveDraft,
} from '../utils/leaves';

type LeavesSubTab = 'control' | 'plan';
type PlanViewMode = 'months' | 'list';

interface LeavesViewProps {
  persons: Person[];
  slots: UnitSlot[];
  onOpenPersonLeaves: (personKey: string) => void;
  onAddLeave: (personKey: string, leave: Omit<LeaveRecord, 'id' | 'createdAt'>) => void;
  onUpdateLeaveStatus: (personKey: string, leaveId: string, nextStatus: LeaveStatus) => void;
  onDeleteLeave: (personKey: string, leaveId: string) => void;
}

function statusTextClass(status: LeaveStatus): string {
  switch (status) {
    case 'ACTIVE':
      return 'text-[#8A4F0B] dark:text-[#F0AE5B]';
    case 'COMPLETED':
      return 'text-[#3C7350] dark:text-[#7EC196]';
    case 'PLANNED':
      return 'text-[#375A7F] dark:text-[#8BB8E8]';
    case 'CANCELLED':
      return 'text-[#6A736D] dark:text-[#8E9A92] line-through';
  }
}

function statusBorderClass(status: LeaveStatus): string {
  switch (status) {
    case 'ACTIVE':
      return 'border-l-[#D98A2B]';
    case 'COMPLETED':
      return 'border-l-[#3C7350] dark:border-l-[#7EC196]';
    case 'PLANNED':
      return 'border-l-[#4F7FAF] dark:border-l-[#8BB8E8]';
    case 'CANCELLED':
      return 'border-l-[#9AA39D]';
  }
}

export function LeavesView({
  persons,
  slots,
  onOpenPersonLeaves,
  onAddLeave,
  onUpdateLeaveStatus,
  onDeleteLeave,
}: LeavesViewProps) {
  const [subTab, setSubTab] = useState<LeavesSubTab>('control');
  const [planMode, setPlanMode] = useState<PlanViewMode>('months');
  const [selectedYear, setSelectedYear] = useState<number>(() => getDefaultLeaveYear(persons));
  const [query, setQuery] = useState('');
  const [onlyWithIssues, setOnlyWithIssues] = useState(false);
  const [showPlanModal, setShowPlanModal] = useState(false);

  const availableYears = useMemo(() => getAvailableLeaveYears(persons, 2026), [persons]);

  const activePersons = useMemo(
    () =>
      persons
        .filter((p) => p.isActive)
        .sort((a, b) => a.lastName.localeCompare(b.lastName, 'uk')),
    [persons],
  );

  const slotByPerson = useMemo(() => {
    const map = new Map<string, UnitSlot>();
    for (const s of slots) {
      if (s.assignedPersonKey) map.set(s.assignedPersonKey, s);
    }
    return map;
  }, [slots]);

  const controlRows = useMemo(() => {
    const filtered = activePersons.filter((p) => matchesPersonQuery(p, query));
    return filtered.map((person) => ({
      person,
      slot: slotByPerson.get(person.personKey),
      summary: summarizePersonLeavesForYear(person, selectedYear),
    }));
  }, [activePersons, query, selectedYear, slotByPerson]);

  const yearEntries = useMemo(
    () => getYearLeaveEntries(persons, selectedYear),
    [persons, selectedYear],
  );

  const filteredEntries = useMemo(() => {
    return yearEntries.filter((e) => {
      if (query.trim() && !matchesPersonQuery(e.person, query)) return false;
      if (onlyWithIssues && e.overlapCount === 0) return false;
      return true;
    });
  }, [yearEntries, query, onlyWithIssues]);

  const totals = useMemo(() => {
    let activeNow = 0;
    let annualUsed = 0;
    let annualPlanned = 0;
    let familyTotal = 0;
    let overlapsCount = 0;

    for (const p of activePersons) {
      const s = summarizePersonLeavesForYear(p, selectedYear);
      if (s.activeLeave) activeNow += 1;
      annualUsed += s.annualUsedDays;
      annualPlanned += s.annualPlannedDays;
      familyTotal += s.familyTotalDays;
    }

    for (const e of yearEntries) {
      if (e.overlapCount > 0) overlapsCount += 1;
    }

    return {
      activeNow,
      annualUsed,
      annualPlanned,
      familyTotal,
      overlapsCount,
      annualCapacity: activePersons.length * ANNUAL_LIMIT_DAYS,
    };
  }, [activePersons, selectedYear, yearEntries]);

  return (
    <div className="space-y-4">
      {/* Header controls: sub-tabs, year switcher, primary CTA */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[#DCE0DA] dark:border-[#2B332E] pb-3">
        <div className="flex items-center gap-1" role="tablist" aria-label="Розділи контролю відпусток">
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'control'}
            onClick={() => setSubTab('control')}
            className={`min-h-[42px] px-4 border-b-2 -mb-[13px] text-sm font-semibold whitespace-nowrap transition-colors ${
              subTab === 'control'
                ? 'border-[#9E5A0E] dark:border-[#D98A2B] text-[#7A4409] dark:text-[#F2B86B]'
                : 'border-transparent text-[#525C56] dark:text-[#A3AFA7] hover:text-[#171C19] dark:hover:text-[#EDF1EE]'
            }`}
          >
            Контроль
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'plan'}
            onClick={() => setSubTab('plan')}
            className={`min-h-[42px] px-4 border-b-2 -mb-[13px] text-sm font-semibold whitespace-nowrap transition-colors ${
              subTab === 'plan'
                ? 'border-[#9E5A0E] dark:border-[#D98A2B] text-[#7A4409] dark:text-[#F2B86B]'
                : 'border-transparent text-[#525C56] dark:text-[#A3AFA7] hover:text-[#171C19] dark:hover:text-[#EDF1EE]'
            }`}
          >
            План
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-[#DCE0DA] dark:border-[#2B332E] bg-white dark:bg-[#1A1F1C] p-0.5" aria-label="Обліковий рік">
            {availableYears.map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => setSelectedYear(yr)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-mono font-semibold tabular-nums transition-colors ${
                  selectedYear === yr
                    ? 'bg-[#9E5A0E] dark:bg-[#D98A2B] text-white dark:text-[#111412]'
                    : 'text-[#525C56] dark:text-[#A3AFA7] hover:text-[#171C19] dark:hover:text-[#EDF1EE]'
                }`}
              >
                {yr}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowPlanModal(true)}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#9E5A0E] dark:bg-[#D98A2B] text-white dark:text-[#111412] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap hover:opacity-95 transition-opacity"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Запланувати відпустку</span>
          </button>
        </div>
      </div>

      {/* Compact single-row summary strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
        <div className="py-2 px-3 rounded-xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E]">
          <div className="text-[11px] text-[#525C56] dark:text-[#A3AFA7]">У відпустці ({selectedYear})</div>
          <div className="mt-0.5 flex items-baseline gap-1.5 text-[#8A4F0B] dark:text-[#F0AE5B]">
            <span className="text-lg font-bold font-mono tabular-nums">{totals.activeNow}</span>
            <span className="text-xs font-sans font-normal text-[#525C56] dark:text-[#A3AFA7]">зараз</span>
          </div>
        </div>
        <div className="py-2 px-3 rounded-xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E]">
          <div className="text-[11px] text-[#525C56] dark:text-[#A3AFA7]">Щорічна (викор. + план)</div>
          <div className="mt-0.5 flex items-baseline gap-1 text-[#171C19] dark:text-[#EDF1EE]">
            <span className="text-lg font-bold font-mono tabular-nums">{totals.annualUsed}</span>
            <span className="text-xs font-mono font-semibold tabular-nums text-[#525C56] dark:text-[#A3AFA7]">+{totals.annualPlanned}</span>
            <span className="text-xs font-sans font-normal tabular-nums text-[#525C56] dark:text-[#A3AFA7]">/ {totals.annualCapacity} д.</span>
          </div>
        </div>
        <div className="py-2 px-3 rounded-xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E]">
          <div className="text-[11px] text-[#525C56] dark:text-[#A3AFA7]">За сімейними (усього)</div>
          <div className="mt-0.5 flex items-baseline gap-1.5 text-[#171C19] dark:text-[#EDF1EE]">
            <span className="text-lg font-bold font-mono tabular-nums">{totals.familyTotal}</span>
            <span className="text-xs font-sans font-normal text-[#525C56] dark:text-[#A3AFA7]">діб (без дороги)</span>
          </div>
        </div>
        <div className="py-2 px-3 rounded-xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E]">
          <div className="text-[11px] text-[#525C56] dark:text-[#A3AFA7]">Перетини дат</div>
          <div
            className={`mt-0.5 flex items-baseline gap-1.5 ${
              totals.overlapsCount > 0 ? 'text-[#C95046]' : 'text-[#3C7350] dark:text-[#7EC196]'
            }`}
          >
            <span className="text-lg font-bold font-mono tabular-nums">{totals.overlapsCount}</span>
            <span className="text-xs font-sans font-normal text-[#525C56] dark:text-[#A3AFA7]">із перетином</span>
          </div>
        </div>
      </div>

      {/* Search & view controls */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#525C56] dark:text-[#A3AFA7] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Пошук за ПІБ, званням, позивним або РНОКПП"
            className="w-full min-h-[42px] pl-10 pr-3 rounded-xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] text-sm text-[#171C19] dark:text-[#EDF1EE] placeholder:text-[#78827B] dark:placeholder:text-[#7B877F]"
          />
        </div>

        {subTab === 'plan' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setOnlyWithIssues((v) => !v)}
              className={`min-h-[38px] px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                onlyWithIssues
                  ? 'border-[#C95046] bg-[#C95046]/12 text-[#C95046]'
                  : 'border-[#DCE0DA] dark:border-[#2B332E] bg-white dark:bg-[#1A1F1C] text-[#525C56] dark:text-[#A3AFA7]'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Лише з перетином</span>
            </button>

            <div className="inline-flex rounded-xl border border-[#DCE0DA] dark:border-[#2B332E] bg-white dark:bg-[#1A1F1C] p-0.5">
              <button
                type="button"
                onClick={() => setPlanMode('months')}
                className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                  planMode === 'months'
                    ? 'bg-[#E5EAE3] dark:bg-[#2B332E] text-[#171C19] dark:text-[#EDF1EE]'
                    : 'text-[#525C56] dark:text-[#A3AFA7] hover:text-[#171C19] dark:hover:text-[#EDF1EE]'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>За місяцями</span>
              </button>
              <button
                type="button"
                onClick={() => setPlanMode('list')}
                className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                  planMode === 'list'
                    ? 'bg-[#E5EAE3] dark:bg-[#2B332E] text-[#171C19] dark:text-[#EDF1EE]'
                    : 'text-[#525C56] dark:text-[#A3AFA7] hover:text-[#171C19] dark:hover:text-[#EDF1EE]'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>Список</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Sub-tab 1: КОНТРОЛЬ */}
      {subTab === 'control' && (
        <section className="space-y-2" aria-label={`Контроль відпусток за ${selectedYear} рік`}>
          <p className="text-xs text-[#525C56] dark:text-[#A3AFA7]">
            Ліміти за {selectedYear} рік: щорічна {ANNUAL_LIMIT_DAYS} діб (до {ANNUAL_MAX_PARTS} частин), сімейна {FAMILY_LIMIT_DAYS} діб. Час на дорогу (0–{MAX_TRAVEL_DAYS} доби) додається окремо і не зменшує ліміт відпустки.
          </p>

          {controlRows.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] p-8 text-center text-sm text-[#525C56] dark:text-[#A3AFA7]">
              Нікого не знайдено за вашим запитом.
            </div>
          ) : (
            <div className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] divide-y divide-[#DCE0DA] dark:divide-[#2B332E] overflow-hidden">
              {controlRows.map(({ person, slot, summary }) => {
                const annualPctUsed = Math.min(100, (summary.annualUsedDays / ANNUAL_LIMIT_DAYS) * 100);
                const annualPctPlanned = Math.min(
                  100 - annualPctUsed,
                  (summary.annualPlannedDays / ANNUAL_LIMIT_DAYS) * 100,
                );
                const familyPct = Math.min(100, (summary.familyTotalDays / FAMILY_LIMIT_DAYS) * 100);
                const highlightLeave = summary.activeLeave ?? summary.plannedLeaves[0] ?? null;

                return (
                  <button
                    key={person.personKey}
                    type="button"
                    onClick={() => onOpenPersonLeaves(person.personKey)}
                    className="w-full text-left px-4 py-3.5 hover:bg-black/[0.03] dark:hover:bg-white/[0.03] transition-colors flex flex-col gap-3 md:flex-row md:items-center md:justify-between"
                  >
                    {/* Person identity */}
                    <div className="min-w-0 md:w-[29%]">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-semibold text-sm text-[#171C19] dark:text-[#EDF1EE] truncate">
                          {formatFullName(person)}
                        </span>
                        {summary.activeLeave && (
                          <span className="text-[11px] font-semibold text-[#8A4F0B] dark:text-[#F0AE5B] whitespace-nowrap shrink-0">
                            · У відпустці
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#525C56] dark:text-[#A3AFA7] truncate mt-0.5">
                        {person.rank}
                        {slot ? ` · ${slot.positionTitle}` : ''}
                      </div>
                    </div>

                    {/* Annual quota */}
                    <div className="md:w-[28%] space-y-1">
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <span className="text-[#525C56] dark:text-[#A3AFA7]">
                          Щорічна · <strong className="font-mono text-[#171C19] dark:text-[#EDF1EE]">{summary.annualTotalParts}/{ANNUAL_MAX_PARTS}</strong> част.
                        </span>
                        <span className="font-mono tabular-nums text-[#171C19] dark:text-[#EDF1EE]">
                          <strong>{summary.annualUsedDays}</strong>
                          {summary.annualPlannedDays > 0 ? `+${summary.annualPlannedDays}` : ''}
                          <span className="text-[#525C56] dark:text-[#A3AFA7]">/{ANNUAL_LIMIT_DAYS} (зал. {summary.annualRemainingDays})</span>
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[#DCE0DA] dark:bg-[#2B332E] overflow-hidden flex">
                        <div
                          className="h-full bg-[#3C7350] dark:bg-[#7EC196]"
                          style={{ width: `${annualPctUsed}%` }}
                        />
                        <div
                          className="h-full bg-[#9E5A0E] dark:bg-[#D98A2B]"
                          style={{ width: `${annualPctPlanned}%` }}
                        />
                      </div>
                    </div>

                    {/* Family quota */}
                    <div className="md:w-[19%] space-y-1">
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <span className="text-[#525C56] dark:text-[#A3AFA7]">Сімейна</span>
                        <span className="font-mono tabular-nums text-[#171C19] dark:text-[#EDF1EE]">
                          <strong>{summary.familyTotalDays}</strong>
                          <span className="text-[#525C56] dark:text-[#A3AFA7]">/{FAMILY_LIMIT_DAYS} (зал. {summary.familyRemainingDays})</span>
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[#DCE0DA] dark:bg-[#2B332E] overflow-hidden">
                        <div
                          className="h-full bg-[#4F7FAF] dark:bg-[#8BB8E8]"
                          style={{ width: `${familyPct}%` }}
                        />
                      </div>
                    </div>

                    {/* Nearest / active leave + travel days */}
                    <div className="flex items-center justify-between gap-2 md:w-[22%] md:justify-end">
                      <div className="text-xs md:text-right min-w-0">
                        {highlightLeave ? (
                          <>
                            <div className={`font-semibold truncate ${statusTextClass(highlightLeave.status)}`}>
                              {LEAVE_STATUS_LABEL[highlightLeave.status]} · {LEAVE_TYPE_SHORT[highlightLeave.type]}
                            </div>
                            <div className="font-mono tabular-nums text-[#525C56] dark:text-[#A3AFA7] truncate">
                              {formatDateUa(highlightLeave.startDate)}–{formatDateUa(computeLeaveEndDate(highlightLeave.startDate, highlightLeave.leaveDays, highlightLeave.travelDays))}
                            </div>
                          </>
                        ) : (
                          <div className="text-[#525C56] dark:text-[#A3AFA7]">
                            {summary.travelDaysTotal > 0 ? `Дорога: ${summary.travelDaysTotal} д.` : 'Планів немає'}
                          </div>
                        )}
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#525C56] dark:text-[#A3AFA7] shrink-0" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Sub-tab 2: ПЛАН */}
      {subTab === 'plan' && (
        <section className="space-y-3" aria-label={`План відпусток на ${selectedYear} рік`}>
          {planMode === 'months' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {UK_MONTHS_FULL.map((monthName, monthIdx) => {
                const monthEntries = filteredEntries.filter((e) =>
                  entryTouchesMonth(e, selectedYear, monthIdx),
                );
                return (
                  <div
                    key={monthName}
                    className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] p-3.5 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#DCE0DA] dark:border-[#2B332E]">
                      <h3 className="text-sm font-semibold text-[#171C19] dark:text-[#EDF1EE]">
                        {monthName} {selectedYear}
                      </h3>
                      <span className="text-xs font-mono tabular-nums text-[#525C56] dark:text-[#A3AFA7]">
                        {monthEntries.length}
                      </span>
                    </div>

                    {monthEntries.length === 0 ? (
                      <div className="py-2 text-xs text-[#6A736D] dark:text-[#849088]">
                        Запланованих відпусток немає
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {monthEntries.map((entry) => (
                          <button
                            key={`${monthIdx}-${entry.leave.id}`}
                            type="button"
                            onClick={() => onOpenPersonLeaves(entry.person.personKey)}
                            className={`w-full text-left pl-3 pr-2 py-2 rounded-lg border-l-2 bg-[#F4F5F2] dark:bg-[#222824] hover:bg-black/[0.06] dark:hover:bg-white/[0.06] transition-colors ${statusBorderClass(entry.leave.status)}`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-xs font-semibold text-[#171C19] dark:text-[#EDF1EE] truncate">
                                {entry.person.lastName} {entry.person.firstName[0]}. {entry.person.patronymic ? `${entry.person.patronymic[0]}.` : ''}
                              </span>
                              <span className={`text-[11px] font-semibold shrink-0 ${statusTextClass(entry.leave.status)}`}>
                                {LEAVE_TYPE_SHORT[entry.leave.type]}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[11px] font-sans tabular-nums text-[#525C56] dark:text-[#A3AFA7]">
                              <span className="font-mono">{formatDateUa(entry.leave.startDate)}–{formatDateUa(entry.endDate)}</span>
                              {' · '}
                              {formatLeaveDaysBreakdown(entry.leave)}
                            </div>
                            <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px]">
                              <span className={statusTextClass(entry.leave.status)}>
                                {LEAVE_STATUS_LABEL[entry.leave.status]}
                              </span>
                              {entry.overlapCount > 0 && (
                                <span className="inline-flex items-center gap-1 font-semibold text-[#C95046]">
                                  <AlertTriangle className="w-3 h-3" />
                                  Перетин: +{entry.overlapCount}
                                </span>
                              )}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-2">
              {filteredEntries.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] p-8 text-center text-sm text-[#525C56] dark:text-[#A3AFA7]">
                  За вибраними фільтрами відпусток немає.
                </div>
              ) : (
                filteredEntries.map((entry) => (
                  <div
                    key={entry.leave.id}
                    className={`rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] border-l-4 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between ${statusBorderClass(entry.leave.status)}`}
                  >
                    <button
                      type="button"
                      onClick={() => onOpenPersonLeaves(entry.person.personKey)}
                      className="text-left min-w-0 flex-1 space-y-1"
                    >
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-sm font-semibold text-[#171C19] dark:text-[#EDF1EE]">
                          {formatFullName(entry.person)}
                        </span>
                        <span className="text-xs text-[#525C56] dark:text-[#A3AFA7]">
                          {entry.person.rank}
                        </span>
                        {entry.overlapCount > 0 && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C95046]">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Перетин: +{entry.overlapCount}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#525C56] dark:text-[#A3AFA7]">
                        <span className={`font-semibold ${statusTextClass(entry.leave.status)}`}>
                          {LEAVE_STATUS_LABEL[entry.leave.status]}
                        </span>
                        {' · '}
                        {LEAVE_TYPE_LABEL[entry.leave.type]}
                        {' · '}
                        <span className="font-mono tabular-nums text-[#171C19] dark:text-[#EDF1EE]">
                          {formatDateUa(entry.leave.startDate)}–{formatDateUa(entry.endDate)}
                        </span>
                        {' · '}
                        {formatLeaveDaysBreakdown(entry.leave)}
                        {' · '}
                        повернення <span className="font-mono tabular-nums">{formatDateUa(entry.returnDate)}</span>
                      </div>
                      {(entry.leave.destination || entry.leave.basisDocRef || entry.leave.notes) && (
                        <div className="text-xs text-[#525C56] dark:text-[#A3AFA7]">
                          {[entry.leave.destination, entry.leave.basisDocRef, entry.leave.notes]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      )}
                    </button>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {entry.leave.status === 'PLANNED' && (
                        <button
                          type="button"
                          onClick={() => onUpdateLeaveStatus(entry.person.personKey, entry.leave.id, 'ACTIVE')}
                          className="min-h-[36px] px-3 rounded-lg bg-[#9E5A0E] dark:bg-[#D98A2B] text-white dark:text-[#111412] text-xs font-semibold"
                        >
                          Почати
                        </button>
                      )}
                      {entry.leave.status === 'ACTIVE' && (
                        <button
                          type="button"
                          onClick={() => onUpdateLeaveStatus(entry.person.personKey, entry.leave.id, 'COMPLETED')}
                          className="min-h-[36px] px-3 rounded-lg bg-[#3C7350] dark:bg-[#7EC196] text-white dark:text-[#111412] text-xs font-semibold"
                        >
                          Завершити
                        </button>
                      )}
                      {(entry.leave.status === 'PLANNED' || entry.leave.status === 'ACTIVE') && (
                        <button
                          type="button"
                          onClick={() => onUpdateLeaveStatus(entry.person.personKey, entry.leave.id, 'CANCELLED')}
                          className="min-h-[36px] px-3 rounded-lg border border-[#DCE0DA] dark:border-[#2B332E] text-xs font-semibold text-[#525C56] dark:text-[#A3AFA7] hover:text-[#C95046]"
                        >
                          Скасувати
                        </button>
                      )}
                      {entry.leave.status === 'PLANNED' && (
                        <button
                          type="button"
                          aria-label="Видалити чернетку відпустки"
                          onClick={() => onDeleteLeave(entry.person.personKey, entry.leave.id)}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-[#DCE0DA] dark:border-[#2B332E] text-[#525C56] dark:text-[#A3AFA7] hover:text-[#C95046]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </section>
      )}

      {showPlanModal && (
        <PlanLeaveModal
          activePersons={activePersons}
          allPersons={persons}
          defaultYear={selectedYear}
          onClose={() => setShowPlanModal(false)}
          onSubmit={(personKey, payload) => {
            onAddLeave(personKey, payload);
            setSelectedYear(payload.year);
            setShowPlanModal(false);
          }}
        />
      )}
    </div>
  );
}

interface PlanLeaveModalProps {
  activePersons: Person[];
  allPersons: Person[];
  defaultYear: number;
  onClose: () => void;
  onSubmit: (personKey: string, payload: Omit<LeaveRecord, 'id' | 'createdAt'>) => void;
}

function PlanLeaveModal({
  activePersons,
  allPersons,
  defaultYear,
  onClose,
  onSubmit,
}: PlanLeaveModalProps) {
  const [personKey, setPersonKey] = useState(activePersons[0]?.personKey ?? '');
  const [year, setYear] = useState(defaultYear);
  const [type, setType] = useState<LeaveType>('ANNUAL');
  const [status, setStatus] = useState<LeaveStatus>('PLANNED');
  const [startDate, setStartDate] = useState(`${defaultYear}-07-06`);
  const [leaveDays, setLeaveDays] = useState(15);
  const [travelDays, setTravelDays] = useState(2);
  const [destination, setDestination] = useState('');
  const [basisDocRef, setBasisDocRef] = useState('');
  const [notes, setNotes] = useState('');

  const targetPerson = useMemo(
    () => activePersons.find((p) => p.personKey === personKey) ?? null,
    [activePersons, personKey],
  );

  const validation = useMemo(() => {
    if (!targetPerson) return null;
    return validateLeaveDraft(targetPerson, {
      year,
      type,
      status,
      startDate,
      leaveDays,
      travelDays,
    });
  }, [targetPerson, year, type, status, startDate, leaveDays, travelDays]);

  const overlaps = useMemo(() => {
    if (!targetPerson || !validation || validation.errors.length > 0) return [];
    return findLeaveOverlaps(targetPerson.personKey, startDate, validation.endDate, allPersons);
  }, [targetPerson, validation, startDate, allPersons]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetPerson || !validation || !validation.valid) return;
    onSubmit(targetPerson.personKey, {
      year,
      type,
      status,
      startDate,
      leaveDays,
      travelDays,
      destination: destination.trim() || undefined,
      basisDocRef: basisDocRef.trim() || undefined,
      notes: notes.trim() || undefined,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Запланувати відпустку"
    >
      <button
        type="button"
        aria-label="Закрити вікно планування"
        className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full max-w-lg max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#F4F5F2] dark:bg-[#171C19] border border-[#DCE0DA] dark:border-[#2B332E] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 h-14 border-b border-[#DCE0DA] dark:border-[#2B332E] shrink-0">
          <h2 className="text-base font-semibold text-[#171C19] dark:text-[#EDF1EE]">
            Запланувати відпустку
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити форму відпустки"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#525C56] dark:text-[#A3AFA7]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5">
          <div>
            <label htmlFor="plan-person" className="block text-xs font-medium text-[#525C56] dark:text-[#A3AFA7] mb-1">
              Військовослужбовець *
            </label>
            <select
              id="plan-person"
              value={personKey}
              onChange={(e) => setPersonKey(e.target.value)}
              className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE]"
            >
              {activePersons.map((p) => (
                <option key={p.personKey} value={p.personKey}>
                  {formatFullName(p)} ({p.rank})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="plan-type" className="block text-xs font-medium text-[#525C56] dark:text-[#A3AFA7] mb-1">
                Вид відпустки
              </label>
              <select
                id="plan-type"
                value={type}
                onChange={(e) => {
                  const nextType = e.target.value as LeaveType;
                  setType(nextType);
                  setLeaveDays(nextType === 'FAMILY' ? 5 : 15);
                }}
                className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE]"
              >
                <option value="ANNUAL">Щорічна основна (30 д. / 2 част.)</option>
                <option value="FAMILY">За сімейними (15 д. / рік)</option>
              </select>
            </div>
            <div>
              <label htmlFor="plan-year" className="block text-xs font-medium text-[#525C56] dark:text-[#A3AFA7] mb-1">
                Обліковий рік
              </label>
              <input
                id="plan-year"
                type="number"
                min={2024}
                max={2035}
                value={year}
                onChange={(e) => setYear(Number(e.target.value) || defaultYear)}
                className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm font-mono text-[#171C19] dark:text-[#EDF1EE]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-1">
              <label htmlFor="plan-start" className="block text-xs font-medium text-[#525C56] dark:text-[#A3AFA7] mb-1">
                Дата початку *
              </label>
              <input
                id="plan-start"
                type="date"
                value={startDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setStartDate(val);
                  if (/^\d{4}-/.test(val)) setYear(Number(val.slice(0, 4)));
                }}
                className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm font-mono text-[#171C19] dark:text-[#EDF1EE]"
              />
            </div>
            <div>
              <label htmlFor="plan-days" className="block text-xs font-medium text-[#525C56] dark:text-[#A3AFA7] mb-1">
                Основні дні
              </label>
              <input
                id="plan-days"
                type="number"
                min={1}
                max={30}
                value={leaveDays}
                onChange={(e) => setLeaveDays(Number(e.target.value))}
                className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm font-mono text-[#171C19] dark:text-[#EDF1EE]"
              />
            </div>
            <div>
              <label htmlFor="plan-travel" className="block text-xs font-medium text-[#525C56] dark:text-[#A3AFA7] mb-1">
                Дорога (0–{MAX_TRAVEL_DAYS} доби)
              </label>
              <input
                id="plan-travel"
                type="number"
                min={0}
                max={10}
                value={travelDays}
                onChange={(e) => setTravelDays(Number(e.target.value))}
                className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm font-mono text-[#171C19] dark:text-[#EDF1EE]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="plan-status" className="block text-xs font-medium text-[#525C56] dark:text-[#A3AFA7] mb-1">
                Статус запису
              </label>
              <select
                id="plan-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as LeaveStatus)}
                className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE]"
              >
                <option value="PLANNED">Заплановано</option>
                <option value="ACTIVE">Триває зараз</option>
                <option value="COMPLETED">Вже використано</option>
              </select>
            </div>
            <div>
              <label htmlFor="plan-dest" className="block text-xs font-medium text-[#525C56] dark:text-[#A3AFA7] mb-1">
                Місце проведення
              </label>
              <input
                id="plan-dest"
                type="text"
                placeholder="Напр. м. Львів"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE] placeholder:text-[#78827B] dark:placeholder:text-[#7B877F]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="plan-doc" className="block text-xs font-medium text-[#525C56] dark:text-[#A3AFA7] mb-1">
                Відпускний квиток / рапорт
              </label>
              <input
                id="plan-doc"
                type="text"
                placeholder="№ документа"
                value={basisDocRef}
                onChange={(e) => setBasisDocRef(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE] placeholder:text-[#78827B] dark:placeholder:text-[#7B877F]"
              />
            </div>
            <div>
              <label htmlFor="plan-notes" className="block text-xs font-medium text-[#525C56] dark:text-[#A3AFA7] mb-1">
                Примітка
              </label>
              <input
                id="plan-notes"
                type="text"
                placeholder="Короткий коментар"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE] placeholder:text-[#78827B] dark:placeholder:text-[#7B877F]"
              />
            </div>
          </div>

          {/* Live dates & quota breakdown */}
          {validation && (
            <div className="rounded-xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] p-3 text-xs space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[#525C56] dark:text-[#A3AFA7]">Період відсутності (з дорогою):</span>
                <span className="font-mono font-semibold text-[#171C19] dark:text-[#EDF1EE]">
                  {formatDateUa(startDate)} – {formatDateUa(validation.endDate)}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[#525C56] dark:text-[#A3AFA7]">Тривалість / повернення на службу:</span>
                <span className="font-mono text-[#171C19] dark:text-[#EDF1EE]">
                  {formatLeaveDaysBreakdown({ leaveDays: Math.max(0, leaveDays), travelDays: Math.max(0, travelDays) })} · {formatDateUa(validation.returnDate)}
                </span>
              </div>
              {validation.errors.length > 0 && (
                <div role="alert" className="pt-1.5 border-t border-[#DCE0DA] dark:border-[#2B332E] space-y-1 text-[#C95046] font-medium">
                  {validation.errors.map((err) => (
                    <div key={err}>{err}</div>
                  ))}
                </div>
              )}
              {validation.warnings.length > 0 && (
                <div className="pt-1.5 border-t border-[#DCE0DA] dark:border-[#2B332E] space-y-1 text-[#9E5A0E] dark:text-[#F0AE5B]">
                  {validation.warnings.map((w) => (
                    <div key={w}>{w}</div>
                  ))}
                </div>
              )}
              {overlaps.length > 0 && (
                <div className="pt-1.5 border-t border-[#DCE0DA] dark:border-[#2B332E] flex items-start gap-1.5 text-[#9E5A0E] dark:text-[#F0AE5B]">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    Увага, перетин у взводі ({overlaps.length}):{' '}
                    {overlaps
                      .map((m) => {
                        const other = allPersons.find((p) => p.personKey === m.personKey);
                        return other ? other.lastName : '—';
                      })
                      .join(', ')}
                    .
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-[#DCE0DA] dark:border-[#2B332E] flex gap-2 shrink-0">
          <button
            type="submit"
            disabled={!validation?.valid}
            className="flex-1 min-h-[46px] rounded-xl bg-[#9E5A0E] dark:bg-[#D98A2B] text-white dark:text-[#111412] text-sm font-semibold disabled:opacity-40"
          >
            Зберегти відпустку
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] px-4 rounded-xl border border-[#DCE0DA] dark:border-[#2B332E] text-sm text-[#525C56] dark:text-[#A3AFA7]"
          >
            Скасувати
          </button>
        </div>
      </form>
    </div>
  );
}
