create extension if not exists pgcrypto with schema extensions;

create table public.facilities (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  kind text not null check (kind in ('warehouse','hospital','chc','clinic','mobile_clinic')),
  area text not null,
  address text not null,
  lat double precision not null,
  lng double precision not null,
  created_at timestamptz not null default now()
);
grant select on public.facilities to authenticated;
grant all on public.facilities to service_role;
alter table public.facilities enable row level security;
create policy "facilities: signed-in can read" on public.facilities for select to authenticated using (true);

create table public.stock_batches (
  id uuid primary key default gen_random_uuid(),
  facility_id uuid not null references public.facilities(id) on delete cascade,
  medicine_id uuid not null references public.medicines(id) on delete cascade,
  batch_no text not null,
  quantity integer not null default 0 check (quantity >= 0),
  avg_daily_use numeric(10,2) not null default 1,
  expiry_date date not null,
  updated_at timestamptz not null default now(),
  unique (facility_id, medicine_id, batch_no)
);
grant select, insert, update, delete on public.stock_batches to authenticated;
grant all on public.stock_batches to service_role;
alter table public.stock_batches enable row level security;

create table public.staff_accounts (
  id uuid primary key default gen_random_uuid(),
  facility_id uuid not null references public.facilities(id) on delete cascade,
  staff_number text not null unique,
  full_name text not null,
  password_hash text not null,
  user_id uuid unique,
  created_at timestamptz not null default now()
);
grant select on public.staff_accounts to authenticated;
grant all on public.staff_accounts to service_role;
alter table public.staff_accounts enable row level security;
create policy "staff accounts: read own" on public.staff_accounts for select to authenticated using (user_id = auth.uid());

create table public.patients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique,
  full_name text not null,
  cell text not null unique,
  pin_hash text not null,
  area text not null,
  created_at timestamptz not null default now()
);
grant select on public.patients to authenticated;
grant all on public.patients to service_role;
alter table public.patients enable row level security;
create policy "patients: read own" on public.patients for select to authenticated using (user_id = auth.uid());

create or replace function public.is_patient()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.patients where user_id = auth.uid())
$$;

create policy "batches: staff read" on public.stock_batches for select to authenticated using (public.is_staff());
create policy "batches: staff insert" on public.stock_batches for insert to authenticated with check (public.is_staff());
create policy "batches: staff update" on public.stock_batches for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "batches: staff delete" on public.stock_batches for delete to authenticated using (public.is_staff());

-- patients can never read facility records
create policy "no patients" on public.locations as restrictive for select to authenticated using (not public.is_patient());
create policy "no patients" on public.stock as restrictive for select to authenticated using (not public.is_patient());
create policy "no patients" on public.stock_movements as restrictive for select to authenticated using (not public.is_patient());
create policy "no patients" on public.transfer_requests as restrictive for select to authenticated using (not public.is_patient());
create policy "no patients" on public.patient_requests as restrictive for select to authenticated using (not public.is_patient());
create policy "no patients" on public.mobile_clinic_schedules as restrictive for select to authenticated using (not public.is_patient());
create policy "no patients" on public.mobile_clinic_stops as restrictive for select to authenticated using (not public.is_patient());
create policy "no patients" on public.field_visit_notes as restrictive for select to authenticated using (not public.is_patient());
create policy "no patients" on public.user_roles as restrictive for select to authenticated using (not public.is_patient());
create policy "no patients" on public.profiles as restrictive for select to authenticated using (not public.is_patient() or user_id = auth.uid());

-- accounts created by the staff / patient login get no automatic role
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (user_id, full_name)
  values (new.id, coalesce(nullif(new.raw_user_meta_data->>'full_name',''), nullif(new.raw_user_meta_data->>'name',''), split_part(coalesce(new.email,''),'@',1)))
  on conflict (user_id) do nothing;
  if coalesce(new.raw_user_meta_data->>'account_type','') in ('patient','staff') then
    return new;
  end if;
  if not exists (select 1 from public.user_roles) then
    insert into public.user_roles (user_id, role) values (new.id, 'admin') on conflict do nothing;
  else
    insert into public.user_roles (user_id, role) values (new.id, 'student') on conflict do nothing;
  end if;
  return new;
end $$;

-- credential checks (server only)
create or replace function public.verify_staff_login(_staff_number text, _password text, _facility_id uuid)
returns table (staff_id uuid, user_id uuid, full_name text, facility_kind text)
language sql stable security definer set search_path = public, extensions as $$
  select s.id, s.user_id, s.full_name, f.kind from public.staff_accounts s join public.facilities f on f.id = s.facility_id
  where upper(s.staff_number) = upper(trim(_staff_number)) and s.facility_id = _facility_id
    and s.password_hash = extensions.crypt(_password, s.password_hash)
