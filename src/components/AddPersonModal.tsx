import { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import type { IdType, Person, RankCategory, ServiceType } from '../types';
import { RANK_OPTIONS } from '../data/seed';
import { derivePersonKey, formatFullName, validateRnokpp } from '../utils/rnokpp';

interface AddPersonModalProps {
  existingPersons: Person[];
  onClose: () => void;
  onCreate: (person: Person) => void;
  onOpenExisting: (personKey: string) => void;
}

export function AddPersonModal({
  existingPersons,
  onClose,
  onCreate,
  onOpenExisting,
}: AddPersonModalProps) {
  const [idType, setIdType] = useState<IdType>('RNOKPP');
  const [idValue, setIdValue] = useState('');
  const [lastName, setLastName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [patronymic, setPatronymic] = useState('');
  const [callsign, setCallsign] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [sex, setSex] = useState<'M' | 'F'>('M');
  const [rank, setRank] = useState('Солдат');
  const [category, setCategory] = useState<RankCategory>('SOLDIER');
  const [serviceType, setServiceType] = useState<ServiceType>('MOBILIZATION');
  const [docBasisNumber, setDocBasisNumber] = useState('');
  const [formError, setFormError] = useState('');

  const rnokppCheck = useMemo(() => {
    if (idType !== 'RNOKPP' || !idValue.trim()) return null;
    return validateRnokpp(idValue);
  }, [idType, idValue]);

  const computedKey = useMemo(() => {
    if (idType === 'TEMP_UNIDENTIFIED') return '';
    if (!idValue.trim()) return '';
    return derivePersonKey(idType, idValue);
  }, [idType, idValue]);

  const duplicate = useMemo(() => {
    if (!computedKey) return undefined;
    return existingPersons.find((p) => p.personKey === computedKey);
  }, [computedKey, existingPersons]);

  const handleIdChange = (val: string) => {
    setIdValue(val);
    setFormError('');
    if (idType === 'RNOKPP') {
      const check = validateRnokpp(val);
      if (check.valid) {
        if (check.birthDate) setBirthDate(check.birthDate);
        if (check.sex) setSex(check.sex);
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (idType === 'RNOKPP') {
      const check = validateRnokpp(idValue);
      if (!check.valid) {
        setFormError(check.error ?? 'Невірний РНОКПП');
        return;
      }
    } else if (idType !== 'TEMP_UNIDENTIFIED' && idValue.trim().length < 5) {
      setFormError('Введіть серію та номер документа (мінімум 5 символів)');
      return;
    }

    if (duplicate) {
      setFormError('Особа з таким ідентифікатором вже існує у базі');
      return;
    }

    if (!lastName.trim() || !firstName.trim()) {
      setFormError('Вкажіть прізвище та ім’я');
      return;
    }

    const tempUuid = `${Date.now()}-${Math.floor(Math.random() * 9999)}`;
    const finalIdVal = idType === 'TEMP_UNIDENTIFIED' ? `TMP-${tempUuid.slice(-6)}` : idValue.trim().toUpperCase();
    const personKey =
      idType === 'TEMP_UNIDENTIFIED' ? derivePersonKey('TEMP_UNIDENTIFIED', tempUuid) : derivePersonKey(idType, finalIdVal);
    const today = new Date().toISOString().slice(0, 10);

    const newPerson: Person = {
      personKey,
      idType,
      idValue: finalIdVal,
      lastName: lastName.trim().toUpperCase(),
      firstName: firstName.trim(),
      patronymic: patronymic.trim(),
      previousNames: [],
      callsign: callsign.trim(),
      birthDate: birthDate || (rnokppCheck?.birthDate ?? ''),
      birthPlace: '',
      sex,
      citizenship: idType === 'FOREIGN' ? 'Іноземець (уточнити)' : 'Україна',
      phone: '',
      homeAddress: '',
      maritalStatus: 'SINGLE',
      maritalDocRef: '',
      category,
      serviceType,
      rank,
      isInDisposal: false,
      enlistedFrom: '',
      enlistedDate: today,
      conscriptionOrgan: '',
      conscriptionDate: '',
      seniorityLabel: '—',
      currentStatus: '+',
      onRations: true,
      bloodType: '',
      rhFactor: '',
      dogTagIssued: false,
      dogTagNumber: idType === 'RNOKPP' ? finalIdVal : '',
      weaponInfo: '',
      isVeteran: false,
      hasRelativesAbroad: false,
      isActive: true,
      docs: [],
      serviceEvents: [
        {
          id: `srv-${Date.now()}`,
          eventKind: 'ENLISTED',
          effectiveDate: today,
          summary: 'Додано нову картку особи',
          docBasisType: 'ORDER_LINE',
          docBasisIssuer: 'Підрозділ',
          docBasisDate: today,
          docBasisNumber: docBasisNumber.trim() || 'Уточнити',
        },
      ],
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
      updatedAt: new Date().toISOString(),
    };

    onCreate(newPerson);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-label="Додати особу">
      <button type="button" aria-label="Закрити вікно" className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" onClick={onClose} />

      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full max-w-lg max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#F4F5F2] dark:bg-[#171C19] border border-[#DCE0DA] dark:border-[#2B332E] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 h-14 border-b border-[#DCE0DA] dark:border-[#2B332E] shrink-0">
          <h2 className="text-base font-semibold text-[#171C19] dark:text-[#EDF1EE]">
            Нова картка особи
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити форму додавання"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#525C56] dark:text-[#A3AFA7]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* ID type */}
          <div>
            <label htmlFor="add-id-type" className="block text-xs font-medium text-[#525C56] dark:text-[#A3AFA7] mb-1">
              Тип ідентифікатора (Наказ № 687, розд. IX п. 2)
            </label>
            <select
              id="add-id-type"
              value={idType}
              onChange={(e) => {
                setIdType(e.target.value as IdType);
                setFormError('');
              }}
              className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE]"
            >
              <option value="RNOKPP">РНОКПП (ІПН — 10 цифр)</option>
              <option value="PASSPORT_REFUSAL">Паспорт (відмова від РНОКПП)</option>
              <option value="FOREIGN">Паспорт іноземця / посвідка</option>
              <option value="TEMP_UNIDENTIFIED">Тимчасово без документів</option>
            </select>
          </div>

          {idType !== 'TEMP_UNIDENTIFIED' && (
            <div>
              <label htmlFor="add-id-value" className="block text-xs font-medium text-[#525C56] dark:text-[#A3AFA7] mb-1">
                {idType === 'RNOKPP' ? 'РНОКПП (ІПН)' : 'Серія та номер документа'}
              </label>
              <input
                id="add-id-value"
                type="text"
                value={idValue}
                onChange={(e) => handleIdChange(e.target.value)}
                placeholder={idType === 'RNOKPP' ? '10 цифр' : 'Напр. АА123456'}
                className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm font-mono text-[#171C19] dark:text-[#EDF1EE]"
              />
              {idType === 'RNOKPP' && rnokppCheck && (
                <div
                  className={`mt-1.5 flex items-center gap-1.5 text-xs ${
                    rnokppCheck.valid ? 'text-[#3C7350] dark:text-[#7EC196]' : 'text-[#C95046]'
                  }`}
                >
                  {rnokppCheck.valid ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <AlertCircle className="w-3.5 h-3.5 shrink-0" />}
                  <span>
                    {rnokppCheck.valid
                      ? `Контрольна цифра вірна${rnokppCheck.birthDate ? ` · ДН: ${rnokppCheck.birthDate}` : ''}`
                      : rnokppCheck.error}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Duplicate blocker */}
          {duplicate && (
            <div className="rounded-xl bg-[#C95046]/10 border border-[#C95046]/30 p-3 flex items-center justify-between gap-3">
              <div className="text-xs text-[#C95046]">
                Знайдено дублікат: <strong>{formatFullName(duplicate)}</strong>
              </div>
              <button
                type="button"
                onClick={() => onOpenExisting(duplicate.personKey)}
                className="min-h-[38px] px-3 rounded-lg bg-[#C95046] text-white text-xs font-semibold whitespace-nowrap"
              >
                Відкрити
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="add-last-name" className="block text-xs font-medium text-[#525C56] dark:text-[#A3AFA7] mb-1">
                Прізвище *
              </label>
              <input
                id="add-last-name"
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE]"
              />
            </div>
            <div>
              <label htmlFor="add-first-name" className="block text-xs font-medium text-[#525C56] dark:text-[#A3AFA7] mb-1">
                Ім’я *
              </label>
              <input
                id="add-first-name"
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE]"
              />
            </div>
            <div>
              <label htmlFor="add-patronymic" className="block text-xs font-medium text-[#525C56] dark:text-[#A3AFA7] mb-1">
                По батькові
              </label>
              <input
                id="add-patronymic"
                type="text"
                value={patronymic}
                onChange={(e) => setPatronymic(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE]"
              />
            </div>
            <div>
              <label htmlFor="add-callsign" className="block text-xs font-medium text-[#525C56] dark:text-[#A3AFA7] mb-1">
                Позивний
              </label>
              <input
                id="add-callsign"
                type="text"
                value={callsign}
                onChange={(e) => setCallsign(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE]"
              />
            </div>
            <div>
              <label htmlFor="add-dob" className="block text-xs font-medium text-[#525C56] dark:text-[#A3AFA7] mb-1">
                Дата народження
              </label>
              <input
                id="add-dob"
                type="date"
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm font-mono text-[#171C19] dark:text-[#EDF1EE]"
              />
            </div>
            <div>
              <label htmlFor="add-sex" className="block text-xs font-medium text-[#525C56] dark:text-[#A3AFA7] mb-1">
                Стать
              </label>
              <select
                id="add-sex"
                value={sex}
                onChange={(e) => setSex(e.target.value as 'M' | 'F')}
                className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE]"
              >
                <option value="M">Чоловіча</option>
                <option value="F">Жіноча</option>
              </select>
            </div>
            <div>
              <label htmlFor="add-rank" className="block text-xs font-medium text-[#525C56] dark:text-[#A3AFA7] mb-1">
                Звання
              </label>
              <select
                id="add-rank"
                value={rank}
                onChange={(e) => setRank(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE]"
              >
                {RANK_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="add-category" className="block text-xs font-medium text-[#525C56] dark:text-[#A3AFA7] mb-1">
                Категорія
              </label>
              <select
                id="add-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as RankCategory)}
                className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE]"
              >
                <option value="SOLDIER">Солдатський склад</option>
                <option value="SERGEANT">Сержантський склад</option>
                <option value="OFFICER">Офіцерський склад</option>
                <option value="EMPLOYEE">Працівник</option>
              </select>
            </div>
            <div>
              <label htmlFor="add-service-type" className="block text-xs font-medium text-[#525C56] dark:text-[#A3AFA7] mb-1">
                Вид служби
              </label>
              <select
                id="add-service-type"
                value={serviceType}
                onChange={(e) => setServiceType(e.target.value as ServiceType)}
                className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE]"
              >
                <option value="MOBILIZATION">Мобілізація</option>
                <option value="CONTRACT">Контракт</option>
                <option value="BASIC">Базова</option>
                <option value="CIVIL_STATE">Державна (працівник)</option>
                <option value="RESERVE">Резерв</option>
              </select>
            </div>
            <div>
              <label htmlFor="add-basis" className="block text-xs font-medium text-[#525C56] dark:text-[#A3AFA7] mb-1">
                № наказу / документа-підстави
              </label>
              <input
                id="add-basis"
                type="text"
                placeholder="Напр.: № 125-ТЕСТ"
                value={docBasisNumber}
                onChange={(e) => setDocBasisNumber(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-white dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE]"
              />
            </div>
          </div>

          {formError && (
            <div role="alert" className="text-xs font-medium text-[#C95046]">
              {formError}
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-[#DCE0DA] dark:border-[#2B332E] flex gap-2 shrink-0">
          <button
            type="submit"
            className="flex-1 min-h-[48px] rounded-xl bg-[#B86B14] dark:bg-[#D98A2B] text-white dark:text-[#111412] text-sm font-semibold"
          >
            Створити картку
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] px-4 rounded-xl border border-[#DCE0DA] dark:border-[#2B332E] text-sm text-[#525C56] dark:text-[#A3AFA7]"
          >
            Скасувати
          </button>
        </div>
      </form>
    </div>
  );
}
