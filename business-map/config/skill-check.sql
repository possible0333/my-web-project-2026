create table public.business_map_skills (
 user_id uuid primary key references public.business_maps(user_id) on delete cascade,
 marketing smallint check (marketing between 0 and 10),
 nat smallint check (nat between 0 and 10),
 supplements smallint check (supplements between 0 and 10),
 art smallint check (art between 0 and 10),
 gh smallint check (gh between 0 and 10),
 xs smallint check (xs between 0 and 10),
 food smallint check (food between 0 and 10),
 detergent smallint check (detergent between 0 and 10),
 water smallint check (water between 0 and 10),
 air smallint check (air between 0 and 10),
 bath smallint check (bath between 0 and 10),
 qcw smallint check (qcw between 0 and 10),
 revision uuid not null default gen_random_uuid(),
 updated_at timestamptz not null default now(),
 updated_by uuid not null default auth.uid()
);
alter table public.business_map_skills enable row level security;
grant select, insert, update on public.business_map_skills to authenticated;
create policy skills_read on public.business_map_skills for select to authenticated using (true);
create policy skills_insert on public.business_map_skills for insert to authenticated with check (
 exists(select 1 from public.business_maps m where m.user_id=business_map_skills.user_id and coalesce(m.map_data->>'schema','') <> 'bar-events-upload-v1')
);
create policy skills_update on public.business_map_skills for update to authenticated using (true) with check (
 exists(select 1 from public.business_maps m where m.user_id=business_map_skills.user_id and coalesce(m.map_data->>'schema','') <> 'bar-events-upload-v1')
);
create function public.stamp_business_map_skills() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 new.revision=gen_random_uuid();
 new.updated_at=now();
 new.updated_by=auth.uid();
 return new;
end; $$;
revoke all on function public.stamp_business_map_skills() from public;
create trigger stamp_skills before insert or update on public.business_map_skills for each row execute function public.stamp_business_map_skills();

revoke all on public.business_map_skills from anon;
revoke all on public.business_map_skills from authenticated;
grant select,insert,update on public.business_map_skills to authenticated;

alter table public.business_map_skills add column economy smallint check (economy between 0 and 10), add column hair smallint check (hair between 0 and 10);
