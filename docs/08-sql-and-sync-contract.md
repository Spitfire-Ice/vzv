# 08. SQL-схема та контракт синхронізації

Фіналізована схема даних для **Етапу 1** (узгоджена з [`02-data-dictionary-687.md`](./02-data-dictionary-687.md), [`04-security-and-encryption.md`](./04-security-and-encryption.md), [`05-offline-sync.md`](./05-offline-sync.md) та ескізом екрана «Взвод»).

---

## 1. Артефакти схеми в репозиторії

| Файл | Призначення |
|---|---|
| [`db/sqlite_sqlcipher_schema.sql`](../db/sqlite_sqlcipher_schema.sql) | Локальна зашифрована БД Android (`Room + SQLCipher 4.x`): `persons`, структура «Взвод», усі блоки А–И за Наказом № 687, `event_log`, `sync_outbox`, тригери заборони `DELETE`/`UPDATE`. |
| [`db/postgres_aws_schema.sql`](../db/postgres_aws_schema.sql) | Центральна БД AWS (`RDS PostgreSQL 16+`): реєстр `devices`, незмінний `event_store` (тригер + `REVOKE UPDATE/DELETE`), `conflicts_queue`, Read Projections `proj_*`, аналітичне представлення `v_unit_strength_summary` та ролі найменших привілеїв. |
| [`db/sync-event.schema.json`](../db/sync-event.schema.json) | Формальна JSON Schema (Draft 2020-12) конверта події синхронізації. |

---

## 2. Обчислення унікального ключа людини (`person_key`)

1. **Нормалізація вхідного ідентифікатора:**
   - `RNOKPP`: видалити пробіли → рівно 10 цифр → перевірити контрольну цифру.
   - `PASSPORT_REFUSAL` / `FOREIGN`: `UPPER(TRIM(series)) + TRIM(number)` без пробілів і дефісів.
   - `TEMP_UNIDENTIFIED` *(прибув без документів)*: `'tmp:' + uuidv7()`.
2. **Обчислення сліпого індексу (детерміновано на всіх пристроях):**
   ```text
   person_key = HEX(HMAC-SHA256(org_secret_pepper, id_type + ":" + normalized_value))
   ```
3. **Гарантії:**
   - два різні телефони в офлайні, які введуть один і той самий РНОКПП, отримають **ідентичний `person_key`** → нуль дублів при злитті на AWS;
   - відкритий РНОКПП **ніколи не потрапляє** в PK/FK серверних таблиць, логи API, URL чи заголовки;
   - після встановлення особи для `TEMP_UNIDENTIFIED` створюється подія `PERSON_MERGED` (`source_temp_key → target_person_key`).

---

## 3. Обчислення `event_hash` та цифрового підпису

Перед шифруванням і відправкою формується канонічний рядок (UTF-8, без зайвих пробілів, розділювач `|`):

```text
canonical = event_id | device_id | device_seq | actor_key | platoon_id |
            (person_key OR '') | entity_type | entity_id | event_type |
            schema_version | key_id | nonce_b64 | payload_enc_b64 |
            timestamp_client | prev_hash

event_hash            = HEX(SHA-256(canonical))
signature_ed25519_b64 = BASE64(Ed25519_Sign(device_private_key, event_hash))
```

- Перша подія на пристрої має `prev_hash = "0000...0000"` (64 нулі).
- Сервер перевіряє: сертифікат mTLS → `devices.is_revoked = false` → підпис `Ed25519` → збіг `event_hash` → безперервність `prev_hash` для `device_id`.

---

## 4. Каталог подій (`event_type`)

| Група | `event_type` | `entity_type` | Призначення |
|---|---|---|---|
| **Взвод / структура** | `PLATOON_RENAMED` | `PLATOON` | Зміна назви взводу |
| | `UNIT_GROUP_CREATED` / `UPDATED` / `REORDERED` / `ARCHIVED` | `UNIT_GROUP` | Керування блоками `Управління`, `1 відділення`, … |
| | `UNIT_SLOT_CREATED` / `UPDATED` / `REORDERED` / `ARCHIVED` | `UNIT_SLOT` | Керування посадами всередині відділень |
| | `SLOT_ASSIGNED` / `SLOT_RELEASED` | `UNIT_SLOT` | Призначення / зняття людини з посади (з документом-підставою) |
| | `POSITION_CATALOG_UPSERTED` | `POSITION_CATALOG` | Додавання/архівація індексу посади |
| **Людина (ядро)** | `PERSON_CREATED` | `PERSON` | Створення картки людини (новий `person_key`) |
| | `PERSON_PROFILE_UPDATED` | `PERSON` | Зміна полів профілю (з `base_version` для детекції конфліктів) |
| | `PERSON_EXCLUDED` | `PERSON` | Атомарне виключення зі списків (без фізичного видалення) |
| | `PERSON_MERGED` | `MERGE` | Злиття `TEMP_UNIDENTIFIED` у постійний `person_key` |
| **Дані 687 (1:N)** | `IDENTITY_DOC_ADDED` | `IDENTITY_DOC` | Паспорт, в/к, посвідчення офіцера, УБД |
| | `SERVICE_EVENT_RECORDED` | `SERVICE_EVENT` | Звання, призначення, контракт, призупинення, зміна ПІБ *(обов’язковий документ-підстава)* |
| | `EDUCATION_ADDED` | `EDUCATION` | Освіта, курси, мови, ступені, спецоблік |
| | `FAMILY_MEMBER_UPSERTED` | `FAMILY` | Член сім’ї / утриманець / контакт сповіщення |
| | `MONTHLY_CHECK_RECORDED` | `MONTHLY_CHECK` | Щомісячна перевірка (жетон, зброя, група крові, документи) |
| | `MEDICAL_RECORD_ADDED` | `MEDICAL_RECORD` | Поранення, травма, хвороба, постанова ВЛК |
| | `PROFILE_NOTE_ADDED` | `PROFILE_NOTE` | МПЗ, нагороди, стягнення, судимість, автобіографія |
| | `MOVEMENT_RECORDED` / `MOVEMENT_RETURNED` | `MOVEMENT` | Тимчасове прибуття/вибуття та фактичне повернення |
| | `ATTENDANCE_RECORDED` | `ATTENDANCE` | Щоденна/бойова відмітка (`+`, `вдр`, `від`, `ВП`, `лік`, `ЛП`, `СЗЧ`, `ЗБ`, `пол`, `заг`, `пом`) |
| | `LOSS_RECORDED` | `LOSS` | Втрата, полон, ЗБ, сповіщення, речі, поховання |
| | `ATTACHMENT_LINKED` | `ATTACHMENT` | Посилання на зашифрований скан/фото (у S3 або локально) |
| **Звірка** | `CONFLICT_RESOLVED` | `CONFLICT` | Нова коригуюча подія від штабу/командира роти |

