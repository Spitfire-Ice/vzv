-- =============================================================================
-- Центральна НЕЗМІННА (Append-Only) БД на AWS RDS PostgreSQL 16+
-- Шифрування at-rest: AWS KMS CMK (AES-256) + E2EE payload_enc (AES-256-GCM)
-- Призначення: прийом підписаних подій від Android-пристроїв, черга звірки
-- конфліктів, Read Projections для веб-порталу та експорту звітності.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE SCHEMA IF NOT EXISTS personnel_core;
SET search_path TO personnel_core, public;

-- -----------------------------------------------------------------------------
-- 1. РЕЄСТР ПРИСТРОЇВ ТА РОЛЕЙ (mTLS + Ed25519)
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS devices (
    device_id               UUID PRIMARY KEY,
    platoon_id              UUID NOT NULL,
    owner_actor_key         CHAR(64) NOT NULL,         -- HMAC person_key відповідальної особи
    role_code               TEXT NOT NULL CHECK (role_code IN (
                                'SQUAD_LEADER', 'PLATOON_LEADER', 'COMPANY_HQ',
                                'BATTALION_STAFF', 'AUDITOR'
                            )),
    mtls_cert_fingerprint   CHAR(64) NOT NULL UNIQUE,  -- SHA-256 від клієнтського сертифіката
    ed25519_public_key_b64  TEXT NOT NULL,             -- Публічний ключ для перевірки підписів подій
    is_revoked              BOOLEAN NOT NULL DEFAULT FALSE,
    revoked_reason          TEXT,
    revoked_at              TIMESTAMPTZ,
    registered_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at            TIMESTAMPTZ
);

-- -----------------------------------------------------------------------------
-- 2. НЕЗМІННИЙ ЖУРНАЛ ПОДІЙ (IMMUTABLE APPEND-ONLY EVENT STORE)
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS event_store (
    server_seq              BIGSERIAL PRIMARY KEY,
    event_id                UUID NOT NULL UNIQUE,      -- UUIDv7 (гарантія ідемпотентності)
    device_id               UUID NOT NULL REFERENCES devices(device_id),
    device_seq              BIGINT NOT NULL,           -- Послідовний номер події на пристрої
    actor_key               CHAR(64) NOT NULL,         -- Сліпий індекс автора (HMAC-SHA256)
    platoon_id              UUID NOT NULL,
    person_key              CHAR(64),                  -- Сліпий індекс людини (NULL для структури взводу)
    entity_type             TEXT NOT NULL,
    entity_id               TEXT NOT NULL,
    event_type              TEXT NOT NULL,
    schema_version          SMALLINT NOT NULL DEFAULT 1,
    -- E2EE-конверт (AES-256-GCM + посилання на ключ KMS/групи)
    key_id                  TEXT NOT NULL,
    nonce_b64               TEXT NOT NULL,
    payload_enc_b64         TEXT NOT NULL,
    aad_hash                CHAR(64) NOT NULL,
    -- Ланцюжок цілісності та підпис
    timestamp_client        TIMESTAMPTZ NOT NULL,
    timestamp_server        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    prev_hash               CHAR(64) NOT NULL,         -- '0000...0000' для GENESIS або SHA-256 попередньої
    event_hash              CHAR(64) NOT NULL UNIQUE,
    signature_ed25519_b64   TEXT NOT NULL,
    projection_status       TEXT NOT NULL DEFAULT 'PENDING'
                            CHECK (projection_status IN ('PENDING', 'APPLIED', 'CONFLICT', 'REJECTED')),
    CONSTRAINT uq_device_seq UNIQUE (device_id, device_seq)
);

CREATE INDEX IF NOT EXISTS idx_es_person_seq
    ON event_store (person_key, server_seq)
    WHERE person_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_es_platoon_seq
    ON event_store (platoon_id, server_seq);

CREATE INDEX IF NOT EXISTS idx_es_entity
    ON event_store (entity_type, entity_id, server_seq);

CREATE INDEX IF NOT EXISTS idx_es_projection_pending
    ON event_store (server_seq)
    WHERE projection_status = 'PENDING';

-- Defense-in-depth: заборона UPDATE/DELETE навіть для привілейованої ролі міграцій/адміна
CREATE OR REPLACE FUNCTION forbid_event_store_mutation()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'personnel_core.event_store is strictly append-only (% is forbidden)', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_event_store_no_update ON event_store;
CREATE TRIGGER trg_event_store_no_update
    BEFORE UPDATE ON event_store
    FOR EACH ROW EXECUTE FUNCTION forbid_event_store_mutation();

