import { useEffect, useState } from 'react';
import { Menu, RotateCcw } from 'lucide-react';
import type { AppSettings, AppState, LeaveRecord, LeaveStatus, MainPage, Person, UnitSlot } from './types';
import { createSeedState } from './data/seed';
import { BurgerDrawer } from './components/BurgerDrawer';
import { PlatoonView } from './components/PlatoonView';
import { PersonnelView } from './components/PersonnelView';
import { LeavesView } from './components/LeavesView';
import { PersonCardModal, type CardTab } from './components/PersonCardModal';
import { AddPersonModal } from './components/AddPersonModal';
import { AssignSlotModal } from './components/AssignSlotModal';
import {
  DbLoginModal,
  LockScreen,
  PanicWipeModal,
  SettingsModal,
  SyncUploadModal,
} from './components/ActionModals';
import { formatLeaveDaysBreakdown } from './utils/leaves';

const STORAGE_KEY = 'platoon_app_prototype_v2';

function loadInitialState(): AppState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      if (parsed && parsed.platoon && Array.isArray(parsed.groups) && Array.isArray(parsed.persons)) {
        return {
          ...parsed,
          persons: parsed.persons.map((p) => ({
            ...p,
            leaves: Array.isArray(p.leaves) ? p.leaves : [],
          })),
        };
      }
    }
  } catch {
    // Ignore storage read failures and fall back to synthetic seed.
  }
  return createSeedState();
}

