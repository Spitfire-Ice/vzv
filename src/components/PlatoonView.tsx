import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Pencil,
  Plus,
  Trash2,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import type { Person, PlatoonMeta, UnitGroup, UnitSlot } from '../types';
import { calculateStrengthSummary, formatFullName, getLocationMeta, getStatusMeta } from '../utils/rnokpp';

interface PlatoonViewProps {
  platoon: PlatoonMeta;
  groups: UnitGroup[];
  slots: UnitSlot[];
  persons: Person[];
  showStatusDot: boolean;
  isEditMode: boolean;
  onToggleEditMode: () => void;
  onRenamePlatoon: (title: string) => void;
  onAddGroup: (title: string) => void;
  onRenameGroup: (groupId: string, title: string) => void;
  onMoveGroup: (groupId: string, dir: -1 | 1) => void;
  onDeleteGroup: (groupId: string) => void;
  onAddSlot: (groupId: string, slot: { positionTitle: string; positionIndex: string; shpk: string; vos: string; tariffGrade: number | null }) => void;
  onUpdateSlot: (slotId: string, patch: { positionTitle: string; positionIndex: string; shpk: string; vos: string; tariffGrade: number | null }) => void;
  onMoveSlot: (slotId: string, dir: -1 | 1) => void;
  onDeleteSlot: (slotId: string) => void;
  onReleaseSlotPerson: (slotId: string) => void;
  onOpenPerson: (personKey: string) => void;
  onOpenAssignSlot: (slot: UnitSlot) => void;
}

