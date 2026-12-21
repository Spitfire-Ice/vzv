# 03. Архітектура системи

Система складається з **мобільного Android-додатку (Offline-First)**, **незмінної центральної БД (AWS)** та **веб-порталу звітності**.

---

## 1. Високорівнева схема взаємодії

```text
┌───────────────────────────────────────────────────┐
│            Android-додаток (Взвод / Рота)         │
│  Jetpack Compose + Material 3 (MVI / MVVM)        │
│    • Сторінка «Взвод» (+ Редагувати структуру)    │
│    • Сторінка «О/С» (алфавіт + пошук ПІБ/ІПН/ДН)  │
│    • Картка людини (блоки А–И за Наказом № 687)   │
│                        ↕                          │
│  Domain Layer (Use Cases, валідатор РНОКПП, RBAC) │
│                        ↕                          │
│  Data Layer: Room + SQLCipher 4.x (AES-256)       │
│    • persons + пов’язані таблиці подій/історії    │
│    • unit_groups / unit_slots                     │
│    • event_log (підписані локальні події)         │
│    • sync_outbox (Transactional Outbox)           │
│                        ↕                          │
│  WorkManager Sync Engine  ⇄  .enc (Air-Gap обмін) │
└────────────────────────┬──────────────────────────┘
                         │ HTTPS / TLS 1.3 + mTLS
                         │ (тільки append-only пакети подій)
                         ▼
┌───────────────────────────────────────────────────┐
│                   AWS Cloud (eu-*)                │
│  API Gateway / ALB + AWS WAF                      │
│                        ↕                          │
│  Sync & Query API (ECS Fargate)                   │
│    • перевірка mTLS, JWT, Ed25519-підпису         │
│    • ідемпотентність за event_id (UUIDv7)         │
│    • валідація hash-chain та RBAC                 │
│                        ↕                          │
│  Amazon RDS PostgreSQL (Multi-AZ, KMS CMK)        │
│    • IMMUTABLE event_store (UPDATE/DELETE         │
│      відкликані на рівні прав БД)                 │
│    • Read Projections (поточний зріз + зрізи      │
│      на будь-яку історичну дату)                  │
│          ↕                           ↕            │
│  Amazon S3 (SSE-KMS +       Веб-портал (React/TS) │
│  Object Lock / WORM)          • Read-only вітрина │
│  архів зрізів і сканів        • Звірка конфліктів │
│                               • Експорт XLSX/PDF  │
└───────────────────────────────────────────────────┘
```

---

## 2. Основні архітектурні властивості

- **Single Source of Truth на мобільному:** UI завжди читає дані з локальної БД `Room + SQLCipher` через Kotlin `Flow`. Робота не залежить від мережі.
- **Aggregate Root = `Person` (`person_key`):** усі події, переміщення, перевірки, сім’я, документи, медичні записи, нагороди та втрати прив’язані до людини через сліпий індекс РНОКПП (`person_key`).
- **Незмінність центральної БД (Append-Only Event Store):**
  - жоден клієнт не виконує `UPDATE` / `DELETE` на первинних подіях у центральній БД;
  - кожна зміна оформлюється як нова подія у журналі `event_store`;
  - актуальний стан і звіти обчислюються проєкціями (матеріалізованими представленнями).
- **Односторонній ручний контроль + фонова автосинхронізація:** `WorkManager` синхронізує чергу автоматично при появі зв’язку, а пункт меню `Залити дані в БД` дозволяє користувачу запустити процес вручну й бачити результат.

---

## 3. Модульна структура Android-проєкту (Clean Architecture)

**Технологічний стек:** Kotlin · Jetpack Compose · Material 3 · Coroutines / Flow · Hilt (DI) · Navigation Compose · Room + SQLCipher 4.x · Google Tink · Android Keystore / BiometricPrompt · WorkManager · Retrofit/OkHttp (TLS 1.3 + mTLS) · FastExcel/POI (XLSX) · Android `PdfDocument`.

```text
app/                      # Точка входу, DI, граф навігації, FLAG_SECURE, auto-lock
core/
  ├── crypto/             # Keystore, Envelope Encryption, Field-Level AES-GCM,
  │                       # HMAC person_key, валідатор РНОКПП, Panic Wipe
  ├── database/           # Room-сутності, DAO, SQLCipher-міграції, тригери заборони delete
  ├── model/              # Доменні моделі, довідники (звання, статуси, категорії)
  ├── sync/               # Transactional Outbox, WorkManager, детектор конфліктів, .enc
  └── export/             # Гнучкий експорт/імпорт (XLSX, CSV, PDF, JSON, шаблони 687)
feature/
  ├── auth/               # Вхід PIN/біометрією, екран блокування, Логін до БД
  ├── shell/              # Navigation Drawer (7 пунктів бургер-меню)
  ├── platoon/            # Сторінка «Взвод» + режим «Редагувати структуру»
  ├── personnel/          # Сторінка «О/С» (алфавіт А–Я + пошук ПІБ/ІПН/ДН)
  ├── person_card/        # Єдина Картка людини (блоки А–И)
  └── settings/           # Налаштування, безпека, імпорт/експорт, Panic Wipe
```

---

## 4. Концептуальний перелік сутностей БД

> **Примітка:** повний DDL для `SQLCipher` та `PostgreSQL` із типами, обмеженнями, індексами й JSON-схемою подій буде оформлено окремим документом `docs/08-sql-and-sync-contract.md` на **Етапі 1**.

| Сутність | Призначення |
|---|---|
| `persons` | Корінь сутності (`person_key`, `id_type`, зашифровані базові дані, поточний статус) |
| `unit_groups` | Групи на сторінці «Взвод» (`Управління`, `1 відділення`, `2 відділення`, …) |
| `unit_slots` | Посади всередині груп (назва, індекс, ШПК, ВОС, тариф, прив’язка до `person_key`) |
| `person_identity_docs` | Документи, що посвідчують особу (1:N) |
| `person_service_events` | Хронологія служби: звання, посади, призов, контракти, виключення |
| `person_education` | Освіта, курси, мови, наукові ступені, спецоблік (додатки 10–14) |
| `person_family` | Сім’я, родичі, утриманці, контакти для сповіщення |
| `person_equipment_checks` | Жетон, зброя, група крові/резус, журнал щомісячних перевірок |
| `person_medical_records` | Поранення, травми, хвороби, висновки ВЛК |
| `person_profile_notes` | МПЗ якості, нагороди, стягнення, судимість, нотатки |
| `person_movements` | Тимчасові прибуття та вибуття |
| `person_attendance` | Щоденні/бойові перевірки присутності та продзабезпечення |
| `person_losses` | Безповоротні втрати, полон, ЗБ, сповіщення, речі |
| `person_attachments` | Метадані й шляхи до локально зашифрованих сканів/фото |
| `person_merges` | Журнал злиття `TEMP_UNIDENTIFIED` → постійний `person_key` |
| `event_log` / `sync_outbox` | Незмінний журнал локальних подій і черга синхронізації |
