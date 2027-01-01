-- ============================================================================
-- CivicLens Phase 2 Database Schema & Row Level Security (RLS)
-- Target: Supabase PostgreSQL
--
-- How to run:
-- 1. Open your Supabase Dashboard -> SQL Editor -> New Query.
-- 2. Paste this entire file and click "Run".
-- ============================================================================

begin;

-- Enable UUID generation if not already active
create extension if not exists "pgcrypto";

-- ============================================================================
-- 1. PROFILES TABLE (extends auth.users with role and citizen details)
-- ============================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  neighborhood text not null default '',
  role text not null default 'citizen' check (role in ('citizen', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Keep updated_at current automatically
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Automatically create a 'citizen' profile whenever a user signs up in Supabase Auth.
-- Notice: role is ALWAYS forced to 'citizen' here so signup metadata cannot escalate privileges.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    'citizen'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Prevent non-admin users from modifying their own role column via direct API calls
create or replace function public.prevent_role_self_escalation()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  -- Allow the SQL editor and trusted server to provision the first admin.
  if new.role is distinct from old.role and current_user not in ('postgres', 'service_role') then
    if not exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin'
    ) then
      raise exception 'Only administrators can change user roles.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_role_escalation on public.profiles;
create trigger trg_prevent_role_escalation
  before update on public.profiles
  for each row execute function public.prevent_role_self_escalation();

-- Helper function for RLS policies to check admin status safely
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- ============================================================================
-- 2. REPORTS TABLE (core civic issue records)
-- ============================================================================
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reference_code text unique not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  category text not null check (
    category in (
      'Pothole',
      'Garbage Accumulation',
      'Damaged Road',
      'Overflowing Drain',
      'Broken Streetlight',
      'Water Leakage',
      'Other'
    )
  ),
  description text not null,
  severity text not null default 'Medium' check (
    severity in ('Low', 'Medium', 'High', 'Critical')
  ),
  status text not null default 'Submitted' check (
    status in ('Submitted', 'Under Review', 'In Progress', 'Resolved', 'Rejected')
  ),
  latitude double precision,
  longitude double precision,
  location_label text not null default '',
  image_path text,
  image_url text,
  ai_assisted boolean not null default false,
  ai_confidence numeric(4, 3),
  ai_suggested_category text,
  ai_recommended_action text,
  complaint_text text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_reports_user_id on public.reports(user_id);
create index if not exists idx_reports_status on public.reports(status);
create index if not exists idx_reports_category on public.reports(category);
create index if not exists idx_reports_created_at on public.reports(created_at desc);

drop trigger if exists trg_reports_updated_at on public.reports;
create trigger trg_reports_updated_at
  before update on public.reports
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 3. REPORT STATUS HISTORY TABLE (audit trail of every status transition)
-- ============================================================================
create table if not exists public.report_status_history (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports(id) on delete cascade,
  status text not null check (
    status in ('Submitted', 'Under Review', 'In Progress', 'Resolved', 'Rejected')
  ),
  note text not null default '',
  changed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_status_history_report_id
  on public.report_status_history(report_id, created_at asc);

-- ============================================================================
-- 4. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.reports enable row level security;
alter table public.report_status_history enable row level security;

-- Profiles policies
drop policy if exists "Users can view their own profile" on public.profiles;
create policy "Users can view their own profile"
  on public.profiles for select
  using (auth.uid() = id or public.is_admin());

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Reports policies (citizens access their own reports; admins access all)
drop policy if exists "Users can view own reports or admin all" on public.reports;
create policy "Users can view own reports or admin all"
  on public.reports for select
  using (auth.uid() = user_id or public.is_admin());

-- Report write policies are defined after the optional columns in section 8.

-- Status history policies
drop policy if exists "View status history for accessible reports" on public.report_status_history;
create policy "View status history for accessible reports"
  on public.report_status_history for select
  using (
    public.is_admin()
    or exists (
      select 1 from public.reports r
      where r.id = report_id and r.user_id = auth.uid()
    )
  );

-- ============================================================================
-- 5. SUPABASE STORAGE BUCKET & POLICIES (Phase 3 - Issue Photos)
-- ============================================================================
-- Private bucket ('public = false'): images are served via short-lived signed URLs
-- generated by the Express backend for authorized users.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'issue-photos',
  'issue-photos',
  false,
  5242880, -- 5 MB max
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Authenticated users can upload own issue photos" on storage.objects;
create policy "Authenticated users can upload own issue photos"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'issue-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Owners and admins can read issue photos" on storage.objects;
create policy "Owners and admins can read issue photos"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'issue-photos'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
    )
  );

