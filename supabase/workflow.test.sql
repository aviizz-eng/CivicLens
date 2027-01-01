-- Run on a local Supabase instance with psql -v ON_ERROR_STOP=1 after schema.sql.
-- Nothing in this test persists.
begin;
do $$
declare
  citizen uuid := gen_random_uuid();
  reviewer uuid := gen_random_uuid();
  issue uuid := gen_random_uuid();
begin
  insert into auth.users(id, email) values (citizen, citizen || '@example.com'), (reviewer, reviewer || '@example.com');
  update public.profiles set role = 'admin' where id = reviewer;
  insert into public.reports(id,reference_code,user_id,title,category,description)
    values (issue, issue::text, citizen, 'Rollback test', 'Pothole', 'Test report');
  insert into public.report_votes(report_id,user_id) values (issue,citizen);

  if public.citizen_impact(citizen) <> '{"reports":1,"resolved":0,"rated":0,"supported":0,"supporters":0}'::jsonb
  then raise exception 'Self-vote affected impact'; end if;
  if has_function_privilege('authenticated','public.citizen_impact(uuid)','execute')
    or has_function_privilege('anon','public.citizen_impact(uuid)','execute')
  then raise exception 'Direct impact lookup allowed'; end if;

  -- A NULL history note fails after the report update and notification trigger.
  begin
    perform public.review_report(issue, reviewer, 'Resolved', null, null, true, null);
    raise exception 'History constraint was not enforced';
  exception when not_null_violation then
    if sqlerrm not like '%report_status_history%' then raise; end if;
  end;
  if (select status from public.reports where id = issue) <> 'Submitted'
    or (select count(*) from public.report_status_history where report_id = issue) <> 1
    or exists(select from public.report_notifications where report_id = issue)
  then raise exception 'Partial status change survived rollback'; end if;

  perform public.review_report(issue, reviewer, 'Resolved', 'Test complete', null, true, null);
  if (select count(*) from public.report_notifications where report_id = issue) <> 1
  then raise exception 'Owner who also voted should receive one update'; end if;
  perform public.rate_resolution(issue, citizen, 5::smallint, 'Repair confirmed');
  if not exists(select from public.report_feedback where report_id = issue)
  then raise exception 'Missing rating'; end if;
  perform public.review_report(issue, reviewer, 'In Progress', 'Reopened', null, true, null);
  if exists(select from public.report_feedback where report_id = issue)
  then raise exception 'Obsolete feedback retained'; end if;
  if public.citizen_impact(citizen)->>'rated' <> '0'
    or public.citizen_impact(citizen)->>'resolved' <> '0'
  then raise exception 'Reopened issue still counted as rated or resolved'; end if;
  -- A timely submission stays timely even when the citizen confirms later.
  insert into public.work_orders(report_id,department,due_at,stage)
    values(issue,issue::text,now()-interval '1 hour','Closed');
  insert into public.report_status_history(report_id,status,note,created_at,changed_by)
    values(issue,'Awaiting Confirmation','First proof',now()-interval '2 hours',reviewer);
  if not exists(select from public.department_performance(7)
    where department=issue::text and closed=1 and on_time=1 and avg_rating is null)
  then raise exception 'Reporter wait changed compliance'; end if;
  insert into public.report_status_history(report_id,status,note,created_at,changed_by)
    values(issue,'Awaiting Confirmation','Replacement proof',now(),reviewer);
  if not exists(select from public.department_performance(0)
    where department=issue::text and closed=1 and on_time=0)
  then raise exception 'Expected final proof to determine compliance'; end if;
  if has_function_privilege('authenticated','public.department_performance(integer)','execute')
    or has_function_privilege('anon','public.department_performance(integer)','execute')
  then raise exception 'Direct metrics access allowed'; end if;
  if has_function_privilege('authenticated','public.transparency_counts(integer)','execute')
    or has_function_privilege('anon','public.transparency_counts(integer)','execute')
  then raise exception 'Direct transparency RPC access allowed'; end if;
  update public.reports set created_at=now()-interval '8 days' where id=issue;
  if exists(select from public.transparency_counts(7) where department=issue::text)
    or not exists(select from public.transparency_counts(30)
      where department=issue::text and total=1 and status='In Progress')
  then raise exception 'Incorrect submission window'; end if;
  update public.reports set status='Rejected' where id=issue;
  if exists(select from public.transparency_counts(0) where department=issue::text)
  then raise exception 'Rejected report counted'; end if;
end;
$$;
do $$
declare
  reporter uuid := gen_random_uuid();
  watcher uuid := gen_random_uuid();
  item record;
  issue uuid;
begin
  insert into auth.users(id,email) values (reporter,reporter||'@example.com'),(watcher,watcher||'@example.com');
  insert into public.neighborhood_alerts(user_id,latitude,longitude,radius_m,category)
    values(reporter,0,179.999,500,null),(watcher,0,179.999,500,'Pothole');
  for item in select * from (values
    ('Pothole',-179.999,1), ('Pothole',179.990,0), ('Other',179.999,0), ('Pothole',null,0)
  ) cases(category,lng,expected)
  loop
    issue := gen_random_uuid();
    insert into public.reports(id,reference_code,user_id,title,category,description,latitude,longitude)
      values(issue,issue::text,reporter,'Test report',item.category,'Alert test',0,item.lng);
    if (select count(*) from public.report_notifications where report_id=issue and user_id=watcher) <> item.expected
      or exists(select from public.report_notifications where report_id=issue and user_id=reporter)
    then raise exception 'Wrong neighborhood recipients for %',item; end if;
  end loop;
  delete from public.neighborhood_alerts where user_id=watcher;
  issue := gen_random_uuid();
  insert into public.reports(id,reference_code,user_id,title,category,description,latitude,longitude)
    values(issue,issue::text,reporter,'Test report','Pothole','Alert test',0,179.999);
  if exists(select from public.report_notifications where report_id=issue and user_id=watcher)
    or has_table_privilege('authenticated','public.neighborhood_alerts','select')
    or has_table_privilege('anon','public.neighborhood_alerts','select')
  then raise exception 'Alert privacy check failed'; end if;
end;
$$;
rollback;
