# x-team-capture

Standalone worker for archiving new authored X posts from configured internal team handles into shared Postgres tables.

## Local setup

```bash
pnpm install
cp .env.example .env
```

Required env vars:

- `DATABASE_URL`
- `X_BEARER_TOKEN`

Optional env vars:

- `POLL_INTERVAL_MINUTES`
- `AWS_RDS_CA_CERT_PATH`

`DATABASE_URL` should point at the same Postgres database used by `slack-link-capture`.

## Manual SQL apply

Apply the schema contract manually:

```bash
psql "$DATABASE_URL" -f sql/0001_xt_capture.sql
```

This creates:

- `xt_posts`
- `xt_user_cursors`

## Commands

```bash
pnpm install
pnpm test
pnpm typecheck
pnpm cli poll
```
