-- =============================================================================
-- Локальна зашифрована БД Android (Room + SQLCipher 4.x / SQLite 3.x)
-- Модель: Людиноцентрична (Person-Centric), ключ особи = сліпий індекс РНОКПП
-- Джерело переліку полів: Наказ МОУ від 14.10.2024 № 687 (Інструкція № 280)
-- =============================================================================
-- ПРИМІТКА ЩОДО ІНІЦІАЛІЗАЦІЇ SQLCIPHER (виконується у коді перед запитами):
--   PRAGMA key = '<hex DEK з Android Keystore Envelope Encryption>';
--   PRAGMA cipher_page_size = 4096;
--   PRAGMA kdf_iter = 256000;
--   PRAGMA cipher_hmac_algorithm = HMAC_SHA512;
--   PRAGMA cipher_kdf_algorithm = PBKDF2_HMAC_SHA512;
--   PRAGMA foreign_keys = ON;
--   PRAGMA journal_mode = WAL;
--   PRAGMA synchronous = FULL;
--   PRAGMA secure_delete = ON;
--
-- УВАГА ЩОДО ШИФРУВАННЯ:
--   1) Весь файл БД шифрується на диску через SQLCipher (AES-256-CBC + HMAC-SHA512).
--   2) Поля з суфіксом *_enc додатково шифруються на рівні додатку
--      (AES-256-GCM, Google Tink, AAD = person_key || '|' || field_name || '|' || record_id).
--   3) Поля last_name / first_name / patronymic / birth_date доступні всередині
--      РОЗБЛОКОВАНОЇ сесії SQLCipher для алфавітного сортування та швидкого
--      пошуку на екрані «О/С», залишаючись повністю зашифрованими на диску.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. МЕТАДАНІ ТА ДОВІДНИКИ
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS platoon_meta (
    platoon_id          TEXT PRIMARY KEY,              -- UUID підрозділу/взводу
    platoon_title       TEXT NOT NULL,                 -- Напр.: "4 взвод"
    unit_code           TEXT,                          -- Умовне (або дійсне) найменування в/ч
    parent_unit_title   TEXT,                          -- Рота / батальйон
    access_grade        TEXT NOT NULL DEFAULT 'DSK'
                        CHECK (access_grade IN ('UNCLASSIFIED', 'DSK', 'SECRET', 'TOP_SECRET')),
    staff_schedule_no   TEXT,                          -- № чинного штату
    schema_version      INTEGER NOT NULL DEFAULT 1,
    created_at          TEXT NOT NULL,                 -- ISO-8601 UTC
    updated_at          TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ref_ranks (
    rank_code           TEXT PRIMARY KEY,              -- Напр.: 'SOLDIER', 'SERGEANT', 'LT'
    rank_title          TEXT NOT NULL,                 -- Повна назва звання
    category            TEXT NOT NULL
                        CHECK (category IN ('OFFICER', 'SERGEANT', 'SOLDIER', 'EMPLOYEE')),
    sort_order          INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS ref_status_codes (
    status_code         TEXT PRIMARY KEY,              -- '+', 'вдр', 'від', 'ВП', 'лік', 'ЛП', 'СЗЧ', 'ЗБ', 'пол', 'заг', 'пом'
    status_title        TEXT NOT NULL,
    counts_present      INTEGER NOT NULL DEFAULT 0 CHECK (counts_present IN (0, 1)),
    counts_on_rations   INTEGER NOT NULL DEFAULT 0 CHECK (counts_on_rations IN (0, 1)),
    event_date_only     INTEGER NOT NULL DEFAULT 0 CHECK (event_date_only IN (0, 1)), -- 1 для 'заг' і 'пом'
    sort_order          INTEGER NOT NULL
);

INSERT OR IGNORE INTO ref_status_codes (status_code, status_title, counts_present, counts_on_rations, event_date_only, sort_order) VALUES
    ('+',   'Присутній / в строю',                                         1, 1, 0,  1),
    ('вдр', 'Відрядження',                                                 0, 0, 0,  2),
    ('від', 'Відпустка (щорічна, сімейна, за хворобою)',                   0, 0, 0,  3),
    ('ВП',  'Відпустка для лікування після поранення',                     0, 0, 0,  4),
    ('лік', 'Лікування у зв’язку з хворобою',                              0, 0, 0,  5),
    ('ЛП',  'Лікування після поранення (контузії, травми або каліцтва)',   0, 0, 0,  6),
    ('СЗЧ', 'Самовільне залишення частини',                                0, 0, 0,  7),
    ('ЗБ',  'Зниклий безвісти',                                            0, 0, 0,  8),
    ('пол', 'В полоні',                                                    0, 0, 0,  9),
    ('заг', 'Загибель (тільки в дату події)',                              0, 0, 1, 10),
    ('пом', 'Помер (тільки в дату події)',                                 0, 0, 1, 11);

-- Довідник унікальних індексів посад (архівні індекси ніколи не перевикористовуються)
CREATE TABLE IF NOT EXISTS positions_catalog (
    position_index      TEXT PRIMARY KEY,              -- Унікальний код посади (дозволено суфікси, напр. '0055-3')
    position_title      TEXT NOT NULL,
    shpk_rank_code      TEXT,                          -- ШПК (штатно-посадова категорія)
    vos_code            TEXT,                          -- ВОС посади
    tariff_grade        INTEGER,                       -- Тарифний розряд
    staff_schedule_no   TEXT,                          -- № штату
    introduced_date     TEXT,                          -- YYYY-MM-DD (введення в штат)
    removed_date        TEXT,                          -- YYYY-MM-DD (виведення зі штату; індекс лишається закріпленим)
    updated_at          TEXT NOT NULL
);

-- -----------------------------------------------------------------------------
-- 2. ЯДРО: ЛЮДИНА (Aggregate Root = persons)
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS persons (
    -- Сліпий детермінований індекс:
    -- HMAC-SHA256(org_secret_pepper, id_type || ':' || normalized_id_value)
    -- Для TEMP_UNIDENTIFIED (прибув без документів): 'tmp:' || uuidv7
    person_key          TEXT PRIMARY KEY,

    -- Ідентифікатор особи (п. 2 розд. IX, п. 36 розд. II Наказу № 687)
    id_type             TEXT NOT NULL
                        CHECK (id_type IN ('RNOKPP', 'PASSPORT_REFUSAL', 'FOREIGN', 'TEMP_UNIDENTIFIED')),
    id_value_enc        TEXT NOT NULL,                 -- AES-256-GCM: РНОКПП або серія+номер паспорта
    id_value_last4      TEXT,                          -- Останні 4 символи для швидкого маскованого показу/пошуку

    -- Базова біографія (Блок А) — для алфавітного списку «О/С» та пошуку всередині SQLCipher
    last_name           TEXT NOT NULL,                 -- Зберігається у ВЕРХНЬОМУ РЕГІСТРІ (А–Я)
    first_name          TEXT NOT NULL,
    patronymic          TEXT,                          -- За наявності
    previous_names_enc  TEXT,                          -- AES-256-GCM JSON масив змін ПІБ + документи РАЦС
    callsign            TEXT,                          -- Додаткове оперативне поле (позивний)
    birth_date          TEXT,                          -- YYYY-MM-DD (для пошуку по даті народження на «О/С»)
    birth_place_enc     TEXT,                          -- AES-256-GCM (формат Додатку 5)
    sex                 TEXT CHECK (sex IN ('M', 'F')),
    citizenship         TEXT NOT NULL DEFAULT 'UKR',
    photo_attachment_id TEXT,

    -- Особисті контакти та сімейний стан (Блок Г)
    phone_enc           TEXT,                          -- AES-256-GCM
    home_address_enc    TEXT,                          -- AES-256-GCM (задеклароване/фактичне місце проживання)
    marital_status      TEXT CHECK (marital_status IN (
                            'SINGLE', 'MARRIED', 'CIVIL_UNION', 'DIVORCED', 'WIDOWED'
                        )),
    marital_doc_ref     TEXT,                          -- Реквізити свідоцтва РАЦС / рішення суду

    -- Поточний зріз військового статусу (Блок Б, оновлюється із person_service_events)
    category            TEXT CHECK (category IN ('OFFICER', 'SERGEANT', 'SOLDIER', 'EMPLOYEE')),
    service_type        TEXT CHECK (service_type IN ('CONTRACT', 'MOBILIZATION', 'BASIC', 'CIVIL_STATE', 'RESERVE')),
    current_rank_code   TEXT REFERENCES ref_ranks(rank_code),
    current_pos_index   TEXT REFERENCES positions_catalog(position_index),
    current_pos_title   TEXT,
    current_group_id    TEXT,                          -- FK -> unit_groups.group_id (nullable)
    is_in_disposal      INTEGER NOT NULL DEFAULT 0 CHECK (is_in_disposal IN (0, 1)), -- «У розпорядженні»
    disposal_authority  TEXT,
    enlisted_from       TEXT,                          -- Звідки прибув (в/ч / ТЦК та СП + н.п.)
    enlisted_date       TEXT,                          -- YYYY-MM-DD (дата зарахування до списків)
    conscription_organ  TEXT,                          -- ТЦК та СП / орган призову
    conscription_date   TEXT,                          -- YYYY-MM-DD
    contract_start_date TEXT,
    contract_end_date   TEXT,                          -- Або NULL + contract_note='До оголошення демобілізації'
    contract_note       TEXT,
    seniority_cal_days  INTEGER,                       -- Календарна вислуга (дні)
    seniority_pref_days INTEGER,                       -- Пільгова вислуга (дні)

    -- Поточний стан присутності, місце перебування та забезпечення (Блоки Д, Ж)
    current_status_code TEXT NOT NULL DEFAULT '+' REFERENCES ref_status_codes(status_code),
    current_location_code TEXT CHECK (current_location_code IN ('ON_DUTY', 'ASSEMBLY_AREA', 'WORKSHOP')),
    on_rations          INTEGER NOT NULL DEFAULT 1 CHECK (on_rations IN (0, 1)),
    blood_type          TEXT CHECK (blood_type IN ('O', 'A', 'B', 'AB')),
    rh_factor           TEXT CHECK (rh_factor IN ('+', '-')),
    dog_tag_issued      INTEGER NOT NULL DEFAULT 0 CHECK (dog_tag_issued IN (0, 1)),
    dog_tag_number_enc  TEXT,                          -- Зазвичай відповідає РНОКПП
    dog_tag_issued_date TEXT,
    weapon_info_enc     TEXT,                          -- Тип/модель/серійний номер особистої зброї

    -- Додаткові службові відмітки
    is_veteran          INTEGER NOT NULL DEFAULT 0 CHECK (is_veteran IN (0, 1)),
    has_relatives_abroad INTEGER NOT NULL DEFAULT 0 CHECK (has_relatives_abroad IN (0, 1)),
    is_temp_identity    INTEGER NOT NULL DEFAULT 0 CHECK (is_temp_identity IN (0, 1)),
    merged_into_key     TEXT REFERENCES persons(person_key), -- Заповнюється після merge TEMP -> RNOKPP

    -- Життєвий цикл (фізичне видалення заборонене!)
    is_active           INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    excluded_date       TEXT,                          -- YYYY-MM-DD
    excluded_reason     TEXT,
    excluded_dest       TEXT,                          -- Куди вибув / куди направлено документи
    excluded_order_ref  TEXT,

    row_version         INTEGER NOT NULL DEFAULT 1,
    created_at          TEXT NOT NULL,
    updated_at          TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_persons_fio ON persons(last_name COLLATE NOCASE, first_name COLLATE NOCASE, patronymic COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_persons_birth_date ON persons(birth_date);
CREATE INDEX IF NOT EXISTS idx_persons_last4 ON persons(id_value_last4);
CREATE INDEX IF NOT EXISTS idx_persons_active_status ON persons(is_active, current_status_code);
CREATE INDEX IF NOT EXISTS idx_persons_group ON persons(current_group_id);

-- -----------------------------------------------------------------------------
-- 3. СТРУКТУРА СТОРІНКИ «ВЗВОД» (за ескізом користувача)
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS unit_groups (
    group_id            TEXT PRIMARY KEY,              -- UUID
    platoon_id          TEXT NOT NULL REFERENCES platoon_meta(platoon_id),
    title               TEXT NOT NULL,                 -- 'Управління', '1 відділення', '2 відділення', ...
    group_kind          TEXT NOT NULL DEFAULT 'SQUAD'
                        CHECK (group_kind IN ('COMMAND', 'SQUAD', 'CREW', 'OTHER')),
    sort_order          INTEGER NOT NULL DEFAULT 0,
    is_archived         INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
    updated_at          TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_unit_groups_order ON unit_groups(platoon_id, is_archived, sort_order);

CREATE TABLE IF NOT EXISTS unit_slots (
    slot_id             TEXT PRIMARY KEY,              -- UUID
    group_id            TEXT NOT NULL REFERENCES unit_groups(group_id),
    position_title      TEXT NOT NULL,                 -- Назва посади (рядок 1 у картці)
    position_index      TEXT REFERENCES positions_catalog(position_index),
    shpk_rank_code      TEXT,                          -- ШПК
    vos_code            TEXT,                          -- ВОС
    tariff_grade        INTEGER,                       -- Тарифний розряд
    assigned_person_key TEXT REFERENCES persons(person_key), -- NULL = Вакант
    sort_order          INTEGER NOT NULL DEFAULT 0,
    is_archived         INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
    updated_at          TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_unit_slots_group_order ON unit_slots(group_id, is_archived, sort_order);
-- Одна людина не може одночасно займати дві активні штатні посади у взводі
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_slot_person
    ON unit_slots(assigned_person_key)
    WHERE assigned_person_key IS NOT NULL AND is_archived = 0;

-- -----------------------------------------------------------------------------
-- 4. ПОВ’ЯЗАНІ ТАБЛИЦІ ДАНИХ ЛЮДИНИ (Наказ № 687, блоки А–И)
-- -----------------------------------------------------------------------------

-- Блок А: Документи, що посвідчують особу (1:N)
CREATE TABLE IF NOT EXISTS person_identity_docs (
    doc_id              TEXT PRIMARY KEY,
    person_key          TEXT NOT NULL REFERENCES persons(person_key),
    doc_type            TEXT NOT NULL CHECK (doc_type IN (
                            'PASSPORT_ID', 'PASSPORT_BOOK', 'MILITARY_ID',
                            'OFFICER_ID', 'UBD_VETERAN', 'FOREIGN_PASSPORT', 'OTHER'
                        )),
    doc_series_enc      TEXT,
    doc_number_enc      TEXT NOT NULL,
    issued_by_enc       TEXT,
    issued_date         TEXT,
    expires_date        TEXT,
    is_primary          INTEGER NOT NULL DEFAULT 0 CHECK (is_primary IN (0, 1)),
    attachment_id       TEXT,
    created_at          TEXT NOT NULL,
    updated_at          TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_id_docs_person ON person_identity_docs(person_key);

-- Блок Б: Історія проходження служби та наказів (Append-Only — заборона змін «зі слів»)
CREATE TABLE IF NOT EXISTS person_service_events (
    service_event_id    TEXT PRIMARY KEY,              -- UUIDv7
    person_key          TEXT NOT NULL REFERENCES persons(person_key),
    event_kind          TEXT NOT NULL CHECK (event_kind IN (
                            'CONSCRIPTED', 'ENLISTED', 'POSITION_ASSIGNED', 'POSITION_RELEASED',
                            'DISPOSAL_STARTED', 'DISPOSAL_ENDED', 'RANK_GRANTED', 'RANK_DEMOTED',
                            'RANK_DEPRIVED', 'RANK_RESTORED', 'CONTRACT_SIGNED', 'CONTRACT_EXTENDED',
                            'SERVICE_SUSPENDED', 'SERVICE_RESUMED', 'EXCLUDED', 'NAME_CHANGED', 'CORRECTION'
                        )),
    effective_date      TEXT NOT NULL,                 -- YYYY-MM-DD
    position_index      TEXT REFERENCES positions_catalog(position_index),
    position_title      TEXT,
    rank_code           TEXT REFERENCES ref_ranks(rank_code),
    destination_or_src  TEXT,                          -- В/ч / ТЦК та СП / н.п.
    reason_text         TEXT,
    -- Обов’язкові реквізити документа-підстави (п. 31 розд. II Наказу № 687)
    doc_basis_type      TEXT NOT NULL,                 -- 'ORDER_HR', 'ORDER_LINE', 'RACS', 'COURT', 'PRESCRIPTION'
    doc_basis_issuer    TEXT NOT NULL,                 -- Орган / посадова особа
    doc_basis_date      TEXT NOT NULL,                 -- YYYY-MM-DD
    doc_basis_number    TEXT NOT NULL,
    attachment_id       TEXT,
    recorded_by_key     TEXT,
    created_at          TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_service_events_person ON person_service_events(person_key, effective_date DESC);

-- Блок В: Освіта, мови, курси, цивільний фах, спецоблік (Додатки 10–14)
CREATE TABLE IF NOT EXISTS person_education (
    edu_id              TEXT PRIMARY KEY,
    person_key          TEXT NOT NULL REFERENCES persons(person_key),
    record_kind         TEXT NOT NULL CHECK (record_kind IN (
                            'EDUCATION', 'DEGREE', 'LANGUAGE', 'MILITARY_COURSE',
                            'CIVIL_PROFESSION', 'SPECIAL_TRACKING'
                        )),
    institution_or_name TEXT NOT NULL,
    level_or_grade      TEXT,                          -- Рівень освіти / мови / оцінка / тип спецобліку
    specialty           TEXT,
    start_date          TEXT,
    end_year_or_date    TEXT,
    metrics_json        TEXT,                          -- Напр.: {"completed_courses": 3} або {"jumps": 12}
    doc_basis_ref       TEXT,
    attachment_id       TEXT,
    created_at          TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_education_person ON person_education(person_key);

-- Блок Г: Члени сім’ї / близькі родичі / утриманці
CREATE TABLE IF NOT EXISTS person_family (
    family_id           TEXT PRIMARY KEY,
    person_key          TEXT NOT NULL REFERENCES persons(person_key),
    relation_type       TEXT NOT NULL CHECK (relation_type IN (
                            'SPOUSE', 'FATHER', 'MOTHER', 'CHILD', 'BROTHER', 'SISTER', 'OTHER'
                        )),
    full_name_enc       TEXT NOT NULL,                 -- AES-256-GCM (повністю, без скорочень)
    birth_date_enc      TEXT,
    address_enc         TEXT,
    phone_enc           TEXT,
    work_or_study_enc   TEXT,
    is_dependent        INTEGER NOT NULL DEFAULT 0 CHECK (is_dependent IN (0, 1)),
    notify_priority     INTEGER NOT NULL DEFAULT 1,    -- 1 = першочерговий контакт сповіщення
    lives_abroad        INTEGER NOT NULL DEFAULT 0 CHECK (lives_abroad IN (0, 1)),
    created_at          TEXT NOT NULL,
    updated_at          TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_family_person ON person_family(person_key, notify_priority);

-- Блок Д: Щомісячні перевірки командиром (п. 19 розд. II Наказу № 687)
CREATE TABLE IF NOT EXISTS person_monthly_checks (
    check_id            TEXT PRIMARY KEY,
    person_key          TEXT NOT NULL REFERENCES persons(person_key),
    check_date          TEXT NOT NULL,                 -- YYYY-MM-DD
    checked_by_key      TEXT,
    id_doc_ok           INTEGER NOT NULL DEFAULT 0 CHECK (id_doc_ok IN (0, 1)),
    weapon_mark_ok      INTEGER NOT NULL DEFAULT 0 CHECK (weapon_mark_ok IN (0, 1)),
    blood_mark_ok       INTEGER NOT NULL DEFAULT 0 CHECK (blood_mark_ok IN (0, 1)),
    dog_tag_ok          INTEGER NOT NULL DEFAULT 0 CHECK (dog_tag_ok IN (0, 1)),
    rank_pos_match_ok   INTEGER NOT NULL DEFAULT 0 CHECK (rank_pos_match_ok IN (0, 1)),
    notes_enc           TEXT,
    created_at          TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_monthly_checks_person ON person_monthly_checks(person_key, check_date DESC);

-- Блок Д: Медичний облік (поранення, контузії, травми, захворювання, ВЛК)
CREATE TABLE IF NOT EXISTS person_medical_records (
    med_id              TEXT PRIMARY KEY,
    person_key          TEXT NOT NULL REFERENCES persons(person_key),
    record_kind         TEXT NOT NULL CHECK (record_kind IN (
                            'WOUND', 'CONTUSION', 'TRAUMA', 'MUTILATION', 'DISEASE', 'VLK'
                        )),
    event_date          TEXT NOT NULL,
    summary_enc         TEXT NOT NULL,                 -- AES-256-GCM
    circumstances_enc   TEXT,
    facility_name       TEXT,
    vlk_fitness_result  TEXT,                          -- Висновок про придатність
    doc_basis_ref       TEXT,
    attachment_id       TEXT,
    created_at          TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_medical_person ON person_medical_records(person_key, event_date DESC);

-- Блок Е: Особистісно-ділові, МПЗ якості, нагороди, стягнення, судимість
CREATE TABLE IF NOT EXISTS person_profile_notes (
    note_id             TEXT PRIMARY KEY,
    person_key          TEXT NOT NULL REFERENCES persons(person_key),
    note_kind           TEXT NOT NULL CHECK (note_kind IN (
                            'MORAL_PSYCH', 'RELIGION', 'HOBBY', 'STRENGTH', 'WEAKNESS',
                            'AWARD', 'DISCIPLINE', 'CONVICTION', 'VETERAN_BASIS', 'AUTOBIOGRAPHY'
                        )),
    event_date          TEXT,
    content_enc         TEXT NOT NULL,                 -- AES-256-GCM (в т.ч. суд/статті ККУ для CONVICTION)
    doc_basis_ref       TEXT,
    author_key          TEXT,
    attachment_id       TEXT,
    created_at          TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_profile_notes_person ON person_profile_notes(person_key, note_kind);

-- Блок Ж: Тимчасові прибуття та вибуття
CREATE TABLE IF NOT EXISTS person_movements (
    movement_id         TEXT PRIMARY KEY,
    person_key          TEXT NOT NULL REFERENCES persons(person_key),
    direction           TEXT NOT NULL CHECK (direction IN ('TEMP_ARRIVAL', 'TEMP_ABSENCE')),
    status_code         TEXT REFERENCES ref_status_codes(status_code),
    origin_or_dest      TEXT NOT NULL,                 -- В/ч / медзаклад / н.п.
    reason_text         TEXT NOT NULL,
    basis_doc_ref       TEXT,                          -- БР / наказ / припис
    start_date          TEXT NOT NULL,                 -- YYYY-MM-DD
    start_order_ref     TEXT,                          -- Наказ по стройовій частині
    duration_text       TEXT,                          -- Напр.: '15+4 (дорога)' або '?'
    planned_return_date TEXT,                          -- YYYY-MM-DD або NULL якщо '?'
    actual_return_date  TEXT,
    return_order_ref    TEXT,
    arrived_with_weapon INTEGER NOT NULL DEFAULT 0 CHECK (arrived_with_weapon IN (0, 1)),
    arrived_without_doc INTEGER NOT NULL DEFAULT 0 CHECK (arrived_without_doc IN (0, 1)),
    extra_notes_enc     TEXT,
    created_at          TEXT NOT NULL,
    updated_at          TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_movements_person ON person_movements(person_key, start_date DESC);

-- Блок Ж: Щоденні та бойові перевірки присутності
CREATE TABLE IF NOT EXISTS person_attendance (
    attendance_id       TEXT PRIMARY KEY,
    person_key          TEXT NOT NULL REFERENCES persons(person_key),
    check_date          TEXT NOT NULL,                 -- YYYY-MM-DD
    check_timestamp     TEXT NOT NULL,                 -- ISO-8601 UTC
    check_type          TEXT NOT NULL CHECK (check_type IN (
                            'EVENING_ROLL', 'PRE_MARCH', 'HALT', 'PRE_COMBAT', 'IN_COMBAT', 'POST_COMBAT'
                        )),
    status_code         TEXT NOT NULL REFERENCES ref_status_codes(status_code),
    on_rations          INTEGER NOT NULL DEFAULT 1 CHECK (on_rations IN (0, 1)),
    checked_by_key      TEXT,
    notes_enc           TEXT,
    created_at          TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_attendance_person_date ON person_attendance(person_key, check_date DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_date_status ON person_attendance(check_date, status_code);

-- Блок З: Безповоротні втрати, полон, ЗБ, сповіщення (розд. VI, XIII)
CREATE TABLE IF NOT EXISTS person_losses (
    loss_id             TEXT PRIMARY KEY,
    person_key          TEXT NOT NULL REFERENCES persons(person_key),
    loss_class          TEXT NOT NULL CHECK (loss_class IN ('COMBAT', 'NON_COMBAT')),
    loss_type           TEXT NOT NULL CHECK (loss_type IN ('KIA', 'DIED', 'MIA', 'POW', 'INTERNED')),
    loss_date           TEXT NOT NULL,                 -- YYYY-MM-DD
    loss_place_enc      TEXT,
    circumstances_enc   TEXT,
    excluded_date       TEXT,
    excluded_order_ref  TEXT,
    tcc_notified_name   TEXT,
    notification_ref    TEXT,                          -- № та дата сповіщення (додаток 20/26)
    burial_place_date   TEXT,
    personal_effects_enc TEXT,                         -- Опис речей, грошей, документів, нагород (додаток 23)
    created_at          TEXT NOT NULL,
    updated_at          TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_losses_person ON person_losses(person_key);

-- Блок И: Метадані локально зашифрованих сканів/фото
CREATE TABLE IF NOT EXISTS person_attachments (
    attachment_id       TEXT PRIMARY KEY,
    person_key          TEXT NOT NULL REFERENCES persons(person_key),
    linked_entity_type  TEXT,
    linked_entity_id    TEXT,
    file_name_enc       TEXT NOT NULL,
    mime_type           TEXT NOT NULL,
    size_bytes          INTEGER NOT NULL,
    sha256_plaintext    TEXT NOT NULL,
    local_enc_path      TEXT NOT NULL,                 -- Шлях до AES-256-GCM зашифрованого блобу
    s3_object_key       TEXT,                          -- Заповнюється після синхронізації
    created_at          TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_attachments_person ON person_attachments(person_key);

-- Додатковий блок: Контроль відпусток по роках (30 д./2 част. щорічна, 15 д. за сімейними, +0..4 доби на дорогу)
CREATE TABLE IF NOT EXISTS person_leaves (
    leave_id            TEXT PRIMARY KEY,              -- UUID
    person_key          TEXT NOT NULL REFERENCES persons(person_key),
    leave_year          INTEGER NOT NULL,
    leave_type          TEXT NOT NULL CHECK (leave_type IN ('ANNUAL', 'FAMILY')),
    status              TEXT NOT NULL CHECK (status IN ('PLANNED', 'ACTIVE', 'COMPLETED', 'CANCELLED')),
    start_date          TEXT NOT NULL,                 -- YYYY-MM-DD
    leave_days          INTEGER NOT NULL CHECK (leave_days > 0),
    travel_days         INTEGER NOT NULL DEFAULT 0 CHECK (travel_days BETWEEN 0 AND 4),
    destination_enc     TEXT,
    basis_doc_ref       TEXT,
    notes_enc           TEXT,
    created_at          TEXT NOT NULL,
    updated_at          TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_leaves_person_year ON person_leaves(person_key, leave_year);
CREATE INDEX IF NOT EXISTS idx_leaves_year_start ON person_leaves(leave_year, start_date);

-- Журнал злиття неідентифікованих осіб (TEMP_UNIDENTIFIED -> постійний person_key)
CREATE TABLE IF NOT EXISTS person_merges (
    merge_id            TEXT PRIMARY KEY,
    source_temp_key     TEXT NOT NULL REFERENCES persons(person_key),
    target_person_key   TEXT NOT NULL REFERENCES persons(person_key),
    basis_doc_ref       TEXT,
    merged_by_key       TEXT,
    merged_at           TEXT NOT NULL
);

-- -----------------------------------------------------------------------------
-- 5. НЕЗМІННИЙ ЖУРНАЛ ПОДІЙ ТА ЧЕРГА СИНХРОНІЗАЦІЇ (Transactional Outbox)
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS event_log (
    seq_no              INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id            TEXT NOT NULL UNIQUE,          -- UUIDv7 (ідемпотентність)
    device_id           TEXT NOT NULL,
    actor_key           TEXT,                          -- person_key автора змін
    person_key          TEXT,                          -- NULL для структурних змін взводу/метаданих
    entity_type         TEXT NOT NULL,                 -- 'PERSON', 'UNIT_GROUP', 'UNIT_SLOT', 'ATTENDANCE', ...
    entity_id           TEXT NOT NULL,
    event_type          TEXT NOT NULL,                 -- Див. каталог у docs/08-sql-and-sync-contract.md
    schema_version      INTEGER NOT NULL DEFAULT 1,
    payload_enc         TEXT NOT NULL,                 -- AES-256-GCM JSON корисне навантаження
    timestamp_client    TEXT NOT NULL,                 -- ISO-8601 UTC
    prev_hash           TEXT NOT NULL,                 -- SHA-256 попередньої події ('GENESIS' для першої)
    event_hash          TEXT NOT NULL UNIQUE,          -- SHA-256(event_id|device_id|...|payload_enc|prev_hash)
    signature_ed25519   TEXT NOT NULL                  -- Base64 підпис пристрою
);

CREATE INDEX IF NOT EXISTS idx_event_log_person ON event_log(person_key, seq_no);

CREATE TABLE IF NOT EXISTS sync_outbox (
    event_id            TEXT PRIMARY KEY REFERENCES event_log(event_id),
    status              TEXT NOT NULL DEFAULT 'PENDING'
                        CHECK (status IN ('PENDING', 'SYNCING', 'SYNCED', 'CONFLICT', 'REJECTED')),
    attempt_count       INTEGER NOT NULL DEFAULT 0,
    next_retry_at       TEXT,
    last_error          TEXT,
    server_seq          INTEGER,
    server_ack_at       TEXT
);

CREATE INDEX IF NOT EXISTS idx_outbox_pending ON sync_outbox(status, next_retry_at);

CREATE TABLE IF NOT EXISTS sync_state (
    state_key           TEXT PRIMARY KEY,
    state_value         TEXT NOT NULL,
    updated_at          TEXT NOT NULL
);

-- -----------------------------------------------------------------------------
-- 6. ТРИГЕРИ ЦІЛІСНОСТІ ТА ЗАБОРОНИ ФІЗИЧНОГО ВИДАЛЕННЯ
-- -----------------------------------------------------------------------------

CREATE TRIGGER IF NOT EXISTS trg_persons_no_delete
BEFORE DELETE ON persons
BEGIN
    SELECT RAISE(ABORT, 'Physical DELETE on persons is forbidden. Use EXCLUDED event instead.');
END;

CREATE TRIGGER IF NOT EXISTS trg_service_events_immutable_upd
BEFORE UPDATE ON person_service_events
BEGIN
    SELECT RAISE(ABORT, 'person_service_events is append-only.');
END;

CREATE TRIGGER IF NOT EXISTS trg_service_events_immutable_del
BEFORE DELETE ON person_service_events
BEGIN
    SELECT RAISE(ABORT, 'person_service_events is append-only.');
END;

CREATE TRIGGER IF NOT EXISTS trg_event_log_immutable_upd
BEFORE UPDATE ON event_log
BEGIN
    SELECT RAISE(ABORT, 'event_log is append-only.');
END;

CREATE TRIGGER IF NOT EXISTS trg_event_log_immutable_del
BEFORE DELETE ON event_log
BEGIN
    SELECT RAISE(ABORT, 'event_log is append-only.');
END;