export default function App() {
  const [state, setState] = useState<AppState>(() => loadInitialState());
  const [activePage, setActivePage] = useState<MainPage>('platoon');
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [selectedPersonKey, setSelectedPersonKey] = useState<string | null>(null);
  const [selectedPersonInitialTab, setSelectedPersonInitialTab] = useState<CardTab>('overview');
  const [assigningSlot, setAssigningSlot] = useState<UnitSlot | null>(null);
  const [isAddPersonOpen, setIsAddPersonOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isDbLoginOpen, setIsDbLoginOpen] = useState(false);
  const [isSyncOpen, setIsSyncOpen] = useState(false);
  const [isWipeOpen, setIsWipeOpen] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [isWiped, setIsWiped] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (state.settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.settings.theme]);

  useEffect(() => {
    if (isWiped) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors in restricted sandboxes.
    }
  }, [state, isWiped]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (isWipeOpen) setIsWipeOpen(false);
      else if (isSyncOpen) setIsSyncOpen(false);
      else if (isDbLoginOpen) setIsDbLoginOpen(false);
      else if (isSettingsOpen) setIsSettingsOpen(false);
      else if (assigningSlot) setAssigningSlot(null);
      else if (isAddPersonOpen) setIsAddPersonOpen(false);
      else if (selectedPersonKey) setSelectedPersonKey(null);
      else if (isDrawerOpen) setIsDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isWipeOpen,
    isSyncOpen,
    isDbLoginOpen,
    isSettingsOpen,
    assigningSlot,
    isAddPersonOpen,
    selectedPersonKey,
    isDrawerOpen,
  ]);

  const showToast = (msg: string) => setToast(msg);

  const pushEvent = (
    prev: AppState,
    eventType: string,
    entityType: string,
    summary: string,
    personKey: string | null = null,
  ) => {
    const nextSeq = prev.outbox.length > 0 ? Math.max(...prev.outbox.map((e) => e.seqNo)) + 1 : 1;
    return [
      ...prev.outbox,
      {
        eventId: `01950000-0000-7000-8000-${String(Date.now()).slice(-12).padStart(12, '0')}`,
        seqNo: nextSeq,
        eventType,
        entityType,
        summary,
        personKey,
        timestampClient: new Date().toISOString(),
        status: 'PENDING' as const,
      },
    ];
  };

  const openPerson = (personKey: string, initialTab: CardTab = 'overview') => {
    setSelectedPersonInitialTab(initialTab);
    setSelectedPersonKey(personKey);
  };

  const handleAddLeave = (personKey: string, payload: Omit<LeaveRecord, 'id' | 'createdAt'>) => {
    const now = new Date().toISOString();
    const newLeave: LeaveRecord = {
      ...payload,
      id: `lv-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      createdAt: now,
    };
    const eventType = payload.status === 'ACTIVE' ? 'LEAVE_STARTED' : 'LEAVE_PLANNED';
    setState((prev) => {
      const target = prev.persons.find((p) => p.personKey === personKey);
      const summary = `Відпустка ${target?.lastName ?? ''} (${payload.year}): ${formatLeaveDaysBreakdown(payload)}`;
      return {
        ...prev,
        persons: prev.persons.map((p) => {
          if (p.personKey !== personKey) return p;
          const nextLeaves = [...(Array.isArray(p.leaves) ? p.leaves : []), newLeave];
          return {
            ...p,
            leaves: nextLeaves,
            currentStatus: payload.status === 'ACTIVE' ? 'від' : p.currentStatus,
            onRations: payload.status === 'ACTIVE' ? false : p.onRations,
            updatedAt: now,
          };
        }),
        outbox: pushEvent(prev, eventType, 'LEAVE', summary, personKey),
      };
    });
    showToast(payload.status === 'ACTIVE' ? 'Відпустку розпочато' : 'Відпустку заплановано');
  };

  const handleUpdateLeaveStatus = (personKey: string, leaveId: string, nextStatus: LeaveStatus) => {
    const now = new Date().toISOString();
    const eventType =
      nextStatus === 'ACTIVE'
        ? 'LEAVE_STARTED'
        : nextStatus === 'COMPLETED'
          ? 'LEAVE_COMPLETED'
          : nextStatus === 'CANCELLED'
            ? 'LEAVE_CANCELLED'
            : 'LEAVE_PLANNED';

    setState((prev) => {
      const target = prev.persons.find((p) => p.personKey === personKey);
      const summary = `Статус відпустки ${target?.lastName ?? ''} → ${nextStatus}`;
      return {
        ...prev,
        persons: prev.persons.map((p) => {
          if (p.personKey !== personKey) return p;
          const nextLeaves = (Array.isArray(p.leaves) ? p.leaves : []).map((l) =>
            l.id === leaveId ? { ...l, status: nextStatus } : l,
          );
          const hasOtherActive = nextLeaves.some((l) => l.status === 'ACTIVE');
          let nextCurrentStatus = p.currentStatus;
          let nextOnRations = p.onRations;
          if (nextStatus === 'ACTIVE') {
            nextCurrentStatus = 'від';
            nextOnRations = false;
          } else if (
            (nextStatus === 'COMPLETED' || nextStatus === 'CANCELLED') &&
            !hasOtherActive &&
            p.currentStatus === 'від'
          ) {
            nextCurrentStatus = '+';
            nextOnRations = true;
          }
          return {
            ...p,
            leaves: nextLeaves,
            currentStatus: nextCurrentStatus,
            onRations: nextOnRations,
            updatedAt: now,
          };
        }),
        outbox: pushEvent(prev, eventType, 'LEAVE', summary, personKey),
      };
    });
    showToast('Статус відпустки оновлено');
  };

  const handleDeleteLeave = (personKey: string, leaveId: string) => {
    const now = new Date().toISOString();
    setState((prev) => {
      const target = prev.persons.find((p) => p.personKey === personKey);
      return {
        ...prev,
        persons: prev.persons.map((p) => {
          if (p.personKey !== personKey) return p;
          return {
            ...p,
            leaves: (Array.isArray(p.leaves) ? p.leaves : []).filter((l) => l.id !== leaveId),
            updatedAt: now,
          };
        }),
        outbox: pushEvent(
          prev,
          'LEAVE_DELETED',
          'LEAVE',
          `Видалено чернетку відпустки (${target?.lastName ?? ''})`,
          personKey,
        ),
      };
    });
    showToast('Чернетку відпустки видалено');
  };

  const pendingCount = state.outbox.filter((e) => e.status === 'PENDING').length;
  const selectedPerson = selectedPersonKey
    ? state.persons.find((p) => p.personKey === selectedPersonKey) ?? null
    : null;
  const selectedPersonSlot = selectedPersonKey
    ? state.slots.find((s) => s.assignedPersonKey === selectedPersonKey)
    : undefined;

  if (isLocked) {
    return <LockScreen onUnlock={() => setIsLocked(false)} />;
  }

  if (isWiped) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 bg-[#F4F5F2] dark:bg-[#111412]">
        <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] p-6 text-center space-y-4">
          <h1 className="text-lg font-bold text-[#171C19] dark:text-[#EDF1EE]">Усі дані видалено</h1>
          <p className="text-sm text-[#525C56] dark:text-[#A3AFA7]">
            Локальне сховище очищено (імітація Crypto-shredding).
          </p>
          <button
            type="button"
            onClick={() => {
              const fresh = createSeedState();
              setState(fresh);
              setIsWiped(false);
              setActivePage('platoon');
              setIsEditMode(false);
              showToast('Демо-дані відновлено');
            }}
            className="w-full min-h-[48px] rounded-xl bg-[#B86B14] dark:bg-[#D98A2B] text-white dark:text-[#111412] text-sm font-semibold flex items-center justify-center gap-2"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Завантажити демо-дані</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F5F2] dark:bg-[#111412] text-[#171C19] dark:text-[#EDF1EE]">
      {/* Compact single-row top bar (56px, well under 15% mobile sticky cap) */}
      <header className="sticky top-0 z-30 h-14 bg-[#F4F5F2]/90 dark:bg-[#111412]/90 backdrop-blur-md border-b border-[#DCE0DA] dark:border-[#2B332E]">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <h1 className="text-lg sm:text-xl font-bold tracking-tight text-[#171C19] dark:text-[#EDF1EE] truncate">
            {activePage === 'platoon'
              ? state.platoon.title
              : activePage === 'personnel'
                ? 'О/С'
                : 'Контроль відпусток'}
          </h1>

          <button
            type="button"
            onClick={() => setIsDrawerOpen(true)}
            aria-label="Відкрити бургер меню"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-full border border-[#DCE0DA] dark:border-[#2B332E] bg-white dark:bg-[#1A1F1C] text-[#171C19] dark:text-[#EDF1EE] hover:bg-black/5 dark:hover:bg-white/5 transition-colors shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-5 pb-12">
        {activePage === 'platoon' ? (
          <PlatoonView
            platoon={state.platoon}
            groups={state.groups}
            slots={state.slots}
            persons={state.persons}
            showStatusDot={state.settings.showStatusDotOnPlatoon}
            isEditMode={isEditMode}
            onToggleEditMode={() => setIsEditMode((v) => !v)}
            onRenamePlatoon={(title) => {
              setState((prev) => ({
                ...prev,
                platoon: { ...prev.platoon, title },
                outbox: pushEvent(prev, 'PLATOON_RENAMED', 'PLATOON', `Перейменовано взвод → ${title}`),
              }));
              showToast('Назву взводу оновлено');
            }}
            onAddGroup={(title) => {
              setState((prev) => {
                const maxOrder = prev.groups.reduce((m, g) => Math.max(m, g.sortOrder), -1);
                return {
                  ...prev,
                  groups: [
                    ...prev.groups,
                    { groupId: `grp-${Date.now()}`, title, groupKind: 'SQUAD', sortOrder: maxOrder + 1 },
                  ],
                  outbox: pushEvent(prev, 'UNIT_GROUP_CREATED', 'UNIT_GROUP', `Додано групу «${title}»`),
                };
              });
              showToast(`Додано групу «${title}»`);
            }}
            onRenameGroup={(groupId, title) => {
              setState((prev) => ({
                ...prev,
                groups: prev.groups.map((g) => (g.groupId === groupId ? { ...g, title } : g)),
                outbox: pushEvent(prev, 'UNIT_GROUP_UPDATED', 'UNIT_GROUP', `Перейменовано групу → «${title}»`),
              }));
            }}
            onMoveGroup={(groupId, dir) => {
              setState((prev) => {
                const sorted = [...prev.groups].sort((a, b) => a.sortOrder - b.sortOrder);
                const idx = sorted.findIndex((g) => g.groupId === groupId);
                const targetIdx = idx + dir;
                if (idx < 0 || targetIdx < 0 || targetIdx >= sorted.length) return prev;
                [sorted[idx], sorted[targetIdx]] = [sorted[targetIdx], sorted[idx]];
                const reindexed = sorted.map((g, i) => ({ ...g, sortOrder: i }));
                return {
                  ...prev,
                  groups: reindexed,
                  outbox: pushEvent(prev, 'UNIT_GROUP_REORDERED', 'UNIT_GROUP', 'Змінено порядок груп взводу'),
                };
              });
            }}
            onDeleteGroup={(groupId) => {
              setState((prev) => {
                const hasSlots = prev.slots.some((s) => s.groupId === groupId);
                if (hasSlots) return prev;
                const target = prev.groups.find((g) => g.groupId === groupId);
                return {
                  ...prev,
                  groups: prev.groups.filter((g) => g.groupId !== groupId),
                  outbox: pushEvent(prev, 'UNIT_GROUP_ARCHIVED', 'UNIT_GROUP', `Видалено групу «${target?.title ?? ''}»`),
                };
              });
            }}
            onAddSlot={(groupId, slotData) => {
              setState((prev) => {
                const siblings = prev.slots.filter((s) => s.groupId === groupId);
                const maxOrder = siblings.reduce((m, s) => Math.max(m, s.sortOrder), -1);
                return {
                  ...prev,
                  slots: [
                    ...prev.slots,
                    {
                      slotId: `slot-${Date.now()}`,
                      groupId,
                      ...slotData,
                      assignedPersonKey: null,
                      sortOrder: maxOrder + 1,
                    },
                  ],
                  outbox: pushEvent(prev, 'UNIT_SLOT_CREATED', 'UNIT_SLOT', `Додано посаду «${slotData.positionTitle}»`),
                };
              });
              showToast(`Додано посаду «${slotData.positionTitle}»`);
            }}
            onUpdateSlot={(slotId, patch) => {
              setState((prev) => ({
                ...prev,
                slots: prev.slots.map((s) => (s.slotId === slotId ? { ...s, ...patch } : s)),
                outbox: pushEvent(prev, 'UNIT_SLOT_UPDATED', 'UNIT_SLOT', `Оновлено посаду «${patch.positionTitle}»`),
              }));
              showToast('Посаду оновлено');
            }}
            onMoveSlot={(slotId, dir) => {
              setState((prev) => {
                const target = prev.slots.find((s) => s.slotId === slotId);
                if (!target) return prev;
                const siblings = prev.slots
                  .filter((s) => s.groupId === target.groupId)
                  .sort((a, b) => a.sortOrder - b.sortOrder);
                const idx = siblings.findIndex((s) => s.slotId === slotId);
                const swapIdx = idx + dir;
                if (idx < 0 || swapIdx < 0 || swapIdx >= siblings.length) return prev;
                [siblings[idx], siblings[swapIdx]] = [siblings[swapIdx], siblings[idx]];
                const orderMap = new Map(siblings.map((s, i) => [s.slotId, i]));
                return {
                  ...prev,
                  slots: prev.slots.map((s) =>
                    orderMap.has(s.slotId) ? { ...s, sortOrder: orderMap.get(s.slotId)! } : s,
                  ),
                  outbox: pushEvent(prev, 'UNIT_SLOT_REORDERED', 'UNIT_SLOT', 'Змінено порядок посад'),
                };
              });
            }}
            onDeleteSlot={(slotId) => {
              setState((prev) => {
                const target = prev.slots.find((s) => s.slotId === slotId);
                return {
                  ...prev,
                  slots: prev.slots.filter((s) => s.slotId !== slotId),
                  outbox: pushEvent(prev, 'UNIT_SLOT_ARCHIVED', 'UNIT_SLOT', `Архівовано посаду «${target?.positionTitle ?? ''}»`),
                };
              });
              showToast('Посаду прибрано');
            }}
            onReleaseSlotPerson={(slotId) => {
              setState((prev) => {
                const target = prev.slots.find((s) => s.slotId === slotId);
                if (!target?.assignedPersonKey) return prev;
                return {
                  ...prev,
                  slots: prev.slots.map((s) =>
                    s.slotId === slotId ? { ...s, assignedPersonKey: null } : s,
                  ),
                  persons: prev.persons.map((p) =>
                    p.personKey === target.assignedPersonKey ? { ...p, isInDisposal: true } : p,
                  ),
                  outbox: pushEvent(
                    prev,
                    'SLOT_RELEASED',
                    'UNIT_SLOT',
                    `Знято з посади «${target.positionTitle}»`,
                    target.assignedPersonKey,
                  ),
                };
              });
              showToast('Особу знято з посади');
            }}
            onOpenPerson={(personKey) => openPerson(personKey, 'overview')}
            onOpenAssignSlot={(slot) => setAssigningSlot(slot)}
          />
        ) : activePage === 'personnel' ? (
          <PersonnelView
            persons={state.persons}
            slots={state.slots}
            maskRnokpp={state.settings.maskRnokppByDefault}
            onOpenPerson={(personKey) => openPerson(personKey, 'overview')}
            onOpenAddPerson={() => setIsAddPersonOpen(true)}
          />
        ) : (
          <LeavesView
            persons={state.persons}
            slots={state.slots}
            onOpenPersonLeaves={(personKey) => openPerson(personKey, 'leaves')}
            onAddLeave={handleAddLeave}
            onUpdateLeaveStatus={handleUpdateLeaveStatus}
            onDeleteLeave={handleDeleteLeave}
          />
        )}
      </main>

      {/* Burger Menu Drawer */}
      <BurgerDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        activePage={activePage}
        pendingCount={pendingCount}
        dbAuth={state.dbAuth}
        onNavigate={(page) => {
          setIsEditMode(false);
          setActivePage(page);
        }}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onOpenDbLogin={() => setIsDbLoginOpen(true)}
        onOpenSyncUpload={() => setIsSyncOpen(true)}
        onOpenPanicWipe={() => setIsWipeOpen(true)}
        onExit={() => setIsLocked(true)}
      />

      {/* Person Card */}
      {selectedPerson && (
        <PersonCardModal
          person={selectedPerson}
          allPersons={state.persons}
          assignedSlot={selectedPersonSlot}
          initialTab={selectedPersonInitialTab}
          maskRnokppDefault={state.settings.maskRnokppByDefault}
          onClose={() => setSelectedPersonKey(null)}
          onAddLeave={handleAddLeave}
          onUpdateLeaveStatus={handleUpdateLeaveStatus}
          onDeleteLeave={handleDeleteLeave}
          onUpdatePerson={(personKey, updater, summary, eventType) => {
            setState((prev) => ({
              ...prev,
              persons: prev.persons.map((p) =>
                p.personKey === personKey
                  ? { ...updater(p), updatedAt: new Date().toISOString() }
                  : p,
              ),
              outbox: pushEvent(prev, eventType, 'PERSON', summary, personKey),
            }));
            showToast('Збережено локально');
          }}
          onExcludePerson={(personKey, reason, orderRef, dest) => {
            const today = new Date().toISOString().slice(0, 10);
            setState((prev) => ({
              ...prev,
              slots: prev.slots.map((s) =>
                s.assignedPersonKey === personKey ? { ...s, assignedPersonKey: null } : s,
              ),
              persons: prev.persons.map((p) =>
                p.personKey === personKey
                  ? {
                      ...p,
                      isActive: false,
                      onRations: false,
                      excludedDate: today,
                      excludedReason: reason,
                      excludedOrderRef: orderRef,
                      excludedDest: dest,
                      serviceEvents: [
                        {
                          id: `srv-exc-${Date.now()}`,
                          eventKind: 'EXCLUDED',
                          effectiveDate: today,
                          summary: `Виключено зі списків: ${reason}`,
                          docBasisType: 'ORDER_LINE',
                          docBasisIssuer: 'В/Ч 0000',
                          docBasisDate: today,
                          docBasisNumber: orderRef,
                        },
                        ...p.serviceEvents,
                      ],
                    }
                  : p,
              ),
              outbox: pushEvent(prev, 'PERSON_EXCLUDED', 'PERSON', `Виключено зі списків (${orderRef})`, personKey),
            }));
            showToast('Особу виключено зі списків');
          }}
        />
      )}

      {/* Add Person Modal */}
      {isAddPersonOpen && (
        <AddPersonModal
          existingPersons={state.persons}
          onClose={() => setIsAddPersonOpen(false)}
          onCreate={(newPerson: Person) => {
            setState((prev) => ({
              ...prev,
              persons: [...prev.persons, newPerson],
              outbox: pushEvent(
                prev,
                'PERSON_CREATED',
                'PERSON',
                `Створено картку: ${newPerson.lastName} ${newPerson.firstName}`,
                newPerson.personKey,
              ),
            }));
            setIsAddPersonOpen(false);
            openPerson(newPerson.personKey, 'overview');
            showToast('Нову картку створено');
          }}
          onOpenExisting={(key) => {
            setIsAddPersonOpen(false);
            openPerson(key, 'overview');
          }}
        />
      )}

      {/* Assign Slot Modal */}
      {assigningSlot && (
        <AssignSlotModal
          slot={assigningSlot}
          persons={state.persons}
          slots={state.slots}
          onClose={() => setAssigningSlot(null)}
          onAssign={(slotId, personKey, orderRef) => {
            const today = new Date().toISOString().slice(0, 10);
            setState((prev) => {
              const targetSlot = prev.slots.find((s) => s.slotId === slotId);
              if (!targetSlot) return prev;
              return {
                ...prev,
                slots: prev.slots.map((s) => {
                  if (s.slotId === slotId) return { ...s, assignedPersonKey: personKey };
                  if (s.assignedPersonKey === personKey) return { ...s, assignedPersonKey: null };
                  return s;
                }),
                persons: prev.persons.map((p) =>
                  p.personKey === personKey
                    ? {
                        ...p,
                        isInDisposal: false,
                        serviceEvents: orderRef
                          ? [
                              {
                                id: `srv-asgn-${Date.now()}`,
                                eventKind: 'POSITION_ASSIGNED',
                                effectiveDate: today,
                                summary: `Призначено на посаду «${targetSlot.positionTitle}»`,
                                docBasisType: 'ORDER_HR',
                                docBasisIssuer: 'В/Ч 0000',
                                docBasisDate: today,
                                docBasisNumber: orderRef,
                              },
                              ...p.serviceEvents,
                            ]
                          : p.serviceEvents,
                      }
                    : p,
                ),
                outbox: pushEvent(
                  prev,
                  'SLOT_ASSIGNED',
                  'UNIT_SLOT',
                  `Призначено на «${targetSlot.positionTitle}»`,
                  personKey,
                ),
              };
            });
            setAssigningSlot(null);
            showToast('Призначено на посаду');
          }}
        />
      )}

      {/* Settings / DB Login / Sync / Panic Wipe */}
      {isSettingsOpen && (
        <SettingsModal
          state={state}
          onClose={() => setIsSettingsOpen(false)}
          onUpdateSettings={(patch: Partial<AppSettings>) =>
            setState((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }))
          }
          onRestoreDemo={() => {
            window.localStorage.removeItem(STORAGE_KEY);
            setState(createSeedState());
          }}
        />
      )}

      {isDbLoginOpen && (
        <DbLoginModal
          dbAuth={state.dbAuth}
          onClose={() => setIsDbLoginOpen(false)}
          onLogin={(userName, roleLabel) => {
            setState((prev) => ({
              ...prev,
              dbAuth: { ...prev.dbAuth, isLoggedIn: true, userName, roleLabel },
            }));
            showToast(`Підключено як ${userName}`);
          }}
          onLogout={() => {
            setState((prev) => ({
              ...prev,
              dbAuth: { ...prev.dbAuth, isLoggedIn: false, userName: '' },
            }));
            showToast('Сесію БД завершено');
          }}
        />
      )}

      {isSyncOpen && (
        <SyncUploadModal
          outbox={state.outbox}
          dbAuth={state.dbAuth}
          onClose={() => setIsSyncOpen(false)}
          onOpenLogin={() => setIsDbLoginOpen(true)}
          onUpload={() => {
            let seq = 1085;
            setState((prev) => ({
              ...prev,
              outbox: prev.outbox.map((ev) =>
                ev.status === 'PENDING' ? { ...ev, status: 'SYNCED', serverSeq: seq++ } : ev,
              ),
              dbAuth: { ...prev.dbAuth, lastSyncAt: new Date().toISOString() },
            }));
            showToast('Дані залито в центральну БД (демо)');
          }}
        />
      )}

      {isWipeOpen && (
        <PanicWipeModal
          pendingCount={pendingCount}
          onClose={() => setIsWipeOpen(false)}
          onConfirmWipe={() => {
            window.localStorage.removeItem(STORAGE_KEY);
            setIsWipeOpen(false);
            setSelectedPersonKey(null);
            setIsWiped(true);
          }}
        />
      )}

      {/* Subtle transient feedback toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#171C19] dark:bg-[#EDF1EE] text-white dark:text-[#111412] text-sm font-medium shadow-lg whitespace-nowrap"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
