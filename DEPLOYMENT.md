# Vercel, Supabase and GitHub deployment preparation

This repository is **not yet ready for a production deployment**. The current app uses local SQLite and local disk for operational data. Vercel functions have temporary local storage, so deploying it as-is can lose or split data between function instances. The files in this commit only prevent local data and secrets from being sent to Git or Vercel; they do not migrate the application to Supabase.

A draft Postgres schema is in [`supabase/migrations/20261202120000_initial_schema.sql`](supabase/migrations/20261202120000_initial_schema.sql). It mirrors the current SQLite tables and enables RLS without adding browser-facing policies. **Do not apply it yet**: the backend still expects SQLite, and no SQLite-to-Postgres data migration exists. Applying the schema alone will not connect the app.

## Current storage and deployment blockers

- `backend/main.py` opens `data/eruditio.db` with SQLite and initializes/migrates tables when the module is imported. The app has many SQLite-specific queries and schema operations.
- Workbook uploads are written to `data/uploads/` on the application filesystem. Vercel's function filesystem is read-only except for temporary `/tmp` storage, which is not durable.
- Import progress, cancellation flags, rate-limit counters and background cleanup currently live in process memory or process-local tasks. They are not shared across serverless instances.
- Authentication, user accounts, sessions and dataset assignments are implemented in `backend/auth.py` using the same SQLite database. Supabase Auth is not wired into the app.
- No Git repository or GitHub remote is configured in this workspace.

Do not add production Vercel environment variables or point a live domain at this version. The storage and identity migration must be implemented and reviewed first.

## Work required before production

1. Migrate SQLite schema, migrations and query code to Supabase Postgres. Preserve dataset scoping, uniqueness constraints, recycle-bin retention, user assignments and transactional behavior. Use a Supabase connection pooler suitable for serverless functions; keep its connection string server-side.
2. Move workbook files to a private Supabase Storage bucket. Store object keys and metadata in Postgres, enforce upload size/type limits, and use short-lived signed URLs where file access is needed.
3. Decide whether Supabase Auth replaces the custom account/session implementation or whether the existing auth remains on Postgres. Enforce authorization on every API route, including dataset membership, and define how the initial administrator is provisioned.
4. Move long-running imports out of request-local background tasks into a durable worker/queue pattern. Persist job status so progress survives cold starts and concurrent instances.
5. Replace process-local rate limiting and scheduled cleanup with shared/durable equivalents. Confirm scheduled cleanup and recycle-bin expiration behavior.
6. Review and adapt the draft migration to the final database/auth design. Add and apply versioned Supabase SQL migrations only after the backend adapter and data migration are ready. Keep RLS enabled. If browser clients ever access Supabase directly, add narrowly scoped, tested policies. The current frontend calls this FastAPI backend, so privileged database credentials must never be placed in browser code.
7. Add a Vercel FastAPI entrypoint and file-inclusion/routing configuration, then configure production environment variables in Vercel. Include the frontend assets and verify the app has no dependency on local writable paths at import or runtime.
8. Initialize Git locally, review the staged file list for learner data and secrets, create a private GitHub repository, add its remote, and push only after the database and storage migration is ready.

## Environment variables

Use Vercel's encrypted environment variable settings for deployment secrets. Do not commit values in `.env` or add a Supabase service-role key to `.env.example`.

The app currently uses the production settings documented in `.env.example` (`APP_ENV`, `AUTH_ENABLED`, admin bootstrap settings, allowed origins/hosts, cookie security and optional OpenAI key). It does **not** currently read a Supabase URL, Supabase key, or Postgres connection string. Adding those values alone will not connect the app to Supabase.

## Safe GitHub handoff

- `.gitignore` excludes `.env*`, local SQLite databases, uploads, logs, Python caches and virtual environments.
- `.vercelignore` excludes the same local data and credentials from deployment uploads.
- `.env.example` contains placeholders only; keep actual secrets in the hosting provider.
- Before the first push, verify the repository root and review `git status` and the complete staged file list. This workspace currently has no `.git` repository or configured remote.

## References

- [Vercel FastAPI deployment](https://vercel.com/docs/frameworks/backend/fastapi)
- [Vercel function filesystem](https://vercel.com/docs/functions/runtimes#file-system-support)
- [Supabase Postgres connection pooling](https://supabase.com/docs/guides/database/connecting-to-postgres/pooling-and-limits)
