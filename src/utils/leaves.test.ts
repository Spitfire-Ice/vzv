import test from 'node:test';
import assert from 'node:assert/strict';
import type { LeaveRecord, Person } from '../types';
import {
  ANNUAL_LIMIT_DAYS,
  ANNUAL_MAX_PARTS,
  FAMILY_LIMIT_DAYS,
  MAX_TRAVEL_DAYS,
  computeLeaveEndDate,
  computeLeaveReturnDate,
  entryTouchesMonth,
  findLeaveOverlaps,
  formatLeaveDaysBreakdown,
  getAvailableLeaveYears,
  getTotalAbsenceDays,
  summarizePersonLeavesForYear,
  validateLeaveDraft,
} from './leaves';

function makeLeave(overrides: Partial<LeaveRecord> = {}): LeaveRecord {
  return {
    id: overrides.id ?? 'lv-1',
    year: overrides.year ?? 2026,
    type: overrides.type ?? 'ANNUAL',
    status: overrides.status ?? 'COMPLETED',
    startDate: overrides.startDate ?? '2026-06-01',
    leaveDays: overrides.leaveDays ?? 15,
    travelDays: overrides.travelDays ?? 2,
    createdAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

function makeStubPerson(personKey: string, leaves: LeaveRecord[], isActive = true): Person {
  return {
    personKey,
    idType: 'RNOKPP',
    idValue: '1234567890',
    lastName: 'ТЕСТ',
    firstName: 'Іван',
    patronymic: 'Іванович',
    previousNames: [],
    callsign: '',
    birthDate: '1990-01-01',
    birthPlace: 'м. Київ',
    sex: 'M',
    citizenship: 'Україна',
    phone: '',
    homeAddress: '',
    maritalStatus: 'SINGLE',
    maritalDocRef: '',
    category: 'SOLDIER',
    serviceType: 'MOBILIZATION',
    rank: 'Солдат',
    isInDisposal: false,
    enlistedFrom: '',
    enlistedDate: '2024-01-01',
    conscriptionOrgan: '',
    conscriptionDate: '2024-01-01',
    seniorityLabel: '',
    currentStatus: '+',
    onRations: true,
    bloodType: 'O',
    rhFactor: '+',
    dogTagIssued: true,
    dogTagNumber: '',
    weaponInfo: '',
    isVeteran: false,
    hasRelativesAbroad: false,
    isActive,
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
    leaves,
    attachments: [],
    updatedAt: '2026-01-01T00:00:00Z',
  };
}

test('computeLeaveEndDate and computeLeaveReturnDate account for travel days (0..4)', () => {
  const end = computeLeaveEndDate('2026-06-01', 15, 2);
  const ret = computeLeaveReturnDate('2026-06-01', 15, 2);
  assert.equal(end, '2026-06-17');
  assert.equal(ret, '2026-06-18');

  // Crosses year boundary cleanly
  assert.equal(computeLeaveEndDate('2026-12-20', 15, 4), '2027-01-07');
  assert.equal(getTotalAbsenceDays({ leaveDays: 15, travelDays: 4 }), 19);
  assert.equal(formatLeaveDaysBreakdown({ leaveDays: 15, travelDays: 2 }), '15 + 2 дор. = 17 діб');
  assert.equal(formatLeaveDaysBreakdown({ leaveDays: 10, travelDays: 0 }), '10 діб');
});

test('summarizePersonLeavesForYear keeps travel days separate from annual 30d and family 15d quotas', () => {
  const p = makeStubPerson('p1', [
    makeLeave({ id: 'a1', year: 2026, type: 'ANNUAL', status: 'COMPLETED', startDate: '2026-03-01', leaveDays: 15, travelDays: 3 }),
    makeLeave({ id: 'a2', year: 2026, type: 'ANNUAL', status: 'PLANNED', startDate: '2026-09-01', leaveDays: 10, travelDays: 2 }),
    makeLeave({ id: 'f1', year: 2026, type: 'FAMILY', status: 'COMPLETED', startDate: '2026-05-10', leaveDays: 5, travelDays: 1 }),
    makeLeave({ id: 'c1', year: 2026, type: 'ANNUAL', status: 'CANCELLED', startDate: '2026-04-01', leaveDays: 15, travelDays: 2 }),
    makeLeave({ id: 'prev', year: 2025, type: 'ANNUAL', status: 'COMPLETED', startDate: '2025-07-01', leaveDays: 30, travelDays: 4 }),
  ]);

  const s = summarizePersonLeavesForYear(p, 2026);
  assert.equal(s.annualUsedDays, 15);
  assert.equal(s.annualPlannedDays, 10);
  assert.equal(s.annualTotalDays, 25);
  assert.equal(s.annualRemainingDays, ANNUAL_LIMIT_DAYS - 25);
  assert.equal(s.annualUsedParts, 1);
  assert.equal(s.annualPlannedParts, 1);
  assert.equal(s.annualRemainingParts, ANNUAL_MAX_PARTS - 2);
  assert.equal(s.familyUsedDays, 5);
  assert.equal(s.familyRemainingDays, FAMILY_LIMIT_DAYS - 5);
  assert.equal(s.travelDaysTotal, 6);
  assert.equal(s.plannedLeaves.length, 1);
});

test('validateLeaveDraft enforces 30d / 2 parts annual, 15d family, 0..4 travel days, and self-overlap', () => {
  const p = makeStubPerson('p1', [
    makeLeave({ id: 'a1', year: 2026, type: 'ANNUAL', status: 'COMPLETED', startDate: '2026-03-01', leaveDays: 15, travelDays: 2 }),
    makeLeave({ id: 'a2', year: 2026, type: 'ANNUAL', status: 'PLANNED', startDate: '2026-08-01', leaveDays: 10, travelDays: 2 }),
    makeLeave({ id: 'f1', year: 2026, type: 'FAMILY', status: 'COMPLETED', startDate: '2026-05-01', leaveDays: 10, travelDays: 1 }),
  ]);

  // Third annual part blocked even if days remain
  const thirdPart = validateLeaveDraft(p, {
    year: 2026,
    type: 'ANNUAL',
    status: 'PLANNED',
    startDate: '2026-11-01',
    leaveDays: 5,
    travelDays: 0,
  });
  assert.equal(thirdPart.valid, false);
  assert.ok(thirdPart.errors.some((e) => e.includes('2 частини')));

  // Travel days > 4 blocked
  const badTravel = validateLeaveDraft(p, {
    year: 2026,
    type: 'FAMILY',
    status: 'PLANNED',
    startDate: '2026-11-01',
    leaveDays: 3,
    travelDays: MAX_TRAVEL_DAYS + 1,
  });
  assert.equal(badTravel.valid, false);
  assert.ok(badTravel.errors.some((e) => e.includes('дорогу')));

  // Family > 15 blocked
  const badFamily = validateLeaveDraft(p, {
    year: 2026,
    type: 'FAMILY',
    status: 'PLANNED',
    startDate: '2026-11-01',
    leaveDays: 6,
    travelDays: 2,
  });
  assert.equal(badFamily.valid, false);
  assert.ok(badFamily.errors.some((e) => e.includes('15')));

  // Valid family within limit + 4 travel days
  const okFamily = validateLeaveDraft(p, {
    year: 2026,
    type: 'FAMILY',
    status: 'PLANNED',
    startDate: '2026-11-01',
    leaveDays: 5,
    travelDays: 4,
  });
  assert.equal(okFamily.valid, true);
  assert.equal(okFamily.endDate, '2026-11-09');
  assert.equal(okFamily.returnDate, '2026-11-10');

  // Self overlap blocked
  const overlap = validateLeaveDraft(p, {
    year: 2026,
    type: 'FAMILY',
    status: 'PLANNED',
    startDate: '2026-08-10',
    leaveDays: 3,
    travelDays: 0,
  });
  assert.equal(overlap.valid, false);
  assert.ok(overlap.errors.some((e) => e.includes('перетинається')));
});

test('findLeaveOverlaps detects platoon overlaps including travel days and ignores cancelled/excluded', () => {
  const p1 = makeStubPerson('p1', [
    makeLeave({ id: 'l1', startDate: '2026-07-01', leaveDays: 10, travelDays: 2 }), // ends 2026-07-12
  ]);
  const p2 = makeStubPerson('p2', [
    makeLeave({ id: 'l2', startDate: '2026-07-12', leaveDays: 5, travelDays: 0 }), // touches travel day!
  ]);
  const p3 = makeStubPerson('p3', [
    makeLeave({ id: 'l3', status: 'CANCELLED', startDate: '2026-07-05', leaveDays: 5, travelDays: 0 }),
  ]);
  const p4 = makeStubPerson('p4', [
    makeLeave({ id: 'l4', startDate: '2026-07-05', leaveDays: 5, travelDays: 0 }),
  ], false);

  const overlaps = findLeaveOverlaps('p1', '2026-07-01', '2026-07-12', [p1, p2, p3, p4], 'l1');
  assert.equal(overlaps.length, 1);
  assert.equal(overlaps[0].personKey, 'p2');
});

test('entryTouchesMonth and getAvailableLeaveYears work across year boundary', () => {
  const leave = makeLeave({ year: 2026, startDate: '2026-12-20', leaveDays: 15, travelDays: 2 }); // ends 2027-01-05
  const entry = { leave, endDate: computeLeaveEndDate(leave.startDate, leave.leaveDays, leave.travelDays) };
  assert.equal(entryTouchesMonth(entry, 2026, 11), true); // Dec 2026
  assert.equal(entryTouchesMonth(entry, 2027, 0), true); // Jan 2027
  assert.equal(entryTouchesMonth(entry, 2026, 10), false); // Nov 2026

  const p = makeStubPerson('p1', [makeLeave({ year: 2024 }), leave]);
  assert.deepEqual(getAvailableLeaveYears([p], 2026), [2024, 2025, 2026, 2027]);
});
