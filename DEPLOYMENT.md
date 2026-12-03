# Vercel, Supabase and GitHub deployment preparation

This repository is **not yet verified for production use**. The application is hosted-only: runtime startup requires Vercel and `DATABASE_URL`, and local SQLite mode is disabled. SQLite remains available only to explicitly marked automated tests. The Postgres route and transaction behavior still needs staging verification. The durable import flow uses Postgres-backed jobs and a Vercel Cron worker; it requires the schema migration and environment settings below. Vercel functions have temporary local storage, so process-local job state is not reliable across function instances.

The Vercel dashboard has shown the required environment-variable names scoped to Production, but their values and consistency have not been verified. Runtime logs show `DATABASE_URL` failing first on an IPv6 connection and then DNS resolution for a manually constructed host (`db.<project-ref>.supabase.com`). For Vercel, copy the exact Supabase shared transaction pooler connection string, which supports IPv4; do not construct the host yourself. A successful build or deployment does not confirm that the function starts, connects to the intended Supabase project, or has the required schema.

A draft Postgres schema is in [`supabase/migrations/20261202120000_initial_schema.sql`](supabase/migrations/20261202120000_initial_schema.sql), and [`scripts/migrate_sqlite_to_postgres.py`](scripts/migrate_sqlite_to_postgres.py) provides a dry-run-first data copy. The schema mirrors the current SQLite tables and enables RLS without browser-facing policies. The Postgres path has not yet been verified against a live Supabase project. Do not apply the migration or copy production data until the backend conversion has been checked.

## Current storage and deployment blockers

- The hosted backend requires `DATABASE_URL` and an applied Supabase Postgres schema. It refuses to start outside Vercel or without the database connection. `ERUDITIO_TESTING=1` enables SQLite only inside automated tests and must never be set in Vercel.
- Production workbook bytes upload directly from the browser to the private `private-imports` Supabase Storage bucket. Vercel issues a short-lived signed upload token and later downloads the temporary workbook for preview and processing; the browser upload body does not pass through Vercel.
- New import jobs and row progress are persisted in Postgres. Vercel Cron claims queued jobs using expiring database leases. The original workbook is deleted after processing, with cleanup retries; abandoned uploads expire after 24 hours. Only processed data remains in the database.
- Cancellation flags and rate-limit counters remain process-local. Do not treat them as durable cross-instance state.
- Authentication, user accounts, sessions and dataset assignments use the app's own tables. Supabase Auth is not wired into the app.
- The GitHub repository is connected and contains the app and schema draft. `pyproject.toml` now points Vercel at the FastAPI app in `backend.main`; `.python-version` selects Python 3.12.

Do not treat the existing Production variables or live deployment as evidence that this version is production-ready. Keep production traffic disabled until the database adapter, schema, authentication, and runtime behavior have been reviewed and tested against a separate staging Supabase project.

## Work required before production

1. Verify the Postgres schema, query code, dataset scoping, uniqueness constraints, recycle-bin retention, user assignments and transactional behavior against a separate staging Supabase project. For Vercel, use Supabase's shared transaction pooler; keep its connection string server-side.
2. Verify the direct browser-to-Supabase resumable upload and temporary source deletion against a staging project. The bucket limit is 15 MiB; also confirm the Supabase project's global maximum upload size is at least 15 MiB. Keep the service-role key server-side.
3. Decide whether Supabase Auth replaces the custom account/session implementation or whether the existing auth remains on Postgres. Enforce authorization on every API route, including dataset membership, and define how the initial administrator is provisioned.
4. The durable worker is a Vercel Cron job backed by Postgres. This schedule runs every minute and requires Vercel Pro or Enterprise. Set `CRON_SECRET`; the worker uses database leases to recover interrupted jobs and retries temporary-file cleanup on later runs.
5. Replace process-local rate limiting and scheduled cleanup with shared/durable equivalents. Confirm scheduled cleanup and recycle-bin expiration behavior.
6. Review and adapt the draft migration to the final database/auth design. Add and apply versioned Supabase SQL migrations only after the backend adapter and data migration are ready. Keep RLS enabled. If browser clients ever access Supabase directly, add narrowly scoped, tested policies. The current frontend calls this FastAPI backend, so privileged database credentials must never be placed in browser code.
7. A Vercel FastAPI entrypoint and Python version are configured. Connect the GitHub repo to a Vercel preview project and confirm the frontend assets and API routes are included. The project must still be checked for dependencies on local writable paths before production.
8. Keep reviewing the staged file list before each push. Local SQLite data, uploads, secrets and generated review artifacts are ignored.

## Temporary import lifecycle

1. The browser computes a SHA-256 digest and sends only filename, file size, and digest to the app.
2. The app creates an import row and a short-lived Supabase signed upload token. The browser sends the `.xlsx` file directly to Supabase Storage using resumable TUS chunks; Vercel does not receive the browser's upload body.
3. After upload, Vercel reads the workbook from private Storage to preview headers. When the user confirms the mapping, the app stores a durable queue job.
4. The browser starts an authenticated `/api/imports/{id}/process` request while polling progress independently. The request and the per-minute Vercel Cron worker share database leases so only one worker claims a job. Processing commits the resulting rows and job status, then deletes the source file. Cron recovers expired leases and retries failed deletion; abandoned uploads expire after 24 hours.

