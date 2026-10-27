-- ============================================================
-- Smart Medicine Distribution System - schema
-- Access model: every table is signed-in only (no anon access).
-- Reads: any signed-in user. Writes: staff roles (admin,
-- clinic_staff, warehouse_staff). medicines/locations/user_roles
-- writes are admin-only.
-- Bootstrap: the FIRST account ever created becomes 'admin'.
-- ============================================================

-- ---------- enums ----------
create type public.app_role as enum ('admin','clinic_staff','warehouse_staff','student');
create type public.location_kind as enum ('clinic','warehouse','mobile_clinic');
create type public.movement_kind as enum ('delivery','restock','urgent_order','transfer_in','transfer_out','adjustment','patient_issue');
create type public.transfer_status as enum ('pending','approved','rejected','completed');
create type public.request_status as enum ('pending','fulfilled','declined');

-- ---------- profiles ----------
create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text,
  created_at timestamptz not null default now()
);

-- ---------- user_roles (roles never live on profiles) ----------
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

-- ---------- locations (facilities) ----------
create table public.locations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind public.location_kind not null default 'clinic',
  address text,
  created_at timestamptz not null default now()
);

-- ---------- medicines ----------
create table public.medicines (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  unit text not null default 'packs',
  low_stock_threshold integer not null default 30,
  created_at timestamptz not null default now()
);

-- ---------- stock ----------
create table public.stock (
  id uuid primary key default gen_random_uuid(),
  medicine_id uuid not null references public.medicines(id) on delete cascade,
  location_id uuid not null references public.locations(id) on delete cascade,
  quantity integer not null default 0,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(user_id) on delete set null,
  unique (medicine_id, location_id)
);

-- ---------- stock_movements (delivery / order history) ----------
create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  medicine_id uuid not null references public.medicines(id) on delete cascade,
  location_id uuid not null references public.locations(id) on delete cascade,
  change integer not null,
  kind public.movement_kind not null default 'adjustment',
  note text,
  created_by uuid references public.profiles(user_id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------- transfer_requests (between facilities) ----------
create table public.transfer_requests (
  id uuid primary key default gen_random_uuid(),
  medicine_id uuid not null references public.medicines(id) on delete cascade,
  from_location_id uuid not null references public.locations(id) on delete cascade,
  to_location_id uuid not null references public.locations(id) on delete cascade,
  quantity integer not null check (quantity > 0),
  status public.transfer_status not null default 'pending',
  reason text,
  requested_by uuid references public.profiles(user_id) on delete set null,
  decided_by uuid references public.profiles(user_id) on delete set null,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  check (from_location_id <> to_location_id)
);

-- ---------- notifications ----------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(user_id) on delete cascade,
  title text not null,
  body text,
  kind text not null default 'info',
  read_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------- mobile clinic schedules + stops ----------
create table public.mobile_clinic_schedules (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz,
  notes text,
  created_by uuid references public.profiles(user_id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.mobile_clinic_stops (
  id uuid primary key default gen_random_uuid(),
  schedule_id uuid not null references public.mobile_clinic_schedules(id) on delete cascade,
  location_id uuid references public.locations(id) on delete set null,
  stop_name text,
  arrives_at time,
  departs_at time,
  sort_order integer not null default 1,
  notes text
);

-- ---------- patient medicine requests ----------
create table public.patient_requests (
  id uuid primary key default gen_random_uuid(),
  patient_name text not null,
  medicine_id uuid not null references public.medicines(id) on delete cascade,
  location_id uuid references public.locations(id) on delete set null,
  quantity integer not null default 1 check (quantity > 0),
  status public.request_status not null default 'pending',
  notes text,
  requested_by uuid references public.profiles(user_id) on delete set null,
  handled_by uuid references public.profiles(user_id) on delete set null,
  created_at timestamptz not null default now(),
  handled_at timestamptz
);

-- ---------- field visit notes (shared, single row) ----------
create table public.field_visit_notes (
  id uuid primary key default gen_random_uuid(),
  purpose text not null default '',
  interview_notes text not null default '',
  findings text not null default '',
  updated_by uuid references public.profiles(user_id) on delete set null,
  updated_at timestamptz not null default now()
);

-- ---------- grants (Data API needs these; RLS alone is not enough) ----------
GRANT SELECT ON public.profiles TO authenticated;
GRANT INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;

GRANT SELECT ON public.user_roles TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;

GRANT SELECT ON public.locations TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.locations TO authenticated;
GRANT ALL ON public.locations TO service_role;

GRANT SELECT ON public.medicines TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.medicines TO authenticated;
GRANT ALL ON public.medicines TO service_role;

GRANT SELECT ON public.stock TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.stock TO authenticated;
GRANT ALL ON public.stock TO service_role;

GRANT SELECT ON public.stock_movements TO authenticated;
GRANT INSERT ON public.stock_movements TO authenticated;
GRANT ALL ON public.stock_movements TO service_role;

GRANT SELECT ON public.transfer_requests TO authenticated;
GRANT INSERT, UPDATE ON public.transfer_requests TO authenticated;
GRANT ALL ON public.transfer_requests TO service_role;

GRANT SELECT ON public.notifications TO authenticated;
GRANT INSERT ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;

GRANT SELECT ON public.mobile_clinic_schedules TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.mobile_clinic_schedules TO authenticated;
GRANT ALL ON public.mobile_clinic_schedules TO service_role;

GRANT SELECT ON public.mobile_clinic_stops TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.mobile_clinic_stops TO authenticated;
GRANT ALL ON public.mobile_clinic_stops TO service_role;

GRANT SELECT ON public.patient_requests TO authenticated;
GRANT INSERT, UPDATE ON public.patient_requests TO authenticated;
GRANT ALL ON public.patient_requests TO service_role;

GRANT SELECT, UPDATE ON public.field_visit_notes TO authenticated;
GRANT ALL ON public.field_visit_notes TO service_role;

-- ---------- helper functions (created before the policies that call them) ----------
create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = _user_id and role = _role
  )
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid()
      and role in ('admin','clinic_staff','warehouse_staff')
  )
$$;

-- ---------- auto-create profile + role on signup ----------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (user_id, full_name)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data->>'full_name', ''),
      nullif(new.raw_user_meta_data->>'name', ''),
      split_part(coalesce(new.email, ''), '@', 1)
    )
  )
  on conflict (user_id) do nothing;

  -- the very first account ever created becomes the admin
  if not exists (select 1 from public.user_roles) then
    insert into public.user_roles (user_id, role) values (new.id, 'admin')
    on conflict do nothing;
  else
    insert into public.user_roles (user_id, role) values (new.id, 'student')
    on conflict do nothing;
  end if;

  return new;
