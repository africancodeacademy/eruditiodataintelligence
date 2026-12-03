-- Run in the Supabase SQL editor after applying the hardening migration.
-- All ten application tables should report PASS.
WITH expected_tables(table_name) AS (
  VALUES
    ('datasets'), ('users'), ('auth_sessions'), ('user_datasets'), ('imports'),
    ('records'), ('errors'), ('recycled_records'), ('performance_plans'),
    ('performance_reports')
),
table_audit AS (
  SELECT e.table_name,
         c.oid IS NOT NULL AS table_exists,
         COALESCE(c.relrowsecurity, false) AS rls_enabled,
         CASE WHEN c.oid IS NULL THEN false ELSE
           has_table_privilege('anon', c.oid, 'SELECT')
           OR has_table_privilege('anon', c.oid, 'INSERT')
           OR has_table_privilege('anon', c.oid, 'UPDATE')
           OR has_table_privilege('anon', c.oid, 'DELETE')
           OR has_table_privilege('anon', c.oid, 'TRUNCATE')
           OR has_table_privilege('anon', c.oid, 'REFERENCES')
           OR has_table_privilege('anon', c.oid, 'TRIGGER')
         END AS anon_has_privileges,
         CASE WHEN c.oid IS NULL THEN false ELSE
           has_table_privilege('authenticated', c.oid, 'SELECT')
           OR has_table_privilege('authenticated', c.oid, 'INSERT')
           OR has_table_privilege('authenticated', c.oid, 'UPDATE')
           OR has_table_privilege('authenticated', c.oid, 'DELETE')
           OR has_table_privilege('authenticated', c.oid, 'TRUNCATE')
           OR has_table_privilege('authenticated', c.oid, 'REFERENCES')
           OR has_table_privilege('authenticated', c.oid, 'TRIGGER')
         END AS authenticated_has_privileges,
         COALESCE(lower(p.permissive) = 'restrictive', false) AS policy_is_restrictive,
         COALESCE(p.roles @> ARRAY['anon', 'authenticated']::name[], false) AS policy_targets_client_roles,
         COALESCE(p.cmd = 'ALL', false) AS policy_covers_all_commands,
         COALESCE(regexp_replace(lower(p.qual), '[^[:alnum:]_]', '', 'g') = 'false', false) AS policy_denies_reads,
         COALESCE(regexp_replace(lower(p.with_check), '[^[:alnum:]_]', '', 'g') = 'false', false) AS policy_denies_writes
  FROM expected_tables e
  LEFT JOIN pg_class c
    ON c.relname = e.table_name
   AND c.relkind IN ('r', 'p')
   AND c.relnamespace = (
     SELECT oid FROM pg_namespace WHERE nspname = 'public'
   )
  LEFT JOIN pg_policies p
    ON p.schemaname = 'public'
   AND p.tablename = e.table_name
   AND p.policyname = 'block_direct_client_access'
)
SELECT *,
       CASE
         WHEN table_exists
          AND rls_enabled
          AND NOT anon_has_privileges
          AND NOT authenticated_has_privileges
          AND policy_is_restrictive
          AND policy_targets_client_roles
          AND policy_covers_all_commands
          AND policy_denies_reads
          AND policy_denies_writes
         THEN 'PASS'
         ELSE 'FAIL'
       END AS audit_status
FROM table_audit
ORDER BY table_name;

-- The private upload bucket should exist and remain non-public.
SELECT expected.bucket_id,
       b.id IS NOT NULL AS bucket_exists,
       COALESCE(b.public, true) AS is_public,
       CASE WHEN b.id IS NOT NULL AND b.public = false THEN 'PASS' ELSE 'FAIL' END AS audit_status
FROM (VALUES ('private-imports')) AS expected(bucket_id)
LEFT JOIN storage.buckets b ON b.id = expected.bucket_id;

-- Informational: the backend role may intentionally bypass RLS.
-- Never expose its credentials.
SELECT current_user, rolname, rolsuper, rolbypassrls
FROM pg_roles
WHERE rolname = current_user;
