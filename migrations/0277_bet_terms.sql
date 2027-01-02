-- 0277_bet_terms.sql
-- 212.222 (owner, Jan 1: bring the $75 betting error forward). The bet and the split a game's winnings were posted at are kept with the posted expense. They were only
-- on the screen, so a game posted at $150 opened again at $75, said "Scores changed since posting", told the organizer so, and offered to halve the winnings.
-- save_bet_expense_atomic takes them as p_terms. An app from before this leaves it out and posts as it did. Winnings already posted have none: the app works the amount
-- out from the posted winnings where it can. Nothing already posted changes.
-- AUTHORIZATION: unchanged: the game's organizer or an active club admin, checked first. Same grants, on the new signature.
-- TESTS: ci/assert-bet-terms.sql
-- Safe to run again.
alter table public.expenses add column if not exists bet_terms jsonb;
comment on column public.expenses.bet_terms is 'TGC bet only: {"bet": 150, "split": {"segPct", "secondPct", "firstPct"}} as posted; null for winnings posted before 212.222';

drop function if exists public.save_bet_expense_atomic(uuid,uuid,uuid,uuid,text,integer,jsonb,jsonb);
create or replace function public.save_bet_expense_atomic(
  p_replace_expense uuid,
  p_group uuid,
  p_game uuid,
  p_event uuid,
  p_description text,
  p_amount_cents integer,
  p_payers jsonb,
  p_shares jsonb,
  p_terms jsonb default null
)
returns table(
  id uuid,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_created timestamptz;
  v_sum_payers bigint;
  v_sum_shares bigint;
  v_primary uuid;
  v_game_group uuid;
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode='42501';
  end if;

  if p_amount_cents is null or p_amount_cents <= 0 then
    raise exception 'amount must be positive' using errcode='22023';
  end if;

  if p_terms is not null and (jsonb_typeof(p_terms -> 'bet') is distinct from 'number' or (p_terms ->> 'bet')::numeric <= 0
     or exists (select 1 from unnest(array['segPct', 'secondPct', 'firstPct']) k where jsonb_typeof(p_terms -> 'split' -> k) is distinct from 'number' or (p_terms -> 'split' ->> k)::numeric < 0)) then
    raise exception 'the bet and its split are needed' using errcode='22023';
  end if;

  if nullif(btrim(coalesce(p_description,'')), '') is null then
    raise exception 'description required' using errcode='22023';
  end if;

  if jsonb_typeof(coalesce(p_payers,'[]'::jsonb)) <> 'array'
     or jsonb_array_length(coalesce(p_payers,'[]'::jsonb)) = 0
     or jsonb_typeof(coalesce(p_shares,'[]'::jsonb)) <> 'array'
     or jsonb_array_length(coalesce(p_shares,'[]'::jsonb)) = 0 then
    raise exception 'payers and shares required' using errcode='22023';
  end if;

  select g.group_id
  into v_game_group
  from public.games as g
  where g.id = p_game
  for update;

  if v_game_group is null or v_game_group <> p_group then
    raise exception 'game not found for group' using errcode='P0002';
  end if;

  if not exists (
    select 1
    from public.games as g
    where g.id = p_game
      and g.created_by = auth.uid()
  )
  and not public.is_group_admin(p_group, auth.uid()) then
    raise exception 'game organizer or group admin required' using errcode='42501';
  end if;

  if p_event is not null
     and not exists (
       select 1
       from public.group_events as ge
       where ge.id = p_event
         and ge.group_id = p_group
     ) then
    raise exception 'event not found for group' using errcode='22023';
  end if;

  select coalesce(sum((x->>'paid_cents')::bigint),0)
  into v_sum_payers
  from jsonb_array_elements(p_payers) x;

  select coalesce(sum((x->>'share_cents')::bigint),0)
  into v_sum_shares
  from jsonb_array_elements(p_shares) x;

  if v_sum_payers <> p_amount_cents or v_sum_shares <> p_amount_cents then
    raise exception 'payers and shares must equal amount' using errcode='22023';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_payers) x
    where coalesce((x->>'paid_cents')::integer,0) <= 0
      or ((nullif(x->>'user_id','') is null) = (nullif(x->>'guest_id','') is null))
      or (
        nullif(x->>'user_id','') is not null
        and not public.is_group_member(p_group,(x->>'user_id')::uuid)
      )
      or (
        nullif(x->>'guest_id','') is not null
        and not exists (
          select 1
          from public.group_guests as gg
          where gg.id = (x->>'guest_id')::uuid
            and gg.group_id = p_group
        )
      )
      or (
        nullif(x->>'guest_id','') is not null
        and (
          nullif(x->>'sponsor_user_id','') is null
          or not public.is_group_member(p_group,(x->>'sponsor_user_id')::uuid)
        )
      )
  ) then
    raise exception 'invalid bet payer' using errcode='22023';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_shares) x
    where coalesce((x->>'share_cents')::integer,-1) < 0
      or ((nullif(x->>'user_id','') is null) = (nullif(x->>'guest_id','') is null))
      or (
        nullif(x->>'user_id','') is not null
        and not public.is_group_member(p_group,(x->>'user_id')::uuid)
      )
      or (
        nullif(x->>'guest_id','') is not null
        and not exists (
          select 1
          from public.group_guests as gg
          where gg.id = (x->>'guest_id')::uuid
            and gg.group_id = p_group
        )
      )
      or (
        nullif(x->>'guest_id','') is not null
        and (
          nullif(x->>'sponsor_user_id','') is null
          or not public.is_group_member(p_group,(x->>'sponsor_user_id')::uuid)
        )
      )
  ) then
    raise exception 'invalid bet share' using errcode='22023';
  end if;

  select coalesce(
    (
      select (x->>'user_id')::uuid
      from jsonb_array_elements(p_payers) x
      where nullif(x->>'user_id','') is not null
      limit 1
    ),
    (
      select (x->>'sponsor_user_id')::uuid
      from jsonb_array_elements(p_payers) x
      where nullif(x->>'sponsor_user_id','') is not null
      limit 1
    )
  )
  into v_primary;

  if v_primary is null then
    raise exception 'member payer required' using errcode='22023';
  end if;

  if p_replace_expense is not null then
    perform 1
    from public.expenses as e
    where e.id = p_replace_expense
      and e.group_id = p_group
      and e.source_game_id = p_game
      and e.source_kind = 'tgc_bet'
    for update;

    if not found then
      raise exception 'bet expense not found' using errcode='P0002';
    end if;

    delete from public.expenses as e
    where e.id = p_replace_expense;
  end if;

  insert into public.expenses as e (
    group_id,
    created_by,
    payer_user_id,
    amount_cents,
    description,
    category,
    split_type,
    source_game_id,
    source_kind,
    event_id,
    bet_terms,
    updated_at
  )
  values (
    p_group,
    auth.uid(),
    v_primary,
    p_amount_cents,
    btrim(p_description),
    'bet',
    'custom',
    p_game,
    'tgc_bet',
    p_event,
    p_terms,
    now()
  )
  returning e.id, e.created_at
  into v_id, v_created;

  insert into public.expense_payers (
    expense_id,
    user_id,
    guest_id,
    sponsor_user_id,
    paid_cents
  )
  select
    v_id,
    nullif(x->>'user_id','')::uuid,
    nullif(x->>'guest_id','')::uuid,
    nullif(x->>'sponsor_user_id','')::uuid,
    (x->>'paid_cents')::integer
  from jsonb_array_elements(p_payers) x;

  insert into public.expense_shares (
    expense_id,
    user_id,
    guest_id,
    sponsor_user_id,
    share_cents
  )
  select
    v_id,
    nullif(x->>'user_id','')::uuid,
    nullif(x->>'guest_id','')::uuid,
    nullif(x->>'sponsor_user_id','')::uuid,
    (x->>'share_cents')::integer
  from jsonb_array_elements(p_shares) x;

  return query
  select v_id, v_created;
end
$$;
revoke all on function public.save_bet_expense_atomic(uuid,uuid,uuid,uuid,text,integer,jsonb,jsonb,jsonb) from public, anon;
grant execute on function public.save_bet_expense_atomic(uuid,uuid,uuid,uuid,text,integer,jsonb,jsonb,jsonb) to authenticated, service_role;

select public.record_migration('0277_bet_terms');
