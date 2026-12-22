export type IdType = 'RNOKPP' | 'PASSPORT_REFUSAL' | 'FOREIGN' | 'TEMP_UNIDENTIFIED';

export type RankCategory = 'OFFICER' | 'SERGEANT' | 'SOLDIER' | 'EMPLOYEE';

export type ServiceType = 'CONTRACT' | 'MOBILIZATION' | 'BASIC' | 'CIVIL_STATE' | 'RESERVE';

export type StatusCode =
  | '+'
  | 'вдр'
  | 'від'
  | 'ВП'
  | 'лік'
  | 'ЛП'
  | 'СЗЧ'
  | 'ЗБ'
  | 'пол'
  | 'заг'
  | 'пом';

export type MaritalStatus = 'SINGLE' | 'MARRIED' | 'CIVIL_UNION' | 'DIVORCED' | 'WIDOWED';

export type LocationCode = 'ON_DUTY' | 'ASSEMBLY_AREA' | 'WORKSHOP';

export interface LocationMeta {
  code: LocationCode;
  label: string;
}

export interface StatusMeta {
  code: StatusCode;
  label: string;
  shortLabel: string;
  countsPresent: boolean;
  eventDateOnly?: boolean;
}

export interface PlatoonMeta {
  platoonId: string;
  title: string;
  unitCode: string;
  parentUnitTitle: string;
  accessGrade: 'UNCLASSIFIED' | 'DSK' | 'SECRET' | 'TOP_SECRET';
  staffScheduleNo: string;
}

export interface UnitGroup {
  groupId: string;
  title: string;
  groupKind: 'COMMAND' | 'SQUAD' | 'CREW' | 'OTHER';
  sortOrder: number;
}

export interface UnitSlot {
  slotId: string;
  groupId: string;
  positionTitle: string;
  positionIndex: string;
  shpk: string;
  vos: string;
  tariffGrade: number | null;
  assignedPersonKey: string | null;
  sortOrder: number;
}

export interface IdentityDoc {
  docId: string;
  docType:
    | 'PASSPORT_ID'
    | 'PASSPORT_BOOK'
    | 'MILITARY_ID'
    | 'OFFICER_ID'
    | 'UBD_VETERAN'
    | 'FOREIGN_PASSPORT'
    | 'OTHER';
  series: string;
  number: string;
  issuedBy: string;
  issuedDate: string;
  expiresDate?: string;
  isPrimary?: boolean;
}

export interface ServiceEvent {
  id: string;
  eventKind:
    | 'CONSCRIPTED'
    | 'ENLISTED'
    | 'POSITION_ASSIGNED'
    | 'POSITION_RELEASED'
    | 'DISPOSAL_STARTED'
    | 'DISPOSAL_ENDED'
    | 'RANK_GRANTED'
    | 'RANK_DEMOTED'
    | 'CONTRACT_SIGNED'
    | 'CONTRACT_EXTENDED'
    | 'SERVICE_SUSPENDED'
    | 'EXCLUDED'
    | 'NAME_CHANGED';
  effectiveDate: string;
  summary: string;
  docBasisType: 'ORDER_HR' | 'ORDER_LINE' | 'RACS' | 'COURT' | 'PRESCRIPTION';
  docBasisIssuer: string;
  docBasisDate: string;
  docBasisNumber: string;
}

export interface EducationRecord {
  id: string;
  recordKind:
    | 'EDUCATION'
    | 'DEGREE'
    | 'LANGUAGE'
    | 'MILITARY_COURSE'
    | 'CIVIL_PROFESSION'
    | 'SPECIAL_TRACKING';
  title: string;
  level: string;
  specialty: string;
  year: string;
}

export interface FamilyMember {
  id: string;
  relation: 'SPOUSE' | 'FATHER' | 'MOTHER' | 'CHILD' | 'BROTHER' | 'SISTER' | 'OTHER';
  fullName: string;
  birthDate: string;
  address: string;
  phone: string;
  workOrStudy?: string;
  isDependent: boolean;
  notifyPriority: number;
  livesAbroad?: boolean;
}

export interface MonthlyCheck {
  id: string;
  checkDate: string;
  checkedBy: string;
  idDocOk: boolean;
  weaponMarkOk: boolean;
  bloodMarkOk: boolean;
  dogTagOk: boolean;
  rankPosMatchOk: boolean;
  notes?: string;
}

export interface MedicalRecord {
  id: string;
  recordKind: 'WOUND' | 'CONTUSION' | 'TRAUMA' | 'MUTILATION' | 'DISEASE' | 'VLK';
  eventDate: string;
  summary: string;
  facility: string;
  vlkResult?: string;
  docBasisRef?: string;
}

export interface ProfileNote {
  id: string;
  noteKind:
    | 'MORAL_PSYCH'
    | 'RELIGION'
    | 'HOBBY'
    | 'STRENGTH'
    | 'WEAKNESS'
    | 'AWARD'
    | 'DISCIPLINE'
    | 'CONVICTION'
    | 'VETERAN_BASIS';
  eventDate?: string;
  content: string;
  docBasisRef?: string;
}

