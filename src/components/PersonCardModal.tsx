import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Eye, EyeOff, Pencil, Plus, Trash2, X } from 'lucide-react';
import { EditPersonForm } from './EditPersonForm';
import type {
  FamilyMember,
  LeaveRecord,
  LeaveStatus,
  LeaveType,
  LocationCode,
  MovementRecord,
  Person,
  ServiceEvent,
  StatusCode,
  UnitSlot,
} from '../types';
import {
  LOCATION_CATALOG,
  STATUS_CATALOG,
  formatDateUa,
  formatFullName,
  getLocationMeta,
  getStatusMeta,
  maskIdValue,
} from '../utils/rnokpp';
import {
  ANNUAL_LIMIT_DAYS,
  ANNUAL_MAX_PARTS,
  FAMILY_LIMIT_DAYS,
  LEAVE_STATUS_LABEL,
  LEAVE_TYPE_LABEL,
  MAX_TRAVEL_DAYS,
  computeLeaveEndDate,
  computeLeaveReturnDate,
  findLeaveOverlaps,
  formatLeaveDaysBreakdown,
  getAvailableLeaveYears,
  getDefaultLeaveYear,
  summarizePersonLeavesForYear,
  validateLeaveDraft,
} from '../utils/leaves';

export type CardTab = 'overview' | 'leaves' | 'profile' | 'service' | 'family' | 'gear_med' | 'movements' | 'docs';

const TAB_LABELS: Array<{ id: CardTab; label: string }> = [
  { id: 'overview', label: 'Огляд' },
  { id: 'leaves', label: 'Відпустки' },
  { id: 'profile', label: 'Анкета' },
  { id: 'service', label: 'Служба' },
  { id: 'family', label: 'Сім’я' },
  { id: 'gear_med', label: 'Забезпечення і мед' },
  { id: 'movements', label: 'Рух і втрати' },
  { id: 'docs', label: 'Документи' },
];

const SERVICE_TYPE_LABEL: Record<Person['serviceType'], string> = {
  CONTRACT: 'Контракт',
  MOBILIZATION: 'Мобілізація',
  BASIC: 'Базова',
  CIVIL_STATE: 'Державна',
  RESERVE: 'Резерв',
};

const MARITAL_LABEL: Record<Person['maritalStatus'], string> = {
  SINGLE: 'Неодружений(а)',
  MARRIED: 'Одружений(а)',
  CIVIL_UNION: 'Цивільний шлюб',
  DIVORCED: 'Розлучений(а)',
  WIDOWED: 'Вдівець / Вдова',
};

const RELATION_LABEL: Record<FamilyMember['relation'], string> = {
  SPOUSE: 'Дружина / чоловік',
  FATHER: 'Батько',
  MOTHER: 'Мати',
  CHILD: 'Дитина',
  BROTHER: 'Брат',
  SISTER: 'Сестра',
  OTHER: 'Інший родич',
};

interface PersonCardModalProps {
  person: Person;
  allPersons: Person[];
  assignedSlot?: UnitSlot;
  initialTab?: CardTab;
  maskRnokppDefault: boolean;
  onClose: () => void;
  onUpdatePerson: (personKey: string, updater: (p: Person) => Person, eventSummary: string, eventType: string) => void;
  onExcludePerson: (personKey: string, reason: string, orderRef: string, dest: string) => void;
  onAddLeave: (personKey: string, leave: Omit<LeaveRecord, 'id' | 'createdAt'>) => void;
  onUpdateLeaveStatus: (personKey: string, leaveId: string, nextStatus: LeaveStatus) => void;
  onDeleteLeave: (personKey: string, leaveId: string) => void;
}

