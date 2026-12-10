-- Phase 12: Folio Private Beta — Invite Allowlist, Per-User Sync & Issue Reports
-- Safe to run idempotently in Supabase SQL Editor. Does not modify existing tables.

-- 1. Optional DB-backed invite allowlist (works alongside FOLIO_ALLOWED_EMAILS / FOLIO_AI_USER_IDS)
create table if not exists public.folio_allowed_users (
  email text primary key check (email = lower(trim(email))),
  role text not null default 'beta' check (role in ('owner', 'beta')),
  created_at timestamptz not null default now()
);

alter table public.folio_allowed_users enable row level security;

drop policy if exists "folio_allowed_users_self_select" on public.folio_allowed_users;
create policy "folio_allowed_users_self_select"
  on public.folio_allowed_users
  for select
  to authenticated
  using (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

-- 2. Per-user cross-device sync store (catalog, workspaces, drafts, extracted docs, packs, attempts, grades, flags)
create table if not exists public.folio_user_records (
  user_id uuid not null references auth.users(id) on delete cascade,
  record_key text not null,
  kind text not null check (kind in ('catalog', 'workspace', 'draft', 'document', 'pack', 'attempt', 'grade', 'flags')),
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, record_key)
);

create index if not exists folio_user_records_user_updated_idx
  on public.folio_user_records (user_id, updated_at desc);

alter table public.folio_user_records enable row level security;

drop policy if exists "folio_user_records_owner_select" on public.folio_user_records;
create policy "folio_user_records_owner_select"
  on public.folio_user_records
  for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "folio_user_records_owner_insert" on public.folio_user_records;
create policy "folio_user_records_owner_insert"
  on public.folio_user_records
  for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "folio_user_records_owner_update" on public.folio_user_records;
create policy "folio_user_records_owner_update"
  on public.folio_user_records
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "folio_user_records_owner_delete" on public.folio_user_records;
create policy "folio_user_records_owner_delete"
  on public.folio_user_records
  for delete
  to authenticated
  using (user_id = auth.uid());

-- 3. Lightweight beta feedback / Flag Issue reports
create table if not exists public.folio_issue_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject_id text not null default '',
  lesson_id text not null default '',
  question_id text not null default '',
  surface text not null default '',
  note text not null check (length(trim(note)) > 0 and length(note) <= 4000),
  created_at timestamptz not null default now()
);

create index if not exists folio_issue_reports_user_created_idx
  on public.folio_issue_reports (user_id, created_at desc);

alter table public.folio_issue_reports enable row level security;

drop policy if exists "folio_issue_reports_owner_select" on public.folio_issue_reports;
create policy "folio_issue_reports_owner_select"
  on public.folio_issue_reports
  for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "folio_issue_reports_owner_insert" on public.folio_issue_reports;
create policy "folio_issue_reports_owner_insert"
  on public.folio_issue_reports
  for insert
  to authenticated
  with check (user_id = auth.uid());
