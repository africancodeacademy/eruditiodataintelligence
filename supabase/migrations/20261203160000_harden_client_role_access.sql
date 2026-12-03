-- This application authenticates users in FastAPI, not Supabase Auth.
-- Browser clients must not access application tables through the Data API.
-- The trusted backend connects using DATABASE_URL and enforces user/dataset access.
-- Owner/service-role/BYPASSRLS connections are not restricted by these policies.
BEGIN;

DO $migration$
DECLARE
  app_table text;
BEGIN
  FOREACH app_table IN ARRAY ARRAY[
    'datasets', 'users', 'auth_sessions', 'user_datasets', 'imports',
    'records', 'errors', 'recycled_records', 'performance_plans', 'performance_reports'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', app_table);
    EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM anon, authenticated, PUBLIC', app_table);
    -- Restrictive denial also protects against accidentally added permissive policies.
    EXECUTE format('DROP POLICY IF EXISTS block_direct_client_access ON public.%I', app_table);
    EXECUTE format(
      'CREATE POLICY block_direct_client_access ON public.%I AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false)',
      app_table
    );
  END LOOP;
END
$migration$;

-- Imports remain private; signed upload tokens are issued by the trusted backend.
UPDATE storage.buckets SET public = false WHERE id = 'private-imports';

COMMIT;