$$;
create or replace function public.verify_patient_login(_cell text, _pin text)
returns table (patient_id uuid, user_id uuid, full_name text)
language sql stable security definer set search_path = public, extensions as $$
  select p.id, p.user_id, p.full_name from public.patients p
  where p.cell = _cell and p.pin_hash = extensions.crypt(_pin, p.pin_hash)
$$;
create or replace function public.register_patient(_name text, _cell text, _pin text, _area text)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare _id uuid;
begin
  insert into public.patients (full_name, cell, pin_hash, area)
  values (_name, _cell, extensions.crypt(_pin, extensions.gen_salt('bf')), _area) returning id into _id;
  return _id;
end $$;
revoke all on function public.verify_staff_login(text,text,uuid) from public, anon, authenticated;
revoke all on function public.verify_patient_login(text,text) from public, anon, authenticated;
revoke all on function public.register_patient(text,text,text,text) from public, anon, authenticated;
grant execute on function public.verify_staff_login(text,text,uuid) to service_role;
grant execute on function public.verify_patient_login(text,text) to service_role;
grant execute on function public.register_patient(text,text,text,text) to service_role;

-- status-only availability for the patient portal
create or replace function public.medicine_availability(_query text)
returns table (facility_id uuid, facility_name text, facility_kind text, area text, address text, lat double precision, lng double precision, medicine_id uuid, medicine_name text, status text, last_updated timestamptz)
language sql stable security definer set search_path = public as $$
  with m as (select id, name from public.medicines where name ilike '%' || trim(_query) || '%'),
  agg as (
    select b.facility_id, b.medicine_id,
      sum(case when b.expiry_date >= current_date then b.quantity else 0 end) as qty,
      sum(case when b.expiry_date >= current_date then b.avg_daily_use else 0 end) as adu,
      max(b.updated_at) as upd
    from public.stock_batches b join m on m.id = b.medicine_id group by 1,2
  )
  select f.id, f.name, f.kind, f.area, f.address, f.lat, f.lng, m.id, m.name,
    case when coalesce(a.qty,0) = 0 then 'not_available'
         when a.adu > 0 and a.qty / a.adu < 14 then 'low'
         else 'available' end,
    coalesce(a.upd, f.created_at)
  from m cross join public.facilities f
  left join agg a on a.facility_id = f.id and a.medicine_id = m.id
  where (public.is_patient() or public.is_staff()) and f.kind <> 'warehouse'
$$;
revoke all on function public.medicine_availability(text) from public, anon;
grant execute on function public.medicine_availability(text) to authenticated;

-- fictional seed data
insert into public.facilities (name, kind, area, address, lat, lng) values
 ('Provincial Warehouse Pietermaritzburg','warehouse','Pietermaritzburg','12 Depot Road, Mkondeni, Pietermaritzburg',-29.640,30.410),
 ('Edendale Hospital','hospital','Edendale','Selby Msimang Road, Edendale, Pietermaritzburg',-29.648,30.310),
 ('KwaDabeka CHC','chc','KwaDabeka','Main Road, KwaDabeka, Pinetown',-29.785,30.900),
 ('Ndwedwe Rural Clinic','clinic','Ndwedwe','R614, Ndwedwe village',-29.520,30.940),
 ('Ixopo Rural Clinic','clinic','Ixopo','Margaret Street, Ixopo',-30.155,30.060),
 ('Mobile Clinic Unit 1','mobile_clinic','Clermont','Stops: Clermont, KwaDabeka, Molweni (based at KwaDabeka CHC)',-29.760,30.860);

insert into public.medicines (name, unit, low_stock_threshold)
select v.n, v.u, 30 from (values ('Amlodipine 5mg','packs'),('Enalapril 10mg','packs'),('Salbutamol inhaler','inhalers'),('TB regimen (RHZE)','packs'),('ARV regimen (TLD)','packs'),('Metformin 500mg','packs')) v(n,u)
where not exists (select 1 from public.medicines m where m.name = v.n);

