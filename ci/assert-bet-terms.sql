-- assert-bet-terms.sql — 0277 (212.222). The bet and split go in with the winnings, are checked, survive a re-post, and an app that leaves them out still posts.
begin;
insert into auth.users(id, email) select ('27700000-0000-0000-0000-0000000000a' || i)::uuid, 'bt' || i || '@bt.test' from generate_series(0, 2) i;
insert into public.profiles(id, display_name, account_status, email) select ('27700000-0000-0000-0000-0000000000a' || i)::uuid, 'Bt ' || i, 'active', 'bt' || i || '@bt.test' from generate_series(0, 2) i
  on conflict (id) do update set display_name = excluded.display_name, account_status = 'active';
insert into public.groups(id, name, created_by) values ('27700000-0000-0000-0000-00000000c1b0', 'Bt Club', '27700000-0000-0000-0000-0000000000a0');
insert into public.group_members(group_id, user_id, email, role, status) select '27700000-0000-0000-0000-00000000c1b0', ('27700000-0000-0000-0000-0000000000a' || i)::uuid, 'bt' || i || '@bt.test', 'member', 'active' from generate_series(0, 2) i;
insert into public.games(id, code, name, course, created_by, group_id, status, game_type, course_par, holes_meta) values ('27701000-0000-0000-0000-000000000001', '277001', 'Bt game', 'Oak', '27700000-0000-0000-0000-0000000000a0', '27700000-0000-0000-0000-00000000c1b0', 'ended', 'stableford', 72, '[]');
do $$
declare x uuid; y uuid; said text; bad jsonb; g constant uuid := '27701000-0000-0000-0000-000000000001'; c constant uuid := '27700000-0000-0000-0000-00000000c1b0';
  pay constant jsonb := '[{"user_id":"27700000-0000-0000-0000-0000000000a0","paid_cents":15000}]'; sh constant jsonb := '[{"user_id":"27700000-0000-0000-0000-0000000000a1","share_cents":15000}]';
  terms constant jsonb := '{"bet":150,"split":{"segPct":0.1,"secondPct":0.2,"firstPct":0.5}}';
begin
  perform set_config('request.jwt.claim.sub', '27700000-0000-0000-0000-0000000000a0', true); perform set_config('request.jwt.claims', '{"sub":"27700000-0000-0000-0000-0000000000a0","role":"authenticated"}', true);
  execute 'set local role authenticated';
  foreach bad in array array['{}', '{"bet":0,"split":{"segPct":0.1,"secondPct":0.2,"firstPct":0.5}}', '{"bet":"150","split":{"segPct":0.1,"secondPct":0.2,"firstPct":0.5}}', '{"bet":150}', '{"bet":150,"split":{"segPct":-0.1,"secondPct":0.2,"firstPct":0.5}}']::jsonb[] loop
    said := null; begin perform public.save_bet_expense_atomic(null, c, g, null, 'Bet', 15000, pay, sh, bad); exception when others then said := sqlerrm; end;
    if said is distinct from 'the bet and its split are needed' then raise exception 'FAIL % was taken: %', bad, coalesce(said, 'posted'); end if;
  end loop;
  select id into x from public.save_bet_expense_atomic(p_replace_expense => null, p_group => c, p_game => g, p_event => null, p_description => 'Bet', p_amount_cents => 15000, p_payers => pay, p_shares => sh, p_terms => terms);
  if (select bet_terms from public.expenses where id = x) is distinct from terms then raise exception 'FAIL the bet was not kept'; end if;
  -- as the app before 212.222 calls it: eight named arguments
  select id into y from public.save_bet_expense_atomic(p_replace_expense => x, p_group => c, p_game => g, p_event => null, p_description => 'Bet', p_amount_cents => 15000, p_payers => pay, p_shares => sh);
  if y is null or (select bet_terms from public.expenses where id = y) is not null or exists (select 1 from public.expenses where id = x) then raise exception 'FAIL an older app re-posts as before'; end if;
  perform set_config('request.jwt.claim.sub', '27700000-0000-0000-0000-0000000000a1', true); perform set_config('request.jwt.claims', '{"sub":"27700000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
  said := null; begin perform public.save_bet_expense_atomic(y, c, g, null, 'Bet', 15000, pay, sh, terms); exception when others then said := sqlerrm; end;
  if said is null or said not like '%organizer or group admin required%' then raise exception 'FAIL a player re-posted: %', said; end if;
  execute 'reset role';
  if has_function_privilege('anon', 'public.save_bet_expense_atomic(uuid,uuid,uuid,uuid,text,integer,jsonb,jsonb,jsonb)', 'execute') then raise exception 'FAIL anon may call it'; end if;
  raise notice 'BET_TERMS_PASS';
end $$;
rollback;
