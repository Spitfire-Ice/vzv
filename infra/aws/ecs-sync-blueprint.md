# AWS Deployment Blueprint (Етап 4 — `eu-central-1`)

Архітектура промислового розгортання сервісу синхронізації `backend/` для незмінної центральної БД (за [`docs/03-architecture.md`](../../docs/03-architecture.md) та [`docs/08-sql-and-sync-contract.md`](../../docs/08-sql-and-sync-contract.md)).

## 1. Компоненти інфраструктури

| Шар | Сервіс AWS | Налаштування безпеки |
|---|---|---|
| **Вхід / TLS** | **ALB + AWS ACM** (опційно **API Gateway mTLS**) | TLS 1.3 only, mTLS-перевірка клієнтських сертифікатів пристроїв, WAF |
| **Обчислення** | **ECS Fargate** (`backend/Dockerfile`) | Non-root користувач (`appuser`), приватні підмережі без публічних IP, autoscaling |
| **Секрети** | **AWS Secrets Manager** | `DATABASE_URL`, `SYNC_BOOTSTRAP_TOKEN`, `TOKEN_SIGNING_SECRET` — ін’єкція через ECS task secrets |
| **Центральна БД** | **RDS PostgreSQL 16 Multi-AZ** | Шифрування at-rest (**AWS KMS CMK**), схема `db/postgres_aws_schema.sql`, `REVOKE UPDATE/DELETE` на `event_store` |
| **Архів та скани** | **Amazon S3 (Object Lock — Compliance)** | Зашифровані контейнери `.enc` та аудит-зрізи, блокування публічного доступу |
| **Логи та моніторинг** | **CloudWatch Logs + Alarms** | Заборонено логувати `payload_enc`, `RNOKPP`, токени й ключі; алерти на `DEVICE_REVOKED` і `BROKEN_HASH_CHAIN` |

## 2. Потік розгортання

1. Зібрати та запушити контейнер `backend/` в **Amazon ECR** (сканування образів увімкнене).
2. Ініціалізувати схему **RDS PostgreSQL** файлом `db/postgres_aws_schema.sql` та створити обмежені ролі застосунку (`sync_ingestor`, `portal_reader`).
3. Створити секрети в **Secrets Manager** (жодного секрету в Git чи Docker-образі).
4. Розгорнути задачу **ECS Fargate** (`PORT=8080`, healthcheck `/healthz`, `ALLOWED_ORIGIN` — лише точний домен веб-порталу штабу).
5. Увімкнути автоматичні зашифровані бекапи RDS та життєвий цикл **S3 Object Lock**.

## 3. Відповідність вимогам

Перед переведенням з тестових даних на реальні необхідно пройти перевірку відповідності **КСЗІ / Постанова КМУ № 736 (ДСК)** та узгодити політику ключів із підрозділом кібербезпеки.