end
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- row level security ----------
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.locations enable row level security;
alter table public.medicines enable row level security;
alter table public.stock enable row level security;
alter table public.stock_movements enable row level security;
alter table public.transfer_requests enable row level security;
alter table public.notifications enable row level security;
alter table public.mobile_clinic_schedules enable row level security;
alter table public.mobile_clinic_stops enable row level security;
alter table public.patient_requests enable row level security;
alter table public.field_visit_notes enable row level security;

-- profiles
create policy "profiles: signed-in can read" on public.profiles
  for select to authenticated using (true);
create policy "profiles: insert own" on public.profiles
  for insert to authenticated with check (user_id = auth.uid());
create policy "profiles: update own" on public.profiles
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- user_roles (admin only)
create policy "user_roles: signed-in can read" on public.user_roles
  for select to authenticated using (true);
create policy "user_roles: admin inserts" on public.user_roles
  for insert to authenticated with check (public.has_role(auth.uid(), 'admin'));
create policy "user_roles: admin updates" on public.user_roles
  for update to authenticated using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));
create policy "user_roles: admin deletes" on public.user_roles
  for delete to authenticated using (public.has_role(auth.uid(), 'admin'));

-- locations
create policy "locations: signed-in can read" on public.locations
  for select to authenticated using (true);
create policy "locations: admin inserts" on public.locations
  for insert to authenticated with check (public.has_role(auth.uid(), 'admin'));
create policy "locations: admin updates" on public.locations
  for update to authenticated using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));
create policy "locations: admin deletes" on public.locations
  for delete to authenticated using (public.has_role(auth.uid(), 'admin'));

-- medicines
create policy "medicines: signed-in can read" on public.medicines
  for select to authenticated using (true);
create policy "medicines: admin inserts" on public.medicines
  for insert to authenticated with check (public.has_role(auth.uid(), 'admin'));
create policy "medicines: admin updates" on public.medicines
  for update to authenticated using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));
create policy "medicines: admin deletes" on public.medicines
  for delete to authenticated using (public.has_role(auth.uid(), 'admin'));

-- stock
create policy "stock: signed-in can read" on public.stock
  for select to authenticated using (true);
create policy "stock: staff inserts" on public.stock
  for insert to authenticated with check (public.is_staff());
create policy "stock: staff updates" on public.stock
  for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "stock: staff deletes" on public.stock
  for delete to authenticated using (public.is_staff());

-- stock_movements
create policy "movements: signed-in can read" on public.stock_movements
  for select to authenticated using (true);
create policy "movements: staff inserts" on public.stock_movements
  for insert to authenticated with check (public.is_staff());

-- transfer_requests
create policy "transfers: signed-in can read" on public.transfer_requests
  for select to authenticated using (true);
create policy "transfers: signed-in can request" on public.transfer_requests
  for insert to authenticated with check (requested_by = auth.uid());
create policy "transfers: staff decide" on public.transfer_requests
  for update to authenticated using (public.is_staff()) with check (public.is_staff());

-- notifications
create policy "notifications: own or broadcast" on public.notifications
  for select to authenticated using (user_id is null or user_id = auth.uid());
create policy "notifications: staff insert" on public.notifications
  for insert to authenticated with check (public.is_staff());
create policy "notifications: mark own read" on public.notifications
  for update to authenticated using (user_id is null or user_id = auth.uid())
  with check (user_id is null or user_id = auth.uid());