-- ============================================================================
-- 6. DUPLICATE LINKING SUPPORT (Phase 5 - Admin Duplicate Review)
-- ============================================================================
alter table public.reports
  add column if not exists duplicate_of_id uuid references public.reports(id) on delete set null;

create index if not exists idx_reports_duplicate_of_id
  on public.reports(duplicate_of_id);

-- ============================================================================
-- 7. PERCEPTUAL IMAGE HASHING (Phase 6 - Image Similarity & Intelligence)
-- ============================================================================
alter table public.reports
  add column if not exists image_dhash text;

create index if not exists idx_reports_image_dhash
  on public.reports(image_dhash);

-- 8. Audited report writes. Both the report and its first history event commit
-- together. Later transitions go through the server-only function below.
alter table public.reports add column if not exists resolution_image_path text;
drop policy if exists "Only admins can update report status" on public.reports;
drop policy if exists "Admins or report owner initial submit can insert history" on public.report_status_history;
drop policy if exists "Authenticated users can insert own reports" on public.reports;
create policy "Authenticated users can insert own reports"
  on public.reports for insert to authenticated with check (
    user_id = auth.uid() and status = 'Submitted' and duplicate_of_id is null
    and resolution_image_path is null and image_url is null
    and split_part(image_path, '/', 1) = auth.uid()::text
    and image_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'
  );

create or replace function public.record_submission()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.report_status_history(report_id, status, note, changed_by)
  values (new.id, new.status, 'Report submitted by citizen.', new.user_id);
  return new;
end;
$$;
drop trigger if exists trg_record_submission on public.reports;
create trigger trg_record_submission after insert on public.reports
  for each row execute function public.record_submission();

create or replace function public.review_report(
  p_id uuid, p_admin uuid, p_status text, p_note text,
  p_duplicate uuid, p_set_duplicate boolean, p_photo text default null
) returns jsonb language plpgsql security invoker set search_path = ''
as $$
declare
  item public.reports;
  old_photo text;
  events jsonb;
begin
  if not exists (select 1 from public.profiles where id = p_admin and role = 'admin') then
    raise insufficient_privilege;
  end if;
  select * into item from public.reports where id = p_id for update;
  if not found then return null; end if;
  if exists(select from public.work_orders where report_id=p_id and stage <> 'Closed') then
    raise exception using errcode='PT409', message='Manage dispatched work in Operations.';
  end if;
  if p_status not in ('Resolved','Rejected') then
    delete from public.work_orders where report_id=p_id and stage='Closed';
  end if;
  old_photo := item.resolution_image_path;
  update public.reports set
    status = p_status,
    duplicate_of_id = case when p_set_duplicate then p_duplicate else duplicate_of_id end,
    resolution_image_path = case when p_status = 'Resolved' then coalesce(p_photo, old_photo) end
  where id = p_id returning * into item;

  insert into public.report_status_history(report_id, status, note, changed_by)
  values (p_id, p_status, p_note, p_admin);
  select jsonb_agg(jsonb_build_object('id', id, 'status', status, 'note', note,
    'created_at', created_at) order by created_at) into events
    from public.report_status_history where report_id = p_id;
  return jsonb_build_object('report', to_jsonb(item) || jsonb_build_object('status_history', events),
    'obsolete_photo', case when old_photo is distinct from item.resolution_image_path then old_photo end);
end;
$$;
revoke all on function public.review_report(uuid,uuid,text,text,uuid,boolean,text) from public, anon, authenticated;
grant execute on function public.review_report(uuid,uuid,text,text,uuid,boolean,text) to service_role;

