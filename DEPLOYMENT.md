# Vercel, Supabase and GitHub deployment preparation

This repository is **not yet verified for production use**. The app now has an optional Psycopg Postgres connection selected by `DATABASE_URL`, while SQLite remains the local default. The full route and transaction conversion still needs verification, and imports still use in-process jobs. Vercel functions have temporary local storage, so deploying before the import worker is migrated can lose or split data between function instances.

The Vercel dashboard has shown the required environment-variable names scoped to Production, but their values and consistency have not been verified. Runtime logs show `DATABASE_URL` failing first on an IPv6 connection and then DNS resolution for a manually constructed host (`db.<project-ref>.supabase.com`). For Vercel, copy the exact Supabase shared transaction pooler connection string, which supports IPv4; do not construct the host yourself. A successful build or deployment does not confirm that the function starts, connects to the intended Supabase project, or has the required schema.

A draft Postgres schema is in [`supabase/migrations/20261202120000_initial_schema.sql`](supabase/migrations/20261202120000_initial_schema.sql), and [`scripts/migrate_sqlite_to_postgres.py`](scripts/migrate_sqlite_to_postgres.py) provides a dry-run-first data copy. The schema mirrors the current SQLite tables and enables RLS without browser-facing policies. The Postgres path has not yet been verified against a live Supabase project. Do not apply the migration or copy production data until the backend conversion has been checked.

## Current storage and deployment blockers

- When `DATABASE_URL` is absent, `backend/main.py` opens `data/eruditio.db` with SQLite and initializes/migrates tables when the module is imported. When it is present, the app expects the Supabase Postgres schema to have been applied and does not run the SQLite schema migrations.
- Locally, workbook uploads are written to `data/uploads/`. When Supabase Storage is configured, uploads are saved in the private `private-imports` bucket and their object keys are recorded in Postgres. On Vercel, all three `SUPABASE_*` settings are required; there is no local-disk fallback.
- Import progress, cancellation flags, rate-limit counters and background cleanup currently live in process memory or process-local tasks. They are not shared across serverless instances.
- Authentication, user accounts, sessions and dataset assignments use the app's own tables. Supabase Auth is not wired into the app.
- The GitHub repository is connected and contains the app and schema draft. `pyproject.toml` now points Vercel at the FastAPI app in `backend.main`; `.python-version` selects Python 3.12.

Do not treat the existing Production variables or live deployment as evidence that this version is production-ready. Keep production traffic disabled until the database adapter, schema, authentication, and runtime behavior have been reviewed and tested against a separate staging Supabase project.

## Work required before production

1. Migrate SQLite schema, migrations and query code to Supabase Postgres. Preserve dataset scoping, uniqueness constraints, recycle-bin retention, user assignments and transactional behavior. For Vercel, use Supabase's shared transaction pooler; keep its connection string server-side.
2. The app now stores workbook files in a private Supabase Storage bucket when configured, records object keys in Postgres, and caps uploads at 4 MiB to leave room under Vercel's 4.5 MB function request limit for multipart overhead. Larger workbook support needs direct browser-to-Supabase upload using short-lived signed permissions. Verify the bucket migration and upload path against a staging project before production. Add object cleanup/retention and short-lived signed URLs only if users need to retrieve source workbooks.
3. Decide whether Supabase Auth replaces the custom account/session implementation or whether the existing auth remains on Postgres. Enforce authorization on every API route, including dataset membership, and define how the initial administrator is provisioned.
4. Move long-running imports out of request-local background tasks into a durable worker/queue pattern. Persist job status so progress survives cold starts and concurrent instances.
5. Replace process-local rate limiting and scheduled cleanup with shared/durable equivalents. Confirm scheduled cleanup and recycle-bin expiration behavior.
6. Review and adapt the draft migration to the final database/auth design. Add and apply versioned Supabase SQL migrations only after the backend adapter and data migration are ready. Keep RLS enabled. If browser clients ever access Supabase directly, add narrowly scoped, tested policies. The current frontend calls this FastAPI backend, so privileged database credentials must never be placed in browser code.
7. A Vercel FastAPI entrypoint and Python version are configured. Connect the GitHub repo to a Vercel preview project and confirm the frontend assets and API routes are included. The project must still be checked for dependencies on local writable paths before production.
8. Keep reviewing the staged file list before each push. Local SQLite data, uploads, secrets and generated review artifacts are ignored.

## Environment variables

Add variables in the Vercel project settings and select the environment they apply to. Production and Preview have separate values. Never commit actual credentials in `.env`, and never put the Supabase secret key in frontend code or `.env.example`.

Required for production:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Supabase **shared transaction pooler** connection string, including the database password |
| `SUPABASE_URL` | Supabase Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase Secret API key; server-side only |
| `SUPABASE_STORAGE_BUCKET` | `private-imports` |
| `APP_ENV` | `production` |
| `AUTH_ENABLED` | `true` |
| `ADMIN_EMAIL` | Email for the initial administrator account |
| `ADMIN_PASSWORD` | Unique password of at least 14 characters |

The Postgres connection requires TLS; the adapter disables server-side prepared statements for transaction pooler compatibility. Vercel's `VERCEL_URL` is automatically added to the allowed hosts and origins. For a custom domain, add its hostname to `ALLOWED_HOSTS` and its `https://` origin to `ALLOWED_ORIGINS`. Set `COOKIE_SECURE=true` for HTTPS. `OPENAI_API_KEY` is optional. Keep all credentials in Vercel's encrypted environment variable settings or in a local ignored `.env` file.

Get `DATABASE_URL` from Supabase's **Connect** dialog by selecting **Transaction pooler** under the shared pooler options. Copy the full string rather than constructing the hostname or username; it should use the shared `*.pooler.supabase.com` host and port `6543`. Do not use direct or dedicated endpoints unless the Vercel runtime supports that endpoint's IP version.

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` must refer to the same Supabase project. After changing any Vercel environment variable, create a new deployment; existing deployments do not receive updated values. Then check the new deployment's Runtime Logs and request `/api/health` again. Diagnose the newest runtime error before proceeding; do not share secret values in logs or support requests.

After the backend conversion is reviewed, apply the SQL migration in Supabase, back up the SQLite database, then run `python scripts/migrate_sqlite_to_postgres.py` for a read-only dry run. The script only prints row counts and refuses non-empty target tables. Add `--apply` only when the target is correct and empty; the copy runs in one Postgres transaction and does not upload original workbook files to Storage.

For a Vercel preview, connect the GitHub repository at its root. Vercel's current FastAPI support accepts a custom entrypoint through `tool.vercel.entrypoint`; this project uses `backend.main:app`. Do not rely on production secrets or apply a production schema until the adapter and runtime behavior have been verified against a separate staging Supabase project.

## Safe GitHub handoff

- `.gitignore` excludes `.env*`, local SQLite databases, uploads, logs, Python caches and virtual environments.
- `.vercelignore` excludes the same local data and credentials from deployment uploads.
- `.env.example` contains placeholders only; keep actual secrets in the hosting provider.
- Review `git status` and the complete staged file list before each push.

## References

- [Vercel FastAPI deployment](https://vercel.com/docs/frameworks/backend/fastapi)
- [Vercel function filesystem](https://vercel.com/docs/functions/runtimes#file-system-support)
- [Supabase Postgres connection pooling](https://supabase.com/docs/guides/database/connecting-to-postgres/pooling-and-limits)