-- mobile clinic
create policy "schedules: signed-in can read" on public.mobile_clinic_schedules
  for select to authenticated using (true);
create policy "schedules: staff insert" on public.mobile_clinic_schedules
  for insert to authenticated with check (public.is_staff());
create policy "schedules: staff update" on public.mobile_clinic_schedules
  for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "schedules: staff delete" on public.mobile_clinic_schedules
  for delete to authenticated using (public.is_staff());

create policy "stops: signed-in can read" on public.mobile_clinic_stops
  for select to authenticated using (true);
create policy "stops: staff insert" on public.mobile_clinic_stops
  for insert to authenticated with check (public.is_staff());
create policy "stops: staff update" on public.mobile_clinic_stops
  for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "stops: staff delete" on public.mobile_clinic_stops
  for delete to authenticated using (public.is_staff());

-- patient_requests
create policy "patient requests: signed-in can read" on public.patient_requests
  for select to authenticated using (true);
create policy "patient requests: signed-in can create" on public.patient_requests
  for insert to authenticated with check (requested_by = auth.uid());
create policy "patient requests: staff handle" on public.patient_requests
  for update to authenticated using (public.is_staff()) with check (public.is_staff());

-- field_visit_notes
create policy "field notes: signed-in can read" on public.field_visit_notes
  for select to authenticated using (true);
create policy "field notes: signed-in can update" on public.field_visit_notes
  for update to authenticated using (true) with check (true);

-- ============================================================
-- Sample (fictional) demonstration data
-- ============================================================
insert into public.locations (name, kind, address) values
  ('KwaDabeka Clinic', 'clinic', 'KwaDabeka, KZN'),
  ('Durban Warehouse', 'warehouse', 'Durban central'),
  ('Pinetown Clinic', 'clinic', 'Pinetown, KZN');

insert into public.medicines (name, unit, low_stock_threshold) values
  ('Paracetamol 500mg', 'packs', 30),
  ('Amoxicillin 250mg', 'packs', 30),
  ('Insulin', 'packs', 30),
  ('Atorvastatin', 'packs', 30);

insert into public.stock (medicine_id, location_id, quantity)
select m.id, l.id, s.qty
from (values
  ('Paracetamol 500mg', 'KwaDabeka Clinic', 200),
  ('Amoxicillin 250mg', 'KwaDabeka Clinic', 15),
  ('Insulin', 'Durban Warehouse', 0),
  ('Atorvastatin', 'Pinetown Clinic', 45)
) as s(medicine, location, qty)
join public.medicines m on m.name = s.medicine
join public.locations l on l.name = s.location;

insert into public.stock_movements (medicine_id, location_id, change, kind, note)
select m.id, l.id, s.change, s.kind::public.movement_kind, s.note
from (values
  ('Paracetamol 500mg', 'KwaDabeka Clinic', 200, 'delivery', 'Opening stock for the demonstration'),
  ('Insulin', 'Durban Warehouse', -20, 'transfer_out', 'Sent to KwaDabeka Clinic last week')
) as s(medicine, location, change, kind, note)
join public.medicines m on m.name = s.medicine
join public.locations l on l.name = s.location;

insert into public.field_visit_notes (purpose, interview_notes, findings)
values (
  'To understand how clinics and warehouses currently track, order and receive medicine, and where delays happen.',
  'Write what each interviewee said...',
  'Summarise findings from the actual interviews...'
);

insert into public.mobile_clinic_schedules (title, starts_at, notes)
values ('Mobile clinic - KwaDabeka circuit', now() + interval '3 days', 'Bring the cold-chain box for insulin.');

insert into public.mobile_clinic_stops (schedule_id, stop_name, arrives_at, departs_at, sort_order, notes)
select s.id, v.stop_name, v.arrives_at::time, v.departs_at::time, v.ord, v.notes
from (values
  ('Mobile clinic - KwaDabeka circuit', 'KwaDabeka Clinic', '08:00', '10:30', 1, 'Stock handover with the pharmacist'),
  ('Mobile clinic - KwaDabeka circuit', 'C Street hall', '11:00', '13:00', 2, 'Chronic medicine refills')
) as v(schedule_title, stop_name, arrives_at, departs_at, ord, notes)
join public.mobile_clinic_schedules s on s.title = v.schedule_title;

insert into public.transfer_requests (medicine_id, from_location_id, to_location_id, quantity, status, reason)
select m.id, lf.id, lt.id, 50, 'pending', 'Amoxicillin running low at the clinic'
from public.medicines m
join public.locations lf on lf.name = 'Durban Warehouse'
join public.locations lt on lt.name = 'KwaDabeka Clinic'
where m.name = 'Amoxicillin 250mg';

insert into public.patient_requests (patient_name, medicine_id, location_id, quantity, notes)
select 'Nomvula M.', m.id, l.id, 1, 'Needs a monthly refill'
from public.medicines m
join public.locations l on l.name = 'KwaDabeka Clinic'
where m.name = 'Atorvastatin';

insert into public.notifications (user_id, title, body, kind)
select null, 'Sample data loaded', 'This dashboard shows fictional demonstration data.', 'info';