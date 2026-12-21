import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LOCATION_CATALOG,
  buildOrder687Csv,
  buildValidRnokpp,
  calculateStrengthSummary,
  derivePersonKey,
  formatDateUa,
  getLocationMeta,
  groupPersonsByLetter,
  maskIdValue,
  matchesPersonQuery,
  validateRnokpp,
} from './rnokpp';
import type { Person, UnitSlot } from '../types';

function makePerson(overrides: Partial<Person> = {}): Person {
  const idValue = overrides.idValue ?? buildValidRnokpp('1991-05-14', 1235);
  return {
    personKey: derivePersonKey('RNOKPP', idValue),
    idType: 'RNOKPP',
    idValue,
    lastName: 'Бондар',
    firstName: 'Олексій',
    patronymic: 'Іванович',
    previousNames: [],
    callsign: 'Клен',
    birthDate: '1991-05-14',
    birthPlace: 'м. Полтава',
    sex: 'M',
    citizenship: 'Україна',
    phone: '000-000-00-01',
    homeAddress: 'м. Полтава, вул. Тестова, 1',
    maritalStatus: 'MARRIED',
    maritalDocRef: 'Свідоцтво ТЕСТ-01',
    category: 'SOLDIER',
    serviceType: 'MOBILIZATION',
    rank: 'Солдат',
    isInDisposal: false,
    enlistedFrom: 'Тестовий РТЦК',
    enlistedDate: '2024-02-01',
    conscriptionOrgan: 'Тестовий РТЦК',
    conscriptionDate: '2024-02-01',
    seniorityLabel: '2 р. 10 міс.',
    currentStatus: '+',
    onRations: true,
    bloodType: 'A',
    rhFactor: '+',
    dogTagIssued: true,
    dogTagNumber: idValue,
    weaponInfo: 'АК-74 ТЕСТ-001',
    isVeteran: false,
    hasRelativesAbroad: false,
    isActive: true,
    docs: [],
    serviceEvents: [],
    education: [],
    family: [],
    monthlyChecks: [],
    medicalRecords: [],
    profileNotes: [],
    movements: [],
    attendance: [],
    losses: [],
    leaves: [],
    attachments: [],
    updatedAt: '2026-12-21T00:00:00Z',
    ...overrides,
  };
}

test('validateRnokpp accepts valid checksum and extracts birth date and sex', () => {
  const validMale = buildValidRnokpp('1991-05-14', 1235);
  const res = validateRnokpp(validMale);
  assert.equal(res.valid, true);
  assert.equal(res.birthDate, '1991-05-14');
  assert.equal(res.sex, 'M');

  const validFemale = buildValidRnokpp('1995-08-24', 1234);
  const resF = validateRnokpp(validFemale);
  assert.equal(resF.valid, true);
  assert.equal(resF.birthDate, '1995-08-24');
  assert.equal(resF.sex, 'F');
});

test('validateRnokpp rejects wrong length and tampered checksum', () => {
  assert.equal(validateRnokpp('12345').valid, false);
  const valid = buildValidRnokpp('1990-01-10', 1111);
  const badLastDigit = (Number(valid[9]) + 1) % 10;
  const tampered = valid.slice(0, 9) + String(badLastDigit);
  assert.equal(validateRnokpp(tampered).valid, false);
});

test('derivePersonKey is deterministic and strips formatting', () => {
  const raw = buildValidRnokpp('1988-03-07', 2001);
  const formatted = `${raw.slice(0, 5)}-${raw.slice(5)}`;
  assert.equal(derivePersonKey('RNOKPP', raw), derivePersonKey('RNOKPP', formatted));
  assert.notEqual(derivePersonKey('RNOKPP', raw), derivePersonKey('PASSPORT_REFUSAL', raw));
});

test('matchesPersonQuery searches by full name, callsign, RNOKPP, and birth date', () => {
  const p = makePerson();
  assert.equal(matchesPersonQuery(p, 'бондар'), true);
  assert.equal(matchesPersonQuery(p, 'олексій'), true);
  assert.equal(matchesPersonQuery(p, 'клен'), true);
  assert.equal(matchesPersonQuery(p, p.idValue.slice(-4)), true);
  assert.equal(matchesPersonQuery(p, '14.05.1991'), true);
  assert.equal(matchesPersonQuery(p, '1991'), true);
  assert.equal(matchesPersonQuery(p, 'немає такого'), false);
});