DROP TRIGGER IF EXISTS trg_event_store_no_delete ON event_store;
CREATE TRIGGER trg_event_store_no_delete
    BEFORE DELETE ON event_store
    FOR EACH ROW EXECUTE FUNCTION forbid_event_store_mutation();

-- -----------------------------------------------------------------------------
-- 3. ЧЕРГА ЗВІРКИ КОНФЛІКТІВ (без тихого перезапису!)
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS conflicts_queue (
    conflict_id             UUID PRIMARY KEY,
    platoon_id              UUID NOT NULL,
    person_key              CHAR(64),
    entity_type             TEXT NOT NULL,
    entity_id               TEXT NOT NULL,
    field_path              TEXT NOT NULL,             -- Напр.: 'attendance.2026-12-20.status_code'
    event_id_a              UUID NOT NULL REFERENCES event_store(event_id),
    event_id_b              UUID NOT NULL REFERENCES event_store(event_id),
    status                  TEXT NOT NULL DEFAULT 'OPEN'
                            CHECK (status IN ('OPEN', 'RESOLVED')),
    resolution_event_id     UUID REFERENCES event_store(event_id), -- Нова подія CONFLICT_RESOLVED
    detected_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at             TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_conflicts_open
    ON conflicts_queue (platoon_id, status, detected_at)
    WHERE status = 'OPEN';

-- -----------------------------------------------------------------------------
-- 4. ПРОЄКЦІЇ ДЛЯ ВЕБ-ПОРТАЛУ (Read-Only вітрини, перераховуються проектором)
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS proj_persons (
    person_key              CHAR(64) PRIMARY KEY,
    id_type                 TEXT NOT NULL,
    id_value_enc            TEXT NOT NULL,
    profile_enc_json        TEXT NOT NULL,             -- Зашифровані персональні поля (блоки А–Г)
    category                TEXT,                      -- 'OFFICER' | 'SERGEANT' | 'SOLDIER' | 'EMPLOYEE'
    service_type            TEXT,
    current_rank_code       TEXT,
    current_platoon_id      UUID,
    current_group_id        UUID,
    current_pos_index       TEXT,
    current_status_code     TEXT NOT NULL DEFAULT '+',
    current_location_code   TEXT CHECK (current_location_code IN ('ON_DUTY', 'ASSEMBLY_AREA', 'WORKSHOP')),
    on_rations              BOOLEAN NOT NULL DEFAULT TRUE,
    is_in_disposal          BOOLEAN NOT NULL DEFAULT FALSE,
    is_active               BOOLEAN NOT NULL DEFAULT TRUE,
    merged_into_key         CHAR(64) REFERENCES proj_persons(person_key),
    last_event_seq          BIGINT NOT NULL REFERENCES event_store(server_seq),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_proj_persons_platoon_active
    ON proj_persons (current_platoon_id, is_active, category, current_status_code);

CREATE TABLE IF NOT EXISTS proj_unit_groups (
    group_id                UUID PRIMARY KEY,
    platoon_id              UUID NOT NULL,
    title_enc               TEXT NOT NULL,
    group_kind              TEXT NOT NULL,
    sort_order              INTEGER NOT NULL DEFAULT 0,
    is_archived             BOOLEAN NOT NULL DEFAULT FALSE,
    last_event_seq          BIGINT NOT NULL REFERENCES event_store(server_seq),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS proj_unit_slots (
    slot_id                 UUID PRIMARY KEY,
    group_id                UUID NOT NULL REFERENCES proj_unit_groups(group_id),
    platoon_id              UUID NOT NULL,
    position_title_enc      TEXT NOT NULL,
    position_index          TEXT,
    shpk_rank_code          TEXT,
    vos_code                TEXT,
    tariff_grade            INTEGER,
    assigned_person_key     CHAR(64) REFERENCES proj_persons(person_key),
    sort_order              INTEGER NOT NULL DEFAULT 0,
    is_archived             BOOLEAN NOT NULL DEFAULT FALSE,
    last_event_seq          BIGINT NOT NULL REFERENCES event_store(server_seq),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS proj_attendance_daily (
    person_key              CHAR(64) NOT NULL REFERENCES proj_persons(person_key),
    check_date              DATE NOT NULL,
    platoon_id              UUID NOT NULL,
    status_code             TEXT NOT NULL,
    on_rations              BOOLEAN NOT NULL DEFAULT TRUE,
    checked_by_key          CHAR(64),
    source_event_seq        BIGINT NOT NULL REFERENCES event_store(server_seq),
    PRIMARY KEY (person_key, check_date)
);

CREATE TABLE IF NOT EXISTS proj_losses (
    loss_id                 UUID PRIMARY KEY,
    person_key              CHAR(64) NOT NULL REFERENCES proj_persons(person_key),
    platoon_id              UUID NOT NULL,
    loss_class              TEXT NOT NULL,             -- 'COMBAT' | 'NON_COMBAT'
    loss_type               TEXT NOT NULL,             -- 'KIA' | 'DIED' | 'MIA' | 'POW' | 'INTERNED'
    loss_date               DATE NOT NULL,
    details_enc_json        TEXT NOT NULL,
    source_event_seq        BIGINT NOT NULL REFERENCES event_store(server_seq)
);

-- Зведене представлення для звітності (по штату / по списку / в наявності / відсутні)
CREATE OR REPLACE VIEW v_unit_strength_summary AS
SELECT
    p.current_platoon_id AS platoon_id,
    p.category,
    COUNT(*) FILTER (WHERE p.is_active) AS listed_count,
    COUNT(*) FILTER (WHERE p.is_active AND p.current_status_code = '+') AS present_count,
    COUNT(*) FILTER (WHERE p.is_active AND p.current_status_code <> '+') AS absent_count,
    COUNT(*) FILTER (WHERE p.is_active AND p.on_rations) AS on_rations_count,
    COUNT(*) FILTER (WHERE p.is_active AND p.current_status_code = 'вдр') AS cnt_vdr,
    COUNT(*) FILTER (WHERE p.is_active AND p.current_status_code = 'від') AS cnt_vid,
    COUNT(*) FILTER (WHERE p.is_active AND p.current_status_code = 'ВП')  AS cnt_vp,
    COUNT(*) FILTER (WHERE p.is_active AND p.current_status_code = 'лік') AS cnt_lik,
    COUNT(*) FILTER (WHERE p.is_active AND p.current_status_code = 'ЛП')  AS cnt_lp,
    COUNT(*) FILTER (WHERE p.is_active AND p.current_status_code = 'СЗЧ') AS cnt_szch,
    COUNT(*) FILTER (WHERE p.is_active AND p.current_status_code = 'ЗБ')  AS cnt_zb,
    COUNT(*) FILTER (WHERE p.is_active AND p.current_status_code = 'пол') AS cnt_pol
FROM proj_persons p
WHERE p.merged_into_key IS NULL
GROUP BY p.current_platoon_id, p.category;

-- -----------------------------------------------------------------------------
-- 5. РОЛІ ТА ПРАВА ДОСТУПУ (принцип найменших привілеїв)
-- -----------------------------------------------------------------------------
-- Виконується адміністратором RDS (паролі керуються через AWS Secrets Manager / IAM Auth)

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_ingest_role') THEN
        CREATE ROLE app_ingest_role NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_projector_role') THEN
        CREATE ROLE app_projector_role NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'web_readonly_role') THEN
        CREATE ROLE web_readonly_role NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'auditor_role') THEN
        CREATE ROLE auditor_role NOLOGIN;
    END IF;
END $$;

GRANT USAGE ON SCHEMA personnel_core TO app_ingest_role, app_projector_role, web_readonly_role, auditor_role;

-- API прийому: ТІЛЬКИ INSERT і читання (UPDATE/DELETE суворо заборонені!)
GRANT SELECT ON devices TO app_ingest_role;
GRANT SELECT, INSERT ON event_store TO app_ingest_role;
GRANT USAGE, SELECT ON SEQUENCE event_store_server_seq_seq TO app_ingest_role;
REVOKE UPDATE, DELETE, TRUNCATE ON event_store FROM app_ingest_role;

-- Проектор: читає event_store, оновлює тільки таблиці proj_* і conflicts_queue
GRANT SELECT ON event_store TO app_projector_role;
GRANT SELECT, INSERT, UPDATE ON proj_persons, proj_unit_groups, proj_unit_slots, proj_attendance_daily, proj_losses, conflicts_queue TO app_projector_role;

-- Веб-портал звітності: ТІЛЬКИ читання проєкцій та конфліктів (ніякого прямого редагування)
GRANT SELECT ON proj_persons, proj_unit_groups, proj_unit_slots, proj_attendance_daily, proj_losses, v_unit_strength_summary, conflicts_queue TO web_readonly_role;

-- Аудитор: тільки читання журналу цілісності й пристроїв
GRANT SELECT ON devices, event_store, conflicts_queue TO auditor_role;