-- 9. Community participation. Express authenticates requests and uses the
-- service role for writes. Realtime can only read the viewer's own inbox.
create table if not exists public.report_votes (
  report_id uuid not null references public.reports(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (report_id, user_id)
);
create index if not exists idx_votes_user on public.report_votes(user_id);

create table if not exists public.report_comments (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists idx_comments_report on public.report_comments(report_id, created_at desc);

create table if not exists public.report_feedback (
  report_id uuid primary key references public.reports(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);
create table if not exists public.report_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  report_id uuid not null references public.reports(id) on delete cascade,
  reference_code text not null,
  title text not null,
  status text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists idx_notifications_recipient
  on public.report_notifications(user_id, created_at desc);

alter table public.report_votes enable row level security;
alter table public.report_comments enable row level security;
alter table public.report_feedback enable row level security;
alter table public.report_notifications enable row level security;
revoke all on public.report_votes, public.report_comments, public.report_feedback,
  public.report_notifications from anon, authenticated;
grant select,insert,update,delete on public.report_votes, public.report_comments,
  public.report_feedback, public.report_notifications to service_role;
grant select on public.report_notifications to authenticated;
drop policy if exists "Read own inbox" on public.report_notifications;
create policy "Read own inbox" on public.report_notifications for select
  to authenticated using (auth.uid() = user_id);
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime'
      and schemaname = 'public' and tablename = 'report_notifications') then
    alter publication supabase_realtime add table public.report_notifications;
  end if;
end;
$$;

create or replace function public.notify_report_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  -- A reopened issue needs a fresh evaluation of the next repair.
  if old.status = 'Resolved' then
    delete from public.report_feedback where report_id = new.id;
  end if;
  insert into public.report_notifications(user_id, report_id, reference_code, title, status)
    select recipient, new.id, new.reference_code, new.title, new.status
    from (select new.user_id as recipient union
          select user_id from public.report_votes where report_id = new.id) subscribers;
  return new;
end;
$$;
drop trigger if exists trg_report_change on public.reports;
create trigger trg_report_change after update of status on public.reports
  for each row when (old.status is distinct from new.status)
  execute function public.notify_report_change();

-- Lock the report while checking eligibility, including concurrent reopenings.
create or replace function public.rate_resolution(
  p_id uuid, p_user uuid, p_rating smallint, p_note text
) returns boolean language plpgsql security invoker set search_path = ''
as $$
begin
  perform 1 from public.reports
    where id = p_id and user_id = p_user and status = 'Resolved' for update;
  if not found then return false; end if;
  insert into public.report_feedback(report_id,user_id,rating,note)
  values (p_id,p_user,p_rating,p_note)
  on conflict (report_id) do update set rating = excluded.rating, note = excluded.note, created_at = now();
  return true;
end;
$$;
revoke all on function public.rate_resolution(uuid,uuid,smallint,text) from public, anon, authenticated;
grant execute on function public.rate_resolution(uuid,uuid,smallint,text) to service_role;

-- Same active category and 150 m radius as the location-based duplicate rule.
create index if not exists idx_active_category_latitude on public.reports(category, latitude)
  where status not in ('Resolved','Rejected');
create or replace function public.nearby_reports(p_lat float8, p_lng float8, p_category text)
returns table(id uuid, reference_code text, title text, status text, distance_m integer)
language sql stable security invoker set search_path = ''
as $$
  with candidates as (
    select r.id, r.reference_code, r.title, r.status,
      12742000 * asin(sqrt(least(1, sin(radians(r.latitude - p_lat)/2)^2
        + cos(radians(p_lat))*cos(radians(r.latitude))*sin(radians(r.longitude - p_lng)/2)^2))) as meters
    from public.reports r
    where r.category = p_category and r.status not in ('Resolved','Rejected')
      and r.latitude between p_lat - 0.00136 and p_lat + 0.00136
      and r.longitude is not null
  )
  select id, reference_code, title, status, round(meters)::integer from candidates
    where meters <= 150 order by meters, id limit 5;
$$;
revoke all on function public.nearby_reports(float8,float8,text) from public, anon, authenticated;
grant execute on function public.nearby_reports(float8,float8,text) to service_role;
-- 10. Municipal operations. Staff data is accessible only through Express.
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('citizen','worker','admin'));
alter table public.reports drop constraint if exists reports_status_check;
alter table public.reports add constraint reports_status_check check
  (status in ('Submitted','Under Review','In Progress','Awaiting Confirmation','Resolved','Rejected'));
alter table public.report_status_history drop constraint if exists report_status_history_status_check;
alter table public.report_status_history add constraint report_status_history_status_check check
  (status in ('Submitted','Under Review','In Progress','Awaiting Confirmation','Resolved','Rejected'));

create table if not exists public.field_staff (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  department text not null check (department in ('Road maintenance','Water supply','Solid waste management',
    'Drainage','Street lighting','General civic services'))
);
create table if not exists public.work_orders (
  report_id uuid primary key references public.reports(id) on delete cascade,
  department text not null,
  worker_id uuid references public.field_staff(user_id) on delete set null,
  due_at timestamptz not null,
  stage text not null check (stage in ('Assigned','Working','Verification','Closed')),
  escalation smallint not null default 0 check (escalation between 0 and 2),
  updated_at timestamptz not null default now()
);
create index if not exists idx_orders_due on public.work_orders(due_at) where stage in ('Assigned','Working');
create index if not exists idx_orders_worker on public.work_orders(worker_id);
alter table public.field_staff enable row level security;
alter table public.work_orders enable row level security;
revoke all on public.field_staff, public.work_orders from anon, authenticated;
grant select,insert,update,delete on public.field_staff, public.work_orders to service_role;

create or replace function public.staff_member(p_id uuid, p_team text)
returns boolean language plpgsql security invoker set search_path = ''
as $$
begin
  perform 1 from public.profiles where id=p_id and role in ('citizen','worker') for update;
  if not found then return false; end if;
  perform 1 from public.field_staff where user_id=p_id for update;
  if exists(select from public.work_orders where worker_id=p_id and stage <> 'Closed') then
    return false;
  end if;
  if p_team is null then
    delete from public.field_staff where user_id=p_id;
    update public.profiles set role='citizen' where id=p_id;
  else
    insert into public.field_staff(user_id,department) values (p_id,p_team)
      on conflict (user_id) do update set department=excluded.department;
    update public.profiles set role='worker' where id=p_id;
  end if;
  return true;
end;
$$;

create or replace function public.change_order(
  p_report uuid, p_actor uuid, p_action text, p_note text, p_worker uuid default null,
  p_due timestamptz default null, p_photo text default null, p_expected timestamptz default null
) returns jsonb language plpgsql security invoker set search_path = ''
as $$
declare
  r public.reports;
  job public.work_orders;
  team text;
  target text;
  event_note text;
  actor_role text;
begin
  select role into actor_role from public.profiles where id=p_actor;
  select * into r from public.reports where id=p_report for update;
  if not found then return null; end if;
  select * into job from public.work_orders where report_id=p_report for update;
  if r.status in ('Resolved','Rejected') or p_expected is distinct from job.updated_at then
    raise exception using errcode='PT409', message='The job changed. Refresh and try again.';
  end if;
  if p_action='assign' and actor_role='admin' then
    if job.stage='Verification' or p_due is null or p_due <= now() or p_worker=r.user_id then
      raise exception using errcode='PT409', message='Use a future deadline and a worker other than the reporter.';
    end if;
    select department into team from public.field_staff where user_id=p_worker for share;
    if team is null then raise exception using errcode='PT409', message='Worker unavailable.'; end if;
    insert into public.work_orders(report_id,department,worker_id,due_at,stage)
      values (p_report,team,p_worker,p_due,'Assigned')
      on conflict (report_id) do update set department=team,worker_id=p_worker,
        due_at=p_due,stage='Assigned',escalation=0,updated_at=now();
    target := 'Under Review';
    event_note := 'Assigned to ' || team || '. Due ' || to_char(p_due at time zone 'UTC','YYYY-MM-DD HH24:MI') || ' UTC.';
    insert into public.report_notifications(user_id,report_id,reference_code,title,status)
      values(p_worker,r.id,r.reference_code,r.title,'Assigned');
  elsif p_action='start' and actor_role='worker' and job.worker_id=p_actor and job.stage='Assigned' then
    update public.work_orders set stage='Working',updated_at=now() where report_id=p_report;
    target := 'In Progress';
    event_note := job.department || ' started work.';
  elsif p_action='finish' and actor_role='worker' and job.worker_id=p_actor and job.stage='Working' and p_photo is not null then
    update public.work_orders set stage='Verification',updated_at=now() where report_id=p_report;
    target := 'Awaiting Confirmation';
    event_note := 'Repair submitted for confirmation. ' || p_note;
  elsif p_action in ('confirm','return') and r.user_id=p_actor and job.stage='Verification' then
    if p_action='confirm' then
      target := 'Resolved';
      event_note := 'Repair confirmed by the reporter.';
      update public.work_orders set stage='Closed',updated_at=now() where report_id=p_report;
    else
      target := 'In Progress';
      event_note := 'Further work requested. ' || p_note;
      update public.work_orders set stage='Working',updated_at=now() where report_id=p_report;
    end if;
    if job.worker_id is not null then
      insert into public.report_notifications(user_id,report_id,reference_code,title,status)
        values(job.worker_id,r.id,r.reference_code,r.title,target);
    end if;
  else
    raise exception using errcode='PT403', message='This action is not available to you at this stage.';
  end if;
  update public.reports set status=target, resolution_image_path=case
    when p_action='finish' then p_photo when p_action='confirm' then r.resolution_image_path end
    where id=p_report;
  insert into public.report_status_history(report_id,status,note,changed_by)
    values (p_report,target,event_note,p_actor);
  return jsonb_build_object('status',target,'obsolete_photo',case when p_action<>'confirm' then r.resolution_image_path end);
end;
$$;

-- Claim each escalation once across simultaneous requests and API instances.
create or replace function public.escalate_orders()
returns void language sql security invoker set search_path = ''
as $$
  with raised as (
    update public.work_orders set escalation=case when due_at<=now()-interval '24 hours' then 2 else 1 end
    where stage in ('Assigned','Working') and due_at<=now()
      and escalation < case when due_at<=now()-interval '24 hours' then 2 else 1 end
    returning report_id,worker_id,escalation
  )
  insert into public.report_notifications(user_id,report_id,reference_code,title,status)
    select p.id,r.id,r.reference_code,r.title,case when j.escalation=2 then 'Escalated · 24h overdue' else 'Overdue' end
    from raised j join public.reports r on r.id=j.report_id
    join public.profiles p on p.role='admin' or p.id=j.worker_id;
$$;
revoke all on function public.staff_member(uuid,text), public.change_order(uuid,uuid,text,text,uuid,timestamptz,text,timestamptz), public.escalate_orders() from public,anon,authenticated;
grant execute on function public.staff_member(uuid,text), public.change_order(uuid,uuid,text,text,uuid,timestamptz,text,timestamptz), public.escalate_orders() to service_role;


-- Phase 11. One snapshot for all departments. Keep reporter review time
-- out of deadline compliance, but include it in total time to closure.
create or replace function public.department_performance(p_days integer)
returns table(department text, active bigint, overdue bigint, awaiting bigint,
  closed bigint, on_time bigint, avg_hours numeric, ratings bigint, avg_rating numeric)
language sql stable security invoker set search_path = ''
as $$
  with jobs as (
    select w.*, r.created_at, f.rating,
      (select max(h.created_at) from public.report_status_history h
       where h.report_id=w.report_id and h.status='Awaiting Confirmation') as proof_at
    from public.work_orders w
    join public.reports r on r.id=w.report_id
    left join public.report_feedback f on f.report_id=w.report_id
    where w.stage <> 'Closed' or p_days=0 or w.updated_at >= now()-make_interval(days => p_days)
  )
  select j.department,
    count(*) filter(where stage in ('Assigned','Working')),
    count(*) filter(where stage in ('Assigned','Working') and due_at <= now()),
    count(*) filter(where stage='Verification'),
    count(*) filter(where stage='Closed'),
    count(*) filter(where stage='Closed' and proof_at <= due_at),
    round(avg(extract(epoch from(updated_at-created_at))/3600) filter(where stage='Closed'), 1),
    count(rating) filter(where stage='Closed'),
    round(avg(rating) filter(where stage='Closed'), 1)
  from jobs j group by j.department order by j.department;
$$;
revoke all on function public.department_performance(integer) from public,anon,authenticated;
grant execute on function public.department_performance(integer) to service_role;

-- Phase 12. Derive progress from current records without storing reward events.
create or replace function public.citizen_impact(p_user uuid)
returns jsonb language sql stable security invoker set search_path = ''
as $$
  with mine as (
    select id,status from public.reports
    where user_id=p_user and status <> 'Rejected' and duplicate_of_id is null
  )
  select jsonb_build_object(
    'reports', count(*),
    'resolved', count(*) filter(where m.status='Resolved'),
    'rated', count(f.report_id) filter(where m.status='Resolved'),
    'supporters', (select count(distinct v.user_id) from public.report_votes v
      join mine x on x.id=v.report_id where v.user_id<>p_user),
    'supported', (select count(*) from public.report_votes v
      join public.reports r on r.id=v.report_id where v.user_id=p_user
      and r.user_id<>p_user and r.status<>'Rejected' and r.duplicate_of_id is null)
  ) from mine m left join public.report_feedback f on f.report_id=m.id and f.user_id=p_user;
$$;
revoke all on function public.citizen_impact(uuid) from public,anon,authenticated;
grant execute on function public.citizen_impact(uuid) to service_role;

-- Phase 14. Only bounded dimensions and counts leave the database.
create or replace function public.transparency_counts(p_days integer)
returns table(category text, status text, department text, total bigint)
language sql stable security invoker set search_path = ''
as $$
  select r.category, r.status, w.department, count(*)
  from public.reports r left join public.work_orders w on w.report_id=r.id
  where r.duplicate_of_id is null and r.status <> 'Rejected'
    and (p_days=0 or r.created_at >= now()-make_interval(days => p_days))
  group by r.category,r.status,w.department
  order by r.category,r.status,w.department;
$$;
revoke all on function public.transparency_counts(integer) from public,anon,authenticated;
grant execute on function public.transparency_counts(integer) to service_role;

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
