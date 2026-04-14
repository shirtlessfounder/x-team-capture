# x-team-capture

Standalone worker for archiving new authored X posts from configured internal team handles into shared Postgres tables.

## Local setup

```bash
pnpm install
cp .env.example .env
```

The operator applies `sql/0001_xt_capture.sql` manually against the same database used by `slack-link-capture`.

## Commands

```bash
pnpm test
pnpm typecheck
pnpm cli poll
```
