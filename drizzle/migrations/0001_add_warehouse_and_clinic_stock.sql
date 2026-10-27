insert into public.stock (medicine_id, location_id, quantity)
select m.id, l.id, s.qty
from (values
  ('Amoxicillin 250mg', 'Durban Warehouse', 120),
  ('Insulin', 'KwaDabeka Clinic', 8)
) as s(medicine, location, qty)
join public.medicines m on m.name = s.medicine
join public.locations l on l.name = s.location
on conflict (medicine_id, location_id) do nothing;