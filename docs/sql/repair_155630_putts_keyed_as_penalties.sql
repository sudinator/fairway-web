-- repair_155630_putts_keyed_as_penalties.sql — ONE-TIME DATA REPAIR (owner, Dec 13 2026). Run once in the Supabase SQL
-- editor. Game 155630 (Colosseum, Francis Byrne, Dec 13): group 2's marker keyed every PUTT count into the penalty box
-- for Ashutosh Rathore, H Parikh and Probir Rao — no putts, a "penalty" of 1–3 on every hole. Group 1 is correct.
-- Moves the numbers to putts (penalties become none, per the 212.148 rule) on the three game cards AND their posted rounds.
-- Strokes are untouched (no match, skins or handicap result changes). Every card change is logged in Score history
-- (score_audit, by "system"). It stops without changing anything if a card no longer looks as it did when read
-- (Dec 13, 4:28 pm): putts already present, or a different number of penalty entries.
begin;

do $$
declare n int;
begin
  -- the three cards: putts all empty, penalties present (as read)
  select count(*) into n from public.game_players
   where game_id = '1f23e550-ea61-4ac9-8900-4875e1581d1c'
     and id in ('7fa971f5-4192-49f0-9d58-070c906ed35b', 'd78d6bf0-b332-4e39-a021-65dddcd313f9', 'b9002d6e-38b8-4496-b9a9-238560214303')
     and not public.jsonb_has_value(putts)
     and (select count(*) from jsonb_array_elements(penalties) x where x <> 'null'::jsonb) = case id
           when '7fa971f5-4192-49f0-9d58-070c906ed35b' then 18   -- Ashutosh
           when 'd78d6bf0-b332-4e39-a021-65dddcd313f9' then 16   -- H Parikh (17 and 18 blank)
           when 'b9002d6e-38b8-4496-b9a9-238560214303' then 18   -- Probir
         end;
  if n <> 3 then raise exception 'STOPPED: the group 2 cards changed since they were read (% of 3 match) — nothing was changed', n; end if;
  -- the three posted rounds: no putts
  select count(*) into n from public.rounds r
   where r.id in ('768f68cc-3882-4a33-856e-ee60cfb8c517', '7a5cde0c-2eb2-46c0-b1fa-5aa3916de590', 'df6268fc-abd0-4cd7-a9fb-6f720237e51b')
     and r.game_id = '1f23e550-ea61-4ac9-8900-4875e1581d1c'
     and not exists (select 1 from public.holes h where h.round_id = r.id and h.putts is not null);
  if n <> 3 then raise exception 'STOPPED: a posted round already has putts (% of 3 match) — nothing was changed', n; end if;
end $$;

-- the game cards: penalties → putts; penalties empty
update public.game_players
   set putts = penalties,
       penalties = (select jsonb_agg('null'::jsonb) from generate_series(1, jsonb_array_length(penalties)))
 where game_id = '1f23e550-ea61-4ac9-8900-4875e1581d1c'
   and id in ('7fa971f5-4192-49f0-9d58-070c906ed35b', 'd78d6bf0-b332-4e39-a021-65dddcd313f9', 'b9002d6e-38b8-4496-b9a9-238560214303');

-- the posted rounds (Ashutosh, H Parikh, Probir): the same move; the 0246 rule then reads penalties as none
update public.holes
   set putts = penalties, penalties = null
 where round_id in ('768f68cc-3882-4a33-856e-ee60cfb8c517', '7a5cde0c-2eb2-46c0-b1fa-5aa3916de590', 'df6268fc-abd0-4cd7-a9fb-6f720237e51b');

-- what it looks like now (check before the commit runs — the whole script is one transaction)
select p.display_name, p.putts, p.penalties from public.game_players p
 where p.game_id = '1f23e550-ea61-4ac9-8900-4875e1581d1c' and p.tee_group = 2 order by 1;

commit;