export function PlatoonView({
  platoon,
  groups,
  slots,
  persons,
  showStatusDot,
  isEditMode,
  onToggleEditMode,
  onRenamePlatoon,
  onAddGroup,
  onRenameGroup,
  onMoveGroup,
  onDeleteGroup,
  onAddSlot,
  onUpdateSlot,
  onMoveSlot,
  onDeleteSlot,
  onReleaseSlotPerson,
  onOpenPerson,
  onOpenAssignSlot,
}: PlatoonViewProps) {
  const [newGroupTitle, setNewGroupTitle] = useState('');
  const [addingSlotGroupId, setAddingSlotGroupId] = useState<string | null>(null);
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);
  const [slotForm, setSlotForm] = useState({
    positionTitle: '',
    positionIndex: '',
    shpk: 'Солдат',
    vos: '100915',
    tariffGrade: '4',
  });
  const [editingPlatoonName, setEditingPlatoonName] = useState(platoon.title);
  const [renamingGroupId, setRenamingGroupId] = useState<string | null>(null);
  const [renamingGroupTitle, setRenamingGroupTitle] = useState('');

  const personMap = new Map(persons.map((p) => [p.personKey, p]));
  const sortedGroups = [...groups].sort((a, b) => a.sortOrder - b.sortOrder);
  const summary = calculateStrengthSummary(persons, slots);

  const openAddSlot = (groupId: string) => {
    setEditingSlotId(null);
    setAddingSlotGroupId(groupId);
    setSlotForm({
      positionTitle: '',
      positionIndex: `0004${String(slots.length + 31).padStart(2, '0')}`,
      shpk: 'Солдат',
      vos: '100915',
      tariffGrade: '4',
    });
  };

  const openEditSlot = (slot: UnitSlot) => {
    setAddingSlotGroupId(null);
    setEditingSlotId(slot.slotId);
    setSlotForm({
      positionTitle: slot.positionTitle,
      positionIndex: slot.positionIndex,
      shpk: slot.shpk,
      vos: slot.vos,
      tariffGrade: slot.tariffGrade !== null ? String(slot.tariffGrade) : '',
    });
  };

  const handleSaveSlot = (groupId: string) => {
    if (!slotForm.positionTitle.trim()) return;
    const tariff = slotForm.tariffGrade.trim() ? Number(slotForm.tariffGrade) : null;
    if (editingSlotId) {
      onUpdateSlot(editingSlotId, {
        positionTitle: slotForm.positionTitle.trim(),
        positionIndex: slotForm.positionIndex.trim(),
        shpk: slotForm.shpk.trim(),
        vos: slotForm.vos.trim(),
        tariffGrade: Number.isFinite(tariff) ? tariff : null,
      });
      setEditingSlotId(null);
    } else {
      onAddSlot(groupId, {
        positionTitle: slotForm.positionTitle.trim(),
        positionIndex: slotForm.positionIndex.trim(),
        shpk: slotForm.shpk.trim(),
        vos: slotForm.vos.trim(),
        tariffGrade: Number.isFinite(tariff) ? tariff : null,
      });
      setAddingSlotGroupId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Compact unboxed summary row (clean typographic separators, zero pills) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-[#525C56] dark:text-[#A3AFA7] tabular-nums">
          <span>
            По штату <strong className="font-semibold text-[#171C19] dark:text-[#EDF1EE]">{summary.slotsTotal}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            По списку <strong className="font-semibold text-[#171C19] dark:text-[#EDF1EE]">{summary.listedTotal}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            В строю <strong className="font-semibold text-[#3C7350] dark:text-[#7EC196]">{summary.presentCount}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Відсутні <strong className="font-semibold text-[#B86B14] dark:text-[#F0AE5B]">{summary.absentCount}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Вакант <strong className="font-semibold text-[#171C19] dark:text-[#EDF1EE]">{summary.slotsVacant}</strong>
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            setAddingSlotGroupId(null);
            setEditingSlotId(null);
            setRenamingGroupId(null);
            setEditingPlatoonName(platoon.title);
            onToggleEditMode();
          }}
          className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
            isEditMode
              ? 'bg-[#B86B14] dark:bg-[#D98A2B] text-white dark:text-[#111412] hover:opacity-90'
              : 'bg-white dark:bg-[#1A1F1C] text-[#171C19] dark:text-[#EDF1EE] border border-[#DCE0DA] dark:border-[#2B332E] hover:bg-black/5 dark:hover:bg-white/5'
          }`}
        >
          {isEditMode ? <Check className="w-4 h-4" /> : <Pencil className="w-4 h-4" />}
          <span>{isEditMode ? 'Готово' : 'Редагувати структуру'}</span>
        </button>
      </div>

      {/* Edit mode platoon header controls */}
      {isEditMode && (
        <section className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] p-4 space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1">
              <label htmlFor="platoon-title-input" className="block text-xs font-medium text-[#525C56] dark:text-[#A3AFA7] mb-1">
                Назва взводу
              </label>
              <div className="flex gap-2">
                <input
                  id="platoon-title-input"
                  type="text"
                  value={editingPlatoonName}
                  onChange={(e) => setEditingPlatoonName(e.target.value)}
                  className="flex-1 min-h-[44px] rounded-xl bg-[#F4F5F2] dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D98A2B]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (editingPlatoonName.trim()) onRenamePlatoon(editingPlatoonName.trim());
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-[#171C19] dark:bg-[#EDF1EE] text-white dark:text-[#111412] text-sm font-medium whitespace-nowrap"
                >
                  Зберегти
                </button>
              </div>
            </div>

            <div className="flex-1">
              <label htmlFor="new-group-title" className="block text-xs font-medium text-[#525C56] dark:text-[#A3AFA7] mb-1">
                Додати нову групу / відділення
              </label>
              <div className="flex gap-2">
                <input
                  id="new-group-title"
                  type="text"
                  placeholder="Напр.: 3 відділення"
                  value={newGroupTitle}
                  onChange={(e) => setNewGroupTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newGroupTitle.trim()) {
                      onAddGroup(newGroupTitle.trim());
                      setNewGroupTitle('');
                    }
                  }}
                  className="flex-1 min-h-[44px] rounded-xl bg-[#F4F5F2] dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE] placeholder:text-[#78827B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D98A2B]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newGroupTitle.trim()) return;
                    onAddGroup(newGroupTitle.trim());
                    setNewGroupTitle('');
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-[#B86B14] dark:bg-[#D98A2B] text-white dark:text-[#111412] text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>Додати</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Groups grid: single column on mobile matching the sketch, spacious 2-3 col grid on desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
        {sortedGroups.map((group, groupIdx) => {
          const groupSlots = slots
            .filter((s) => s.groupId === group.groupId)
            .sort((a, b) => a.sortOrder - b.sortOrder);

          return (
            <section
              key={group.groupId}
              className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] overflow-hidden"
            >
              {/* Group header */}
              <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#DCE0DA] dark:border-[#2B332E]">
                {renamingGroupId === group.groupId ? (
                  <div className="flex items-center gap-2 flex-1">
                    <input
                      type="text"
                      aria-label="Нова назва групи"
                      value={renamingGroupTitle}
                      onChange={(e) => setRenamingGroupTitle(e.target.value)}
                      className="flex-1 min-h-[40px] rounded-lg bg-[#F4F5F2] dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] px-2.5 text-sm font-semibold text-[#171C19] dark:text-[#EDF1EE]"
                      autoFocus
                    />
                    <button
                      type="button"
                      aria-label="Зберегти назву групи"
                      onClick={() => {
                        if (renamingGroupTitle.trim()) onRenameGroup(group.groupId, renamingGroupTitle.trim());
                        setRenamingGroupId(null);
                      }}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-[#B86B14] dark:bg-[#D98A2B] text-white dark:text-[#111412]"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Скасувати перейменування"
                      onClick={() => setRenamingGroupId(null)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#525C56] dark:text-[#A3AFA7]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="min-w-0">
                      <h2 className="text-base font-semibold text-[#171C19] dark:text-[#EDF1EE] truncate">
                        {group.title}
                      </h2>
                    </div>

                    {isEditMode ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          aria-label={`Перемістити "${group.title}" вгору`}
                          disabled={groupIdx === 0}
                          onClick={() => onMoveGroup(group.groupId, -1)}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#525C56] dark:text-[#A3AFA7] hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-30"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Перемістити "${group.title}" вниз`}
                          disabled={groupIdx === sortedGroups.length - 1}
                          onClick={() => onMoveGroup(group.groupId, 1)}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#525C56] dark:text-[#A3AFA7] hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-30"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Перейменувати "${group.title}"`}
                          onClick={() => {
                            setRenamingGroupId(group.groupId);
                            setRenamingGroupTitle(group.title);
                          }}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#525C56] dark:text-[#A3AFA7] hover:bg-black/5 dark:hover:bg-white/5"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        {groupSlots.length === 0 && (
                          <button
                            type="button"
                            aria-label={`Видалити порожню групу "${group.title}"`}
                            onClick={() => onDeleteGroup(group.groupId)}
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#C95046] hover:bg-[#C95046]/10"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ) : (
                      <span className="text-xs font-mono tabular-nums text-[#525C56] dark:text-[#A3AFA7] shrink-0">
                        {groupSlots.filter((s) => s.assignedPersonKey).length}/{groupSlots.length}
                      </span>
                    )}
                  </>
                )}
              </div>

              {/* Slot rows separated by crisp hairlines (single elevation depth) */}
              <div className="divide-y divide-[#DCE0DA] dark:divide-[#2B332E]">
                {groupSlots.length === 0 && (
                  <div className="px-4 py-6 text-sm text-[#525C56] dark:text-[#A3AFA7] text-center">
                    Посади ще не додані
                  </div>
                )}

                {groupSlots.map((slot, slotIdx) => {
                  const person = slot.assignedPersonKey ? personMap.get(slot.assignedPersonKey) : undefined;
                  const statusMeta = person ? getStatusMeta(person.currentStatus) : null;
                  const locationMeta = person ? getLocationMeta(person.currentLocation) : null;

                  if (isEditMode && editingSlotId === slot.slotId) {
                    return (
                      <div key={slot.slotId} className="p-4 bg-[#F4F5F2] dark:bg-[#222824] space-y-3">
                        <div className="text-xs font-semibold text-[#171C19] dark:text-[#EDF1EE]">
                          Редагування посади
                        </div>
                        <input
                          type="text"
                          aria-label="Назва посади"
                          placeholder="Назва посади"
                          value={slotForm.positionTitle}
                          onChange={(e) => setSlotForm((f) => ({ ...f, positionTitle: e.target.value }))}
                          className="w-full min-h-[44px] rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE]"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            aria-label="Індекс посади"
                            placeholder="Індекс"
                            value={slotForm.positionIndex}
                            onChange={(e) => setSlotForm((f) => ({ ...f, positionIndex: e.target.value }))}
                            className="min-h-[44px] rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-xs font-mono text-[#171C19] dark:text-[#EDF1EE]"
                          />
                          <input
                            type="text"
                            aria-label="ШПК"
                            placeholder="ШПК"
                            value={slotForm.shpk}
                            onChange={(e) => setSlotForm((f) => ({ ...f, shpk: e.target.value }))}
                            className="min-h-[44px] rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-xs text-[#171C19] dark:text-[#EDF1EE]"
                          />
                          <input
                            type="text"
                            aria-label="ВОС"
                            placeholder="ВОС"
                            value={slotForm.vos}
                            onChange={(e) => setSlotForm((f) => ({ ...f, vos: e.target.value }))}
                            className="min-h-[44px] rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-xs font-mono text-[#171C19] dark:text-[#EDF1EE]"
                          />
                          <input
                            type="number"
                            aria-label="Тарифний розряд"
                            placeholder="Тариф"
                            value={slotForm.tariffGrade}
                            onChange={(e) => setSlotForm((f) => ({ ...f, tariffGrade: e.target.value }))}
                            className="min-h-[44px] rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-xs font-mono text-[#171C19] dark:text-[#EDF1EE]"
                          />
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleSaveSlot(group.groupId)}
                            className="flex-1 min-h-[44px] rounded-lg bg-[#B86B14] dark:bg-[#D98A2B] text-white dark:text-[#111412] text-sm font-semibold"
                          >
                            Зберегти
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingSlotId(null)}
                            className="min-h-[44px] px-4 rounded-lg border border-[#DCE0DA] dark:border-[#2B332E] text-sm text-[#525C56] dark:text-[#A3AFA7]"
                          >
                            Скасувати
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div key={slot.slotId} className="px-4 py-3">
                      {!isEditMode ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (person) {
                              onOpenPerson(person.personKey);
                            } else {
                              onOpenAssignSlot(slot);
                            }
                          }}
                          className="w-full min-h-[48px] text-left flex flex-col justify-center gap-0.5 rounded-lg hover:bg-black/[0.03] dark:hover:bg-white/[0.03] -mx-2 px-2 py-1 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D98A2B]"
                        >
                          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                            <span className="text-xs font-medium text-[#525C56] dark:text-[#A3AFA7]">
                              {slot.positionTitle}
                            </span>
                            {((showStatusDot && statusMeta) || locationMeta) && (
                              <span className="inline-flex flex-wrap items-baseline gap-x-1.5 text-[11px] font-medium shrink-0">
                                {showStatusDot && statusMeta && (
                                  <span
                                    className={
                                      statusMeta.countsPresent
                                        ? 'text-[#3C7350] dark:text-[#7EC196]'
                                        : 'text-[#B86B14] dark:text-[#F0AE5B]'
                                    }
                                  >
                                    {statusMeta.code === '+' ? 'В строю' : statusMeta.code}
                                  </span>
                                )}
                                {showStatusDot && statusMeta && locationMeta && (
                                  <span aria-hidden="true" className="text-[#9AA39C] dark:text-[#66726A]">
                                    ·
                                  </span>
                                )}
                                {locationMeta && (
                                  <span className="text-[#525C56] dark:text-[#A3AFA7]">
                                    {locationMeta.label}
                                  </span>
                                )}
                              </span>
                            )}
                          </div>
                          <div
                            className={`text-[15px] leading-snug font-semibold truncate ${
                              person
                                ? 'text-[#171C19] dark:text-[#EDF1EE]'
                                : 'text-[#78827B] dark:text-[#7B877F] font-normal italic'
                            }`}
                          >
                            {person ? formatFullName(person) : 'Вакант — натисніть для призначення'}
                          </div>
                        </button>
                      ) : (
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs text-[#525C56] dark:text-[#A3AFA7] truncate">
                                {slot.positionTitle}
                                {slot.positionIndex ? ` · ${slot.positionIndex}` : ''}
                              </div>
                              <div className="text-sm font-semibold text-[#171C19] dark:text-[#EDF1EE] truncate">
                                {person ? formatFullName(person) : 'Вакант'}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1">
                            <button
                              type="button"
                              aria-label={`Перемістити "${slot.positionTitle}" вгору`}
                              disabled={slotIdx === 0}
                              onClick={() => onMoveSlot(slot.slotId, -1)}
                              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-[#F4F5F2] dark:bg-[#222824] text-[#525C56] dark:text-[#A3AFA7] disabled:opacity-30"
                            >
                              <ArrowUp className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Перемістити "${slot.positionTitle}" вниз`}
                              disabled={slotIdx === groupSlots.length - 1}
                              onClick={() => onMoveSlot(slot.slotId, 1)}
                              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-[#F4F5F2] dark:bg-[#222824] text-[#525C56] dark:text-[#A3AFA7] disabled:opacity-30"
                            >
                              <ArrowDown className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Редагувати "${slot.positionTitle}"`}
                              onClick={() => openEditSlot(slot)}
                              className="min-h-[40px] px-3 flex items-center gap-1.5 rounded-lg bg-[#F4F5F2] dark:bg-[#222824] text-xs font-medium text-[#171C19] dark:text-[#EDF1EE]"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Змінити</span>
                            </button>
                            {person ? (
                              <button
                                type="button"
                                aria-label={`Зняти з посади "${slot.positionTitle}"`}
                                onClick={() => onReleaseSlotPerson(slot.slotId)}
                                className="min-h-[40px] px-3 flex items-center gap-1.5 rounded-lg bg-[#F4F5F2] dark:bg-[#222824] text-xs font-medium text-[#B86B14] dark:text-[#F0AE5B]"
                              >
                                <UserMinus className="w-3.5 h-3.5" />
                                <span>Зняти</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                aria-label={`Призначити на "${slot.positionTitle}"`}
                                onClick={() => onOpenAssignSlot(slot)}
                                className="min-h-[40px] px-3 flex items-center gap-1.5 rounded-lg bg-[#F4F5F2] dark:bg-[#222824] text-xs font-medium text-[#3C7350] dark:text-[#7EC196]"
                              >
                                <UserPlus className="w-3.5 h-3.5" />
                                <span>Призначити</span>
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label={`Видалити посаду "${slot.positionTitle}"`}
                              onClick={() => onDeleteSlot(slot.slotId)}
                              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#C95046] hover:bg-[#C95046]/10 ml-auto"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Add slot inline form / button in Edit Mode */}
                {isEditMode && (
                  <div className="p-3">
                    {addingSlotGroupId === group.groupId ? (
                      <div className="p-3 rounded-xl bg-[#F4F5F2] dark:bg-[#222824] space-y-2.5">
                        <div className="text-xs font-semibold text-[#171C19] dark:text-[#EDF1EE]">
                          Нова посада в «{group.title}»
                        </div>
                        <input
                          type="text"
                          aria-label="Назва нової посади"
                          placeholder="Напр.: Кулеметник"
                          value={slotForm.positionTitle}
                          onChange={(e) => setSlotForm((f) => ({ ...f, positionTitle: e.target.value }))}
                          className="w-full min-h-[44px] rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE]"
                          autoFocus
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            aria-label="Індекс нової посади"
                            placeholder="Індекс посади"
                            value={slotForm.positionIndex}
                            onChange={(e) => setSlotForm((f) => ({ ...f, positionIndex: e.target.value }))}
                            className="min-h-[44px] rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-xs font-mono text-[#171C19] dark:text-[#EDF1EE]"
                          />
                          <input
                            type="text"
                            aria-label="ШПК нової посади"
                            placeholder="ШПК"
                            value={slotForm.shpk}
                            onChange={(e) => setSlotForm((f) => ({ ...f, shpk: e.target.value }))}
                            className="min-h-[44px] rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-xs text-[#171C19] dark:text-[#EDF1EE]"
                          />
                          <input
                            type="text"
                            aria-label="ВОС нової посади"
                            placeholder="ВОС"
                            value={slotForm.vos}
                            onChange={(e) => setSlotForm((f) => ({ ...f, vos: e.target.value }))}
                            className="min-h-[44px] rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-xs font-mono text-[#171C19] dark:text-[#EDF1EE]"
                          />
                          <input
                            type="number"
                            aria-label="Тариф нової посади"
                            placeholder="Тариф"
                            value={slotForm.tariffGrade}
                            onChange={(e) => setSlotForm((f) => ({ ...f, tariffGrade: e.target.value }))}
                            className="min-h-[44px] rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-xs font-mono text-[#171C19] dark:text-[#EDF1EE]"
                          />
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleSaveSlot(group.groupId)}
                            className="flex-1 min-h-[44px] rounded-lg bg-[#B86B14] dark:bg-[#D98A2B] text-white dark:text-[#111412] text-sm font-semibold"
                          >
                            Додати посаду
                          </button>
                          <button
                            type="button"
                            onClick={() => setAddingSlotGroupId(null)}
                            className="min-h-[44px] px-4 rounded-lg border border-[#DCE0DA] dark:border-[#2B332E] text-sm text-[#525C56] dark:text-[#A3AFA7]"
                          >
                            Скасувати
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openAddSlot(group.groupId)}
                        className="w-full min-h-[44px] rounded-xl border border-dashed border-[#C7CDC5] dark:border-[#39433D] text-xs font-medium text-[#525C56] dark:text-[#A3AFA7] hover:text-[#171C19] dark:hover:text-[#EDF1EE] hover:border-[#D98A2B] flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Додати посаду</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
