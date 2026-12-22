import assert from 'node:assert/strict';
import test from 'node:test';
import * as XLSX from 'xlsx';
import {
  PERSON_FORM_FIELDS,
  buildPersonFormWorkbook,
  parsePersonFormArrayBuffer,
  parsePersonFormRows,
  parseSpreadsheetDate,
} from './personExcelForm';
import { buildValidRnokpp } from './rnokpp';
import { createSeedState } from '../data/seed';

test('buildPersonFormWorkbook generates vertical field-value sheet with all fields', () => {
  const wb = buildPersonFormWorkbook();
  assert.equal(wb.SheetNames.length, 1);
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<string[]>(ws, { header: 1, defval: '' });

  assert.equal(rows[0][0], 'Назва поля');
  assert.equal(rows[0][1], 'Значення');
  assert.equal(rows.length - 1, PERSON_FORM_FIELDS.length);
  assert.ok(rows.some((r) => r[0].startsWith('Прізвище')));
  assert.ok(rows.some((r) => r[0].startsWith('РНОКПП / ID документа')));
  assert.ok(rows.some((r) => r[0].startsWith('Місце перебування')));
});

test('parsePersonFormArrayBuffer parses filled xlsx round-trip accurately', () => {
  const wb = buildPersonFormWorkbook();
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rnokpp = buildValidRnokpp('1991-05-14', 2041);

  const values: Record<string, string | number> = {
    'Тип ідентифікатора': 'РНОКПП',
    'РНОКПП / ID документа': rnokpp,
    'Прізвище': 'Петренко',
    'Ім’я': 'Василь',
    'По батькові': 'Степанович',
    'Позивний': 'Сокіл-2',
    'Звання': 'Сержант',
    'Категорія': 'Сержантський',
    'Вид служби': 'Контракт',
    'Поточний статус': '+',
    'Місце перебування': 'Майстерня',
    'На продзабезпеченні': 'Так',
    'Телефон': '000-222-33-44',
    'Група крові': 'II',
    'Резус-фактор': '+',
    'ПІБ контактної особи / родича': 'Петренко Олена',
    'Ступінь спорідненості': 'Дружина',
    'Телефон родича': '000-999-88-77',
  };

  for (let r = 1; r <= PERSON_FORM_FIELDS.length; r++) {
    const labelRaw = String(ws[XLSX.utils.encode_cell({ r, c: 0 })]?.v ?? '').replace(/\s*\*$/, '');
    if (labelRaw in values) {
      ws[XLSX.utils.encode_cell({ r, c: 1 })] = { t: 's', v: String(values[labelRaw]) };
    }
  }

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const parsed = parsePersonFormArrayBuffer(out, []);

  assert.equal(parsed.errors.length, 0, `Unexpected errors: ${parsed.errors.join('; ')}`);
  assert.ok(parsed.person);
  assert.equal(parsed.person.idValue, rnokpp);
  assert.equal(parsed.person.lastName, 'ПЕТРЕНКО');
  assert.equal(parsed.person.firstName, 'Василь');
  assert.equal(parsed.person.patronymic, 'Степанович');
  assert.equal(parsed.person.birthDate, '1991-05-14');
  assert.equal(parsed.person.sex, 'M');
  assert.equal(parsed.person.rank, 'Сержант');
  assert.equal(parsed.person.category, 'SERGEANT');
  assert.equal(parsed.person.serviceType, 'CONTRACT');
  assert.equal(parsed.person.currentStatus, '+');
  assert.equal(parsed.person.currentLocation, 'WORKSHOP');
  assert.equal(parsed.person.bloodType, 'A');
  assert.equal(parsed.person.rhFactor, '+');
  assert.equal(parsed.person.family.length, 1);
  assert.equal(parsed.person.family[0].relation, 'SPOUSE');
});

test('parsePersonFormRows detects duplicates, invalid RNOKPP, and missing required fields', () => {
  const seed = createSeedState();
  const existing = seed.persons[0];

  const dup = parsePersonFormRows(
    [
      ['Назва поля', 'Значення'],
      ['РНОКПП / ID документа', existing.idValue],
      ['Прізвище', 'ТЕСТ'],
      ['Ім’я', 'Дубль'],
    ],
    seed.persons,
  );
  assert.equal(dup.person, null);
  assert.ok(dup.duplicate);
  assert.ok(dup.errors.some((e) => e.includes('вже існує')));

  const bad = parsePersonFormRows(
    [
      ['Назва поля', 'Значення'],
      ['ІПН', '1234567890'],
      ['Прізвище', ''],
      ['Ім’я', ''],
    ],
    [],
  );
  assert.equal(bad.person, null);
  assert.ok(bad.errors.some((e) => e.includes('РНОКПП')));
  assert.ok(bad.errors.some((e) => e.includes('Прізвище')));
  assert.ok(bad.errors.some((e) => e.includes('Ім’я')));
});

test('parseSpreadsheetDate handles ISO, UA format, and Excel serial dates', () => {
  assert.equal(parseSpreadsheetDate('1991-05-14'), '1991-05-14');
  assert.equal(parseSpreadsheetDate('14.05.1991'), '1991-05-14');
  // 33372 corresponds to 1991-05-14 in Excel serial dates
  assert.equal(parseSpreadsheetDate(33372), '1991-05-14');
});