export function PersonCardModal({
  person,
  allPersons,
  assignedSlot,
  initialTab = 'overview',
  maskRnokppDefault,
  onClose,
  onUpdatePerson,
  onExcludePerson,
  onAddLeave,
  onUpdateLeaveStatus,
  onDeleteLeave,
}: PersonCardModalProps) {
  const [tab, setTab] = useState<CardTab>(initialTab);
  const [masked, setMasked] = useState(maskRnokppDefault);
  const [isEditingProfile, setIsEditingProfile] = useState(false);

  const currentYear = useMemo(() => getDefaultLeaveYear(allPersons), [allPersons]);
  const [leaveYear, setLeaveYear] = useState<number>(currentYear);
  const [showLeaveForm, setShowLeaveForm] = useState(false);
  const [lvType, setLvType] = useState<LeaveType>('ANNUAL');
  const [lvStatus, setLvStatus] = useState<LeaveStatus>('PLANNED');
  const [lvStartDate, setLvStartDate] = useState(`${currentYear}-07-06`);
  const [lvDays, setLvDays] = useState(15);
  const [lvTravelDays, setLvTravelDays] = useState(2);
  const [lvDest, setLvDest] = useState('');
  const [lvDoc, setLvDoc] = useState('');
  const [lvNotes, setLvNotes] = useState('');

  useEffect(() => {
    setTab(initialTab);
    setIsEditingProfile(false);
  }, [person.personKey, initialTab]);

  const availableLeaveYears = useMemo(
    () => getAvailableLeaveYears(allPersons, 2026),
    [allPersons],
  );
  const currentYearLeaveSummary = useMemo(
    () => summarizePersonLeavesForYear(person, currentYear),
    [person, currentYear],
  );
  const selectedYearLeaveSummary = useMemo(
    () => summarizePersonLeavesForYear(person, leaveYear),
    [person, leaveYear],
  );
  const leaveDraftValidation = useMemo(
    () =>
      validateLeaveDraft(person, {
        year: leaveYear,
        type: lvType,
        status: lvStatus,
        startDate: lvStartDate,
        leaveDays: lvDays,
        travelDays: lvTravelDays,
      }),
    [person, leaveYear, lvType, lvStatus, lvStartDate, lvDays, lvTravelDays],
  );
  const leaveDraftOverlaps = useMemo(() => {
    if (!leaveDraftValidation.valid) return [];
    return findLeaveOverlaps(person.personKey, lvStartDate, leaveDraftValidation.endDate, allPersons);
  }, [leaveDraftValidation.valid, leaveDraftValidation.endDate, person.personKey, lvStartDate, allPersons]);

  // Add service event state
  const [showServiceForm, setShowServiceForm] = useState(false);
  const [srvSummary, setSrvSummary] = useState('');
  const [srvDocType, setSrvDocType] = useState<ServiceEvent['docBasisType']>('ORDER_HR');
  const [srvIssuer, setSrvIssuer] = useState('Командир в/ч 0000 (тест)');
  const [srvDocNumber, setSrvDocNumber] = useState('');
  const [srvDate, setSrvDate] = useState(new Date().toISOString().slice(0, 10));
  const [srvError, setSrvError] = useState('');

  // Exclude state
  const [showExcludeForm, setShowExcludeForm] = useState(false);
  const [excReason, setExcReason] = useState('');
  const [excOrder, setExcOrder] = useState('');
  const [excDest, setExcDest] = useState('');
  const [excError, setExcError] = useState('');

  // Family form state
  const [showFamilyForm, setShowFamilyForm] = useState(false);
  const [famRel, setFamRel] = useState<FamilyMember['relation']>('SPOUSE');
  const [famName, setFamName] = useState('');
  const [famPhone, setFamPhone] = useState('');
  const [famAddress, setFamAddress] = useState('');

  // Movement form state
  const [showMovementForm, setShowMovementForm] = useState(false);
  const [movStatus, setMovStatus] = useState<StatusCode>('вдр');
  const [movDest, setMovDest] = useState('');
  const [movReason, setMovReason] = useState('');
  const [movDoc, setMovDoc] = useState('');
  const [movDuration, setMovDuration] = useState('');
  const [movReturn, setMovReturn] = useState('');

  const statusMeta = getStatusMeta(person.currentStatus);

  const handleSaveProfile = (patch: Partial<Person>, changedFields: string[]) => {
    if (changedFields.length === 0) {
      setIsEditingProfile(false);
      return;
    }
    const nextName = formatFullName({
      lastName: patch.lastName ?? person.lastName,
      firstName: patch.firstName ?? person.firstName,
      patronymic: patch.patronymic ?? person.patronymic,
    });
    const suffix = changedFields.length > 4 ? '…' : '';
    onUpdatePerson(
      person.personKey,
      (p) => ({ ...p, ...patch }),
      `Оновлено дані ${nextName}: ${changedFields.slice(0, 4).join(', ')}${suffix}`,
      'PERSON_PROFILE_UPDATED',
    );
    setIsEditingProfile(false);
  };

  const handleStatusChange = (code: StatusCode) => {
    const meta = getStatusMeta(code);
    const today = new Date().toISOString().slice(0, 10);
    onUpdatePerson(
      person.personKey,
      (p) => ({
        ...p,
        currentStatus: code,
        onRations: meta.countsPresent,
        attendance: [
          {
            id: `att-${Date.now()}`,
            checkDate: today,
            checkType: 'EVENING_ROLL',
            statusCode: code,
            onRations: meta.countsPresent,
            checkedBy: 'Поточний користувач',
          },
          ...p.attendance,
        ],
      }),
      `Статус ${formatFullName(person)} → ${code} (${meta.shortLabel})`,
      'ATTENDANCE_RECORDED',
    );
  };

  const handleLocationChange = (code: LocationCode | undefined) => {
    const nextCode = person.currentLocation === code ? undefined : code;
    const meta = getLocationMeta(nextCode);
    onUpdatePerson(
      person.personKey,
      (p) => ({
        ...p,
        currentLocation: nextCode,
      }),
      `Місце перебування ${formatFullName(person)} → ${meta ? meta.label : 'Не вказано'}`,
      'LOCATION_UPDATED',
    );
  };

  const handleAddServiceEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!srvSummary.trim() || !srvDocNumber.trim() || !srvIssuer.trim()) {
      setSrvError('За Наказом № 687 обов’язкові зміст зміни, орган і номер документа-підстави');
      return;
    }
    setSrvError('');
    const newEvt: ServiceEvent = {
      id: `srv-${Date.now()}`,
      eventKind: 'POSITION_ASSIGNED',
      effectiveDate: srvDate,
      summary: srvSummary.trim(),
      docBasisType: srvDocType,
      docBasisIssuer: srvIssuer.trim(),
      docBasisDate: srvDate,
      docBasisNumber: srvDocNumber.trim(),
    };
    onUpdatePerson(
      person.personKey,
      (p) => ({ ...p, serviceEvents: [newEvt, ...p.serviceEvents] }),
      `Подія служби: ${formatFullName(person)} (${newEvt.docBasisNumber})`,
      'SERVICE_EVENT_RECORDED',
    );
    setSrvSummary('');
    setSrvDocNumber('');
    setShowServiceForm(false);
  };

  const handleAddFamily = (e: React.FormEvent) => {
    e.preventDefault();
    if (!famName.trim()) return;
    const member: FamilyMember = {
      id: `fam-${Date.now()}`,
      relation: famRel,
      fullName: famName.trim(),
      birthDate: '',
      address: famAddress.trim(),
      phone: famPhone.trim(),
      isDependent: famRel === 'CHILD',
      notifyPriority: person.family.length + 1,
    };
    onUpdatePerson(
      person.personKey,
      (p) => ({ ...p, family: [...p.family, member] }),
      `Додано контакт родича (${formatFullName(person)})`,
      'FAMILY_MEMBER_UPSERTED',
    );
    setFamName('');
    setFamPhone('');
    setFamAddress('');
    setShowFamilyForm(false);
  };

  const handleAddMovement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!movDest.trim() || !movReason.trim()) return;
    const today = new Date().toISOString().slice(0, 10);
    const mov: MovementRecord = {
      id: `mov-${Date.now()}`,
      direction: 'TEMP_ABSENCE',
      statusCode: movStatus,
      originOrDest: movDest.trim(),
      reason: movReason.trim(),
      basisDocRef: movDoc.trim() || 'Уточнити',
      startDate: today,
      durationText: movDuration.trim() || '?',
      plannedReturnDate: movReturn || undefined,
    };
    onUpdatePerson(
      person.personKey,
      (p) => ({
        ...p,
        currentStatus: movStatus,
        onRations: movStatus === '+',
        movements: [mov, ...p.movements],
      }),
      `Вибуття ${formatFullName(person)} → ${movStatus} (${mov.originOrDest})`,
      'MOVEMENT_RECORDED',
    );
    setMovDest('');
    setMovReason('');
    setMovDoc('');
    setMovDuration('');
    setMovReturn('');
    setShowMovementForm(false);
  };

  const handleAddMonthlyCheck = () => {
    const today = new Date().toISOString().slice(0, 10);
    onUpdatePerson(
      person.personKey,
      (p) => ({
        ...p,
        monthlyChecks: [
          {
            id: `chk-${Date.now()}`,
            checkDate: today,
            checkedBy: 'Командир взводу',
            idDocOk: p.docs.length > 0,
            weaponMarkOk: Boolean(p.weaponInfo),
            bloodMarkOk: Boolean(p.bloodType),
            dogTagOk: p.dogTagIssued,
            rankPosMatchOk: true,
            notes: 'Планова перевірка (прототип)',
          },
          ...p.monthlyChecks,
        ],
      }),
      `Щомісячна перевірка (${formatFullName(person)})`,
      'MONTHLY_CHECK_RECORDED',
    );
  };

  const fieldRow = (label: string, value: React.ReactNode) => (
    <div className="py-2.5 flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 border-b border-[#DCE0DA] dark:border-[#2B332E] last:border-b-0">
      <span className="text-xs text-[#525C56] dark:text-[#A3AFA7] shrink-0">{label}</span>
      <span className="text-sm font-medium text-[#171C19] dark:text-[#EDF1EE] sm:text-right break-words">
        {value || '—'}
      </span>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-label={`Картка людини: ${formatFullName(person)}`}>
      <button type="button" aria-label="Закрити картку" className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" onClick={onClose} />

      <div className="relative z-10 w-full max-w-3xl h-[92vh] sm:h-[88vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#F4F5F2] dark:bg-[#171C19] border border-[#DCE0DA] dark:border-[#2B332E] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 pt-4 pb-3 border-b border-[#DCE0DA] dark:border-[#2B332E] shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs text-[#525C56] dark:text-[#A3AFA7]">
                {person.rank}
                {person.callsign ? ` · «${person.callsign}»` : ''}
                {!person.isActive ? ' · Виключено зі списків' : ''}
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-[#171C19] dark:text-[#EDF1EE] leading-tight">
                {formatFullName(person)}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#525C56] dark:text-[#A3AFA7]">
                <span>{assignedSlot ? assignedSlot.positionTitle : person.isInDisposal ? 'У розпорядженні' : 'Поза штатом'}</span>
                <span aria-hidden="true">·</span>
                <span
                  className={`font-semibold ${
                    statusMeta.countsPresent ? 'text-[#3C7350] dark:text-[#7EC196]' : 'text-[#B86B14] dark:text-[#F0AE5B]'
                  }`}
                >
                  {statusMeta.label}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0 -mr-2 -mt-1">
              {!isEditingProfile && (
                <button
                  type="button"
                  onClick={() => setIsEditingProfile(true)}
                  aria-label="Редагувати дані людини"
                  className="min-h-[40px] px-3 flex items-center gap-1.5 rounded-xl border border-[#DCE0DA] dark:border-[#2B332E] bg-white dark:bg-[#222824] text-xs font-semibold text-[#171C19] dark:text-[#EDF1EE] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Редагувати</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Закрити картку людини"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#525C56] dark:text-[#A3AFA7] hover:bg-black/5 dark:hover:bg-white/5"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Horizontally scrollable single-line underline tabs */}
          {!isEditingProfile && (
            <div className="mt-3 -mx-5 px-5 -mb-3 overflow-x-auto flex gap-1 border-b border-transparent" role="tablist" aria-label="Розділи картки людини">
              {TAB_LABELS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.id}
                  onClick={() => setTab(item.id)}
                  className={`min-h-[42px] px-3 border-b-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    tab === item.id
                      ? 'border-[#9E5A0E] dark:border-[#D98A2B] text-[#8A4F0B] dark:text-[#F0AE5B]'
                      : 'border-transparent text-[#525C56] dark:text-[#A3AFA7] hover:text-[#171C19] dark:hover:text-[#EDF1EE]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {isEditingProfile ? (
            <EditPersonForm
              person={person}
              onCancel={() => setIsEditingProfile(false)}
              onSave={handleSaveProfile}
            />
          ) : (
            <>
              {tab === 'overview' && (
            <>
              <section className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] p-4 space-y-3">
                <div className="text-xs font-semibold text-[#525C56] dark:text-[#A3AFA7]">
                  Поточний статус (Наказ № 687 — Табель)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {STATUS_CATALOG.map((s) => {
                    const active = person.currentStatus === s.code;
                    const label = s.code === '+'
                      ? '+ В строю'
                      : s.shortLabel.toLowerCase() === s.code.toLowerCase()
                        ? s.code
                        : `${s.code} · ${s.shortLabel}`;
                    return (
                      <button
                        key={s.code}
                        type="button"
                        disabled={!person.isActive}
                        onClick={() => handleStatusChange(s.code)}
                        className={`min-h-[40px] px-3 rounded-lg border text-xs font-semibold transition-colors disabled:opacity-40 ${
                          active
                            ? 'border-[#9E5A0E] dark:border-[#D98A2B] bg-[#9E5A0E]/12 dark:bg-[#D98A2B]/15 text-[#7A4409] dark:text-[#F2B86B]'
                            : 'border-[#DCE0DA] dark:border-[#2B332E] bg-[#F4F5F2] dark:bg-[#222824] text-[#171C19] dark:text-[#EDF1EE] hover:bg-black/[0.06] dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
                <div className="pt-3 border-t border-[#DCE0DA] dark:border-[#2B332E] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-[#525C56] dark:text-[#A3AFA7]">
                      Місце перебування
                    </div>
                    {person.currentLocation && (
                      <button
                        type="button"
                        disabled={!person.isActive}
                        onClick={() => handleLocationChange(undefined)}
                        className="text-[11px] font-medium text-[#525C56] dark:text-[#A3AFA7] hover:text-[#171C19] dark:hover:text-[#EDF1EE] disabled:opacity-40"
                      >
                        Очистити
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {LOCATION_CATALOG.map((loc) => {
                      const active = person.currentLocation === loc.code;
                      return (
                        <button
                          key={loc.code}
                          type="button"
                          disabled={!person.isActive}
                          aria-pressed={active}
                          onClick={() => handleLocationChange(loc.code)}
                          className={`min-h-[40px] px-3 rounded-lg border text-xs font-semibold transition-colors disabled:opacity-40 ${
                            active
                              ? 'border-[#9E5A0E] dark:border-[#D98A2B] bg-[#9E5A0E]/12 dark:bg-[#D98A2B]/15 text-[#7A4409] dark:text-[#F2B86B]'
                              : 'border-[#DCE0DA] dark:border-[#2B332E] bg-[#F4F5F2] dark:bg-[#222824] text-[#171C19] dark:text-[#EDF1EE] hover:bg-black/[0.06] dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          {loc.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              <section className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-4 py-1">
                {fieldRow(
                  'РНОКПП / Особистий номер',
                  <span className="inline-flex items-center gap-2 font-mono tabular-nums">
                    <span>{maskIdValue(person.idType, person.idValue, masked)}</span>
                    <button
                      type="button"
                      aria-label={masked ? 'Показати РНОКПП' : 'Приховати РНОКПП'}
                      onClick={() => setMasked((m) => !m)}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#525C56] dark:text-[#A3AFA7] hover:bg-black/5 dark:hover:bg-white/5"
                    >
                      {masked ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                    </button>
                  </span>,
                )}
                {fieldRow('Дата народження', <span className="font-mono tabular-nums">{formatDateUa(person.birthDate)}</span>)}
                {fieldRow('Посада / індекс', assignedSlot ? `${assignedSlot.positionTitle} · ${assignedSlot.positionIndex}` : 'Не призначено')}
                {fieldRow('ШПК / ВОС / Тариф', assignedSlot ? `${assignedSlot.shpk} · ${assignedSlot.vos} · ${assignedSlot.tariffGrade ?? '—'}` : '—')}
                {fieldRow('Продзабезпечення', person.onRations ? 'На забезпеченні' : 'Знятий')}
                {fieldRow('Група крові / резус', person.bloodType ? `${person.bloodType} (${person.rhFactor})` : 'Не вказано')}
                {fieldRow('Жетон', person.dogTagIssued ? `Видано (${formatDateUa(person.dogTagIssuedDate)})` : 'Не видано')}
                {fieldRow('Закріплена зброя', person.weaponInfo)}
              </section>

              <section className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-[#525C56] dark:text-[#A3AFA7]">
                    Відпустки за {currentYear} рік
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setLeaveYear(currentYear);
                      setTab('leaves');
                    }}
                    className="text-xs font-semibold text-[#8A4F0B] dark:text-[#F0AE5B] hover:underline"
                  >
                    Детальніше →
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-2.5 rounded-xl bg-[#F4F5F2] dark:bg-[#222824]">
                    <div className="text-[#525C56] dark:text-[#A3AFA7]">Щорічна ({ANNUAL_LIMIT_DAYS} д. / {ANNUAL_MAX_PARTS} част.)</div>
                    <div className="mt-1 font-semibold text-sm text-[#171C19] dark:text-[#EDF1EE] tabular-nums">
                      Залишок: <span className="font-mono">{currentYearLeaveSummary.annualRemainingDays}</span> д.
                    </div>
                    <div className="text-[#525C56] dark:text-[#A3AFA7] font-sans tabular-nums">
                      Вик. {currentYearLeaveSummary.annualUsedDays} · План {currentYearLeaveSummary.annualPlannedDays} · {currentYearLeaveSummary.annualTotalParts}/{ANNUAL_MAX_PARTS} част.
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#F4F5F2] dark:bg-[#222824]">
                    <div className="text-[#525C56] dark:text-[#A3AFA7]">За сімейними ({FAMILY_LIMIT_DAYS} д.)</div>
                    <div className="mt-1 font-semibold text-sm text-[#171C19] dark:text-[#EDF1EE] tabular-nums">
                      Залишок: <span className="font-mono">{currentYearLeaveSummary.familyRemainingDays}</span> д.
                    </div>
                    <div className="text-[#525C56] dark:text-[#A3AFA7] font-sans tabular-nums">
                      Вик. {currentYearLeaveSummary.familyUsedDays} · План {currentYearLeaveSummary.familyPlannedDays}
                    </div>
                  </div>
                </div>

                {(currentYearLeaveSummary.activeLeave || currentYearLeaveSummary.plannedLeaves.length > 0) ? (
                  <div className="space-y-1.5 pt-1 border-t border-[#DCE0DA] dark:border-[#2B332E]">
                    {currentYearLeaveSummary.activeLeave && (
                      <div className="text-xs flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#8A4F0B] dark:text-[#F0AE5B]">
                          Триває · {LEAVE_TYPE_LABEL[currentYearLeaveSummary.activeLeave.type]}
                        </span>
                        <span className="font-mono tabular-nums text-[#171C19] dark:text-[#EDF1EE]">
                          {formatDateUa(currentYearLeaveSummary.activeLeave.startDate)}–{formatDateUa(computeLeaveEndDate(currentYearLeaveSummary.activeLeave.startDate, currentYearLeaveSummary.activeLeave.leaveDays, currentYearLeaveSummary.activeLeave.travelDays))} ({formatLeaveDaysBreakdown(currentYearLeaveSummary.activeLeave)})
                        </span>
                      </div>
                    )}
                    {currentYearLeaveSummary.plannedLeaves.map((lv) => (
                      <div key={lv.id} className="text-xs flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[#375A7F] dark:text-[#8BB8E8] font-medium">
                          Заплановано · {LEAVE_TYPE_LABEL[lv.type]}
                        </span>
                        <span className="font-mono tabular-nums text-[#171C19] dark:text-[#EDF1EE]">
                          {formatDateUa(lv.startDate)}–{formatDateUa(computeLeaveEndDate(lv.startDate, lv.leaveDays, lv.travelDays))} ({formatLeaveDaysBreakdown(lv)})
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-[#525C56] dark:text-[#A3AFA7]">
                    Запланованих відпусток на {currentYear} рік немає.
                  </div>
                )}
              </section>
            </>
          )}

          {tab === 'leaves' && (
            <>
              <section className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center rounded-xl border border-[#DCE0DA] dark:border-[#2B332E] bg-[#F4F5F2] dark:bg-[#222824] p-0.5" aria-label="Рік відпусток">
                    {availableLeaveYears.map((yr) => (
                      <button
                        key={yr}
                        type="button"
                        onClick={() => {
                          setLeaveYear(yr);
                          setLvStartDate(`${yr}-07-06`);
                        }}
                        className={`min-h-[34px] px-3 rounded-lg text-xs font-mono font-semibold tabular-nums ${
                          leaveYear === yr
                            ? 'bg-[#9E5A0E] dark:bg-[#D98A2B] text-white dark:text-[#111412]'
                            : 'text-[#525C56] dark:text-[#A3AFA7]'
                        }`}
                      >
                        {yr}
                      </button>
                    ))}
                  </div>

                  {person.isActive && (
                    <button
                      type="button"
                      onClick={() => setShowLeaveForm((v) => !v)}
                      className="min-h-[38px] px-3 rounded-lg bg-[#9E5A0E] dark:bg-[#D98A2B] text-white dark:text-[#111412] text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Додати відпустку</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="p-3 rounded-xl bg-[#F4F5F2] dark:bg-[#222824] space-y-0.5">
                    <div className="text-[#525C56] dark:text-[#A3AFA7]">Щорічна ({ANNUAL_LIMIT_DAYS} д. / {ANNUAL_MAX_PARTS} част.)</div>
                    <div className="text-base font-bold tabular-nums text-[#171C19] dark:text-[#EDF1EE]">
                      <span className="font-mono">{selectedYearLeaveSummary.annualRemainingDays}</span> д. <span className="text-xs font-normal text-[#525C56] dark:text-[#A3AFA7]">залишок</span>
                    </div>
                    <div className="font-sans tabular-nums text-[#525C56] dark:text-[#A3AFA7] whitespace-nowrap">
                      Вик. {selectedYearLeaveSummary.annualUsedDays} · План {selectedYearLeaveSummary.annualPlannedDays} · {selectedYearLeaveSummary.annualTotalParts}/{ANNUAL_MAX_PARTS} част.
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F4F5F2] dark:bg-[#222824] space-y-0.5">
                    <div className="text-[#525C56] dark:text-[#A3AFA7]">За сімейними ({FAMILY_LIMIT_DAYS} д.)</div>
                    <div className="text-base font-bold tabular-nums text-[#171C19] dark:text-[#EDF1EE]">
                      <span className="font-mono">{selectedYearLeaveSummary.familyRemainingDays}</span> д. <span className="text-xs font-normal text-[#525C56] dark:text-[#A3AFA7]">залишок</span>
                    </div>
                    <div className="font-sans tabular-nums text-[#525C56] dark:text-[#A3AFA7] whitespace-nowrap">
                      Вик. {selectedYearLeaveSummary.familyUsedDays} · План {selectedYearLeaveSummary.familyPlannedDays}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F4F5F2] dark:bg-[#222824] space-y-0.5">
                    <div className="text-[#525C56] dark:text-[#A3AFA7]">Час на дорогу (окремо)</div>
                    <div className="text-base font-bold font-mono tabular-nums text-[#171C19] dark:text-[#EDF1EE]">
                      {selectedYearLeaveSummary.travelDaysTotal} д.
                    </div>
                    <div className="text-[#525C56] dark:text-[#A3AFA7]">
                      До {MAX_TRAVEL_DAYS} діб на кожну відпустку
                    </div>
                  </div>
                </div>

                {showLeaveForm && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!leaveDraftValidation.valid) return;
                      onAddLeave(person.personKey, {
                        year: leaveYear,
                        type: lvType,
                        status: lvStatus,
                        startDate: lvStartDate,
                        leaveDays: lvDays,
                        travelDays: lvTravelDays,
                        destination: lvDest.trim() || undefined,
                        basisDocRef: lvDoc.trim() || undefined,
                        notes: lvNotes.trim() || undefined,
                      });
                      setLvDest('');
                      setLvDoc('');
                      setLvNotes('');
                      setShowLeaveForm(false);
                    }}
                    className="p-3.5 rounded-xl bg-[#F4F5F2] dark:bg-[#222824] space-y-2.5 border border-[#DCE0DA] dark:border-[#2B332E]"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select
                        aria-label="Вид відпустки"
                        value={lvType}
                        onChange={(e) => {
                          const next = e.target.value as LeaveType;
                          setLvType(next);
                          setLvDays(next === 'FAMILY' ? 5 : 15);
                        }}
                        className="min-h-[42px] rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-xs text-[#171C19] dark:text-[#EDF1EE]"
                      >
                        <option value="ANNUAL">Щорічна основна (30 д. / 2 част.)</option>
                        <option value="FAMILY">За сімейними (15 д. / рік)</option>
                      </select>
                      <select
                        aria-label="Статус відпустки"
                        value={lvStatus}
                        onChange={(e) => setLvStatus(e.target.value as LeaveStatus)}
                        className="min-h-[42px] rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-xs text-[#171C19] dark:text-[#EDF1EE]"
                      >
                        <option value="PLANNED">Заплановано</option>
                        <option value="ACTIVE">Триває зараз</option>
                        <option value="COMPLETED">Вже використано</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="date"
                        aria-label="Дата початку відпустки"
                        value={lvStartDate}
                        onChange={(e) => {
                          const val = e.target.value;
                          setLvStartDate(val);
                          if (/^\d{4}-/.test(val)) setLeaveYear(Number(val.slice(0, 4)));
                        }}
                        className="min-h-[42px] rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-xs font-mono text-[#171C19] dark:text-[#EDF1EE]"
                      />
                      <input
                        type="number"
                        aria-label="Кількість основних діб"
                        min={1}
                        max={30}
                        value={lvDays}
                        onChange={(e) => setLvDays(Number(e.target.value))}
                        placeholder="Основні дні"
                        className="min-h-[42px] rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-xs font-mono text-[#171C19] dark:text-[#EDF1EE]"
                      />
                      <input
                        type="number"
                        aria-label="Кількість діб на дорогу"
                        min={0}
                        max={10}
                        value={lvTravelDays}
                        onChange={(e) => setLvTravelDays(Number(e.target.value))}
                        placeholder="Дорога (0–4)"
                        className="min-h-[42px] rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-xs font-mono text-[#171C19] dark:text-[#EDF1EE]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="Місце проведення"
                        value={lvDest}
                        onChange={(e) => setLvDest(e.target.value)}
                        className="min-h-[42px] rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-xs text-[#171C19] dark:text-[#EDF1EE] placeholder:text-[#78827B] dark:placeholder:text-[#7B877F]"
                      />
                      <input
                        type="text"
                        placeholder="Відпускний квиток / рапорт"
                        value={lvDoc}
                        onChange={(e) => setLvDoc(e.target.value)}
                        className="min-h-[42px] rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-xs text-[#171C19] dark:text-[#EDF1EE] placeholder:text-[#78827B] dark:placeholder:text-[#7B877F]"
                      />
                    </div>

                    <input
                      type="text"
                      placeholder="Примітка"
                      value={lvNotes}
                      onChange={(e) => setLvNotes(e.target.value)}
                      className="w-full min-h-[42px] rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-xs text-[#171C19] dark:text-[#EDF1EE] placeholder:text-[#78827B] dark:placeholder:text-[#7B877F]"
                    />

                    <div className="text-xs space-y-1">
                      <div className="font-mono text-[#171C19] dark:text-[#EDF1EE]">
                        {formatDateUa(lvStartDate)} – {formatDateUa(leaveDraftValidation.endDate)} · {formatLeaveDaysBreakdown({ leaveDays: Math.max(0, lvDays), travelDays: Math.max(0, lvTravelDays) })} · повернення {formatDateUa(leaveDraftValidation.returnDate)}
                      </div>
                      {leaveDraftValidation.errors.map((err) => (
                        <div key={err} role="alert" className="text-[#C95046] font-medium">{err}</div>
                      ))}
                      {leaveDraftValidation.warnings.map((w) => (
                        <div key={w} className="text-[#9E5A0E] dark:text-[#F0AE5B]">{w}</div>
                      ))}
                      {leaveDraftOverlaps.length > 0 && (
                        <div className="flex items-start gap-1.5 text-[#9E5A0E] dark:text-[#F0AE5B]">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>
                            Перетин у взводі ({leaveDraftOverlaps.length}):{' '}
                            {leaveDraftOverlaps
                              .map((m) => allPersons.find((p) => p.personKey === m.personKey)?.lastName ?? '—')
                              .join(', ')}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={!leaveDraftValidation.valid}
                        className="min-h-[40px] px-4 rounded-lg bg-[#9E5A0E] dark:bg-[#D98A2B] text-white dark:text-[#111412] text-xs font-semibold disabled:opacity-40"
                      >
                        Зберегти
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowLeaveForm(false)}
                        className="min-h-[40px] px-3 rounded-lg text-xs text-[#525C56] dark:text-[#A3AFA7]"
                      >
                        Скасувати
                      </button>
                    </div>
                  </form>
                )}
              </section>

              <section className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] p-4 space-y-2.5">
                <div className="text-xs font-semibold text-[#525C56] dark:text-[#A3AFA7]">
                  Записи за {leaveYear} рік ({selectedYearLeaveSummary.allYearLeaves.length})
                </div>

                {selectedYearLeaveSummary.allYearLeaves.length === 0 ? (
                  <p className="text-sm text-[#525C56] dark:text-[#A3AFA7]">
                    За {leaveYear} рік записів про відпустки немає.
                  </p>
                ) : (
                  <div className="divide-y divide-[#DCE0DA] dark:divide-[#2B332E]">
                    {selectedYearLeaveSummary.allYearLeaves.map((lv) => {
                      const endDate = computeLeaveEndDate(lv.startDate, lv.leaveDays, lv.travelDays);
                      const returnDate = computeLeaveReturnDate(lv.startDate, lv.leaveDays, lv.travelDays);
                      const overlaps =
                        lv.status === 'CANCELLED'
                          ? []
                          : findLeaveOverlaps(person.personKey, lv.startDate, endDate, allPersons, lv.id);
                      return (
                        <div key={lv.id} className="py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                              <span className={`font-semibold ${lv.status === 'CANCELLED' ? 'line-through text-[#6A736D]' : 'text-[#171C19] dark:text-[#EDF1EE]'}`}>
                                {LEAVE_TYPE_LABEL[lv.type]}
                              </span>
                              <span
                                className={`text-xs font-semibold ${
                                  lv.status === 'ACTIVE'
                                    ? 'text-[#8A4F0B] dark:text-[#F0AE5B]'
                                    : lv.status === 'COMPLETED'
                                      ? 'text-[#3C7350] dark:text-[#7EC196]'
                                      : lv.status === 'PLANNED'
                                        ? 'text-[#375A7F] dark:text-[#8BB8E8]'
                                        : 'text-[#6A736D]'
                                }`}
                              >
                                · {LEAVE_STATUS_LABEL[lv.status]}
                              </span>
                              {overlaps.length > 0 && (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C95046]">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  Перетин: +{overlaps.length}
                                </span>
                              )}
                            </div>
                            <div className="text-xs font-sans tabular-nums text-[#525C56] dark:text-[#A3AFA7]">
                              <span className="font-mono">{formatDateUa(lv.startDate)}–{formatDateUa(endDate)}</span>
                              {' · '}
                              {formatLeaveDaysBreakdown(lv)}
                              {' · повернення '}
                              <span className="font-mono">{formatDateUa(returnDate)}</span>
                            </div>
                            {(lv.destination || lv.basisDocRef || lv.notes) && (
                              <div className="text-xs text-[#525C56] dark:text-[#A3AFA7]">
                                {[lv.destination, lv.basisDocRef, lv.notes].filter(Boolean).join(' · ')}
                              </div>
                            )}
                          </div>

                          {person.isActive && (
                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              {lv.status === 'PLANNED' && (
                                <button
                                  type="button"
                                  onClick={() => onUpdateLeaveStatus(person.personKey, lv.id, 'ACTIVE')}
                                  className="min-h-[34px] px-2.5 rounded-lg bg-[#9E5A0E] dark:bg-[#D98A2B] text-white dark:text-[#111412] text-xs font-semibold"
                                >
                                  Почати
                                </button>
                              )}
                              {lv.status === 'ACTIVE' && (
                                <button
                                  type="button"
                                  onClick={() => onUpdateLeaveStatus(person.personKey, lv.id, 'COMPLETED')}
                                  className="min-h-[34px] px-2.5 rounded-lg bg-[#3C7350] dark:bg-[#7EC196] text-white dark:text-[#111412] text-xs font-semibold"
                                >
                                  Завершити
                                </button>
                              )}
                              {(lv.status === 'PLANNED' || lv.status === 'ACTIVE') && (
                                <button
                                  type="button"
                                  onClick={() => onUpdateLeaveStatus(person.personKey, lv.id, 'CANCELLED')}
                                  className="min-h-[34px] px-2.5 rounded-lg border border-[#DCE0DA] dark:border-[#2B332E] text-xs text-[#525C56] dark:text-[#A3AFA7] hover:text-[#C95046]"
                                >
                                  Скасувати
                                </button>
                              )}
                              {lv.status === 'PLANNED' && (
                                <button
                                  type="button"
                                  aria-label="Видалити відпустку"
                                  onClick={() => onDeleteLeave(person.personKey, lv.id)}
                                  className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-[#DCE0DA] dark:border-[#2B332E] text-[#525C56] dark:text-[#A3AFA7] hover:text-[#C95046]"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}

          {tab === 'profile' && (
            <>
              <section className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-4 py-1">
                <div className="py-2.5 text-xs font-semibold text-[#525C56] dark:text-[#A3AFA7] border-b border-[#DCE0DA] dark:border-[#2B332E]">
                  Блок А. Ідентифікація та біографія
                </div>
                {fieldRow('Тип ID', person.idType)}
                {fieldRow('РНОКПП / ID', <span className="font-mono">{maskIdValue(person.idType, person.idValue, masked)}</span>)}
                {fieldRow('Місце народження', person.birthPlace)}
                {fieldRow('Стать', person.sex === 'M' ? 'Чоловіча' : 'Жіноча')}
                {fieldRow('Громадянство', person.citizenship)}
                {fieldRow('Телефон', <span className="font-mono">{person.phone}</span>)}
                {fieldRow('Адреса проживання', person.homeAddress)}
              </section>

              <section className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] p-4 space-y-2.5">
                <div className="text-xs font-semibold text-[#525C56] dark:text-[#A3AFA7]">
                  Документи, що посвідчують особу ({person.docs.length})
                </div>
                {person.docs.length === 0 ? (
                  <p className="text-sm text-[#525C56] dark:text-[#A3AFA7]">Документи ще не внесені.</p>
                ) : (
                  <div className="divide-y divide-[#DCE0DA] dark:divide-[#2B332E]">
                    {person.docs.map((d) => (
                      <div key={d.docId} className="py-2 text-sm space-y-0.5">
                        <div className="font-semibold text-[#171C19] dark:text-[#EDF1EE]">
                          {d.docType} · <span className="font-mono">{d.series}{d.number}</span>
                        </div>
                        <div className="text-xs text-[#525C56] dark:text-[#A3AFA7]">
                          {d.issuedBy} · {formatDateUa(d.issuedDate)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] p-4 space-y-2.5">
                <div className="text-xs font-semibold text-[#525C56] dark:text-[#A3AFA7]">
                  Блок В. Освіта, фах і спецоблік ({person.education.length})
                </div>
                {person.education.length === 0 ? (
                  <p className="text-sm text-[#525C56] dark:text-[#A3AFA7]">Дані відсутні.</p>
                ) : (
                  <div className="divide-y divide-[#DCE0DA] dark:divide-[#2B332E]">
                    {person.education.map((ed) => (
                      <div key={ed.id} className="py-2 text-sm space-y-0.5">
                        <div className="font-semibold text-[#171C19] dark:text-[#EDF1EE]">{ed.title}</div>
                        <div className="text-xs text-[#525C56] dark:text-[#A3AFA7]">
                          {ed.level} · {ed.specialty} · {ed.year}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}

          {tab === 'service' && (
            <>
              <section className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-4 py-1">
                {fieldRow('Вид служби', SERVICE_TYPE_LABEL[person.serviceType])}
                {fieldRow('Звідки прибув', person.enlistedFrom)}
                {fieldRow('Зараховано до списків', formatDateUa(person.enlistedDate))}
                {fieldRow('Орган / дата призову', `${person.conscriptionOrgan || '—'} · ${formatDateUa(person.conscriptionDate)}`)}
                {fieldRow('Контракт / строк', person.contractNote ?? (person.contractEndDate ? formatDateUa(person.contractEndDate) : '—'))}
                {fieldRow('Вислуга років', person.seniorityLabel)}
                {!person.isActive && fieldRow('Виключено', `${formatDateUa(person.excludedDate)} · ${person.excludedOrderRef} · ${person.excludedReason}`)}
              </section>

              <section className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-[#525C56] dark:text-[#A3AFA7]">
                    Історія наказів і проходження служби
                  </div>
                  {person.isActive && (
                    <button
                      type="button"
                      onClick={() => setShowServiceForm((v) => !v)}
                      className="min-h-[38px] px-3 rounded-lg bg-[#F4F5F2] dark:bg-[#222824] text-xs font-semibold text-[#171C19] dark:text-[#EDF1EE] flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Додати подію</span>
                    </button>
                  )}
                </div>

                {showServiceForm && (
                  <form onSubmit={handleAddServiceEvent} className="p-3 rounded-xl bg-[#F4F5F2] dark:bg-[#222824] space-y-2.5">
                    <input
                      type="text"
                      placeholder="Зміст зміни (напр. присвоєно звання)"
                      value={srvSummary}
                      onChange={(e) => setSrvSummary(e.target.value)}
                      className="w-full min-h-[44px] rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE] placeholder:text-[#78827B] dark:placeholder:text-[#7B877F]"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select
                        value={srvDocType}
                        onChange={(e) => setSrvDocType(e.target.value as ServiceEvent['docBasisType'])}
                        className="min-h-[44px] rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-xs text-[#171C19] dark:text-[#EDF1EE]"
                      >
                        <option value="ORDER_HR">Наказ по особовому складу</option>
                        <option value="ORDER_LINE">Наказ по стройовій частині</option>
                        <option value="RACS">Свідоцтво РАЦС</option>
                        <option value="COURT">Рішення суду</option>
                        <option value="PRESCRIPTION">Припис</option>
                      </select>
                      <input
                        type="date"
                        value={srvDate}
                        onChange={(e) => setSrvDate(e.target.value)}
                        className="min-h-[44px] rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-xs font-mono text-[#171C19] dark:text-[#EDF1EE]"
                      />
                      <input
                        type="text"
                        placeholder="Орган видачі *"
                        value={srvIssuer}
                        onChange={(e) => setSrvIssuer(e.target.value)}
                        className="min-h-[44px] rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-xs text-[#171C19] dark:text-[#EDF1EE] placeholder:text-[#78827B] dark:placeholder:text-[#7B877F]"
                      />
                      <input
                        type="text"
                        placeholder="Номер документа-підстави *"
                        value={srvDocNumber}
                        onChange={(e) => setSrvDocNumber(e.target.value)}
                        className="min-h-[44px] rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-xs text-[#171C19] dark:text-[#EDF1EE] placeholder:text-[#78827B] dark:placeholder:text-[#7B877F]"
                      />
                    </div>
                    {srvError && <div className="text-xs text-[#C95046]">{srvError}</div>}
                    <div className="flex gap-2">
                      <button type="submit" className="min-h-[40px] px-4 rounded-lg bg-[#9E5A0E] dark:bg-[#D98A2B] text-white dark:text-[#111412] text-xs font-semibold">
                        Зберегти подію
                      </button>
                      <button type="button" onClick={() => setShowServiceForm(false)} className="min-h-[40px] px-3 rounded-lg text-xs text-[#525C56] dark:text-[#A3AFA7]">
                        Скасувати
                      </button>
                    </div>
                  </form>
                )}

                <div className="divide-y divide-[#DCE0DA] dark:divide-[#2B332E]">
                  {person.serviceEvents.map((ev) => (
                    <div key={ev.id} className="py-2.5 text-sm space-y-0.5">
                      <div className="font-semibold text-[#171C19] dark:text-[#EDF1EE]">{ev.summary}</div>
                      <div className="text-xs text-[#525C56] dark:text-[#A3AFA7]">
                        <span className="font-mono">{formatDateUa(ev.effectiveDate)}</span> · {ev.docBasisIssuer} · {ev.docBasisNumber}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {person.isActive && (
                <section className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#C95046]/30 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-[#C95046]">Виключення зі списків</div>
                      <div className="text-xs text-[#525C56] dark:text-[#A3AFA7]">
                        Картка не видаляється фізично — уся історія зберігається.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowExcludeForm((v) => !v)}
                      className="min-h-[40px] px-3 rounded-lg border border-[#C95046]/40 text-xs font-semibold text-[#C95046] whitespace-nowrap"
                    >
                      Виключити
                    </button>
                  </div>
                  {showExcludeForm && (
                    <div className="space-y-2 pt-2 border-t border-[#DCE0DA] dark:border-[#2B332E]">
                      <input type="text" placeholder="Підстава виключення *" value={excReason} onChange={(e) => setExcReason(e.target.value)} className="w-full min-h-[44px] rounded-lg bg-[#F4F5F2] dark:bg-[#222824] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE] placeholder:text-[#78827B] dark:placeholder:text-[#7B877F]" />
                      <input type="text" placeholder="Наказ (дата і номер) *" value={excOrder} onChange={(e) => setExcOrder(e.target.value)} className="w-full min-h-[44px] rounded-lg bg-[#F4F5F2] dark:bg-[#222824] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE] placeholder:text-[#78827B] dark:placeholder:text-[#7B877F]" />
                      <input type="text" placeholder="Куди вибув / куди направлено документи *" value={excDest} onChange={(e) => setExcDest(e.target.value)} className="w-full min-h-[44px] rounded-lg bg-[#F4F5F2] dark:bg-[#222824] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE] placeholder:text-[#78827B] dark:placeholder:text-[#7B877F]" />
                      {excError && <div className="text-xs text-[#C95046]">{excError}</div>}
                      <button
                        type="button"
                        onClick={() => {
                          if (!excReason.trim() || !excOrder.trim() || !excDest.trim()) {
                            setExcError('Заповніть усі три обов’язкових поля виключення');
                            return;
                          }
                          onExcludePerson(person.personKey, excReason.trim(), excOrder.trim(), excDest.trim());
                          setShowExcludeForm(false);
                        }}
                        className="min-h-[44px] px-4 rounded-lg bg-[#C95046] text-white text-sm font-semibold"
                      >
                        Підтвердити виключення
                      </button>
                    </div>
                  )}
                </section>
              )}
            </>
          )}

          {tab === 'family' && (
            <section className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] p-4 space-y-3">
              <div className="pb-2 border-b border-[#DCE0DA] dark:border-[#2B332E] text-sm">
                <span className="text-[#525C56] dark:text-[#A3AFA7]">Сімейний стан: </span>
                <strong className="text-[#171C19] dark:text-[#EDF1EE]">{MARITAL_LABEL[person.maritalStatus]}</strong>
                {person.maritalDocRef ? <span className="text-xs text-[#525C56] dark:text-[#A3AFA7]"> · {person.maritalDocRef}</span> : null}
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#525C56] dark:text-[#A3AFA7]">
                  Близькі родичі та контакти сповіщення ({person.family.length})
                </span>
                <button
                  type="button"
                  onClick={() => setShowFamilyForm((v) => !v)}
                  className="min-h-[38px] px-3 rounded-lg bg-[#F4F5F2] dark:bg-[#222824] text-xs font-semibold text-[#171C19] dark:text-[#EDF1EE] flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Додати родича</span>
                </button>
              </div>

              {showFamilyForm && (
                <form onSubmit={handleAddFamily} className="p-3 rounded-xl bg-[#F4F5F2] dark:bg-[#222824] space-y-2">
                  <select value={famRel} onChange={(e) => setFamRel(e.target.value as FamilyMember['relation'])} className="w-full min-h-[44px] rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE]">
                    {Object.entries(RELATION_LABEL).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                  <input type="text" placeholder="ПІБ повністю *" value={famName} onChange={(e) => setFamName(e.target.value)} className="w-full min-h-[44px] rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE] placeholder:text-[#78827B] dark:placeholder:text-[#7B877F]" />
                  <input type="text" placeholder="Телефон" value={famPhone} onChange={(e) => setFamPhone(e.target.value)} className="w-full min-h-[44px] rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm font-mono text-[#171C19] dark:text-[#EDF1EE] placeholder:text-[#78827B] dark:placeholder:text-[#7B877F]" />
                  <input type="text" placeholder="Адреса проживання" value={famAddress} onChange={(e) => setFamAddress(e.target.value)} className="w-full min-h-[44px] rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE] placeholder:text-[#78827B] dark:placeholder:text-[#7B877F]" />
                  <button type="submit" className="min-h-[40px] px-4 rounded-lg bg-[#9E5A0E] dark:bg-[#D98A2B] text-white dark:text-[#111412] text-xs font-semibold">
                    Зберегти
                  </button>
                </form>
              )}

              <div className="divide-y divide-[#DCE0DA] dark:divide-[#2B332E]">
                {person.family.map((f) => (
                  <div key={f.id} className="py-2.5 text-sm space-y-0.5">
                    <div className="font-semibold text-[#171C19] dark:text-[#EDF1EE]">
                      {RELATION_LABEL[f.relation]} · {f.fullName}
                    </div>
                    <div className="text-xs text-[#525C56] dark:text-[#A3AFA7]">
                      {f.phone || 'Без телефону'} · {f.address || 'Без адреси'}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {tab === 'gear_med' && (
            <>
              <section className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-[#525C56] dark:text-[#A3AFA7]">
                    Щомісячні перевірки (п. 19 розд. II)
                  </div>
                  <button
                    type="button"
                    onClick={handleAddMonthlyCheck}
                    className="min-h-[38px] px-3 rounded-lg bg-[#F4F5F2] dark:bg-[#222824] text-xs font-semibold text-[#171C19] dark:text-[#EDF1EE]"
                  >
                    + Зафіксувати перевірку
                  </button>
                </div>
                <div className="divide-y divide-[#DCE0DA] dark:divide-[#2B332E]">
                  {person.monthlyChecks.map((c) => (
                    <div key={c.id} className="py-2 text-xs text-[#525C56] dark:text-[#A3AFA7] space-y-0.5">
                      <div className="font-semibold text-sm text-[#171C19] dark:text-[#EDF1EE]">
                        {formatDateUa(c.checkDate)} · {c.checkedBy}
                      </div>
                      <div>
                        Документи: {c.idDocOk ? 'OK' : 'Ні'} · Зброя: {c.weaponMarkOk ? 'OK' : 'Ні'} · Жетон: {c.dogTagOk ? 'OK' : 'Відсутній'} · Група крові: {c.bloodMarkOk ? 'OK' : 'Ні'}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] p-4 space-y-2">
                <div className="text-xs font-semibold text-[#525C56] dark:text-[#A3AFA7]">
                  Медичні записи, поранення та ВЛК ({person.medicalRecords.length})
                </div>
                {person.medicalRecords.length === 0 ? (
                  <p className="text-sm text-[#525C56] dark:text-[#A3AFA7]">Записів немає.</p>
                ) : (
                  person.medicalRecords.map((m) => (
                    <div key={m.id} className="py-2 text-sm border-b last:border-b-0 border-[#DCE0DA] dark:border-[#2B332E]">
                      <div className="font-semibold text-[#171C19] dark:text-[#EDF1EE]">{m.summary}</div>
                      <div className="text-xs text-[#525C56] dark:text-[#A3AFA7]">
                        {formatDateUa(m.eventDate)} · {m.facility} · {m.vlkResult ?? '—'}
                      </div>
                    </div>
                  ))
                )}
              </section>

              <section className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] p-4 space-y-2">
                <div className="text-xs font-semibold text-[#525C56] dark:text-[#A3AFA7]">
                  МПЗ якості, нагороди, стягнення, судимість ({person.profileNotes.length})
                </div>
                {person.profileNotes.map((n) => (
                  <div key={n.id} className="py-2 text-sm border-b last:border-b-0 border-[#DCE0DA] dark:border-[#2B332E]">
                    <div className="text-xs font-semibold text-[#525C56] dark:text-[#A3AFA7]">
                      {n.noteKind === 'CONVICTION' ? 'Судимість (п. 10–11 розд. XII)' : 'Характеристика / запис'}
                      {n.eventDate ? ` · ${formatDateUa(n.eventDate)}` : ''}
                    </div>
                    <div className="text-[#171C19] dark:text-[#EDF1EE] mt-0.5">{n.content}</div>
                  </div>
                ))}
              </section>
            </>
          )}

          {tab === 'movements' && (
            <>
              <section className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#525C56] dark:text-[#A3AFA7]">
                    Тимчасові вибуття / прибуття ({person.movements.length})
                  </span>
                  {person.isActive && (
                    <button
                      type="button"
                      onClick={() => setShowMovementForm((v) => !v)}
                      className="min-h-[38px] px-3 rounded-lg bg-[#F4F5F2] dark:bg-[#222824] text-xs font-semibold text-[#171C19] dark:text-[#EDF1EE]"
                    >
                      + Оформити вибуття
                    </button>
                  )}
                </div>

                {showMovementForm && (
                  <form onSubmit={handleAddMovement} className="p-3 rounded-xl bg-[#F4F5F2] dark:bg-[#222824] space-y-2">
                    <select value={movStatus} onChange={(e) => setMovStatus(e.target.value as StatusCode)} className="w-full min-h-[44px] rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE]">
                      {STATUS_CATALOG.filter((s) => s.code !== '+').map((s) => (
                        <option key={s.code} value={s.code}>{s.code} — {s.label}</option>
                      ))}
                    </select>
                    <input type="text" placeholder="Місце вибуття (в/ч / госпіталь / н.п.) *" value={movDest} onChange={(e) => setMovDest(e.target.value)} className="w-full min-h-[44px] rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE] placeholder:text-[#78827B] dark:placeholder:text-[#7B877F]" />
                    <input type="text" placeholder="Підстава / причина *" value={movReason} onChange={(e) => setMovReason(e.target.value)} className="w-full min-h-[44px] rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE] placeholder:text-[#78827B] dark:placeholder:text-[#7B877F]" />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input type="text" placeholder="Документ-підстава" value={movDoc} onChange={(e) => setMovDoc(e.target.value)} className="min-h-[44px] rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-xs text-[#171C19] dark:text-[#EDF1EE] placeholder:text-[#78827B] dark:placeholder:text-[#7B877F]" />
                      <input type="text" placeholder="Строк (напр. 15+2 або ?)" value={movDuration} onChange={(e) => setMovDuration(e.target.value)} className="min-h-[44px] rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-xs text-[#171C19] dark:text-[#EDF1EE] placeholder:text-[#78827B] dark:placeholder:text-[#7B877F]" />
                    </div>
                    <input type="date" aria-label="Планова дата повернення" value={movReturn} onChange={(e) => setMovReturn(e.target.value)} className="w-full min-h-[44px] rounded-lg bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-xs font-mono text-[#171C19] dark:text-[#EDF1EE]" />
                    <button type="submit" className="min-h-[40px] px-4 rounded-lg bg-[#9E5A0E] dark:bg-[#D98A2B] text-white dark:text-[#111412] text-xs font-semibold">
                      Зберегти вибуття
                    </button>
                  </form>
                )}

                {person.movements.length === 0 ? (
                  <p className="text-sm text-[#525C56] dark:text-[#A3AFA7]">Історія переміщень порожня.</p>
                ) : (
                  <div className="divide-y divide-[#DCE0DA] dark:divide-[#2B332E]">
                    {person.movements.map((m) => (
                      <div key={m.id} className="py-2.5 text-sm space-y-0.5">
                        <div className="font-semibold text-[#171C19] dark:text-[#EDF1EE]">
                          {m.statusCode} · {m.originOrDest}
                        </div>
                        <div className="text-xs text-[#525C56] dark:text-[#A3AFA7]">
                          {m.reason} · з {formatDateUa(m.startDate)} · строк: {m.durationText ?? '?'}
                          {m.plannedReturnDate ? ` · план: ${formatDateUa(m.plannedReturnDate)}` : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] p-4 space-y-2">
                <div className="text-xs font-semibold text-[#525C56] dark:text-[#A3AFA7]">
                  Останні перевірки присутності ({person.attendance.length})
                </div>
                {person.attendance.slice(0, 6).map((a) => (
                  <div key={a.id} className="py-1.5 flex items-center justify-between text-xs border-b last:border-b-0 border-[#DCE0DA] dark:border-[#2B332E]">
                    <span className="font-mono text-[#171C19] dark:text-[#EDF1EE]">{formatDateUa(a.checkDate)}</span>
                    <span className="text-[#525C56] dark:text-[#A3AFA7]">{a.checkedBy}</span>
                    <span className="font-semibold text-[#171C19] dark:text-[#EDF1EE]">{a.statusCode}</span>
                  </div>
                ))}
              </section>
            </>
          )}

          {tab === 'docs' && (
            <section className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] p-4 space-y-2">
              <div className="text-xs font-semibold text-[#525C56] dark:text-[#A3AFA7]">
                Зашифровані документи-підстави та вкладення ({person.attachments.length})
              </div>
              {person.attachments.length === 0 ? (
                <p className="text-sm text-[#525C56] dark:text-[#A3AFA7]">Файлів ще немає.</p>
              ) : (
                <div className="divide-y divide-[#DCE0DA] dark:divide-[#2B332E]">
                  {person.attachments.map((att) => (
                    <div key={att.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                      <div className="min-w-0">
                        <div className="font-semibold text-[#171C19] dark:text-[#EDF1EE] truncate">{att.title}</div>
                        <div className="text-xs text-[#525C56] dark:text-[#A3AFA7]">
                          {att.docType} · {formatDateUa(att.date)}
                        </div>
                      </div>
                      <span className="text-xs font-mono tabular-nums text-[#525C56] dark:text-[#A3AFA7] shrink-0">
                        {att.sizeKb} KB
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