Apply `supabase/migrations/20261203120000_temporary_durable_imports.sql` to the intended Supabase project before deploying this version. The migration raises the bucket cap to 15 MiB, adds durable job/progress/cleanup columns, and marks old in-memory `processing` imports as failed so they can be uploaded again. It has not been applied by this code change. Also verify the project's global Storage file-size setting is at least 15 MiB.

If Supabase returns HTTP 400 while starting a resumable upload, check the response detail shown in the import dialog. Confirm the `private-imports` bucket exists, the durable-import migration has been applied, and the project's global Storage file-size limit is at least 15 MiB; the bucket-level limit alone is not sufficient.

## Database client-access hardening

The initial schema enables RLS on all ten application tables. For a project where that schema is already installed, apply `supabase/migrations/20261203160000_harden_client_role_access.sql` in the Supabase SQL Editor. Then run `scripts/audit_rls.sql` there. All ten application tables and the `private-imports` bucket should report `PASS`; investigate any `FAIL` before relying on the controls. The final query reports whether the SQL Editor's current role bypasses RLS, which may be expected for an administrative connection.

The migration revokes table privileges from `anon`, `authenticated`, and `PUBLIC`, installs restrictive deny policies for the two Supabase client roles, and marks the import bucket private. The application uses its own authenticated FastAPI backend, not Supabase Auth; its privileged Postgres connection may bypass RLS. Backend route-level authorization therefore remains essential. This change does not independently confirm the live project's migration state; run the audit against the intended project after applying it.

Add a random `CRON_SECRET` of at least 16 characters to Vercel Production and redeploy. Vercel sends it as a bearer token when invoking `/api/cron/import-worker`; the endpoint refuses to run when the secret is missing or invalid. Confirm the Vercel project remains on Pro or Enterprise, because Hobby does not support a per-minute schedule.

## Environment variables

Add variables in the Vercel project settings and select the environment they apply to. Production and Preview have separate values. Never commit actual credentials in `.env`, and never put the Supabase secret key in frontend code or `.env.example`.

Required for production:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Supabase **shared transaction pooler** connection string, including the database password |
| `SUPABASE_URL` | Supabase Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase Secret API key (`sb_secret_...`) or legacy `service_role` JWT (`eyJ...`); server-side only |
| `SUPABASE_STORAGE_BUCKET` | `private-imports` |
| `CRON_SECRET` | Random bearer secret for the Vercel Cron import worker |
| `APP_ENV` | `production` |
| `AUTH_ENABLED` | `true` |
| `ADMIN_EMAIL` | Email for the initial administrator and protected superuser account |
| `ADMIN_PASSWORD` | Unique password of at least 14 characters |

The first administrator created through initial setup is protected as the superuser. On startup, the configured `ADMIN_EMAIL` is protected if no superuser has already been marked; otherwise the oldest administrator is protected as the fallback. SQLite applies the protection during schema initialization. For Postgres, apply `supabase/migrations/20261203190000_protect_superuser_account.sql` before deploying; it adds the marker and a database trigger that rejects deletion of the protected account.

The Postgres connection requires TLS; the adapter disables server-side prepared statements for transaction pooler compatibility. Vercel's `VERCEL_URL` is automatically added to the allowed hosts and origins. For a custom domain, add its hostname to `ALLOWED_HOSTS` and its `https://` origin to `ALLOWED_ORIGINS`. Set `COOKIE_SECURE=true` for HTTPS. `OPENAI_API_KEY` is optional. Keep all credentials in Vercel's encrypted environment variable settings or in a local ignored `.env` file.

Get `DATABASE_URL` from Supabase's **Connect** dialog by selecting **Transaction pooler** under the shared pooler options. Copy the full string rather than constructing the hostname or username; it should use the shared `*.pooler.supabase.com` host and port `6543`. Do not use direct or dedicated endpoints unless the Vercel runtime supports that endpoint's IP version.

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` must refer to the same Supabase project. After changing any Vercel environment variable, create a new deployment; existing deployments do not receive updated values. Then check the new deployment's Runtime Logs and request `/api/health` again. Diagnose the newest runtime error before proceeding; do not share secret values in logs or support requests.

The Storage adapter sends new `sb_secret_...` keys only in the `apikey` header; legacy JWT `service_role` keys are also sent as a bearer token.

To migrate legacy SQLite records into Postgres, apply the SQL migration in Supabase first. Back up the SQLite database, then run `python scripts/migrate_sqlite_to_postgres.py` for a read-only dry run. The script only prints row counts and refuses non-empty target tables. Add `--apply` only when the target is correct and empty; the copy runs in one Postgres transaction and does not upload original workbook files to Storage.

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