insert into public.stock_batches (facility_id, medicine_id, batch_no, quantity, avg_daily_use, expiry_date)
select f.id, m.id, v.b, v.q, v.adu, current_date + v.d
from (values
 ('Provincial Warehouse Pietermaritzburg','Insulin','WH-INS-2601',900,20,300),
 ('Provincial Warehouse Pietermaritzburg','Amlodipine 5mg','WH-AML-2601',1500,25,420),
 ('Provincial Warehouse Pietermaritzburg','Enalapril 10mg','WH-ENA-2601',1200,20,400),
 ('Provincial Warehouse Pietermaritzburg','Salbutamol inhaler','WH-SAL-2601',600,10,500),
 ('Provincial Warehouse Pietermaritzburg','TB regimen (RHZE)','WH-TB-2601',800,12,360),
 ('Provincial Warehouse Pietermaritzburg','ARV regimen (TLD)','WH-ARV-2601',2000,40,380),
 ('Provincial Warehouse Pietermaritzburg','Metformin 500mg','WH-MET-2601',1800,30,450),
 ('Edendale Hospital','Insulin','EDH-INS-114',180,6,200),
 ('Edendale Hospital','Amlodipine 5mg','EDH-AML-201',40,5,250),
 ('Edendale Hospital','Enalapril 10mg','EDH-ENA-088',220,6,300),
 ('Edendale Hospital','Salbutamol inhaler','EDH-SAL-045',0,3,200),
 ('Edendale Hospital','TB regimen (RHZE)','EDH-TB-019',150,4,260),
 ('Edendale Hospital','ARV regimen (TLD)','EDH-ARV-330',500,12,280),
 ('Edendale Hospital','Metformin 500mg','EDH-MET-077',120,5,20),
 ('Edendale Hospital','Metformin 500mg','EDH-MET-092',200,5,320),
 ('KwaDabeka CHC','Insulin','KDB-INS-031',0,4,180),
 ('KwaDabeka CHC','Amlodipine 5mg','KDB-AML-150',650,6,400),
 ('KwaDabeka CHC','Enalapril 10mg','KDB-ENA-061',35,4,240),
 ('KwaDabeka CHC','Salbutamol inhaler','KDB-SAL-022',90,2,300),
 ('KwaDabeka CHC','TB regimen (RHZE)','KDB-TB-008',120,3,210),
 ('KwaDabeka CHC','ARV regimen (TLD)','KDB-ARV-274',70,9,260),
 ('KwaDabeka CHC','Metformin 500mg','KDB-MET-040',260,6,330),
 ('Ndwedwe Rural Clinic','Insulin','NDW-INS-007',20,2,150),
 ('Ndwedwe Rural Clinic','Amlodipine 5mg','NDW-AML-019',0,3,200),
 ('Ndwedwe Rural Clinic','Enalapril 10mg','NDW-ENA-012',110,2,300),
 ('Ndwedwe Rural Clinic','Salbutamol inhaler','NDW-SAL-004',12,1.5,250),
 ('Ndwedwe Rural Clinic','TB regimen (RHZE)','NDW-TB-003',60,1,25),
 ('Ndwedwe Rural Clinic','ARV regimen (TLD)','NDW-ARV-051',180,4,270),
 ('Ndwedwe Rural Clinic','Metformin 500mg','NDW-MET-010',0,3,200),
 ('Ixopo Rural Clinic','Insulin','IXO-INS-009',75,2,190),
 ('Ixopo Rural Clinic','Amlodipine 5mg','IXO-AML-022',140,3,310),
 ('Ixopo Rural Clinic','Enalapril 10mg','IXO-ENA-014',0,2,200),
 ('Ixopo Rural Clinic','Salbutamol inhaler','IXO-SAL-006',50,1,280),
 ('Ixopo Rural Clinic','TB regimen (RHZE)','IXO-TB-002',15,2,230),
 ('Ixopo Rural Clinic','ARV regimen (TLD)','IXO-ARV-048',210,5,260),
 ('Ixopo Rural Clinic','Metformin 500mg','IXO-MET-018',30,3,15),
 ('Ixopo Rural Clinic','Metformin 500mg','IXO-MET-021',10,3,300),
 ('Mobile Clinic Unit 1','Insulin','MCU-INS-002',0,1,160),
 ('Mobile Clinic Unit 1','Amlodipine 5mg','MCU-AML-005',15,2,300),
 ('Mobile Clinic Unit 1','ARV regimen (TLD)','MCU-ARV-011',90,3,280),
 ('Mobile Clinic Unit 1','Metformin 500mg','MCU-MET-004',80,2,290)
) v(f,m,b,q,adu,d)
join public.facilities f on f.name = v.f
join public.medicines m on m.name = v.m;

insert into public.staff_accounts (facility_id, staff_number, full_name, password_hash)
select f.id, v.s, v.n, extensions.crypt('SmartMed2026!', extensions.gen_salt('bf'))
from (values
 ('Provincial Warehouse Pietermaritzburg','PMB-WH-001','Sipho Ngcobo'),
 ('Edendale Hospital','EDH-001','Nomvula Dlamini'),
 ('KwaDabeka CHC','KDB-001','Zanele Mthembu'),
 ('Ndwedwe Rural Clinic','NDW-001','Bongani Shezi'),
 ('Ixopo Rural Clinic','IXO-001','Lindiwe Khumalo'),
 ('Mobile Clinic Unit 1','MCU-001','Themba Zungu')
) v(f,s,n) join public.facilities f on f.name = v.f;

insert into public.patients (full_name, cell, pin_hash, area)
values ('Thandi Mkhize (demo)', '0820000001', extensions.crypt('1234', extensions.gen_salt('bf')), 'KwaDabeka');