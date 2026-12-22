# Platoon 687 Sync Backend (Етап 4)

Сервер синхронізації на **Node.js + TypeScript + Express**, який реалізує контракт із [`docs/08-sql-and-sync-contract.md`](../docs/08-sql-and-sync-contract.md) для розгортання на **AWS ECS Fargate** перед **RDS PostgreSQL 16 Multi-AZ**.

## Основні ендпоінти

- `GET /healthz` — перевірка готовності контейнера.
- `POST /v1/auth/device-bind` — прив’язка Android-пристрою з публічним ключем `Ed25519` (потрібен серверний `SYNC_BOOTSTRAP_TOKEN`).
- `POST /v1/sync/events` — пакетний прийом подій (до 100 подій): перевірка `Ed25519`, `SHA-256` hash-chain, ідемпотентності та виявлення конфліктів (`ACCEPTED` / `DUPLICATE` / `CONFLICT` / `REJECTED`).
- `GET /v1/sync/deltas?after_seq=<N>&platoon_id=<id>` — видача нових подій для синхронізації вниз на Android.
- `GET /v1/reports/strength?platoon_id=<id>&date=YYYY-MM-DD` — read-only зведення для веб-порталу штабу.
- `GET /v1/conflicts?status=OPEN` — черга відкритих конфліктів.
- `POST /v1/conflicts/:id/resolve` — вирішення конфлікту новою подією `CONFLICT_RESOLVED` (без перезапису історії).
- `POST /v1/sync/airgap-import` — імпорт пакета подій для air-gapped контуру (роль `BATTALION_STAFF`).

## Локальний запуск і тести

```bash
cd backend
npm install
npm test
npm run build
```

Скопіюйте `.env.example` у `.env` і задайте `SYNC_BOOTSTRAP_TOKEN` перед запуском. Для продакшну замініть адаптер у пам’яті в `src/syncCore.ts` на підключення до **AWS RDS PostgreSQL** зі схемою [`../db/postgres_aws_schema.sql`](../db/postgres_aws_schema.sql).
