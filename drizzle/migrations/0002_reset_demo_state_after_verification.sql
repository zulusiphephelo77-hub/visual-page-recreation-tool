-- restore a pending transfer so the approval flow can be demonstrated
insert into public.transfer_requests (medicine_id, from_location_id, to_location_id, quantity, status, reason)
select m.id, lf.id, lt.id, 50, 'pending', 'Amoxicillin running low at the clinic'
from public.medicines m
join public.locations lf on lf.name = 'Durban Warehouse'
join public.locations lt on lt.name = 'KwaDabeka Clinic'
where m.name = 'Amoxicillin 250mg';

-- clear the text typed while checking the page
update public.field_visit_notes
set interview_notes = 'Write what each interviewee said...',
    findings = 'Summarise findings from the actual interviews...'
where id is not null;

-- remove the records created by the verification account
delete from public.patient_requests where patient_name = 'Thabo N.';
delete from public.stock_movements where note like '%Thabo N.%';
delete from public.notifications where title like '%Thabo N.%';
delete from auth.users where email = 'verify-bot@kwa-dabeka-clinic.co.za';