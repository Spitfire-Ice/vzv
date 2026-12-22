import { useState } from 'react';
import { Save, X } from 'lucide-react';
import type { MaritalStatus, Person, RankCategory, ServiceType } from '../types';
import { RANK_OPTIONS } from '../data/seed';
import { formatFullName } from '../utils/rnokpp';

interface EditPersonFormProps {
  person: Person;
  onCancel: () => void;
  onSave: (patch: Partial<Person>, changedFields: string[]) => void;
}

const INPUT_CLS =
  'w-full min-h-[42px] rounded-xl bg-white dark:bg-[#222824] border border-[#DCE0DA] dark:border-[#2B332E] px-3 text-sm text-[#171C19] dark:text-[#EDF1EE] placeholder:text-[#78827B] dark:placeholder:text-[#7B877F] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D98A2B]';

const LABEL_CLS = 'block text-xs font-medium text-[#525C56] dark:text-[#A3AFA7] mb-1';

export function EditPersonForm({ person, onCancel, onSave }: EditPersonFormProps) {
  const [lastName, setLastName] = useState(person.lastName);
  const [firstName, setFirstName] = useState(person.firstName);
  const [patronymic, setPatronymic] = useState(person.patronymic);
  const [callsign, setCallsign] = useState(person.callsign);
  const [birthDate, setBirthDate] = useState(person.birthDate);
  const [sex, setSex] = useState<'M' | 'F'>(person.sex);
  const [birthPlace, setBirthPlace] = useState(person.birthPlace);
  const [citizenship, setCitizenship] = useState(person.citizenship);
  const [phone, setPhone] = useState(person.phone);
  const [homeAddress, setHomeAddress] = useState(person.homeAddress);
  const [maritalStatus, setMaritalStatus] = useState<MaritalStatus>(person.maritalStatus);
  const [maritalDocRef, setMaritalDocRef] = useState(person.maritalDocRef);

  const [rank, setRank] = useState(person.rank);
  const [category, setCategory] = useState<RankCategory>(person.category);
  const [serviceType, setServiceType] = useState<ServiceType>(person.serviceType);
  const [enlistedFrom, setEnlistedFrom] = useState(person.enlistedFrom);
  const [enlistedDate, setEnlistedDate] = useState(person.enlistedDate);
  const [conscriptionOrgan, setConscriptionOrgan] = useState(person.conscriptionOrgan);
  const [conscriptionDate, setConscriptionDate] = useState(person.conscriptionDate);
  const [contractStartDate, setContractStartDate] = useState(person.contractStartDate ?? '');
  const [contractEndDate, setContractEndDate] = useState(person.contractEndDate ?? '');
  const [contractNote, setContractNote] = useState(person.contractNote ?? '');
  const [seniorityLabel, setSeniorityLabel] = useState(person.seniorityLabel);

  const [bloodType, setBloodType] = useState<Person['bloodType']>(person.bloodType);
  const [rhFactor, setRhFactor] = useState<Person['rhFactor']>(person.rhFactor);
  const [onRations, setOnRations] = useState(person.onRations);
  const [dogTagIssued, setDogTagIssued] = useState(person.dogTagIssued);
  const [dogTagNumber, setDogTagNumber] = useState(person.dogTagNumber);
  const [dogTagIssuedDate, setDogTagIssuedDate] = useState(person.dogTagIssuedDate ?? '');
  const [weaponInfo, setWeaponInfo] = useState(person.weaponInfo);
  const [isVeteran, setIsVeteran] = useState(person.isVeteran);
  const [hasRelativesAbroad, setHasRelativesAbroad] = useState(person.hasRelativesAbroad);

  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextLast = lastName.trim().toUpperCase();
    const nextFirst = firstName.trim();
    if (!nextLast || !nextFirst) {
      setError('Прізвище та ім’я є обов’язковими полями');
      return;
    }
    setError('');

    const patch: Partial<Person> = {
      lastName: nextLast,
      firstName: nextFirst,
      patronymic: patronymic.trim(),
      callsign: callsign.trim(),
      birthDate: birthDate.trim(),
      sex,
      birthPlace: birthPlace.trim(),
      citizenship: citizenship.trim() || 'Україна',
      phone: phone.trim(),
      homeAddress: homeAddress.trim(),
      maritalStatus,
      maritalDocRef: maritalDocRef.trim(),
      rank,
      category,
      serviceType,
      enlistedFrom: enlistedFrom.trim(),
      enlistedDate: enlistedDate.trim(),
      conscriptionOrgan: conscriptionOrgan.trim(),
      conscriptionDate: conscriptionDate.trim(),
      contractStartDate: contractStartDate.trim() || undefined,
      contractEndDate: contractEndDate.trim() || undefined,
      contractNote: contractNote.trim() || undefined,
      seniorityLabel: seniorityLabel.trim() || '—',
      bloodType,
      rhFactor,
      onRations,
      dogTagIssued,
      dogTagNumber: dogTagNumber.trim(),
      dogTagIssuedDate: dogTagIssued ? dogTagIssuedDate.trim() || undefined : undefined,
      weaponInfo: weaponInfo.trim(),
      isVeteran,
      hasRelativesAbroad,
    };

    const changed: string[] = [];
    const check = (label: string, oldVal: unknown, newVal: unknown) => {
      if ((oldVal ?? '') !== (newVal ?? '')) changed.push(label);
    };

    check('Прізвище', person.lastName, patch.lastName);
    check('Ім’я', person.firstName, patch.firstName);
    check('По батькові', person.patronymic, patch.patronymic);
    check('Позивний', person.callsign, patch.callsign);
    check('Дата народження', person.birthDate, patch.birthDate);
    check('Стать', person.sex, patch.sex);
    check('Місце народження', person.birthPlace, patch.birthPlace);
    check('Громадянство', person.citizenship, patch.citizenship);
    check('Телефон', person.phone, patch.phone);
    check('Адреса', person.homeAddress, patch.homeAddress);
    check('Сімейний стан', person.maritalStatus, patch.maritalStatus);
    check('Документ сімейного стану', person.maritalDocRef, patch.maritalDocRef);
    check('Звання', person.rank, patch.rank);
    check('Категорія', person.category, patch.category);
    check('Вид служби', person.serviceType, patch.serviceType);
    check('Звідки прибув', person.enlistedFrom, patch.enlistedFrom);
    check('Дата зарахування', person.enlistedDate, patch.enlistedDate);
    check('Орган призову', person.conscriptionOrgan, patch.conscriptionOrgan);
    check('Дата призову', person.conscriptionDate, patch.conscriptionDate);
    check('Контракт (початок)', person.contractStartDate, patch.contractStartDate);
    check('Контракт (кінець)', person.contractEndDate, patch.contractEndDate);
    check('Контракт (примітка)', person.contractNote, patch.contractNote);
    check('Вислуга', person.seniorityLabel, patch.seniorityLabel);
    check('Група крові', person.bloodType, patch.bloodType);
    check('Резус', person.rhFactor, patch.rhFactor);
    check('Продзабезпечення', person.onRations, patch.onRations);
    check('Жетон', person.dogTagIssued, patch.dogTagIssued);
    check('Номер жетона', person.dogTagNumber, patch.dogTagNumber);
    check('Дата видачі жетона', person.dogTagIssuedDate, patch.dogTagIssuedDate);
    check('Зброя', person.weaponInfo, patch.weaponInfo);
    check('УБД', person.isVeteran, patch.isVeteran);
    check('Родичі за кордоном', person.hasRelativesAbroad, patch.hasRelativesAbroad);

    if (person.lastName !== patch.lastName) {
      patch.previousNames = Array.from(new Set([...(person.previousNames ?? []), person.lastName]));
    }

    onSave(patch, changed);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="rounded-xl bg-[#D98A2B]/10 border border-[#D98A2B]/30 px-3.5 py-2.5 text-xs text-[#8A4F0B] dark:text-[#F0AE5B]">
        Редагування картки: <strong>{formatFullName(person)}</strong>. Ідентифікатор (РНОКПП / ID) не змінюється напряму, щоб зберегти цілісність історії.
      </div>

      {/* Section 1: Identity & Personal */}
      <section className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] p-4 space-y-3">
        <div className="text-xs font-semibold text-[#525C56] dark:text-[#A3AFA7]">
          Основні та анкетні дані (Блок А)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="edit-last-name" className={LABEL_CLS}>Прізвище *</label>
            <input id="edit-last-name" type="text" value={lastName} onChange={(e) => setLastName(e.target.value)} className={INPUT_CLS} />
          </div>
          <div>
            <label htmlFor="edit-first-name" className={LABEL_CLS}>Ім’я *</label>
            <input id="edit-first-name" type="text" value={firstName} onChange={(e) => setFirstName(e.target.value)} className={INPUT_CLS} />
          </div>
          <div>
            <label htmlFor="edit-patronymic" className={LABEL_CLS}>По батькові</label>
            <input id="edit-patronymic" type="text" value={patronymic} onChange={(e) => setPatronymic(e.target.value)} className={INPUT_CLS} />
          </div>
          <div>
            <label htmlFor="edit-callsign" className={LABEL_CLS}>Позивний</label>
            <input id="edit-callsign" type="text" value={callsign} onChange={(e) => setCallsign(e.target.value)} className={INPUT_CLS} />
          </div>
          <div>
            <label htmlFor="edit-dob" className={LABEL_CLS}>Дата народження</label>
            <input id="edit-dob" type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} className={`${INPUT_CLS} font-mono`} />
          </div>
          <div>
            <label htmlFor="edit-sex" className={LABEL_CLS}>Стать</label>
            <select id="edit-sex" value={sex} onChange={(e) => setSex(e.target.value as 'M' | 'F')} className={INPUT_CLS}>
              <option value="M">Чоловіча</option>
              <option value="F">Жіноча</option>
            </select>
          </div>
          <div>
            <label htmlFor="edit-birth-place" className={LABEL_CLS}>Місце народження</label>
            <input id="edit-birth-place" type="text" value={birthPlace} onChange={(e) => setBirthPlace(e.target.value)} className={INPUT_CLS} />
          </div>
          <div>
            <label htmlFor="edit-citizenship" className={LABEL_CLS}>Громадянство</label>
            <input id="edit-citizenship" type="text" value={citizenship} onChange={(e) => setCitizenship(e.target.value)} className={INPUT_CLS} />
          </div>
          <div>
            <label htmlFor="edit-phone" className={LABEL_CLS}>Телефон</label>
            <input id="edit-phone" type="text" value={phone} onChange={(e) => setPhone(e.target.value)} className={`${INPUT_CLS} font-mono`} />
          </div>
          <div>
            <label htmlFor="edit-marital" className={LABEL_CLS}>Сімейний стан</label>
            <select id="edit-marital" value={maritalStatus} onChange={(e) => setMaritalStatus(e.target.value as MaritalStatus)} className={INPUT_CLS}>
              <option value="SINGLE">Неодружений(а)</option>
              <option value="MARRIED">Одружений(а)</option>
              <option value="CIVIL_UNION">Цивільний шлюб</option>
              <option value="DIVORCED">Розлучений(а)</option>
              <option value="WIDOWED">Вдівець / Вдова</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="edit-address" className={LABEL_CLS}>Адреса проживання</label>
            <input id="edit-address" type="text" value={homeAddress} onChange={(e) => setHomeAddress(e.target.value)} className={INPUT_CLS} />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="edit-marital-doc" className={LABEL_CLS}>Документ про сімейний стан</label>
            <input id="edit-marital-doc" type="text" value={maritalDocRef} onChange={(e) => setMaritalDocRef(e.target.value)} className={INPUT_CLS} />
          </div>
        </div>
      </section>

      {/* Section 2: Service */}
      <section className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] p-4 space-y-3">
        <div className="text-xs font-semibold text-[#525C56] dark:text-[#A3AFA7]">
          Проходження служби (Блок Б)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="edit-rank" className={LABEL_CLS}>Звання</label>
            <select id="edit-rank" value={rank} onChange={(e) => setRank(e.target.value)} className={INPUT_CLS}>
              {RANK_OPTIONS.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
              {!RANK_OPTIONS.includes(rank) && <option value={rank}>{rank}</option>}
            </select>
          </div>
          <div>
            <label htmlFor="edit-category" className={LABEL_CLS}>Категорія</label>
            <select id="edit-category" value={category} onChange={(e) => setCategory(e.target.value as RankCategory)} className={INPUT_CLS}>
              <option value="SOLDIER">Солдатський склад</option>
              <option value="SERGEANT">Сержантський склад</option>
              <option value="OFFICER">Офіцерський склад</option>
              <option value="EMPLOYEE">Працівник</option>
            </select>
          </div>
          <div>
            <label htmlFor="edit-service-type" className={LABEL_CLS}>Вид служби</label>
            <select id="edit-service-type" value={serviceType} onChange={(e) => setServiceType(e.target.value as ServiceType)} className={INPUT_CLS}>
              <option value="MOBILIZATION">Мобілізація</option>
              <option value="CONTRACT">Контракт</option>
              <option value="BASIC">Базова</option>
              <option value="CIVIL_STATE">Державна</option>
              <option value="RESERVE">Резерв</option>
            </select>
          </div>
          <div>
            <label htmlFor="edit-seniority" className={LABEL_CLS}>Вислуга років</label>
            <input id="edit-seniority" type="text" value={seniorityLabel} onChange={(e) => setSeniorityLabel(e.target.value)} className={INPUT_CLS} />
          </div>
          <div>
            <label htmlFor="edit-enlisted-from" className={LABEL_CLS}>Звідки прибув</label>
            <input id="edit-enlisted-from" type="text" value={enlistedFrom} onChange={(e) => setEnlistedFrom(e.target.value)} className={INPUT_CLS} />
          </div>
          <div>
            <label htmlFor="edit-enlisted-date" className={LABEL_CLS}>Дата зарахування до списків</label>
            <input id="edit-enlisted-date" type="date" value={enlistedDate} onChange={(e) => setEnlistedDate(e.target.value)} className={`${INPUT_CLS} font-mono`} />
          </div>
          <div>
            <label htmlFor="edit-conscription-organ" className={LABEL_CLS}>Орган призову (РТЦК та СП)</label>
            <input id="edit-conscription-organ" type="text" value={conscriptionOrgan} onChange={(e) => setConscriptionOrgan(e.target.value)} className={INPUT_CLS} />
          </div>
          <div>
            <label htmlFor="edit-conscription-date" className={LABEL_CLS}>Дата призову</label>
            <input id="edit-conscription-date" type="date" value={conscriptionDate} onChange={(e) => setConscriptionDate(e.target.value)} className={`${INPUT_CLS} font-mono`} />
          </div>
          <div>
            <label htmlFor="edit-contract-start" className={LABEL_CLS}>Початок контракту</label>
            <input id="edit-contract-start" type="date" value={contractStartDate} onChange={(e) => setContractStartDate(e.target.value)} className={`${INPUT_CLS} font-mono`} />
          </div>
          <div>
            <label htmlFor="edit-contract-end" className={LABEL_CLS}>Кінець контракту</label>
            <input id="edit-contract-end" type="date" value={contractEndDate} onChange={(e) => setContractEndDate(e.target.value)} className={`${INPUT_CLS} font-mono`} />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="edit-contract-note" className={LABEL_CLS}>Примітка щодо контракту</label>
            <input id="edit-contract-note" type="text" value={contractNote} onChange={(e) => setContractNote(e.target.value)} className={INPUT_CLS} />
          </div>
        </div>
      </section>

      {/* Section 3: Gear & Medical */}
      <section className="rounded-2xl bg-white dark:bg-[#1A1F1C] border border-[#DCE0DA] dark:border-[#2B332E] p-4 space-y-3">
        <div className="text-xs font-semibold text-[#525C56] dark:text-[#A3AFA7]">
          Забезпечення, зброя та медичні відмітки
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="edit-blood" className={LABEL_CLS}>Група крові</label>
            <select id="edit-blood" value={bloodType} onChange={(e) => setBloodType(e.target.value as Person['bloodType'])} className={INPUT_CLS}>
              <option value="">Не вказано</option>
              <option value="O">I (O)</option>
              <option value="A">II (A)</option>
              <option value="B">III (B)</option>
              <option value="AB">IV (AB)</option>
            </select>
          </div>
          <div>
            <label htmlFor="edit-rh" className={LABEL_CLS}>Резус-фактор</label>
            <select id="edit-rh" value={rhFactor} onChange={(e) => setRhFactor(e.target.value as Person['rhFactor'])} className={INPUT_CLS}>
              <option value="">Не вказано</option>
              <option value="+">Позитивний (+)</option>
              <option value="-">Негативний (-)</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="edit-weapon" className={LABEL_CLS}>Закріплена зброя</label>
            <input id="edit-weapon" type="text" value={weaponInfo} onChange={(e) => setWeaponInfo(e.target.value)} className={INPUT_CLS} />
          </div>
          <div>
            <label htmlFor="edit-dogtag-num" className={LABEL_CLS}>Номер жетона</label>
            <input id="edit-dogtag-num" type="text" value={dogTagNumber} onChange={(e) => setDogTagNumber(e.target.value)} className={`${INPUT_CLS} font-mono`} />
          </div>
          <div>
            <label htmlFor="edit-dogtag-date" className={LABEL_CLS}>Дата видачі жетона</label>
            <input id="edit-dogtag-date" type="date" value={dogTagIssuedDate} onChange={(e) => setDogTagIssuedDate(e.target.value)} disabled={!dogTagIssued} className={`${INPUT_CLS} font-mono disabled:opacity-50`} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs">
          <label className="flex items-center gap-2 min-h-[38px] text-[#171C19] dark:text-[#EDF1EE] cursor-pointer">
            <input type="checkbox" checked={onRations} onChange={(e) => setOnRations(e.target.checked)} className="w-4 h-4 accent-[#D98A2B]" />
            <span>На продзабезпеченні</span>
          </label>
          <label className="flex items-center gap-2 min-h-[38px] text-[#171C19] dark:text-[#EDF1EE] cursor-pointer">
            <input type="checkbox" checked={dogTagIssued} onChange={(e) => setDogTagIssued(e.target.checked)} className="w-4 h-4 accent-[#D98A2B]" />
            <span>Особистий жетон видано</span>
          </label>
          <label className="flex items-center gap-2 min-h-[38px] text-[#171C19] dark:text-[#EDF1EE] cursor-pointer">
            <input type="checkbox" checked={isVeteran} onChange={(e) => setIsVeteran(e.target.checked)} className="w-4 h-4 accent-[#D98A2B]" />
            <span>Учасник бойових дій (УБД)</span>
          </label>
          <label className="flex items-center gap-2 min-h-[38px] text-[#171C19] dark:text-[#EDF1EE] cursor-pointer">
            <input type="checkbox" checked={hasRelativesAbroad} onChange={(e) => setHasRelativesAbroad(e.target.checked)} className="w-4 h-4 accent-[#D98A2B]" />
            <span>Є родичі за кордоном</span>
          </label>
        </div>
      </section>

      {error && (
        <div role="alert" className="text-xs font-medium text-[#C95046]">
          {error}
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-2 pt-1 pb-2">
        <button
          type="submit"
          className="flex-1 min-h-[46px] rounded-xl bg-[#9E5A0E] dark:bg-[#D98A2B] text-white dark:text-[#111412] text-sm font-semibold flex items-center justify-center gap-2"
        >
          <Save className="w-4 h-4" />
          <span>Зберегти зміни</span>
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[46px] px-4 rounded-xl border border-[#DCE0DA] dark:border-[#2B332E] text-sm text-[#525C56] dark:text-[#A3AFA7] flex items-center justify-center gap-1.5"
        >
          <X className="w-4 h-4" />
          <span>Скасувати</span>
        </button>
      </div>
    </form>
  );
}
