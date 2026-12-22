import * as XLSX from 'xlsx';
import type {
  FamilyMember,
  IdType,
  IdentityDoc,
  LocationCode,
  MaritalStatus,
  Person,
  RankCategory,
  ServiceType,
  StatusCode,
} from '../types';
import {
  LOCATION_CATALOG,
  STATUS_CATALOG,
  derivePersonKey,
  normalizeIdValue,
  validateRnokpp,
} from './rnokpp';

export interface PersonFormFieldDef {
  key: string;
  label: string;
  hint: string;
  required?: boolean;
  aliases?: string[];
}

export const PERSON_FORM_FIELDS: PersonFormFieldDef[] = [
  {
    key: 'idType',
    label: 'Тип ідентифікатора',
    hint: 'РНОКПП | Паспорт (відмова) | Іноземець | Тимчасово без документів',
    aliases: ['тип id', 'id_type', 'тип документа id'],
  },
  {
    key: 'idValue',
    label: 'РНОКПП / ID документа',
    hint: '10 цифр (для РНОКПП) або серія/номер документа',
    required: true,
    aliases: ['рнокпп', 'іпн', 'инн', 'рнокпп / іпн', 'ідентифікатор', 'id_value'],
  },
  {
    key: 'lastName',
    label: 'Прізвище',
    hint: 'Обов’язкове поле',
    required: true,
    aliases: ['прізвище *', 'last_name'],
  },
  {
    key: 'firstName',
    label: 'Ім’я',
    hint: 'Обов’язкове поле',
    required: true,
    aliases: ['ім\'я', 'імя', 'ім’я *', 'first_name'],
  },
  {
    key: 'patronymic',
    label: 'По батькові',
    hint: 'За наявності',
    aliases: ['patronymic'],
  },
  {
    key: 'callsign',
    label: 'Позивний',
    hint: 'Необов’язково',
    aliases: ['callsign'],
  },
  {
    key: 'birthDate',
    label: 'Дата народження',
    hint: 'ДД.ММ.РРРР або РРРР-ММ-ДД (для РНОКПП заповнюється автоматично)',
    aliases: ['дн', 'дата нар.', 'birth_date'],
  },
  {
    key: 'sex',
    label: 'Стать',
    hint: 'Ч або Ж (для РНОКПП визначається автоматично)',
    aliases: ['sex'],
  },
  {
    key: 'citizenship',
    label: 'Громадянство',
    hint: 'За замовчуванням: Україна',
    aliases: ['citizenship'],
  },
  {
    key: 'birthPlace',
    label: 'Місце народження',
    hint: 'Населений пункт, область',
    aliases: ['birth_place'],
  },
  {
    key: 'phone',
    label: 'Телефон',
    hint: 'Текстовий формат, напр. 099-000-00-00',
    aliases: ['номер телефону', 'phone'],
  },
  {
    key: 'homeAddress',
    label: 'Домашня адреса',
    hint: 'Місце проживання / реєстрації',
    aliases: ['адреса', 'home_address'],
  },
  {
    key: 'maritalStatus',
    label: 'Сімейний стан',
    hint: 'Неодружений | Одружений | Цивільний шлюб | Розлучений | Вдівець',
    aliases: ['marital_status'],
  },
  {
    key: 'maritalDocRef',
    label: 'Документ про сімейний стан',
    hint: 'Серія, номер, дата свідоцтва',
    aliases: ['реквізити документа про сімейний стан', 'marital_doc_ref'],
  },
  {
    key: 'rank',
    label: 'Звання',
    hint: 'Напр.: Солдат, Старший солдат, Сержант, Лейтенант',
    aliases: ['військове звання', 'rank'],
  },
  {
    key: 'category',
    label: 'Категорія',
    hint: 'Солдатський | Сержантський | Офіцерський | Працівник',
    aliases: ['категорія складу', 'category'],
  },
  {
    key: 'serviceType',
    label: 'Вид служби',
    hint: 'Мобілізація | Контракт | Базова | Державна | Резерв',
    aliases: ['service_type'],
  },
  {
    key: 'currentStatus',
    label: 'Поточний статус',
    hint: '+ | вдр | від | ВП | лік | ЛП | СЗЧ | ЗБ | пол | заг | пом',
    aliases: ['статус', 'current_status'],
  },
  {
    key: 'currentLocation',
    label: 'Місце перебування',
    hint: 'На виконанні | Район зосередження | Майстерня',
    aliases: ['локація', 'current_location'],
  },
  {
    key: 'onRations',
    label: 'На продзабезпеченні',
    hint: 'Так або Ні',
    aliases: ['продзабезпечення', 'on_rations'],
  },
  {
    key: 'conscriptionOrgan',
    label: 'Ким призваний (РТЦК та СП)',
    hint: 'Назва ТЦК та СП',
    aliases: ['ким призваний', 'тцк', 'ртцк', 'conscription_organ'],
  },
  {
    key: 'conscriptionDate',
    label: 'Дата призову',
    hint: 'ДД.ММ.РРРР або РРРР-ММ-ДД',
    aliases: ['conscription_date'],
  },
  {
    key: 'enlistedFrom',
    label: 'Звідки прибув / зараховано',
    hint: 'В/ч або навчальний центр',
    aliases: ['звідки прибув', 'enlisted_from'],
  },
  {
    key: 'enlistedDate',
    label: 'Дата зарахування до списків',
    hint: 'ДД.ММ.РРРР або РРРР-ММ-ДД',
    aliases: ['дата зарахування', 'enlisted_date'],
  },
  {
    key: 'docBasisNumber',
    label: '№ наказу / документа-підстави',
    hint: 'Напр.: № 125-ОС від 12.05.2026',
    aliases: ['номер наказу', 'підстава', 'doc_basis_number'],
  },
  {
    key: 'contractStartDate',
    label: 'Дата початку контракту',
    hint: 'ДД.ММ.РРРР або РРРР-ММ-ДД (якщо контракт)',
    aliases: ['contract_start_date'],
  },
  {
    key: 'contractEndDate',
    label: 'Дата закінчення контракту',
    hint: 'ДД.ММ.РРРР або РРРР-ММ-ДД (за наявності)',
    aliases: ['contract_end_date'],
  },
  {
    key: 'contractNote',
    label: 'Примітка щодо контракту',
    hint: 'Напр.: до оголошення демобілізації',
    aliases: ['contract_note'],
  },
  {
    key: 'bloodType',
    label: 'Група крові',
    hint: 'O (I) | A (II) | B (III) | AB (IV)',
    aliases: ['blood_type'],
  },
  {
    key: 'rhFactor',
    label: 'Резус-фактор',
    hint: '+ або -',
    aliases: ['резус', 'rh_factor'],
  },
  {
    key: 'dogTagIssued',
    label: 'Жетон видано',
    hint: 'Так або Ні',
    aliases: ['dog_tag_issued'],
  },
  {
    key: 'dogTagNumber',
    label: 'Номер жетона',
    hint: 'Якщо відрізняється від РНОКПП',
    aliases: ['жетон', 'dog_tag_number'],
  },
  {
    key: 'weaponInfo',
    label: 'Зброя',
    hint: 'Тип і номер (або примітка)',
    aliases: ['weapon_info'],
  },
  {
    key: 'isVeteran',
    label: 'Учасник бойових дій (УБД)',
    hint: 'Так або Ні',
    aliases: ['убд', 'is_veteran'],
  },
  {
    key: 'hasRelativesAbroad',
    label: 'Родичі за кордоном',
    hint: 'Так або Ні',
    aliases: ['has_relatives_abroad'],
  },
  {
    key: 'docSeries',
    label: 'Серія документа (паспорт/військовий)',
    hint: 'За наявності',
    aliases: ['серія документа', 'doc_series'],
  },
  {
    key: 'docNumber',
    label: 'Номер документа (паспорт/військовий)',
    hint: 'За наявності',
    aliases: ['номер документа', 'doc_number'],
  },
  {
    key: 'docIssuedBy',
    label: 'Ким виданий документ',
    hint: 'Орган видачі',
    aliases: ['doc_issued_by'],
  },
  {
    key: 'docIssuedDate',
    label: 'Дата видачі документа',
    hint: 'ДД.ММ.РРРР або РРРР-ММ-ДД',
    aliases: ['doc_issued_date'],
  },
  {
    key: 'familyFullName',
    label: 'ПІБ контактної особи / родича',
    hint: 'Необов’язково',
    aliases: ['піб родича', 'родич', 'family_full_name'],
  },
  {
    key: 'familyRelation',
    label: 'Ступінь спорідненості',
    hint: 'Дружина/Чоловік | Батько | Мати | Дитина | Брат | Сестра | Інше',
    aliases: ['спорідненість', 'family_relation'],
  },
  {
    key: 'familyPhone',
    label: 'Телефон родича',
    hint: 'Текстовий формат',
    aliases: ['family_phone'],
  },
  {
    key: 'familyAddress',
    label: 'Адреса родича',
    hint: 'Місце проживання',
    aliases: ['family_address'],
  },
];

