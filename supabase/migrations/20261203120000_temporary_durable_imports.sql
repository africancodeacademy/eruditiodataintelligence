-- Durable imports use private Supabase Storage only as a temporary handoff.
-- Vercel downloads and deletes the source workbook after processing.
alter table public.imports add column if not exists file_size bigint;
alter table public.imports add column if not exists mapping_json text;
alter table public.imports add column if not exists progress_phase text;
alter table public.imports add column if not exists processed_rows integer not null default 0;
alter table public.imports add column if not exists worker_lock_until text;
alter table public.imports add column if not exists worker_attempts integer not null default 0;
alter table public.imports add column if not exists source_deleted_at text;
alter table public.imports add column if not exists cleanup_error text;

alter table public.imports drop constraint if exists imports_dataset_id_file_hash_key;
drop index if exists public.idx_imports_dataset_hash;
create index if not exists idx_imports_dataset_hash on public.imports (dataset_id, file_hash);
create index if not exists idx_imports_worker_queue on public.imports (status, created_at, worker_lock_until);

update public.imports
set status = 'failed',
    error = coalesce(error, 'This import was started by the previous in-process worker and cannot be resumed. Upload it again.'),
    completed_at = coalesce(completed_at, current_timestamp::text)
where status = 'processing'
  and worker_lock_until is null
  and progress_phase is null;

update storage.buckets
set public = false,
    file_size_limit = 15728640,
    allowed_mime_types = array['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
where id = 'private-imports';
