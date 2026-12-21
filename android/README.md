# Облік Взводу — Android (Етап 3 MVP)

Нативний Android-проєкт на **Kotlin + Jetpack Compose + Material 3 + Hilt + Room (SQLCipher 4.x) + WorkManager** для безпечного офлайн-обліку взводу, особового складу та відпусток.

> Усі початкові записи в проєкті — **виключно синтетичні тестові дані**. Реальні персональні дані та секрети в репозиторії відсутні.

## Як відкрити проєкт

1. Відкрийте директорію `android/` в **Android Studio (Ladybug / 2024.2+)** з JDK 17.
2. Дочекайтеся завершення **Gradle Sync** (залежності зафіксовані в `gradle/libs.versions.toml`).
3. Запустіть на емуляторі або пристрої з **Android 9+ (`minSdk = 28`)**.
4. Для юніт-тестів запустіть: `./gradlew testDebugUnitTest`.

## Архітектура

- `core/model/` — доменні моделі (`StatusCode`, `LocationCode`, `LeaveType`, `LeaveStatus`, `WipeReason`) та калькулятор відпусток `LeaveCalculator` (30 діб / 2 частини щорічна, 15 діб за сімейними обставинами, 0–4 доби на дорогу).
- `core/crypto/` — `CryptoManager` (Android Keystore StrongBox з fallback на TEE, Envelope Encryption для DEK/pepper, AES-GCM з AAD, HMAC-SHA256 `person_key`, `panicWipeDatabaseAndKeys`) та `RnokppValidator`.
- `core/database/` — Room + SQLCipher 4.x (`PlatoonDatabase`, `Entities`, `PlatoonDao`) із `PRAGMA foreign_keys = ON`, `PRAGMA secure_delete = ON` та тригерами незмінності (`persons` без фізичного `DELETE`, `event_log` append-only).
- `core/security/` — `SecuritySessionManager` (`ProcessLifecycleOwner`, таймер неактивності/згортання 12 хв, автоматичний крипто-вайп після повернення в додаток або після перезапуску процесу).
- `core/sync/` — `SyncUploadWorker` (`@HiltWorker` для відправки outbox на AWS API — підключення в **Етапі 4**).
- `ui/` — тема Material 3, `PlatoonViewModel` та екрани Jetpack Compose: **Взвод** (із відображенням «Місце перебування» одразу за статусом), **О/С** (пошук за ПІБ, позивним, останніми 4 цифрами РНОКПП, датою народження), **Контроль відпусток** (вкладки «Контроль» і «План»), **Картка людини** (статус, місце перебування, відпустки), **Налаштування додатку**, **Вихід із підтвердженням** та екран очищення даних.

## Вбудований захист

- **Блокування скріншотів і прев'ю:** `WindowManager.LayoutParams.FLAG_SECURE` + `android:excludeFromRecents="true"`.
- **Заборона резервного копіювання:** `allowBackup="false"`, `fullBackupContent="false"`, `dataExtractionRules`.
- **Мережева політика:** лише TLS (`network_security_config.xml`).
- **Автоочищення:** при згортанні або бездіяльності понад 12 хв (або при підтвердженому виході) знищуються ключі Keystore та локальна БД.

## Наступний крок (Етап 4)

- Підключення `SyncUploadWorker` до AWS API Gateway / Lambda / PostgreSQL.
- Передача `POST /sync/events` та авторизація через Passkey / Device Binding.
- Веб-портал звітності для старшого начальника.
