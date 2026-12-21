import type { IdType, LocationCode, LocationMeta, Person, StatusCode, StatusMeta, UnitSlot } from '../types';

export const STATUS_CATALOG: StatusMeta[] = [
  { code: '+', label: 'Присутній / в строю', shortLabel: 'В строю', countsPresent: true },
  { code: 'вдр', label: 'Відрядження', shortLabel: 'Відрядження', countsPresent: false },
  { code: 'від', label: 'Відпустка', shortLabel: 'Відпустка', countsPresent: false },
  { code: 'ВП', label: 'Відпустка для лікування після поранення', shortLabel: 'Відп. пор.', countsPresent: false },
  { code: 'лік', label: 'Лікування (хвороба)', shortLabel: 'Лікування', countsPresent: false },
  { code: 'ЛП', label: 'Лікування після поранення', shortLabel: 'Лік. пор.', countsPresent: false },
  { code: 'СЗЧ', label: 'Самовільне залишення частини', shortLabel: 'СЗЧ', countsPresent: false },
  { code: 'ЗБ', label: 'Зниклий безвісти', shortLabel: 'Зник. б/в', countsPresent: false },
  { code: 'пол', label: 'В полоні', shortLabel: 'Полон', countsPresent: false },
  { code: 'заг', label: 'Загибель (тільки в дату події)', shortLabel: 'Загибель', countsPresent: false, eventDateOnly: true },
  { code: 'пом', label: 'Помер (тільки в дату події)', shortLabel: 'Помер', countsPresent: false, eventDateOnly: true },
];

export const LOCATION_CATALOG: LocationMeta[] = [
  { code: 'ON_DUTY', label: 'На виконанні' },
  { code: 'ASSEMBLY_AREA', label: 'Район зосередження' },
  { code: 'WORKSHOP', label: 'Майстерня' },
];

export function getLocationMeta(code?: LocationCode): LocationMeta | null {
  if (!code) return null;
  return LOCATION_CATALOG.find((item) => item.code === code) ?? null;
}

export function getStatusMeta(code: StatusCode): StatusMeta {
  return STATUS_CATALOG.find((s) => s.code === code) ?? STATUS_CATALOG[0];
}

const RNOKPP_WEIGHTS = [-1, 5, 7, 9, 4, 6, 10, 5, 7];

export function normalizeIdValue(idType: IdType, raw: string): string {
  const trimmed = raw.trim().toUpperCase().replace(/[\s-]+/g, '');
  if (idType === 'RNOKPP') {
    return trimmed.replace(/\D/g, '');
  }
  return trimmed;
}

export interface RnokppValidation {
  valid: boolean;
  normalized: string;
  error?: string;
  birthDate?: string; // YYYY-MM-DD
  sex?: 'M' | 'F';
}

export function validateRnokpp(raw: string): RnokppValidation {
  const normalized = normalizeIdValue('RNOKPP', raw);
  if (normalized.length !== 10) {
    return {
      valid: false,
      normalized,
      error: 'РНОКПП має містити рівно 10 цифр',
    };
  }

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(normalized[i]) * RNOKPP_WEIGHTS[i];
  }
  const control = ((sum % 11) % 10 + 10) % 10;
  if (control !== Number(normalized[9])) {
    return {
      valid: false,
      normalized,
      error: 'Невірна контрольна цифра РНОКПП',
    };
  }

  const daysSince1899 = Number(normalized.slice(0, 5));
  const baseDate = Date.UTC(1899, 11, 31);
  const birth = new Date(baseDate + daysSince1899 * 86400000);
  const y = birth.getUTCFullYear();
  const m = String(birth.getUTCMonth() + 1).padStart(2, '0');
  const d = String(birth.getUTCDate()).padStart(2, '0');
  const birthDate = y >= 1920 && y <= 2015 ? `${y}-${m}-${d}` : undefined;
  const sex: 'M' | 'F' = Number(normalized[8]) % 2 === 1 ? 'M' : 'F';

  return {
    valid: true,
    normalized,
    birthDate,
    sex,
  };
}

/**
 * Computes a deterministic synthetic RNOKPP for a given birth date and sequence (tests & seed only).
 */
export function buildValidRnokpp(birthDateIso: string, serial4: number): string {
  const [y, m, d] = birthDateIso.split('-').map(Number);
  const baseDate = Date.UTC(1899, 11, 31);
  const target = Date.UTC(y, m - 1, d);
  const days = Math.round((target - baseDate) / 86400000);
  const first9 = `${String(days).padStart(5, '0')}${String(serial4).padStart(4, '0')}`;
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(first9[i]) * RNOKPP_WEIGHTS[i];
  }
  const control = ((sum % 11) % 10 + 10) % 10;
  return `${first9}${control}`;
}

/**
 * Prototype deterministic key derivation (production Android uses HMAC-SHA256 with Keystore pepper).
 */
export function derivePersonKey(idType: IdType, rawValue: string): string {
  const norm = normalizeIdValue(idType, rawValue);
  if (idType === 'TEMP_UNIDENTIFIED') {
    return `tmp:${norm.toLowerCase()}`;
  }
  const input = `${idType}:${norm}`;
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const part = (n: number) => (n >>> 0).toString(16).padStart(8, '0');
  return `${part(h1)}${part(h2)}${part(h1 ^ 0x9e3779b9)}${part(h2 ^ 0x85ebca6b)}${part(h1 + h2)}${part(h1 ^ h2)}${part(Math.imul(h1, 31))}${part(Math.imul(h2, 17))}`;
}

export function formatFullName(person: Pick<Person, 'lastName' | 'firstName' | 'patronymic'>): string {
  return [person.lastName.toUpperCase(), person.firstName, person.patronymic].filter(Boolean).join(' ').trim();
}

