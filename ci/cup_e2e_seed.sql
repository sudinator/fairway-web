-- 212.196: the club, ten members (course handicap 0) and one course for lib/cup-e2e.tsx. A scratch database only.
insert into auth.users(id, email) select ('e2e00000-0000-0000-0000-0000000000' || lpad(i::text, 2, '0'))::uuid, 'e2e' || i || '@t.test' from generate_series(1, 12) i;
insert into public.profiles(id, display_name, account_status, is_admin, handicap_index)
select ('e2e00000-0000-0000-0000-0000000000' || lpad(i::text, 2, '0'))::uuid, (array['Amit Sud','Raj Mehta','Nihar Shah','Karan Patel','Sam Lee','Vikram Rao','Bo Li','Lex Rivera','Dev Kapoor','Arjun Nair','Mo Khan','Arun Rao'])[i], 'active', false, 0 from generate_series(1, 12) i
on conflict (id) do update set display_name = excluded.display_name, account_status = 'active', handicap_index = 0;
insert into public.groups(id, name, created_by) values ('e2e00000-0000-0000-0000-00000000c1b0', 'E2E Club', 'e2e00000-0000-0000-0000-000000000001');
insert into public.group_members(group_id, user_id, email, role, status)
select 'e2e00000-0000-0000-0000-00000000c1b0', id, email, case when email = 'e2e1@t.test' then 'admin' else 'member' end, 'active' from auth.users where email like 'e2e%@t.test' on conflict do nothing;
insert into public.favorite_courses(id, user_id, group_id, name, location, vetted, data)
select 'e2e00000-0000-0000-0000-00000000c0c0', 'e2e00000-0000-0000-0000-000000000001', 'e2e00000-0000-0000-0000-00000000c1b0', 'Oak Hollow', 'Livingston, NJ', true,
  jsonb_build_object('name', 'Oak Hollow', 'location', 'Livingston, NJ', 'holes', (select jsonb_agg(jsonb_build_object('n', i, 'par', 4, 'si', i)) from generate_series(1, 18) i),
    'tees', jsonb_build_array(jsonb_build_object('name', 'Blue', 'rating', 72, 'slope', 113, 'par', 72, 'yardages', (select jsonb_agg(380) from generate_series(1, 18)))));
insert into public.group_courses(group_id, course_id) values ('e2e00000-0000-0000-0000-00000000c1b0', 'e2e00000-0000-0000-0000-00000000c0c0') on conflict do nothing;