export const PERSON_FORM_SHEET_NAME = 'Форма людини';
export const PERSON_FORM_FILENAME = 'forma_lyudyny.xlsx';

function normalizeLabel(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\*/g, '')
    .replace(/[’'`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

const LABEL_TO_KEY = new Map<string, string>();
for (const f of PERSON_FORM_FIELDS) {
  LABEL_TO_KEY.set(normalizeLabel(f.label), f.key);
  LABEL_TO_KEY.set(normalizeLabel(f.key), f.key);
  for (const alias of f.aliases ?? []) {
    LABEL_TO_KEY.set(normalizeLabel(alias), f.key);
  }
}

export function buildPersonFormWorkbook(): XLSX.WorkBook {
  const rows: Array<[string, string, string]> = [
    ['Назва поля', 'Значення', 'Підказка / допустимі значення'],
    ...PERSON_FORM_FIELDS.map((f): [string, string, string] => [
      f.required ? `${f.label} *` : f.label,
      '',
      f.hint,
    ]),
  ];

  const ws = XLSX.utils.aoa_to_sheet(rows);
  // Enforce string cell type for column B placeholders so Excel preserves leading zeroes/phones/dates.
  for (let r = 1; r <= PERSON_FORM_FIELDS.length; r++) {
    const addr = XLSX.utils.encode_cell({ r, c: 1 });
    ws[addr] = { t: 's', v: '', z: '@' };
  }
  ws['!cols'] = [{ wch: 38 }, { wch: 34 }, { wch: 58 }];
  ws['!rows'] = [{ hpt: 24 }, ...PERSON_FORM_FIELDS.map(() => ({ hpt: 20 }))];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, PERSON_FORM_SHEET_NAME);
  return wb;
}

export function downloadPersonFormExcel(): void {
  const wb = buildPersonFormWorkbook();
  XLSX.writeFile(wb, PERSON_FORM_FILENAME);
}

function cellValueToString(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const y = val.getUTCFullYear();
    const m = String(val.getUTCMonth() + 1).padStart(2, '0');
    const d = String(val.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(val).trim();
}

export function parseSpreadsheetDate(raw: unknown): string {
  if (raw === null || raw === undefined || raw === '') return '';
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 1000 && raw < 80000) {
    // Excel serial date (days since 1899-12-30 with the 1900 leap-year offset)
    const ms = Date.UTC(1899, 11, 30) + Math.floor(raw) * 86400000;
    const d = new Date(ms);
    const y = d.getUTCFullYear();
    if (y >= 1900 && y <= 2100) {
      return `${y}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
    }
  }
  const str = cellValueToString(raw);
  if (!str) return '';
  const isoMatch = str.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }
  const uaMatch = str.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (uaMatch) {
    return `${uaMatch[3]}-${uaMatch[2].padStart(2, '0')}-${uaMatch[1].padStart(2, '0')}`;
  }
  return '';
}

function parseBool(raw: string, fallback: boolean): boolean {
  const s = raw.trim().toLowerCase();
  if (!s) return fallback;
  if (['так', 'yes', 'true', '1', '+'].includes(s)) return true;
  if (['ні', 'hi', 'no', 'false', '0', '-'].includes(s)) return false;
  return fallback;
}

function parseIdType(raw: string): IdType {
  const s = raw.trim().toLowerCase();
  if (!s) return 'RNOKPP';
  if (s === 'rnokpp' || s.includes('рнокпп') || s.includes('іпн') || s.includes('инн')) return 'RNOKPP';
  if (s === 'passport_refusal' || s.includes('відмов') || s.includes('паспорт')) return 'PASSPORT_REFUSAL';
  if (s === 'foreign' || s.includes('інозем') || s.includes('посвідк')) return 'FOREIGN';
  if (s === 'temp_unidentified' || s.includes('тимчас') || s.includes('без док')) return 'TEMP_UNIDENTIFIED';
  return 'RNOKPP';
}

function parseSex(raw: string): 'M' | 'F' | null {
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  if (['ч', 'm', 'male', 'чол', 'чоловіча', 'чоловік'].includes(s)) return 'M';
  if (['ж', 'f', 'female', 'жін', 'жіноча', 'жінка'].includes(s)) return 'F';
  return null;
}

function parseMaritalStatus(raw: string): MaritalStatus {
  const s = raw.trim().toLowerCase();
  if (s === 'married' || s.includes('одруж') || s.includes('заміж')) return 'MARRIED';
  if (s === 'civil_union' || s.includes('цивіл')) return 'CIVIL_UNION';
  if (s === 'divorced' || s.includes('розлуч')) return 'DIVORCED';
  if (s === 'widowed' || s.includes('вдів') || s.includes('вдов')) return 'WIDOWED';
  return 'SINGLE';
}

function parseCategory(raw: string, rankHint: string): RankCategory {
  const s = raw.trim().toLowerCase();
  if (s === 'officer' || s.includes('офіцер')) return 'OFFICER';
  if (s === 'sergeant' || s.includes('сержант')) return 'SERGEANT';
  if (s === 'employee' || s.includes('працівник')) return 'EMPLOYEE';
  if (s === 'soldier' || s.includes('солдат')) return 'SOLDIER';

  const r = rankHint.toLowerCase();
  if (r.includes('лейтенант') || r.includes('капітан') || r.includes('майор') || r.includes('полковник')) {
    return 'OFFICER';
  }
  if (r.includes('сержант')) return 'SERGEANT';
  if (r.includes('працівник')) return 'EMPLOYEE';
  return 'SOLDIER';
}

function parseServiceType(raw: string): ServiceType {
  const s = raw.trim().toLowerCase();
  if (s === 'contract' || s.includes('контракт')) return 'CONTRACT';
  if (s === 'basic' || s.includes('базов')) return 'BASIC';
  if (s === 'civil_state' || s.includes('держав') || s.includes('праців')) return 'CIVIL_STATE';
  if (s === 'reserve' || s.includes('резерв')) return 'RESERVE';
  return 'MOBILIZATION';
}

function parseStatusCode(raw: string): { code: StatusCode; recognized: boolean } {
  const s = raw.trim();
  if (!s) return { code: '+', recognized: true };
  const lower = s.toLowerCase();
  const byCode = STATUS_CATALOG.find((item) => item.code.toLowerCase() === lower);
  if (byCode) return { code: byCode.code, recognized: true };
  const byLabel = STATUS_CATALOG.find(
    (item) => item.label.toLowerCase() === lower || item.shortLabel.toLowerCase() === lower,
  );
  if (byLabel) return { code: byLabel.code, recognized: true };
  if (lower.includes('строю') || lower.includes('присут')) return { code: '+', recognized: true };
  return { code: '+', recognized: false };
}

function parseLocationCode(raw: string): { code?: LocationCode; recognized: boolean } {
  const s = raw.trim();
  if (!s) return { code: undefined, recognized: true };
  const lower = s.toLowerCase();
  const matched = LOCATION_CATALOG.find(
    (item) => item.code.toLowerCase() === lower || item.label.toLowerCase() === lower,
  );
  if (matched) return { code: matched.code, recognized: true };
  if (lower.includes('виконан')) return { code: 'ON_DUTY', recognized: true };
  if (lower.includes('зосередж') || lower.includes('зусередж')) return { code: 'ASSEMBLY_AREA', recognized: true };
  if (lower.includes('майстерн')) return { code: 'WORKSHOP', recognized: true };
  return { code: undefined, recognized: false };
}

function parseBloodType(raw: string): Person['bloodType'] {
  const s = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (!s) return '';
  if (s === 'AB' || s.startsWith('IV') || s.startsWith('4')) return 'AB';
  if (s === 'A' || s.startsWith('II') || s.startsWith('2')) return 'A';
  if (s === 'B' || s.startsWith('III') || s.startsWith('3')) return 'B';
  if (s === 'O' || s === '0' || s.startsWith('I(') || s === 'I' || s.startsWith('1')) return 'O';
  return '';
}

function parseRhFactor(raw: string): Person['rhFactor'] {
  const s = raw.trim().toLowerCase();
  if (!s) return '';
  if (s === '+' || s.includes('поз') || s.includes('rh+') || s.includes('pos')) return '+';
  if (s === '-' || s.includes('нег') || s.includes('від') || s.includes('rh-') || s.includes('neg')) return '-';
  return '';
}

function parseRelation(raw: string): FamilyMember['relation'] {
  const s = raw.trim().toLowerCase();
  if (s.includes('друж') || s.includes('чол') || s === 'spouse') return 'SPOUSE';
  if (s.includes('бат') || s === 'father') return 'FATHER';
  if (s.includes('мат') || s === 'mother') return 'MOTHER';
  if (s.includes('дит') || s.includes('син') || s.includes('доч') || s === 'child') return 'CHILD';
  if (s.includes('брат') || s === 'brother') return 'BROTHER';
  if (s.includes('сест') || s === 'sister') return 'SISTER';
  return 'OTHER';
}

export interface PersonExcelParseResult {
  person: Person | null;
  errors: string[];
  warnings: string[];
  duplicate?: Person;
  recognizedFieldsCount: number;
}

export function parsePersonFormRows(
  rows: unknown[][],
  existingPersons: Person[],
  nowIso: string = new Date().toISOString(),
): PersonExcelParseResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const rawValues = new Map<string, unknown>();
  const strValues = new Map<string, string>();
  let recognizedFieldsCount = 0;

  for (const row of rows) {
    if (!Array.isArray(row) || row.length < 2) continue;
    const labelRaw = cellValueToString(row[0]);
    if (!labelRaw) continue;
    const norm = normalizeLabel(labelRaw);
    if (norm === 'назва поля' || norm === 'поле' || norm === 'field') continue;
    const key = LABEL_TO_KEY.get(norm);
    if (!key) continue;
    recognizedFieldsCount++;
    const cellVal = row[1];
    const strVal = cellValueToString(cellVal);
    if (strVal !== '') {
      rawValues.set(key, cellVal);
      strValues.set(key, strVal);
    }
  }

  if (recognizedFieldsCount === 0) {
    return {
      person: null,
      errors: [
        'Не знайдено жодного поля форми. Завантажте шаблон «Скачати форму людини» та заповніть колонку «Значення».',
      ],
      warnings: [],
      recognizedFieldsCount: 0,
    };
  }

  const get = (key: string) => strValues.get(key) ?? '';

  const idType = parseIdType(get('idType'));
  const rawIdValue = get('idValue');
  let rnokppBirthDate: string | undefined;
  let rnokppSex: 'M' | 'F' | undefined;

  if (idType === 'RNOKPP') {
    const check = validateRnokpp(rawIdValue);
    if (!check.valid) {
      errors.push(check.error ? `РНОКПП: ${check.error}` : 'Невірний РНОКПП');
    } else {
      rnokppBirthDate = check.birthDate;
      rnokppSex = check.sex;
    }
  } else if (idType !== 'TEMP_UNIDENTIFIED' && rawIdValue.length < 5) {
    errors.push('Серія та номер документа (ID) мають містити щонайменше 5 символів');
  }

  const lastName = get('lastName').toUpperCase();
  const firstName = get('firstName');
  const patronymic = get('patronymic');

  if (!lastName) errors.push('Не заповнено обов’язкове поле «Прізвище»');
  if (!firstName) errors.push('Не заповнено обов’язкове поле «Ім’я»');

  const tempSuffix = `${Date.now()}-${Math.floor(Math.random() * 9999)}`;
  const finalIdVal =
    idType === 'TEMP_UNIDENTIFIED'
      ? `TMP-${tempSuffix.slice(-6)}`
      : normalizeIdValue(idType, rawIdValue);

  const personKey =
    idType === 'TEMP_UNIDENTIFIED'
      ? derivePersonKey('TEMP_UNIDENTIFIED', tempSuffix)
      : rawIdValue
        ? derivePersonKey(idType, finalIdVal)
        : '';

  const duplicate =
    idType !== 'TEMP_UNIDENTIFIED' && personKey
      ? existingPersons.find((p) => p.personKey === personKey)
      : undefined;

  if (duplicate) {
    errors.push(`Особа з таким ідентифікатором вже існує: ${duplicate.lastName} ${duplicate.firstName}`);
  }

  const statusParsed = parseStatusCode(get('currentStatus'));
  if (get('currentStatus') && !statusParsed.recognized) {
    warnings.push(`Невідомий статус «${get('currentStatus')}» — встановлено «+»`);
  }

  const locationParsed = parseLocationCode(get('currentLocation'));
  if (get('currentLocation') && !locationParsed.recognized) {
    warnings.push(`Невідоме місце перебування «${get('currentLocation')}» — поле залишено порожнім`);
  }

  const rawBirth = rawValues.get('birthDate');
  const parsedBirth = parseSpreadsheetDate(rawBirth);
  if (get('birthDate') && !parsedBirth) {
    warnings.push(`Не вдалося розпізнати дату народження «${get('birthDate')}»`);
  }

  const birthDate = parsedBirth || rnokppBirthDate || '';
  const sex = parseSex(get('sex')) ?? rnokppSex ?? 'M';
  const rank = get('rank') || 'Солдат';
  const category = parseCategory(get('category'), rank);
  const serviceType = parseServiceType(get('serviceType'));
  const today = nowIso.slice(0, 10);
  const enlistedDate = parseSpreadsheetDate(rawValues.get('enlistedDate')) || today;
  const conscriptionDate = parseSpreadsheetDate(rawValues.get('conscriptionDate'));
  const contractStartDate = parseSpreadsheetDate(rawValues.get('contractStartDate')) || undefined;
  const contractEndDate = parseSpreadsheetDate(rawValues.get('contractEndDate')) || undefined;
  const dogTagIssued = parseBool(get('dogTagIssued'), false);
  const bloodType = parseBloodType(get('bloodType'));
  const rhFactor = parseRhFactor(get('rhFactor'));

  if (errors.length > 0) {
    return { person: null, errors, warnings, duplicate, recognizedFieldsCount };
  }

  const docs: IdentityDoc[] = [];
  if (get('docSeries') || get('docNumber')) {
    docs.push({
      docId: `doc-${personKey.slice(0, 8)}-xl`,
      docType: category === 'OFFICER' ? 'OFFICER_ID' : 'PASSPORT_ID',
      series: get('docSeries'),
      number: get('docNumber'),
      issuedBy: get('docIssuedBy'),
      issuedDate: parseSpreadsheetDate(rawValues.get('docIssuedDate')),
      isPrimary: true,
    });
  }

  const family: FamilyMember[] = [];
  if (get('familyFullName')) {
    family.push({
      id: `fam-${personKey.slice(0, 8)}-xl`,
      relation: parseRelation(get('familyRelation')),
      fullName: get('familyFullName'),
      birthDate: '',
      address: get('familyAddress'),
      phone: get('familyPhone'),
      isDependent: false,
      notifyPriority: 1,
    });
  }

  const person: Person = {
    personKey,
    idType,
    idValue: finalIdVal,
    lastName,
    firstName,
    patronymic,
    previousNames: [],
    callsign: get('callsign'),
    birthDate,
    birthPlace: get('birthPlace'),
    sex,
    citizenship: get('citizenship') || (idType === 'FOREIGN' ? 'Іноземець (уточнити)' : 'Україна'),
    phone: get('phone'),
    homeAddress: get('homeAddress'),
    maritalStatus: parseMaritalStatus(get('maritalStatus')),
    maritalDocRef: get('maritalDocRef'),
    category,
    serviceType,
    rank,
    isInDisposal: false,
    enlistedFrom: get('enlistedFrom'),
    enlistedDate,
    conscriptionOrgan: get('conscriptionOrgan'),
    conscriptionDate,
    contractStartDate,
    contractEndDate,
    contractNote: get('contractNote') || undefined,
    seniorityLabel: '—',
    currentStatus: statusParsed.code,
    currentLocation: locationParsed.code,
    onRations: parseBool(get('onRations'), statusParsed.code === '+'),
    bloodType,
    rhFactor,
    dogTagIssued,
    dogTagNumber: get('dogTagNumber') || (dogTagIssued && idType === 'RNOKPP' ? finalIdVal : ''),
    weaponInfo: get('weaponInfo'),
    isVeteran: parseBool(get('isVeteran'), false),
    hasRelativesAbroad: parseBool(get('hasRelativesAbroad'), false),
    isActive: true,
    docs,
    serviceEvents: [
      {
        id: `srv-${Date.now()}`,
        eventKind: 'ENLISTED',
        effectiveDate: enlistedDate,
        summary: 'Додано через імпорт форми Excel',
        docBasisType: 'ORDER_LINE',
        docBasisIssuer: 'Підрозділ',
        docBasisDate: enlistedDate,
        docBasisNumber: get('docBasisNumber') || 'Уточнити',
      },
    ],
    education: [],
    family,
    monthlyChecks: [],
    medicalRecords: [],
    profileNotes: [],
    movements: [],
    attendance: [],
    losses: [],
    leaves: [],
    attachments: [],
    updatedAt: nowIso,
  };

  return { person, errors, warnings, recognizedFieldsCount };
}

export function parsePersonFormArrayBuffer(
  buffer: ArrayBuffer,
  existingPersons: Person[],
): PersonExcelParseResult {
  try {
    const wb = XLSX.read(buffer, { type: 'array', cellDates: false });
    const firstSheetName = wb.SheetNames[0];
    if (!firstSheetName) {
      return {
        person: null,
        errors: ['Файл не містить жодного аркуша'],
        warnings: [],
        recognizedFieldsCount: 0,
      };
    }
    const ws = wb.Sheets[firstSheetName];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: '',
      blankrows: false,
      raw: true,
    });
    return parsePersonFormRows(rows, existingPersons);
  } catch {
    return {
      person: null,
      errors: ['Не вдалося прочитати файл Excel. Перевірте, що це коректний .xlsx, .xls або .csv файл.'],
      warnings: [],
      recognizedFieldsCount: 0,
    };
  }
}
