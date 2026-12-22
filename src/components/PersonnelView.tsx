import { useMemo, useState } from 'react';
import { ChevronRight, FileSpreadsheet, Search, UserPlus, X } from 'lucide-react';
import type { Person, UnitSlot } from '../types';
import {
  formatDateUa,
  formatFullName,
  getStatusMeta,
  groupPersonsByLetter,
  maskIdValue,
  matchesPersonQuery,
} from '../utils/rnokpp';

interface PersonnelViewProps {
  persons: Person[];
  slots: UnitSlot[];
  maskRnokpp: boolean;
  onOpenPerson: (personKey: string) => void;
  onOpenAddPerson: () => void;
  onOpenImportExcel: () => void;
}

export function PersonnelView({
  persons,
  slots,
  maskRnokpp,
  onOpenPerson,
  onOpenAddPerson,
  onOpenImportExcel,
}: PersonnelViewProps) {
  const [query, setQuery] = useState('');
  const [showExcluded, setShowExcluded] = useState(false);

  const slotByPerson = useMemo(() => {
    const map = new Map<string, UnitSlot>();
    for (const s of slots) {
      if (s.assignedPersonKey) map.set(s.assignedPersonKey, s);
    }
    return map;
  }, [slots]);

  const filtered = useMemo(() => {
    return persons
      .filter((p) => (showExcluded ? !p.isActive : p.isActive))
      .filter((p) => matchesPersonQuery(p, query));
  }, [persons, query, showExcluded]);

  const grouped = useMemo(() => groupPersonsByLetter(filtered), [filtered]);
  const excludedCount = useMemo(() => persons.filter((p) => !p.isActive).length, [persons]);

  return (
    <div className="space-y-4">
      {/* Search + filter + primary action bar */}
      <div className="flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-[#78827B] dark:text-[#7B877F] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Пошук особового складу"
            placeholder="Пошук: ПІБ, ІПН або дата народження (ДД.ММ.РРРР)"
            className="w-full min-h-[48px] pl-10 pr-10 rounded-xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] text-sm text-[#171C19] dark:text-[#EDF1EE] placeholder:text-[#78827B] dark:placeholder:text-[#7B877F] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D98A2B]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Очистити пошук"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#525C56] dark:text-[#A3AFA7] hover:bg-black/5 dark:hover:bg-white/5"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenImportExcel}
            className="min-h-[48px] px-4 py-2 rounded-xl border border-[#DCE0DA] dark:border-[#2B332E] bg-white dark:bg-[#1A1F1C] text-[#171C19] dark:text-[#EDF1EE] text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#9E5A0E] dark:text-[#D98A2B] shrink-0" />
            <span>Додати людину по формі Excel</span>
          </button>

          <button
            type="button"
            onClick={onOpenAddPerson}
            className="min-h-[48px] px-4 py-2 rounded-xl bg-[#9E5A0E] dark:bg-[#D98A2B] text-white dark:text-[#111412] text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity"
          >
            <UserPlus className="w-4 h-4 shrink-0" />
            <span>Додати особу</span>
          </button>
        </div>
      </div>

      {/* Subtle segmented active/excluded switch + result count */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 rounded-xl bg-black/[0.05] dark:bg-white/[0.05]">
          <button
            type="button"
            onClick={() => setShowExcluded(false)}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              !showExcluded
                ? 'bg-white dark:bg-[#1A1F1C] text-[#171C19] dark:text-[#EDF1EE] shadow-sm'
                : 'text-[#525C56] dark:text-[#A3AFA7] hover:text-[#171C19] dark:hover:text-[#EDF1EE]'
            }`}
          >
            В списках ({persons.length - excludedCount})
          </button>
          <button
            type="button"
            onClick={() => setShowExcluded(true)}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              showExcluded
                ? 'bg-white dark:bg-[#1A1F1C] text-[#171C19] dark:text-[#EDF1EE] shadow-sm'
                : 'text-[#525C56] dark:text-[#A3AFA7] hover:text-[#171C19] dark:hover:text-[#EDF1EE]'
            }`}
          >
            Виключені ({excludedCount})
          </button>
        </div>

        <span className="text-xs text-[#525C56] dark:text-[#A3AFA7] tabular-nums">
          Знайдено: <strong className="text-[#171C19] dark:text-[#EDF1EE]">{filtered.length}</strong>
        </span>
      </div>

      {/* Alphabetical list */}
      {grouped.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-6 py-12 text-center space-y-2">
          <div className="text-base font-semibold text-[#171C19] dark:text-[#EDF1EE]">
            {query ? 'Нікого не знайдено' : showExcluded ? 'Виключених записів немає' : 'Список порожній'}
          </div>
          <p className="text-sm text-[#525C56] dark:text-[#A3AFA7]">
            {query
              ? 'Спробуйте змінити запит — пошук працює за ПІБ, ІПН або датою народження.'
              : 'Натисніть «Додати особу», щоб створити нову картку за РНОКПП.'}
          </p>
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="mt-2 min-h-[44px] px-4 rounded-xl border border-[#DCE0DA] dark:border-[#2B332E] text-sm font-medium text-[#171C19] dark:text-[#EDF1EE]"
            >
              Скинути пошук
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] overflow-hidden">
          {grouped.map(({ letter, items }) => (
            <div key={letter}>
              <div className="px-4 py-1.5 bg-[#F4F5F2]/80 dark:bg-[#222824]/70 border-b border-[#DCE0DA] dark:border-[#2B332E] text-xs font-semibold text-[#525C56] dark:text-[#A3AFA7]">
                {letter}
              </div>
              <div className="divide-y divide-[#DCE0DA] dark:divide-[#2B332E]">
                {items.map((person) => {
                  const slot = slotByPerson.get(person.personKey);
                  const statusMeta = getStatusMeta(person.currentStatus);
                  return (
                    <button
                      key={person.personKey}
                      type="button"
                      onClick={() => onOpenPerson(person.personKey)}
                      className="w-full min-h-[64px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-black/[0.03] dark:hover:bg-white/[0.03] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#D98A2B]"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="text-[15px] font-semibold text-[#171C19] dark:text-[#EDF1EE] truncate">
                          {formatFullName(person)}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#525C56] dark:text-[#A3AFA7]">
                          <span>{person.rank}</span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{slot ? slot.positionTitle : person.isInDisposal ? 'У розпорядженні' : 'Поза штатом'}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{formatDateUa(person.birthDate)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {maskIdValue(person.idType, person.idValue, maskRnokpp)}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-xs font-medium ${
                            !person.isActive
                              ? 'text-[#78827B]'
                              : statusMeta.countsPresent
                                ? 'text-[#3C7350] dark:text-[#7EC196]'
                                : 'text-[#B86B14] dark:text-[#F0AE5B]'
                          }`}
                        >
                          {!person.isActive ? 'Викл.' : statusMeta.code === '+' ? 'В строю' : statusMeta.code}
                        </span>
                        <ChevronRight className="w-4 h-4 text-[#78827B]" aria-hidden="true" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
