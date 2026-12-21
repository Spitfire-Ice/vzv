import { useState } from 'react';
import { X } from 'lucide-react';
import type { Person, UnitSlot } from '../types';
import { formatDateUa, formatFullName, sortPersonsAlphabetically } from '../utils/rnokpp';

interface AssignSlotModalProps {
  slot: UnitSlot;
  persons: Person[];
  slots: UnitSlot[];
  onClose: () => void;
  onAssign: (slotId: string, personKey: string, orderRef: string) => void;
}

export function AssignSlotModal({
  slot,
  persons,
  slots,
  onClose,
  onAssign,
}: AssignSlotModalProps) {
  const [orderRef, setOrderRef] = useState('');
  const assignedKeys = new Set(slots.map((s) => s.assignedPersonKey).filter(Boolean) as string[]);
  const candidates = sortPersonsAlphabetically(persons.filter((p) => p.isActive));

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-label="Призначити на посаду">
      <button type="button" aria-label="Закрити вікно" className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" onClick={onClose} />

      <div className="relative z-10 w-full max-w-md max-h-[85vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#F4F5F2] dark:bg-[#171C19] border border-[#DCE0DA] dark:border-[#2B332E] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 h-14 border-b border-[#DCE0DA] dark:border-[#2B332E] shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[#171C19] dark:text-[#EDF1EE] truncate">
              Призначити: {slot.positionTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити вікно призначення"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#525C56] dark:text-[#A3AFA7]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-[#DCE0DA] dark:border-[#2B332E]">
          <label htmlFor="assign-order-ref" className="block text-xs font-medium text-[#525C56] dark:text-[#A3AFA7] mb-1">
            Наказ-підстава (необов’язково для чернетки)
          </label>
          <input
            id="assign-order-ref"
            type="text"
            placeholder="Напр.: Наказ по о/с № 54-ОС"
            value={orderRef}
            onChange={(e) => setOrderRef(e.target.value)}
            className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE]"
          />
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#DCE0DA] dark:divide-[#2B332E]">
          {candidates.map((person) => {
            const isAssigned = assignedKeys.has(person.personKey);
            return (
              <button
                key={person.personKey}
                type="button"
                onClick={() => onAssign(slot.slotId, person.personKey, orderRef.trim())}
                className="w-full min-h-[56px] px-5 py-3 text-left flex items-center justify-between gap-3 hover:bg-black/[0.04] dark:hover:bg-white/[0.04] transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#171C19] dark:text-[#EDF1EE] truncate">
                    {formatFullName(person)}
                  </div>
                  <div className="text-xs text-[#525C56] dark:text-[#A3AFA7]">
                    {person.rank} · {formatDateUa(person.birthDate)}
                  </div>
                </div>
                <span className="text-xs font-medium text-[#525C56] dark:text-[#A3AFA7] whitespace-nowrap">
                  {isAssigned ? 'Перевести' : 'Призначити'}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
