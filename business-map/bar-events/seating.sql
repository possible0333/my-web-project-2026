create table public.bar_seating (
 event_date date primary key,
 plan jsonb not null,
 revision integer not null default 1
);
alter table public.bar_seating enable row level security;
revoke all on public.bar_seating from public,anon,authenticated;
grant select on public.bar_seating to authenticated;
create policy bar_seating_read on public.bar_seating for select to authenticated using(true);

create function bar_private.save_seating(p_password text,p_date date,p_revision integer,p_plan jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare n integer; item record; caps jsonb:='{"balcony":14,"black":4,"round":6,"stand":4,"pair":2,"white":10}';
begin
 if auth.uid() is null or public.admin_verify_business_maps(p_password) is distinct from true then
   return jsonb_build_object('error','管理者認証を確認してください');
 end if;
 if p_date is null or jsonb_typeof(p_plan) is distinct from 'object' or octet_length(p_plan::text)>250000 then raise exception '保存内容を確認してください'; end if;
 for item in select * from jsonb_each(p_plan) loop
   if left(item.key,11)<>p_date::text||':' or length(item.key)>300
    or jsonb_typeof(item.value) is distinct from 'object'
    or jsonb_typeof(item.value->'task') is distinct from 'string' or length(item.value->>'task')>80
    or (item.value ? 'role' and (jsonb_typeof(item.value->'role')<>'string' or item.value->>'role' not in ('','kitchen','drinks','kitchen1','drinks1','kitchen2','drinks2')))
    or jsonb_typeof(item.value->'seat') is distinct from 'string'
    or (item.value->>'seat' not in ('','kitchen','drinks','kitchen1','drinks1','kitchen2','drinks2') and not (caps ? (item.value->>'seat')))
    or (item.value->>'seat'='white' and item.value->'confirmed' is distinct from 'true'::jsonb)
    or coalesce(item.value->>'slot','') not in ('A','B','C','D','unset')
    or item.value - array['seat','task','slot','confirmed','role']::text[] <> '{}'::jsonb then
     raise exception '配置または担当を確認してください';
   end if;
   if (coalesce(item.value->>'role','')<>'' or item.value->>'seat' in ('kitchen','drinks','kitchen1','drinks1','kitchen2','drinks2')) and not exists (
    select 1 from public.business_maps m
    cross join lateral jsonb_array_elements(m.schedule_data->'barEvents'->'events') ev
    cross join lateral jsonb_array_elements(ev->'entries') en
    left join public.bar_attendance_overrides o on o.uploader_id=m.user_id and o.event_date=p_date and o.person_id=en->>'personId'
    where m.map_data->>'schema'='bar-events-upload-v1' and ev->>'date'=p_date::text
      and m.user_id::text=split_part(item.key,':',2)
      and item.key=p_date::text||':'||m.user_id::text||':'||(en->>'personId')
      and coalesce(o.patch->>'kind',en->>'kind')='member'
   ) then raise exception 'スタッフは登録済みのメンバーから選んでください';end if;
 end loop;
 if exists(select 1 from jsonb_each(p_plan) group by case when value->>'role' in ('kitchen1','drinks1') then 'CD' when value->>'role' in ('kitchen2','drinks2') then 'AB' when value->>'slot' in ('A','B') then 'AB' when value->>'slot' in ('C','D') then 'CD' else 'unset' end,value->>'seat' having count(*)>(caps->>(value->>'seat'))::int) then raise exception 'テーブルの定員を超えています'; end if;
 if p_revision=0 then
   insert into public.bar_seating(event_date,plan) values(p_date,p_plan) on conflict do nothing returning revision into n;
 else
   update public.bar_seating set plan=p_plan,revision=revision+1 where event_date=p_date and revision=p_revision returning revision into n;
 end if;
 if n is null then return jsonb_build_object('error','他の管理者が保存しました。キャンセルして一覧を更新してください'); end if;
 return jsonb_build_object('revision',n);
end $$;
revoke all on function bar_private.save_seating(text,date,integer,jsonb) from public,anon;
grant execute on function bar_private.save_seating(text,date,integer,jsonb) to authenticated;
create function public.bar_save_seating(p_password text,p_date date,p_revision integer,p_plan jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select bar_private.save_seating(p_password,p_date,p_revision,p_plan);
$$;
revoke all on function public.bar_save_seating(text,date,integer,jsonb) from public,anon;
grant execute on function public.bar_save_seating(text,date,integer,jsonb) to authenticated;