export interface MovementRecord {
  id: string;
  direction: 'TEMP_ARRIVAL' | 'TEMP_ABSENCE';
  statusCode: StatusCode;
  originOrDest: string;
  reason: string;
  basisDocRef: string;
  startDate: string;
  startOrderRef?: string;
  durationText?: string;
  plannedReturnDate?: string;
  actualReturnDate?: string;
  returnOrderRef?: string;
  arrivedWithWeapon?: boolean;
  arrivedWithoutDoc?: boolean;
}

export interface AttendanceRecord {
  id: string;
  checkDate: string;
  checkType: 'EVENING_ROLL' | 'PRE_MARCH' | 'HALT' | 'PRE_COMBAT' | 'IN_COMBAT' | 'POST_COMBAT';
  statusCode: StatusCode;
  onRations: boolean;
  checkedBy: string;
}

export interface LossRecord {
  id: string;
  lossClass: 'COMBAT' | 'NON_COMBAT';
  lossType: 'KIA' | 'DIED' | 'MIA' | 'POW' | 'INTERNED';
  lossDate: string;
  place: string;
  circumstances: string;
  excludedOrderRef?: string;
  tccNotified?: string;
  notificationRef?: string;
  burialPlaceDate?: string;
  personalEffects?: string;
}

export interface AttachmentMeta {
  id: string;
  title: string;
  docType: string;
  date: string;
  mimeType: string;
  sizeKb: number;
}

export type LeaveType = 'ANNUAL' | 'FAMILY';

export type LeaveStatus = 'PLANNED' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';

export interface LeaveRecord {
  id: string;
  year: number; // Обліковий рік (напр. 2026)
  type: LeaveType;
  status: LeaveStatus;
  startDate: string; // YYYY-MM-DD
  leaveDays: number; // Основні дні (без урахування дороги)
  travelDays: number; // 0..4 доби на дорогу
  destination?: string;
  basisDocRef?: string; // Відпускний квиток / наказ / рапорт
  notes?: string;
  createdAt: string;
}

export interface Person {
  personKey: string;
  idType: IdType;
  idValue: string;
  lastName: string;
  firstName: string;
  patronymic: string;
  previousNames: string[];
  callsign: string;
  birthDate: string; // YYYY-MM-DD
  birthPlace: string;
  sex: 'M' | 'F';
  citizenship: string;
  phone: string;
  homeAddress: string;
  maritalStatus: MaritalStatus;
  maritalDocRef: string;
  category: RankCategory;
  serviceType: ServiceType;
  rank: string;
  isInDisposal: boolean;
  disposalAuthority?: string;
  enlistedFrom: string;
  enlistedDate: string;
  conscriptionOrgan: string;
  conscriptionDate: string;
  contractStartDate?: string;
  contractEndDate?: string;
  contractNote?: string;
  seniorityLabel: string;
  currentStatus: StatusCode;
  currentLocation?: LocationCode;
  onRations: boolean;
  bloodType: 'O' | 'A' | 'B' | 'AB' | '';
  rhFactor: '+' | '-' | '';
  dogTagIssued: boolean;
  dogTagNumber: string;
  dogTagIssuedDate?: string;
  weaponInfo: string;
  isVeteran: boolean;
  hasRelativesAbroad: boolean;
  isActive: boolean;
  excludedDate?: string;
  excludedReason?: string;
  excludedDest?: string;
  excludedOrderRef?: string;
  docs: IdentityDoc[];
  serviceEvents: ServiceEvent[];
  education: EducationRecord[];
  family: FamilyMember[];
  monthlyChecks: MonthlyCheck[];
  medicalRecords: MedicalRecord[];
  profileNotes: ProfileNote[];
  movements: MovementRecord[];
  attendance: AttendanceRecord[];
  losses: LossRecord[];
  leaves: LeaveRecord[];
  attachments: AttachmentMeta[];
  updatedAt: string;
}

export type OutboxStatus = 'PENDING' | 'SYNCED' | 'CONFLICT';

export interface OutboxEvent {
  eventId: string;
  seqNo: number;
  eventType: string;
  entityType: string;
  summary: string;
  personKey: string | null;
  timestampClient: string;
  status: OutboxStatus;
  serverSeq?: number;
}

export interface DbAuthState {
  isLoggedIn: boolean;
  userName: string;
  roleLabel: string;
  endpointLabel: string;
  lastSyncAt: string | null;
}

export interface AppSettings {
  theme: 'dark' | 'light';
  autoLockMinutes: number;
  backgroundWipeMinutes: number;
  blockScreenshots: boolean;
  maskRnokppByDefault: boolean;
  showStatusDotOnPlatoon: boolean;
}

export interface ConflictItem {
  conflictId: string;
  entityLabel: string;
  fieldLabel: string;
  personKey: string | null;
  valueA: string;
  sourceA: string;
  valueB: string;
  sourceB: string;
  reason: 'CONCURRENT_ENTITY_UPDATE' | 'STAFF_APPROVAL_REQUIRED';
  status: 'OPEN' | 'RESOLVED';
  createdAt: string;
  resolvedAt?: string;
  resolutionComment?: string;
}

export interface AppState {
  platoon: PlatoonMeta;
  groups: UnitGroup[];
  slots: UnitSlot[];
  persons: Person[];
  outbox: OutboxEvent[];
  conflicts?: ConflictItem[];
  dbAuth: DbAuthState;
  settings: AppSettings;
}

export type MainPage = 'platoon' | 'personnel' | 'leaves' | 'portal';
