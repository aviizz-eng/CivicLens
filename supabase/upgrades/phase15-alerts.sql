begin;
-- Phase 15. An absent row means alerts are off.
create table if not exists public.neighborhood_alerts (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  radius_m integer not null check (radius_m in (500,1000,2000,5000)),
  category text check (category in ('Pothole','Damaged Road','Water Leakage','Garbage Accumulation',
    'Overflowing Drain','Broken Streetlight','Other'))
);
create index if not exists idx_alert_latitude on public.neighborhood_alerts(latitude);
alter table public.neighborhood_alerts enable row level security;
revoke all on public.neighborhood_alerts from public,anon,authenticated;
grant select,insert,update,delete on public.neighborhood_alerts to service_role;

-- Reports are inserted with the citizen's JWT. Keep recipient lookup private.
create or replace function public.notify_neighborhood()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.report_notifications(user_id,report_id,reference_code,title,status)
  select a.user_id,new.id,new.reference_code,new.title,'New nearby report'
  from public.neighborhood_alerts a
  where a.user_id <> new.user_id and (a.category is null or a.category=new.category)
    and a.latitude between new.latitude - 0.046 and new.latitude + 0.046
    and 12742000 * asin(sqrt(least(1, sin(radians(a.latitude-new.latitude)/2)^2
      + cos(radians(new.latitude))*cos(radians(a.latitude))*sin(radians(a.longitude-new.longitude)/2)^2)))
      <= a.radius_m;
  return new;
end;
$$;
revoke all on function public.notify_neighborhood() from public,anon,authenticated;
drop trigger if exists trg_neighborhood_report on public.reports;
create trigger trg_neighborhood_report after insert on public.reports
  for each row when (new.status='Submitted' and new.duplicate_of_id is null
    and new.latitude between -90 and 90 and new.longitude between -180 and 180)
  execute function public.notify_neighborhood();

notify pgrst, 'reload schema';
commit;