test('groupPersonsByLetter sorts alphabetically in Ukrainian', () => {
  const p1 = makePerson({ lastName: 'Шевченко', idValue: buildValidRnokpp('1990-01-01', 1001) });
  const p2 = makePerson({ lastName: 'Андрієнко', idValue: buildValidRnokpp('1990-01-02', 1003) });
  const p3 = makePerson({ lastName: 'Іваненко', idValue: buildValidRnokpp('1990-01-03', 1005) });
  const groups = groupPersonsByLetter([p1, p2, p3]);
  assert.deepEqual(
    groups.map((g) => g.letter),
    ['А', 'І', 'Ш'],
  );
});

test('calculateStrengthSummary computes present, absent, rations, and vacancies', () => {
  const p1 = makePerson({ currentStatus: '+', onRations: true, idValue: buildValidRnokpp('1990-01-01', 1011) });
  const p2 = makePerson({ currentStatus: 'вдр', onRations: false, idValue: buildValidRnokpp('1990-01-02', 1013) });
  const p3 = makePerson({ currentStatus: '+', onRations: false, isActive: false, idValue: buildValidRnokpp('1990-01-03', 1015) });
  const slots: UnitSlot[] = [
    { slotId: 's1', groupId: 'g1', positionTitle: 'КВ', positionIndex: '001', shpk: 'Лейтенант', vos: '021000', tariffGrade: 12, assignedPersonKey: p1.personKey, sortOrder: 0 },
    { slotId: 's2', groupId: 'g1', positionTitle: 'ГСВ', positionIndex: '002', shpk: 'Старший сержант', vos: '100915', tariffGrade: 8, assignedPersonKey: p2.personKey, sortOrder: 1 },
    { slotId: 's3', groupId: 'g1', positionTitle: 'Стрілець', positionIndex: '003', shpk: 'Солдат', vos: '100915', tariffGrade: 4, assignedPersonKey: null, sortOrder: 2 },
  ];
  const summary = calculateStrengthSummary([p1, p2, p3], slots);
  assert.equal(summary.slotsTotal, 3);
  assert.equal(summary.slotsFilled, 2);
  assert.equal(summary.slotsVacant, 1);
  assert.equal(summary.listedTotal, 2);
  assert.equal(summary.presentCount, 1);
  assert.equal(summary.absentCount, 1);
  assert.equal(summary.onRationsCount, 1);
  assert.equal(summary.excludedCount, 1);
});

test('maskIdValue and formatDateUa handle masking and formatting cleanly', () => {
  assert.equal(formatDateUa('1991-05-14'), '14.05.1991');
  assert.equal(maskIdValue('RNOKPP', '1234567890', true), '••••••7890');
  assert.equal(maskIdValue('RNOKPP', '1234567890', false), '1234567890');
});

test('LOCATION_CATALOG defines required locations and getLocationMeta handles unset values', () => {
  assert.deepEqual(
    LOCATION_CATALOG.map((item) => item.label),
    ['На виконанні', 'Район зосередження', 'Майстерня'],
  );
  assert.equal(getLocationMeta('ON_DUTY')?.label, 'На виконанні');
  assert.equal(getLocationMeta('ASSEMBLY_AREA')?.label, 'Район зосередження');
  assert.equal(getLocationMeta('WORKSHOP')?.label, 'Майстерня');
  assert.equal(getLocationMeta(undefined), null);
});

test('buildOrder687Csv includes BOM and expected header columns', () => {
  const p = makePerson({ currentLocation: 'WORKSHOP' });
  const csv = buildOrder687Csv([p], []);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('РНОКПП / ID'));
  assert.ok(csv.includes('Місце перебування'));
  assert.ok(csv.includes('Майстерня'));
  assert.ok(csv.includes('БОНДАР'));
});