export function formatDateUa(iso?: string): string {
  if (!iso) return '—';
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return iso;
  return `${match[3]}.${match[2]}.${match[1]}`;
}

export function maskIdValue(idType: IdType, value: string, masked: boolean): string {
  if (!value) return '—';
  if (!masked) return value;
  if (idType === 'TEMP_UNIDENTIFIED') return `Тимч. ...${value.slice(-4)}`;
  if (value.length <= 4) return '••••';
  return `${'•'.repeat(Math.max(2, value.length - 4))}${value.slice(-4)}`;
}

export function matchesPersonQuery(person: Person, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;

  const fullName = formatFullName(person).toLowerCase();
  const callsign = person.callsign.toLowerCase();
  const idNorm = person.idValue.toLowerCase().replace(/[\s-]+/g, '');
  const qCompact = q.replace(/[\s-]+/g, '');
  const dobUa = formatDateUa(person.birthDate).toLowerCase();
  const dobIso = person.birthDate.toLowerCase();

  return (
    fullName.includes(q) ||
    callsign.includes(q) ||
    idNorm.includes(qCompact) ||
    dobUa.includes(q) ||
    dobIso.includes(q)
  );
}

const UK_COLLATOR = new Intl.Collator('uk', { sensitivity: 'base' });

export function sortPersonsAlphabetically(persons: Person[]): Person[] {
  return [...persons].sort((a, b) => {
    const lastCmp = UK_COLLATOR.compare(a.lastName, b.lastName);
    if (lastCmp !== 0) return lastCmp;
    const firstCmp = UK_COLLATOR.compare(a.firstName, b.firstName);
    if (firstCmp !== 0) return firstCmp;
    return UK_COLLATOR.compare(a.patronymic, b.patronymic);
  });
}

export function groupPersonsByLetter(persons: Person[]): Array<{ letter: string; items: Person[] }> {
  const sorted = sortPersonsAlphabetically(persons);
  const map = new Map<string, Person[]>();
  for (const p of sorted) {
    const letter = (p.lastName.trim().charAt(0) || '#').toUpperCase();
    const list = map.get(letter) ?? [];
    list.push(p);
    map.set(letter, list);
  }
  return Array.from(map.entries()).map(([letter, items]) => ({ letter, items }));
}

export interface StrengthSummary {
  slotsTotal: number;
  slotsFilled: number;
  slotsVacant: number;
  listedTotal: number;
  presentCount: number;
  absentCount: number;
  onRationsCount: number;
  excludedCount: number;
}

export function calculateStrengthSummary(persons: Person[], slots: UnitSlot[]): StrengthSummary {
  const activePersons = persons.filter((p) => p.isActive);
  const excludedCount = persons.length - activePersons.length;
  const slotsTotal = slots.length;
  const slotsFilled = slots.filter((s) => s.assignedPersonKey !== null).length;
  const presentCount = activePersons.filter((p) => p.currentStatus === '+').length;
  const onRationsCount = activePersons.filter((p) => p.onRations).length;
  return {
    slotsTotal,
    slotsFilled,
    slotsVacant: slotsTotal - slotsFilled,
    listedTotal: activePersons.length,
    presentCount,
    absentCount: activePersons.length - presentCount,
    onRationsCount,
    excludedCount,
  };
}

function escapeCsvCell(value: string | number | boolean | undefined | null): string {
  const str = String(value ?? '');
  if (/[",;\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildOrder687Csv(persons: Person[], slots: UnitSlot[]): string {
  const slotByPerson = new Map<string, UnitSlot>();
  for (const s of slots) {
    if (s.assignedPersonKey) slotByPerson.set(s.assignedPersonKey, s);
  }

  const headers = [
    'РНОКПП / ID',
    'Тип ID',
    'Звання',
    'ПРІЗВИЩЕ',
    'Ім’я',
    'По батькові',
    'Позивний',
    'Індекс посади',
    'Посада',
    'ШПК',
    'ВОС',
    'Тариф',
    'Вид служби',
    'Дата народження',
    'Місце народження',
    'Стать',
    'Ким призваний',
    'Дата призову',
    'Зараховано до списків',
    'Статус',
    'Місце перебування',
    'На продзабезпеченні',
    'Жетон',
    'Зброя',
    'Група крові',
    'Активний у списках',
    'Дата виключення',
  ];

  const rows = sortPersonsAlphabetically(persons).map((p) => {
    const slot = slotByPerson.get(p.personKey);
    return [
      p.idValue,
      p.idType,
      p.rank,
      p.lastName.toUpperCase(),
      p.firstName,
      p.patronymic,
      p.callsign,
      slot?.positionIndex ?? '',
      slot?.positionTitle ?? (p.isInDisposal ? 'У розпорядженні' : ''),
      slot?.shpk ?? '',
      slot?.vos ?? '',
      slot?.tariffGrade ?? '',
      p.serviceType,
      formatDateUa(p.birthDate),
      p.birthPlace,
      p.sex === 'M' ? 'Ч' : 'Ж',
      p.conscriptionOrgan,
      formatDateUa(p.conscriptionDate),
      formatDateUa(p.enlistedDate),
      p.currentStatus,
      getLocationMeta(p.currentLocation)?.label ?? '',
      p.onRations ? 'Так' : 'Ні',
      p.dogTagIssued ? p.dogTagNumber : 'Не видано',
      p.weaponInfo,
      p.bloodType && p.rhFactor ? `${p.bloodType} (${p.rhFactor})` : '',
      p.isActive ? 'Так' : 'Ні',
      formatDateUa(p.excludedDate),
    ]
      .map(escapeCsvCell)
      .join(';');
  });

  return '\uFEFF' + [headers.map(escapeCsvCell).join(';'), ...rows].join('\r\n');
}
