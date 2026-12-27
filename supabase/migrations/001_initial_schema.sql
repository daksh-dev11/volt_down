-- VoltDown v1 initial schema, storage bucket, and strict insert-only RLS.
-- Aligned with SPEC.md and AGENTS.md. Idempotent and safe to re-run.

begin;

-- =============================================================================
-- 1. Tables & Indexes
-- =============================================================================

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  station_name text not null check (char_length(trim(station_name)) between 1 and 120),
  cpo text not null check (cpo in (
    'Tata Power EZ Charge',
    'Statiq',
    'Jio-bp pulse',
    'ChargeZone',
    'Zeon Charging',
    'Ather Grid',
    'Ola Hypercharger',
    'Other'
  )),
  reasons text[] not null check (
    cardinality(reasons) >= 1
    and reasons <@ array[
      'Gun Won''t Lock',
      'Screen Dead',
      'Broken Charging Port',
      'App / Payment Failed',
      'Power Outage',
      'Slow Speed',
      'Closed'
    ]::text[]
  ),
  vehicle_model text not null check (char_length(trim(vehicle_model)) between 1 and 80),
  description text check (description is null or char_length(description) <= 280),
  latitude double precision not null check (latitude between 6.0 and 38.0),
  longitude double precision not null check (longitude between 68.0 and 98.0),
  photo_url text check (photo_url is null or char_length(photo_url) <= 512),
  created_at timestamptz not null default now()
);

create index if not exists reports_created_at_idx
  on public.reports (created_at desc);

create table if not exists public.working_confirmations (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists working_confirmations_report_id_idx
  on public.working_confirmations (report_id, created_at desc);

-- =============================================================================
-- 2. Data API Table Privileges (Least Privilege: SELECT + INSERT Only)
-- =============================================================================

revoke update, delete, truncate on table public.reports from anon, authenticated;
revoke update, delete, truncate on table public.working_confirmations from anon, authenticated;

grant select, insert on table public.reports to anon, authenticated;
grant select, insert on table public.working_confirmations to anon, authenticated;

-- =============================================================================
-- 3. Row-Level Security (Strict Insert-Only — No UPDATE / DELETE Policies)
-- =============================================================================

alter table public.reports enable row level security;
alter table public.working_confirmations enable row level security;

drop policy if exists "reports_public_select" on public.reports;
create policy "reports_public_select"
  on public.reports for select
  to anon, authenticated
  using (true);

drop policy if exists "reports_public_insert" on public.reports;
create policy "reports_public_insert"
  on public.reports for insert
  to anon, authenticated
  with check (true);

drop policy if exists "confirmations_public_select" on public.working_confirmations;
create policy "confirmations_public_select"
  on public.working_confirmations for select
  to anon, authenticated
  using (true);

drop policy if exists "confirmations_public_insert" on public.working_confirmations;
create policy "confirmations_public_insert"
  on public.working_confirmations for insert
  to anon, authenticated
  with check (true);

-- =============================================================================
-- 4. Storage Bucket & Insert-Only Object Policies
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'charger-photos',
  'charger-photos',
  true,
  256000,
  array['image/webp', 'image/jpeg']
)
on conflict (id) do update
set
  name = excluded.name,
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "charger_photos_public_select" on storage.objects;
create policy "charger_photos_public_select"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'charger-photos');

drop policy if exists "charger_photos_public_insert" on storage.objects;
create policy "charger_photos_public_insert"
  on storage.objects for insert
  to anon, authenticated
  with check (bucket_id = 'charger-photos');

commit;
