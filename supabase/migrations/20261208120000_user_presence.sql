-- Apply before enabling live administrator presence in the hosted application.
alter table public.users add column if not exists last_seen_at text;
update public.users set last_seen_at = last_login_at
where last_seen_at is null and last_login_at is not null;