---

## 5. Приклади розшифрованого `payload` *(синтетичні дані!)*

### `SLOT_ASSIGNED` (призначення людини на посаду на екрані «Взвод»)
```json
{
  "slot_id": "01950000-0000-7000-8000-000000000101",
  "group_id": "01950000-0000-7000-8000-000000000010",
  "position_index": "000101",
  "assigned_person_key": "a1b2c3...64hex",
  "effective_date": "2026-12-21",
  "doc_basis": {
    "type": "ORDER_HR",
    "issuer": "Командир в/ч (тест)",
    "date": "2026-12-20",
    "number": "№ 100-ТЕСТ"
  }
}
```

### `ATTENDANCE_RECORDED` (вечірня повірка)
```json
{
  "check_date": "2026-12-21",
  "check_type": "EVENING_ROLL",
  "status_code": "+",
  "on_rations": true,
  "base_event_id": "01950000-0000-7000-8000-000000000090",
  "notes": ""
}
```

### `PERSON_MERGED` (ідентифікація прибулого без документів)
```json
{
  "source_temp_key": "tmp:01950000-0000-7000-8000-000000000777",
  "target_person_key": "d4e5f6...64hex",
  "basis_doc_ref": "Паспорт (тестовий запис), акт від 21.12.2026"
}
```

### `CONFLICT_RESOLVED` (рішення штабу у веб-порталі)
```json
{
  "conflict_id": "01950000-0000-7000-8000-000000000888",
  "winning_event_id": "01950000-0000-7000-8000-000000000095",
  "resolved_value": { "status_code": "вдр" },
  "comment": "Підтверджено наказом по стройовій частині № 42-ТЕСТ"
}
```

---

## 6. Мінімальний REST API контракт (AWS Sync API)

| Метод і шлях | Роль | Призначення |
|---|---|---|
| `POST /v1/auth/device-bind` | `Логін до БД` | Обмін OIDC/2FA токена + реєстрація публічного ключа `Ed25519` і mTLS-сертифіката пристрою |
| `POST /v1/sync/events` | `Залити дані в БД` / `WorkManager` | Пакетний прийом подій (до 100 подій у чанку). Повертає per-event результат: `ACCEPTED` / `DUPLICATE` / `CONFLICT` / `REJECTED` + `server_seq` |
| `GET /v1/sync/deltas?after_seq=<N>&platoon_id=<id>` | Android downstream | Отримання нових подій від інших авторизованих пристроїв і `CONFLICT_RESOLVED` рішень |
| `GET /v1/reports/strength?platoon_id=<id>&date=<YYYY-MM-DD>` | Веб-портал | Read-only зведення (`v_unit_strength_summary`) |
| `GET /v1/conflicts?status=OPEN` | Штаб / Командир роти | Список відкритих конфліктів для звірки |
| `POST /v1/sync/airgap-import` | Штаб | Імпорт зашифрованого офлайн-контейнера `.enc` з тією ж перевіркою підписів та ідемпотентності |

### Формат відповіді `POST /v1/sync/events`
```json
{
  "results": [
    { "event_id": "0195...", "status": "ACCEPTED",  "server_seq": 1042 },
    { "event_id": "0195...", "status": "DUPLICATE", "server_seq": 1039 },
    { "event_id": "0195...", "status": "CONFLICT",  "server_seq": 1043, "conflict_id": "0195..." },
    { "event_id": "0195...", "status": "REJECTED",  "error": "INVALID_SIGNATURE" }
  ]
}
```

---

## 7. Правила виявлення конфліктів на проекторі

1. Якщо два пристрої змінили **різні поля** однієї людини → конфлікту немає, обидві зміни застосовуються.
2. Якщо дві події торкнулися **одного поля** (`entity_type + entity_id + field_path`) з однаковим `base_event_id` (або в одному дні для `person_attendance`) і **різними значеннями** → подія **записується в `event_store`**, але у `conflicts_queue` створюється запис `OPEN`.
3. `PERSON_EXCLUDED` і `LOSS_RECORDED` завжди потребують підтвердження штабу на веб-порталі, якщо надіслані роллю нижче `BATTALION_STAFF`.
