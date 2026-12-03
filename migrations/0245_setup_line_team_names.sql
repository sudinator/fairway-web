-- 0245_setup_line_team_names.sql
-- 212.144 (owner, Dec 2): teams are named after their players in the app (212.143 — "Sud/Srinivasan/Sarin/Rathore"; a
-- nickname the organizer gives wins). The players' "you're playing" line, built here on the server, still read the
-- stored placeholder: "Team 2 with Raj and Dev · Group 2". Now:
--   * a team with a nickname: "The Hackers with Raj and Dev · Group 2" (unchanged wording);
--   * a team without one: "Your team with Raj and Dev · Group 2" — the teammates already name it.
-- A stored name is a placeholder (not a nickname) when it is empty, "Team N", "Match N", or one of 212.142's legend
-- defaults "Team <legend>" — the same test as the app's lib/scramble-teams storedName.
--   * team_nickname(text): the nickname, or null for a placeholder. Internal (no grants), like join_names.
--   * game_setup_line: 0244's body with the one line marked "0245".
-- AUTHORIZATION: no grants or policies change; both functions are revoked from public, anon and authenticated (as 0219).
-- Additive. No history rewrite.
-- TESTS: ci/assert-create-game-announce.sql and ci/assert-lowdown.sql (placeholder → "Your team", nickname kept); the
--   fresh-database chain.
begin;

create or replace function public.team_nickname(p_name text) returns text
language sql immutable set search_path = public as $$
  select case
    when p_name is null or btrim(p_name) = '' then null
    when btrim(p_name) ~ '^(Team|Match) [0-9]+$' then null
    when btrim(p_name) ~ '^Team (Hogan|Nicklaus|Palmer|Snead|Jones|Hagen|Sarazen|Nelson|Vardon|Watson|Trevino|Ballesteros|Faldo|Woods|Mickelson|Els|Norman|Casper|Floyd|Miller|Irwin|Stewart|Langer|Woosnam|Olazabal|McIlroy|Spieth|Scheffler|Rahm|Couples|Singh|Price|Thomson|Locke|Morris|Zaharias|Wright|Rawls|Berg|Whitworth|Suggs|Lopez|Sorenstam|Webb|Pak|Ochoa|Inkster|Davies|Ko|Korda)$' then null
    else btrim(p_name)
  end
$$;
revoke all on function public.team_nickname(text) from public, anon, authenticated;

create or replace function public.game_setup_line(p_game uuid, p_player uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare g record; me record; k text; f jsonb; side text; mates text[]; opps text[]; tname text; line text := ''; grp text := ''; pr jsonb; opp text;
begin
  select game_type, teams, pairings, foursomes, scramble_mode into g from games where id = p_game;
  select id, user_id, team, tee_group into me from game_players where id = p_player and game_id = p_game;
  if me.id is null then return ''; end if;
  k := coalesce(me.user_id::text, me.id::text);
  if me.tee_group is not null then grp := 'Group ' || me.tee_group; end if;
  select t->>'name' into tname from jsonb_array_elements(coalesce(g.teams, '[]')) t where t->>'key' = me.team limit 1;
  -- a team / foursome game: who is on my side, and who is on the other
  select x into f from jsonb_array_elements(case when jsonb_typeof(g.foursomes) = 'array' then g.foursomes else '[]' end) x
   where (x->'a') ? k or (x->'b') ? k limit 1;
  if f is not null then
    side := case when (f->'a') ? k then 'a' else 'b' end;
    select array_agg(gp.display_name order by ord) into mates
      from jsonb_array_elements_text(f->side) with ordinality s(key, ord)
      join game_players gp on gp.game_id = p_game and coalesce(gp.user_id::text, gp.id::text) = s.key where s.key <> k;
    select array_agg(gp.display_name order by ord) into opps
      from jsonb_array_elements_text(f->(case side when 'a' then 'b' else 'a' end)) with ordinality s(key, ord)
      join game_players gp on gp.game_id = p_game and coalesce(gp.user_id::text, gp.id::text) = s.key;
    -- 0244: a Lowdown outside the Ryder Cup reads like a one-leaderboard scramble: "Team 3 with Raj and Dev"
    if (g.game_type = 'scramble' and coalesce(g.scramble_mode, 'field') <> 'match')
       or (g.game_type = 'lowdown' and jsonb_array_length(coalesce(f->'b', '[]'::jsonb)) = 0) then
      -- 0245: a team is named after its players in the app; only a nickname the organizer gave is said here
      line := coalesce(public.team_nickname(f->>'name'), 'Your team') || case when mates is not null then ' with ' || public.join_names(mates) else '' end;
    else
      line := concat_ws(', ', tname, case when mates is not null then 'with ' || public.join_names(mates) end,
                        case when opps is not null then 'v ' || array_to_string(opps, ' & ') end);
    end if;
    return concat_ws(' · ', nullif(line, ''), nullif(grp, ''));
  end if;
  -- a matchup game: my opponent
  select x into pr from jsonb_array_elements(coalesce(g.pairings, '[]')) x where x->>'a' = k or x->>'b' = k limit 1;
  if pr is not null then
    select gp.display_name into opp from game_players gp
     where gp.game_id = p_game and coalesce(gp.user_id::text, gp.id::text) = case when pr->>'a' = k then pr->>'b' else pr->>'a' end;
    return concat_ws(' · ', nullif(concat_ws(', ', tname, case when opp is not null then 'v ' || opp end), ''), nullif(grp, ''));
  end if;
  -- everyone for themselves: who is in my group (first names)
  if me.tee_group is null then return coalesce(tname, ''); end if;
  select array_agg(split_part(gp.display_name, ' ', 1) order by gp.created_at, gp.id) into mates
    from game_players gp where gp.game_id = p_game and gp.tee_group = me.tee_group and gp.id <> me.id and not coalesce(gp.no_show, false);
  return grp || case when mates is not null then ' with ' || public.join_names(mates) else '' end;
end $$;
revoke all on function public.game_setup_line(uuid, uuid) from public, anon, authenticated;

select public.record_migration('0245_setup_line_team_names');
commit;
