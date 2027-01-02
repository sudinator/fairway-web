## 212.224.270101 — tee time answers: colour only once chosen (owner, Jan 1; mockup A approved)
**No migration.** Stacks on 212.223.
- **Tee Times list**: In, Out and Maybe look the same until you answer; then yours is green, red or amber with its mark. The gold In read as already answered.
- **The RSVP sheet opens with nothing picked**, and Confirm waits for a choice. It opened with In picked, so a tap on Confirm signed you up.
- **Scramble, team v team: tap a match to see it hole by hole** (owner, Jan 1): both teams' gross and net, the strokes, who won each hole and the match after it, in the card singles use. Your own team comes first. A two-team scramble also shows the running team score, as the other team formats do.
- **Ryder Cup, Add session: the tee times are a list** (mockup B approved) with the day, first tee time, course, how many are playing, your title and the number, in order of play. The phone's dropdown cut the line off. New rule in DISPLAY_RULES (pick controls, 4) and a shared `PickRows`.

## 212.223.270101 — scramble matches off the lower team, one key and one place for stroke marks (owner, Jan 1, from opening four example games)
**No migration.** Stacks on 212.222 (0277 and 0278 first if they haven't run).
- **Scramble, team v team: the lower team plays off 0 and the other gets the difference**, on the hardest holes (USGA Rules of Handicapping, Appendix C). Both teams got their full handicap, so the same extra strokes could fall on easier holes. In a Ryder Cup each match is worked out on its own. A scramble on one leaderboard keeps every team's full handicap. Past scramble matches are worked out again when opened; production had none finished on Jan 1.
- **The scramble card shows the handicap method and the working**: "14.3 × 35% 5.0", the total, the team handicap, and who gets what in the match.
- **The key above a card** (mockup approved): Net score, in words in the scores' own colours; Strokes, each mark by name; Box. The three colour dots are gone. The triangle is "vs opponent" in every match, "team strokes" only in a scramble on one leaderboard.
- **Every card puts the marks in the same place**: triangle top left, square middle left, dot bottom left; a missing one leaves its place empty. Your own card, a solo or finished round, head-to-head, the two-opponent boxes, the score entry pop-up and the public page did it their own way.
- **Strokes panel**: four-ball and alternate shot with two named teams said "Set the matchups to see strokes" with them set.
- A scramble's locked card no longer says the scores were posted to Rounds. Alternate shot no longer says "best net ball".
- **Alternate shot's summary** shows the card's net score. With several matches it ranks the pairs off their full team handicap, and says so.
- Staging's preview of the club's year ("so far") shows only in December. Production never shows it.
- New: docs/sql/staging_scoring_check_games.sql, the four example games.

## 212.222.270101 — the bet that was posted, GHIN's rounding, merging clubs (owner, Jan 1: "yes start on it")
**Two migrations: 0277_bet_terms.sql, then 0278_club_merge_moves_everything.sql**, before the app. Stacks on 212.221.
- **Betting: a game posted at any amount but $75 no longer says "Scores changed since posting".** The bet and split are kept with the posted winnings and the panel opens at them ("Posted to Money ✓ · $150 each"). Before, it went back to $75, told the organizer that a score had changed and offered to re-post at half. Winnings posted before this: the amount is worked out from them when it can be; if a score has changed too, it says to check the bet first.
  - Changing the amount on the screen says "The bet changed since posting", and nobody is told that a score changed. Un-post is always there. A phone left open reads the posting again before it warns.
- **Tee Times list** (owner, Jan 1; mockups approved with his change): in order of date, then first tee-off time; the times and the course large on every card; In, Out and Maybe answered on the card with one tap, then "You're in" with + Guest and Change. Giving up a guest's spot asks first. Full: the button says Join waitlist. Each tee time shows once (an unanswered one was there twice), with a gold border until answered.
  - A Ryder Cup with two or more tee times keeps them together under its name; with one, it's in the list by date. An admin who isn't in the Cup, or not invited, isn't asked for an answer.
- **Each score differential is rounded to a tenth before the best ones are averaged**, as GHIN (Rule 5.1). On production's rounds of Jan 1 one index moves: A Masud, 11.7 to 11.8. Games don't change.
- **Merging two clubs moves everything**: tee times, Ryder Cups, Money, guests, reports, course corrections and history too. They were deleted with the old club, and a club with a played Ryder Cup session couldn't be merged at all. No balance changes; the old club's General Bucket becomes "General (its name)"; a tee time number already used gets the next one. Nobody is told that somebody "joined".
- **Tee time numbers** go on after 99 in a year (27100); the hundredth was refused. The next number also counts tee times the poster can't see (a Ryder Cup's, an invite-only one), so it can't be one already used.
- A test club and a real one can't be merged.
- New: docs/sql/before_merge_check_212221.sql and scripts/compare-before-merge.cjs, what a release moves on production's games and indexes, read only.

## 212.221.270101 — what clicking through the rest of the app found (owner, Jan 1: "lets focus on all the others and fix them")
**Two migrations: 0275_friction_rounds_open.sql, then 0276_side_contest_entries_in_the_game.sql**, before the app. Stacks on 212.220. Money and betting errors are not in it: they are on the Money list (owner: "we will address those later").
- **Ryder Cup, Add session lists only this Cup's own tee times that are still to be played** (owner, Jan 1). It offered every club tee time from two days ago on, invite-only and finished ones too. A tee time whose game exists is never offered, even with a date in the future. To use a club tee time, make it the Cup's first: Tee Times, Edit, "A Cup".
- **Every list BNN asks somebody to choose from was read for what it leaves out** (owner, Jan 1). Three more offered too much:
  - Side contests: a result could be logged for somebody who plays along or didn't turn up, or by an organizer not playing for himself. Not offered, refused by the server (0276), and one logged earlier doesn't count: in the game, the recap, the e-mail or the season.
  - Create a game and Manage Game, a guest's host: the whole club was offered, and an organizer who wasn't playing was the host unless changed. Now the players in the game.
  - Admin, Clubs oversight, Merge into: archived clubs were offered. The question also said only that members, rounds and games move; it now says that tee times, Ryder Cups and Money do not, and are deleted.
- **Save draft waits for the club's members to load.** On a slow signal it saved a game with nobody in it.
- **Joining a game with a code** brings the member's own handicap and the game's tee. He had to type a handicap BNN knew, and if he skipped it he scored off zero. Somebody with no handicap in BNN is still asked.
- **Ryder Cup game, straight to Review**: the Cup's teams and the captains' matchups are there without opening Teams first, and also when the members load slowly or at the second try. It said "8 players aren't on a team yet".
- **Create a game, Review** says "or save it as a draft and finish later"; it said "create now" with that button greyed out.
- **Admin, Player admin, Edit scores**: a round that came from a game shows its scores and opens the game, where Correct scores keeps the result and the round the same. Before, the round changed and the game didn't. A round the member logged himself is edited here as before.
- **Admin, Friction review**: a duplicate or doubled-draft flag opens and can be cleared (0275). It had failed every time since 0092.
- **Admin, Course data**: Update stored course shows the changes first, then asks.
- **Admin, Clubs oversight**: Revoke invites says it is done; a wiped test club is no longer reported in red. "Set as default" and its tag are gone: since 208.0 nobody lands in a default club.
- **A rejected sign-up** isn't told that his rounds and clubs are waiting under another account.
- **When a screen breaks completely** there is a BNN page with Reload, Go to Home, the version and the reason, instead of a white browser page. The public pages have it too, without Go to Home.
- **Go to Home on that page opens Home**, not the game or round that broke; nothing is lost.
- An account that can't come in (rejected, merged, suspended, waiting) doesn't ask to be the scoring phone every 20 seconds.
- "The existing matchup editor is unchanged", a note to a developer, is off the Teams & groups screen.
- **Not changed: a new name stays off games already made.** It was logged as an error; it is the rule since 212.77 (0233), and its test says so.
- Click paths for what had never been pressed (ci/clicks: organizer, money, bets, admin, admin-more, members). flow-money and flow-bets fail on the errors left on the Money list, on purpose.

## 212.220.270101 — "Couldn't load tee times" (owner, Dec 31, 11 p.m.)
**No migration.** Use instead of 212.217 to 212.219.
- **An invite-only tee time took down the whole Tee Times screen.** The list of invited members was sorted by a column it hasn't got, so the database refused it every time and Try again couldn't help. In the app since 212.179 (until 212.207 it failed without a word: nobody shown as invited).
- **A list that can't be read says why**: the signal, the server, or a fault in BNN with its code. It always said "Check your signal".
- **New check in CI** (ci/check_db_columns.cjs): every table and column the app reads, writes, filters or sorts by, and every function it calls with its arguments, must exist in the real database. 1,600 uses and 219 calls; this was the only one wrong.
- **New tool** (ci/clicks/crawl.cjs): opens every screen and presses every control it finds, on a real database, and reports refusals, error messages and crashes. Two click paths for invite-only tee times.

## 212.219.270101 — CI, second try (owner's logs, Dec 31, 10 p.m.)
**No migration. The app is the same as 212.217 and 212.218; only tests changed.**
- assert-cup-tee-times-takeover-resets used a setting only a superuser may change; GitHub's database user isn't one. It switches the one trigger off and on instead.
- club-activity-expansion: "this year" is the Eastern year, as in the app, not the year of the machine's clock.
- Why the run here missed both: it ran as a superuser and on New York time. ci/test_fresh_db_local.sh can now run as Supabase's "postgres" (ci/local_supabase_owner.sql), and everything was run on UTC.

## 212.218.261231 — the New Year's Eve CI failure (owner's log, Dec 31, 9 p.m.)
**No migration. The app is the same as 212.217; only five tests changed.** CI ran at 00:42 on Jan 1, 2027, server time. The app was right (in January it opens the season just finished); the tests had their rounds in the wrong year.
- season-entry-render: rounds in last year too. assert-team-rounds: the year the games were played in. club-activity-expansion: "Season" counts this year's rounds, not always 25. assert-test-club-island: the year and the games by one clock.
- All app tests and database tests were run with the clock on eight dates, from Dec 31, 2026 to Feb 29, 2028, to find the others: CI stops at the first failure. One would have failed from Jan 16 on (team-tags-colosseum: a tee time fixed on Jan 15, 2027).

## 212.217.261231 — Ryder Cup tee times for players only, takeovers without leftovers, and one round reading the same everywhere (owner's list, Dec 31)
**One migration: 0274_cup_tee_times_takeover_resets.sql**, before the app. Contains 212.205 to 212.216 (migrations 0267 to 0273). Staging first; production when the owner says.
- **Ryder Cup tee times take players only.** No guest boxes in the RSVP, one line instead; the database refuses a guest too. A guest from before stays until the organizer removes him.
- **One kind of Ryder Cup tee time.** A club tee time picked for a Cup session becomes the Cup's own, as when it is edited. It asks first and names who comes off; they are told, and so is a member whose guest comes off (0258 took them off without a word). A session that was given a club tee time before this release asks the next time it is saved, until it has a game.
- **Games list**: "Didn't play" where the result goes, for a finished game the viewer wasn't in; "You're not playing" while it is on.
- **Takeover**: when the scorer loses his signal and somebody in the group takes over, the new card stands. The first phone switches to it when it is back, says so once, and what it hadn't sent no longer counts as "not synced" or stops the finish. It is kept in the phone's recovery copy. The first scorer is told, also when a player takes over (it was only the organizer). A correction to an ended game is never treated as a takeover. "Everyone scores their own" is one request now.
- **Resets are in the score history**: one "Scores reset" line with who and when. A scramble's or alternate shot's reset left nothing.
- **Rounds stopped at 10 to 17 holes**: strokes go on their own holes only, out of 18. 15 on twelve holes is 10 strokes; it was 15. Points are what was scored, with the hole count ("22 pts", "12/18 holes"). The round email after nine or twelve holes had put all eighteen holes' strokes on them. Games were not affected. **A handicap differential of a 10 to 17 hole round can go down a little**: the cap on a bad hole is double bogey plus the strokes on that hole, and too many strokes made the cap too high.
- **Season standings** (found by the second scorekeeper): best gross and average points are over 18-hole games only (a nine-hole 41 was "best gross"); average points are at the full handicap, as the note under the table says; two members with the same name no longer share net birdies, segments and standouts.
- **The index**: an average of exactly x.x5 rounds up (it could read a tenth low).
- **The second scorekeeper** now also checks the sixes and nines, the hole-by-hole match card, season standings, personal bests, differentials and the index. New test lib/one-round-every-screen: one round, read by every screen and the email.

## 212.216.261231 — The owner's list of Dec 31: teams said once, Ryder Cup set-up in columns, club admins can fix scores
**Two migrations: 0272_club_admins_fix_scores.sql, then 0273_club_story_at_nine.sql**, before the app. Contains 212.205 to 212.215. Staging first; production when the owner says.
- **The team's name once** instead of after every player: Create Game's Players step (each team under its name; the tee choice is unchanged), the Groups screen (Red on the left of every match, each team under its name in the group cards), Pick my own for a Cup scramble or Lowdown, trifecta's singles choices, and the pickers that already sit under a team's name. It stays where a list mixes both teams and can't be split.
- **Ryder Cup report: a table per team** (mockup B2), and best pairs per team. A Cup Colosseum's standings and team skins stay one ranking, with the team's colour in front of the name and a key above (B1).
- **Ryder Cup session set-up**: "In this round" and "Plays along" are two columns, a checkbox per player with a gold border. Plays along lists only players without a match.
- **Tee time course list**: the club's own courses, A to Z. It still read an old column (the club that FIRST added a course), so Francis Byrne and others were missing. Two courses with one name have their club after it. An older tee time keeps its course. ci/check_course_lists.py fails the build if a screen reads that column again.
- **No course handicaps on tee times** or in the WhatsApp summary: nobody has picked a tee yet. The index stays.
- **Ryder Cup page**: the sign-ups and waitlist show until the session's game is made, then one line with the tee time, then nothing once it's over; the "planned matches" notes go then too.
- **"Need to fix a score?" is one line** until tapped, and isn't shown to somebody already keeping every group's score.
- **Club admins** can take over scoring in their own club's live games, and correct an ended game and post its rounds again (system admins too). They see all of their club's games in the Games list. 0272: scores, stats and the clock only, own club only, checked on every save; the organizer is told when the rounds are posted again.
- **Score history has team scores too** (scramble, alternate shot): they were never logged. Admins who aren't the organizer open it under "Need to fix a score?".
- **Trifecta starts at 90%**, from a Ryder Cup session too (it was 85%, and 100% there). New games only.
- **The club's year story goes out at 9 a.m. Eastern** with Season Wrapped, from Dec 31, 2027 (0273; it was noon). 2026's keeps its noon, whenever the migration is run.
- Found while testing: a tee time with a waitlist read "3 of 2 spots" and "-1 left". Now "2 of 2 spots · 1 on the waitlist" and 0 left.

## 212.215.261231 — Four-ball starts at 90% (owner, Dec 31: "Yes do it")
**No migration.** Contains 212.205 to 212.214 (last migration 0271). Staging first; production when the owner says.
- BNN's four-ball is match play, and USGA's figure for that is 90% (Rules of Handicapping, Appendix C). BNN started it at 85%, which is the four-ball STROKE play figure.
- Only the starting figure for NEW four-ball games: Create Game, a Ryder Cup four-ball session's game, and switching a game to four-ball in Manage Game. The organizer can still change it. Games already made, and saved drafts, keep theirs.
- Trifecta stays 85% (100% when opened from a Ryder Cup session, as before): not decided by the owner.
- **A second safeguard on score saves** (from the pre-merge review). Each save carries a number taken from the clock, and the database ignores one lower than the last from the same phone session. Reopening the app starts a new session, so a clock set back is already harmless there; it could only matter after reopening with no signal. The last number is now kept on the phone too, and an answer of "late" is sent again and never called saved.
- One rule now (`defaultAllowanceFor`, lib/game-create); it was written in three places.
- ci/golden/create-behaviour.json: four-ball's allowance is 90 instead of 85, nothing else.

## 212.214.261231 — Rounds stopped early: a typical finish for the holes not played, and shown (owner, Dec 30 and 31)
**No new migration.** Contains 212.205 to 212.213 (last migration 0271). Staging first; production when the owner says.
- **10 to 17 holes:** each hole not played counts as par plus (course handicap + 3) / 18, then the ordinary 18-hole differential. Owner: "typical round played is 3 strokes worse than your handicap - so 3/18 or 1/6th of a stroke over your handicap for a hole not played". It was net par, which flattered a short round.
- His own round, Jul 10 at Francis Byrne (75 after 15, handicap 19): holes 16 to 18 are 3.7 over par, 90.7 for 18, differential 14.7 (was 14.1).
- GHIN has used an expected score since 2024 as well, but the USGA doesn't publish its figures: BNN's is an estimate, and says so where it is explained.
- Nine holes: unchanged, half of (index + 3) for the nine not played. Fewer than nine: still doesn't count.
- **Shown in four places** (mockups approved): before finishing one's own round short of its holes ("Finish after 15 holes?", also for 9 and for fewer than 9); in "End the game for everyone?" (the game is never estimated, each player's index is); on the round's page; and in "How it's calculated", now two plain steps for 9 to 17 holes. Always strokes over par.
- Only differentials and the BNN index move, for old rounds too. A plus player's short round, which often couldn't be worked out before, now counts. Games, points, matches and nets don't. In the data export, `adjusted_gross` of a short round is now the holes played only.

## 212.213.261230 — Nine holes, the way GHIN does it (owner, Dec 30)
**One migration: 0271_nine_hole_handicaps.sql**, before the app. Contains 212.205 to 212.212. Staging first; production when the owner says, not Dec 29–31.
- **Nine-hole handicaps follow USGA Rule 6.1b**, as GHIN does: half the index to one decimal, then the slope, rating and par of the nine being played, rounded once. BNN halved the
  18-hole handicap, which treats both nines alike. The provider has had front and back ratings since Nov 19 (free plan, confirmed by the owner on Francis Byrne).
- **A tee without them** (any course typed from a scorecard) **is estimated**: the same rule with the 18-hole slope and half of the 18-hole rating and par, rounded once.
- **Every nine-hole game says which was used, and how** (owner: "explain which method was used and why"): "Nine-hole handicaps: official method · How?" in the game, for everyone in it, and
  per player in Manage Game. components/nine-handicap.tsx, lib/nine-holes explainNine.
- **Course editor**: front and back rating and slope on each tee, folded away until wanted. The tee list says which tees have them. The daily provider check fills them in by itself where a tee
  has none and its 18-hole rating and slope agree; a number somebody typed is never replaced.
- **Typos are caught** (owner: "ensure that the numbers entered make intuitive sense"): the two nines' ratings must add up to the 18-hole rating (0.2 either way) and their slopes average its slope
  (1.5); one nine by itself must be within 4 of half the rating and 20 of the slope. What is wrong is said in words, and numbers that fail are never used, by the app or the database.
- **The server decides** (0271): the player's row carries the nine of the game (game_players.nine), set when the tee, course or holes are, so a later edit of the course doesn't move a game under way.
- **A saved nine-hole round could carry one stroke more or less than the game** (index 10.4: played 7, saved 8). It halved an already rounded number. It now saves what the game used.
- **An 18-hole round stopped after nine is a nine-hole round.** Its nine-hole score was compared with the 18-hole rating, which gave differentials of about -20. Read through lib/golf
  handicapView, for games and own rounds, old ones included; nine holes that aren't one full nine don't count toward the index.
  Its strokes, points and handicap are a nine's too. A nine without its own rating is taken at its par plus half of (18-hole rating - par), closer to published nines than half the rating.
- A round on a nine-hole course entered by yourself gets a nine-hole handicap (it got an 18-hole one), and correcting its rating no longer doubles it. Nine-hole games name the nine-hole
  handicap in Replace a player, Refresh from the club and the bell.
- **Individual skins no longer wait for a no-show.** Holes he did play still count.
- Finished nine-hole games read with the new handicaps too, by a stroke at most in nearly all cases; none of production's 29 ended games (Dec 30) was a nine-hole game.
- Left for later: a whole tee group with nothing on hole 1 reads as having started on hole 2.

## 212.212.261230 — The scoring engine against a second scorekeeper (owner, Dec 30)
**One migration: 0270_format_names_in_notices.sql** (wording only), before the app. Contains 212.205 to 212.211. Staging first; production when the owner says, not
Dec 29–31. Owner: "ensure the calculation engine for scoring matches is solid and sound … it cannot fail".
- **The referee** (lib/scoring-referee.ts): a second scorekeeper written from the rules, in exact fractions, importing nothing from the app. Every release scores 66,000
  random games both ways (lib/scoring-referee.test.ts) in every format, with the Ryder Cup's points; any difference fails. The older large suites compare the code with an
  earlier copy of itself: they show that nothing changed, not that it is right.
- **Six faults it found, fixed** (hole by hole in the project doc bugs/scoring-engine-referee.md):
  1. A handicap of exactly a half could round down (9, 10 and 18 in a scramble of three: 6.5, given 6, now 7). .5 goes up, as decided Oct 8.
  2. A scramble's two teams in different tee groups, both starting on the same hole other than 1: holes in the wrong order (new in 212.210).
  3. A scramble being played: the game screen stopped at the first hole left blank, the Ryder Cup's score didn't.
  4. A Colosseum that has ended: a net of 0 or less read as no score, so a match could lose its last hole or its result.
  5. A Lowdown that started on another hole: the last hole counted before every score was in.
  6. Neither player with a score on hole 1, the game ended: the hole was left out, not halved.
- **Individual skins, the game ended, a player blank on a hole** (owner): the others play for that skin. Nobody won it before. Nobody has a score: it carries.
  "Longest carry" no longer counts holes never played.
- Results are worked out from the scores each time, so a past game caught by one of these reads differently now. docs/sql/scoring_check_212212.sql exports past games
  (read only); scripts/compare-scoring.cjs lists what changes.
- **Format names** (owner: "capitalize the c in colosseum"): names from lib/game-create gameTypeLabel where the stored word showed, in Admin analytics, Manage Game, the share card, the public
  Ryder Cup page and the bell. **The public Ryder Cup page showed quarter points as decimals** (4¼ as 4.3); it now writes them as the app does.
- "Team 1 swept all 1 four-ball matches" and "None of the 1 singles…" read as one match; Trifecta says three points in all, not a hole.
- **Known, left as they are** (review): a whole tee group with nothing on hole 1 reads as having started on hole 2; individual skins wait for a player marked no-show while
  the game is on; a nine-hole round posted from a game stores a course handicap rounded twice (0251).
- **The click-through scripts are in the code**: ci/clicks (README there). Not part of the GitHub checks: they need Chrome, a database and a build.

## 212.211.261230 — What clicking through the app found (owner, Dec 30)
**No new migration.** Contains 212.205 to 212.210 (their migrations: 0267, 0268, 0269). Staging first; production when the owner says, not Dec 29–31.
Owner: "scenario testing via various simulated clicks on the app's front end to follow a process end to end". The built app was run in Chrome over a
real local database, one browser per member, along each branch: cancel, change, no signal, a save refused, an answer lost, the app closed and reopened.
- **Ryder Cup scramble and Lowdown: the game now uses the captains' matchups.** Create read them for the other formats; for these two it made its own
  teams, balanced by handicap, though both captains had confirmed. Old (since 212.178). The Teams step now says "The captains' matchups, from the
  Ryder Cup", and a player added later is placed by hand, never by making the teams again.
- **A link or a notification opens the game it names.** With another game under way on the phone, it opened that one instead. Old.
- **A game made from a tee time**: the organizer is in it only if they signed up, and can tick themselves in. They were always added, a fifth in a
  tee time for four, and couldn't be unticked.
- **Cancel this tee time asks first.** One tap cancelled it and told the players, with no way back.
- **Every button that makes matchups or teams for you asks first** (Build balanced matchups, Build balanced matches, Build even groups, Rebalance) when they would replace matchups or teams already set.
- **Skins with carry-overs**: a line meant for old games ("Open Game setup to configure...") showed on every new one. It now says how the game works.
Tests: lib/clicked-through.test.tsx; ci/test_cup_e2e.sh now has the captains choose in a different order from the app's own suggestion and checks
the saved matches are theirs in every format (it had only checked that a game was made, so the wrong teams passed).

## 212.210.261230 — A scramble's teams can go out in their own groups (owner, Dec 30)
**One migration: 0269_scramble_teams_in_their_own_groups.sql**, before the app (after 0267 and 0268). Contains 212.205 to 212.209. Staging first;
production when the owner says, not Dec 29–31.
- **Who plays whom and who goes out together are set apart** (owner: "creating tee groups is separate from creating teams"; mockups 24-26). In a team v
  team scramble each team has its own tee group choice. 2 v 2 shares a foursome, as before; at 3 v 3 and 4 v 4 each team goes out in its own group.
  Picking a full group swaps the two teams. Moving a team never changes its match: before, changing a group in Manage Game made the matches again
  from the groups.
- **Where:** Manage Game, Groups for a Ryder Cup scramble ("Matches and tee groups": the matches, then who goes out together); the Teams step in
  Create and in a club game. Matches and groups are saved in one step.
- **The card:** a group scores its own team. The other team's column is shaded, "view only", and fills in as their scores arrive. The team behind isn't
  "missing scores". The match counts the holes both teams have played and says so.
- **Different starting holes:** the match counts only holes both have played, wherever each started, and is over when the lead is bigger than the holes
  left. The database now works out each team's starting hole on its own when the two are in different groups (0269). A game ended early keeps
  the 212.198 rule: nine holes in common count as they stand, fewer have no result.
- **Still one phone per team:** nobody from the other side is there to check a score (the owner knows; the screen says each team keeps its own).
- A game already set up with six or eight in one group stays that way until its teams are saved again (a nickname or handicap counts).
- **Whoever plays along** stays with the people they ride with when the groups change, and never makes five.
- **Agreed team handicaps** can be entered in Manage Game for a Ryder Cup scramble; before, only in Create.
- **Public scorecard:** "no new scores" looks at each group's own team (0269).
- **Limits:** a shotgun match won early can read "8&7" and later "8&6" as the slower team fills in earlier holes; the winner and the points don't move.
  The organizer shouldn't change such a game's groups from a phone still on an older version: that version makes the matches again from the groups.
- The record of what Manage Game and Create store (ci/assert-structure-behaviour.sql) changed in two of its 39 cases, on purpose: the 4 v 4 scrambles,
  whose eight players are now in two groups instead of one.
Tests: lib/scramble-tee-groups.test.tsx, ci/assert-side-start-hole.sql, four more rounds in ci/test_cup_e2e.sh.

## 212.209.261230 — A score correction can't be undone; club handicap and game handicap (owner, Dec 30)
**One migration: 0268_scores_in_order_and_club_handicaps.sql**, before the app (after 0267). Contains 212.205 to 212.208. Staging first;
production when the owner says, not Dec 29–31.
- **Scores in order.** Scramble and alternate shot sent every tap at once and the database kept whichever landed last, so a 4 could replace the
  5 that corrected it (or the drive tapped right after the score); the answer to the 4 also deleted the phone's copy of the 5. They now wait
  in line like the players' cards. In every format, and in solo rounds, a save is numbered and an older one that turns up late is ignored.
  An unanswered save is given up after 25 seconds so the ones behind it can go. An app that hasn't updated yet still saves, as before.
- **Also closed, found by the independent review:** tapping 5 and then back to a confirmed 4 is sent even if the 5's answer was lost (before, the 5
  could come back); a full phone sends the new score instead of keeping quiet with the old one; the round's end time is sent until it
  lands; a game reopened within seconds of being ended resumes sending; a team score the database can never take says why at Finish and can
  be removed.
- **Limit:** the numbers compare saves from one phone. Two teammates correcting the same hole from two phones: the last to arrive wins.
- **Games and Rounds by year** (owner, Dec 30; mockups 21-23). Games: unfinished ones first, outlined in gold, each with what it is waiting for;
  then finished ones by year, newest first. The newest year is open; earlier years are one line with a count, 20 rows at a time. Rounds the same;
  an unfinished round stays in its own box above the tabs. Start a game and Join with a code are two buttons. An organizer who isn't
  playing now sees the game too.
- **No 1,000-row limit on the Games list.** It asked for every player of every game in one request, which stops at 1,000 rows, so past about 125
  games of 8 some would have been missing. It now reads the club's games in batches and the details only for the rows on show. The guard
  that looks for this read one line at a time and missed it; it now reads the whole statement.
- **"Not synced yet" and Sync now** cover team scores too. Before, a scramble's unsent holes weren't counted, and Finish the group let them go.
- **Who decides a handicap.** The club handicap: the member, a club admin (Clubs, member list: asks first, shows old and new, tells the member) or
  a system admin. A game's handicap: the organizer, for that game only; it never touches a profile. Refresh handicaps ticks what is out of date
  and lists "Set for this game" apart, unticked. Handicaps typed before this release weren't marked, so they still count as out of date.
- **Ryder Cup share link:** a failed turn-off asks the server what is really there and says so in plain words.
- **Club story:** one × at the top right; two were drawn over each other.
Guard: ci/check_score_saves.cjs. Tests: ci/assert-scores-in-order.sql, lib/scores-in-order.test.tsx, lib/club-handicap.test.tsx.

## 212.208.261230 — The red check on 212.207 (Dec 30)
**No migration.** The app is 212.207 unchanged, except for its number.
- ci/test-game-score-recovery.cjs runs the game room's real loading code with stand-ins for what it uses. 212.207 added one (the notice that a game
  couldn't be loaded) and the test didn't have it, so the application check stopped with "setLoadFailed is not defined". The stand-in is added.
- It was missed because the release run covered `npm test` and the guards, not the other steps of `ci:app`. The release run now covers all of them.

## 212.207.261230 — A failed request is always made known (owner, Dec 29–30)
**No migration.** Contains 212.205 and 212.206 (whose migration, 0267, goes first). Staging first; production when the owner says, not Dec 29–31.
- **Lists.** A list that can't be refreshed keeps the last good copy: "Couldn't refresh / This is from 2:14 PM" and Try again. Without a copy:
  "Couldn't load tee times". "Nothing here yet", "No games", "Waiting for approval" and an empty round history appear only after a read
  that worked. While tee times or a Ryder Cup are an old copy, sign-ups can't be changed and a session's game can't be made from them.
- **Saves.** A tap that didn't save says so and the screen goes back. A save the security rules refuse (no error, nothing changed) counts as failed.
- **Announcements.** Results or a final Ryder Cup that didn't reach the players: a notice on the game or the Cup with Send again. It survives
  closing the app. Sending again never tells anyone twice.
- **Share links.** Turning a link off that fails asks the server what is really there, and says if the link still works.
- **Fixed along the way:** a round-summary email could be sent again on the next run when recording it failed; a notification somebody turned
  off could buzz when their settings couldn't be read; a course correction was dropped as "no changes"; Season Wrapped could tell a season with
  no matches; un-posting a bet could miss payments to reverse; an unread bet could be posted twice; saving tee time types after a failed read
  replaced the club's own; deactivating a member could leave them half done.
- **Out on the tee time** (owner, Dec 30): in a game made from a tee time, or a Ryder Cup session linked to one, whoever is Out isn't offered in
  Create game or Add a player; one line names them. That includes the organizer, who was always ticked. Other games list everyone, as before.
- **Courses tab** (owner, Dec 30): a course in the list is one row, without buttons. Tapping it opens the course; Remove from club is there, under Save.
- **Told, not changed:** a handicap an organizer types for another member is used in the game but never reached that member's profile (only the
  member or a system admin may change it). The app now says so.
- **Quiet on purpose**, each with its reason in the code: the activity log, usage counts, last active, the remembered club, a photo or a name that
  falls back, a notice to somebody else when the change itself is saved.
Guard: ci/check_db_errors.cjs (every request in app, components and lib; zero allowed). Tests: lib/failures-shown.test.tsx refuses and drops each
request of 26 screens, one at a time. lib/tee-out.test.tsx.

## 212.206.261230 — The waitlist, courses and tees, and the public pages on a bad signal (owner, Dec 29–30)
**One migration: 0267_waitlist_and_public_details.sql**, before the app. Contains 212.205. Staging first; production when the owner says, not
Dec 29–31.
- **The waitlist isn't playing.** Everyone who answered In counted as in the Ryder Cup field, whatever the number of spots. One rule now, the
  same on the server and every screen (guests take spots): the Cup's field and matchups, Create game, the captain, the reminders, the WhatsApp
  texts and the public Cup page. The Cup lists who waits. A paired player who loses their spot stays in the match, marked, and the game
  can't be set up until it's fixed. A game already made doesn't change.
- **Plays along wins nothing** in individual skins too (nor in an old team Stableford total on the public link).
- **Courses:** tees grouped Men's / Women's, hardest first, wherever one is picked; OUT / IN / TOTAL; one tee edited at a time; labelled buttons;
  deleting asks first; "Scan a scorecard" on the Courses tab. Fixed: after a delete the next tee showed the deleted one's rating.
- **Public pages:** a failed refresh keeps the last scores and, from the second failure, says when they're from. It used to wipe the
  scorecard and line-up, and the Cup said "This link isn't available". The scorecard shows when each group's last score arrived, with a
  notice after 30 minutes without one. The line-up shows each group's tee time and what the format counts.
- **End game:** the buttons always stay on screen; players missing the same things share a row. **The screen stays on** while scoring, until 15
  minutes after the last touch.
Tests: ci/assert-waitlist.sql; lib/waitlist, public-feed, tees-and-finish, plays-along (.test.tsx); lib/cup-e2e.tsx "waitlist" (real database).

## 212.205.261229 — The public links show the app's results (owner, Dec 29)
**No migration.** Built during the freeze: staging any time, production when the owner says, not Dec 29–31.
- **One result per page.** The public scorecard worked the same match out up to three ways. The feed now becomes the app's own game and
  players in one place (lib/live-game), and every figure comes from the functions the game room uses (lib/live-results). The Ryder Cup
  link reads the same matches.
- **Wrong results fixed:** the line under each player in an aggregate four-ball or Trifecta (scored as better ball, sometimes the wrong
  winner); a Colosseum counting somebody who plays along, in the table, the champion and the team score; a Colosseum starting on
  another hole; a singles player's line on nine holes with a calculated handicap; scramble team handicaps on nine holes (this link and
  the Cup's); a team scramble's team score, which always read 0–0; Stableford's order while players are on different holes.
- **Wording:** aggregate and halved ties are named in How it works, "ALT_SHOT" reads ALTERNATE SHOT, ties read T3, whoever plays along
  is marked and has no place, no "wins it with 0 more matches".
- **Also on the scorecard:** a player with two matches sees the strokes of both; whoever plays along on no team, or beside a scramble or
  alternate shot, has his card there; no "All matches in" or "Match tied" before any match has a result; the handicap wording is right
  for alternate shot, agreed or custom scramble handicaps and a Colosseum between two sides.
- **Line-up link, card and copied text:** both matches of a singles player with two; whoever plays along in a scramble; the rating and
  slope the handicaps really use; the format's name; a no-show marked on his partner's and opponents' lines; "Team USA" once; alternate
  shot shows course handicaps and how the side's comes about, not a playing handicap nobody plays off.
- **Deleted rounds** no longer come back into your history (or the admin's round editor) when the first load fails.
- **Jobs:** the production schema guard uses the production environment's own secret; the backup is set for 11:13 p.m. Eastern (12:13 a.m. in summer) and
  named for that evening. **Staging is wiped right after it**, so from about 11:30 p.m. on, not in the small hours.
- APP_RULES rule 8: a failed request is always made known. The rule only; the fixes are 212.207.
Tests: lib/live-page.test.tsx opens the public page in every format and situation and compares what it reads with the app (727 of its
4,688 checks fail on 212.204); lib/cup-e2e.tsx reads the real public feeds. Guards: check_live_page_one_result, check_deleted_rounds_hidden.

## 212.204.261228 — Random scores come with believable stats (owner, Dec 28)
**No migration.** Contains 212.203. App Testing on production, and staging; not Dec 29–31.
- "Random scores for everyone" also fills putts, fairways (hit, left, right), greenside bunkers and penalties for each hole. They are
  worked out from the score, which comes from the player's handicap: shots to the green + putts + penalties always make the score, a
  green hit never has a bunker, a penalty comes only with a bogey or worse, and the worse the hole the more fairways missed.
- A scored hole with no stats gets them, so a game already filled can be filled again. Anything already entered is kept.
- Scramble and alternate shot keep team scores only; nobody has stats of their own there.
Tests: lib/auto-score.test.ts; lib/cup-e2e.tsx "matchups" (what is saved, on the real database).

## 212.203.261228 — Random scores in the App Testing club (owner, Dec 28)
**No migration.** Contains 212.202; migrations 0264–0266 go in before it on production. Not Dec 29–31.
- **"Random scores for everyone"** (Manage Game → Players), until now on staging only, is also there on production for a game in the
  App Testing club: that one club, by its id. No other club can have it, not even one marked as a test club. Checked again before saving.
- **Scores follow the handicap:** each hole is 2 under to 2 over net par, each result equally likely, on the strokes the player gets
  there at the game's allowance (scramble: the team's; alternate shot: the side's). It used to ignore handicaps. Never a hole-in-one.
  Staging uses the same scores. Scores already entered are kept.
- An App Testing game still notifies its players as any game does.
Tests: lib/auto-score.test.ts; lib/cup-e2e.tsx "matchups" (real database: hidden in another club, there in App Testing, what is saved).

## 212.202.261228 — A player with two opponents has two columns (owner, Dec 28)
**No migration.** Contains 212.201; migrations 0264–0266 still go in before it on production. Not Dec 29–31.
- **Cause:** the scoring always gave the lone player of a Trifecta 2 v 1 (and a singles player with a second match) the right strokes in
  each match, but every card looked up only his FIRST opponent, so the second match's strokes and running score were never shown.
- **Group card:** a column per opponent, headed "v Sam" / "v Vikram", with that match's strokes, and net v that opponent in the green
  box and in OUT / IN / TOT. One score fills both. A 2 v 1 is four columns, five with a fourth player. Singles keep his column beside
  each opponent, under the right match number.
- **His own card:** both opponents under every hole, with strokes, net and running score; also in the nine and round totals.
- Details in Results, and the public link, show both matches for a singles player with two.
- Somebody playing along in a match format no longer shows strokes "v opponent" or "off the low"; he has no match.
- Scoring, results and points are untouched. Four-ball 2 v 1 (one match) and Colosseum (full handicaps) keep one column.
Tests: lib/two-opponents.test.tsx (the card's strokes are compared with the ones the match is scored with).

## 212.201.261228 — a test fix so the checks can pass (Dec 28)
**No migration, no app change.** 212.200 with one database test corrected; the app and migrations 0264–0266 are the same.
- The `database` check crashed (signal 11) in ci/assert-matchups-decide.sql: the test called the internal `apply_session_matches` as a
  member, inside text, to see it refused. Supabase's test image crashes on that refusal (supabase/postgres #2366). It now asks the
  catalogue instead.
- The guard for this rule used a hand-kept list and didn't read calls inside text. It now takes the names from the security snapshot
  and reads text too; it fails on the 212.200 test.

## 212.200.261228 — The matchups decide a Cup session's matches; remove a matchup (owner, Dec 28)
**Migration 0266** (after 0264 and 0265; staging, then production, before the code). Contains 212.199 and 212.198. Not Dec 29–31.
- **Cause:** the session kept a match count someone typed. A trifecta down for 6 whose matchups made 9 could not be created, in every
  format but a Colosseum. Now nobody types it: the session form works it out from the two teams (less anyone Out on the tee time),
  the matchups change it, and the game has the last word. Review says what changes and what the Cup total becomes; it never blocks.
- **Points for each match** are still entered per session (a Colosseum starts at ¼), with the session's total shown as they are typed.
- **Remove** on every matchup, with Undo. Players left over play along or aren't playing. A one-sided matchup stops Create: finish or remove.
- A locked schedule lets the count follow the matchups, logged, until that session's first score; points for each match stay locked.
- Removing a session's game puts back the count it had before. A game whose matchups changed later: one tap sets the session to it.
Tests: lib/cup-e2e.tsx "matchups" (real database); ci/assert-matchups-decide.sql; lib/screen-workflow-uneven.test.tsx (more than planned,
trifecta and four-ball); lib/team-tags-colosseum.test.tsx (the form); ci/test-cup-final-fit.cjs (the form and the panel, 320–430 px).

## 212.199.261228 — A Ryder Cup ends and says who won; the Cup report; replace a player (owner, Dec 27)
**Migration 0265** (after 0264; staging, then production, before the code). Contains 212.198, so that zip can be skipped. Not Dec 29–31.
- **The Cup's ending.** With the schedule locked, the Cup is Final when the last session's game ends; reopening one puts it back in
  progress. The Cup page leads with the winner (or shared / retained), the list says Final / In progress / Not started with the score,
  and everyone on the teams is told once, with their own record (type cup_final, push by default; told again only if the result
  changes). Won with sessions left: "has won the Cup", with the points still to play. All played but not locked: a reminder to lock.
  Cups already finished show Final and tell nobody; their public links expire like any finished Cup's (3 days after the last game).
- **Ryder Cup report** on the Cup page: each player's played, won-lost-halved, points; a tap lists their matches; the best pairs.
- **Captains see history** while picking matchups: who partnered or played whom, which day, and how it went. A Colosseum isn't counted.
- **Replace a player** (Manage Game → Players, until the first score): the new player takes the same team, matchup, group and tee
  time with their own handicap; both answers on the tee time follow; both are told unless the game is a draft.
Tests: lib/cup-report.test.tsx; ci/test-cup-final-fit.cjs (a real browser, 320–430 px); ci/assert-cup-final.sql;
ci/assert-replace-player.sql; lib/cup-e2e.tsx "replace" and the finished Cup in every format (real database).

## 212.198.261227 — Unfinished matches count (9+ holes); each group has its tee time, and changes are told (owner, Dec 27)
**Migration 0264** (staging, then production, before the code; after 0258–0263). Not Dec 29–31.
- **A game ended early.** A match with 9 or more holes counts as it stands; fewer has no result and leaves the Cup total. It was not a
  Cup bug: a stopped match counted for nothing everywhere (four-ball read "tied 0–0" at 2 up), except a Colosseum, which counted any.
  Singles, four-ball, trifecta, alternate shot, scramble, Lowdown, Colosseum; the room, recap, records, Cup page, public pages.
  Computed, not stored: past games follow the rule too (docs/sql/early_ended_games.sql lists the games to look at).
- **Matches between groups** use the holes both groups played (a Colosseum player whose group stopped used to lose the rest).
- **The end-game sheet** lists each unfinished match and how it will count. Cup session card: the points taken out.
- **Tee times.** Group 1 has the first time, group 2 the second: group builders, the game room before play, the line-up card, the tee
  time's page. A group past the last time says so.
- **Changed or cancelled tee times** notify (type tee_change, push by default): a Cup's or invite-only one, everyone who can see it but
  those Out; a club one, those In or Maybe. With the player's own group and time once the game has been sent.
Tests: lib/early-end.test.tsx; ci/assert-tee-time-changes.sql; lib/cup-e2e.tsx "stopped early" (seven formats, real database).

## 212.197.261227 — Refresh handicaps from the club (owner, Dec 27)
No migration. A game keeps the handicaps its players had when it was created. Manage Game → Players now has a gold
"↻ Refresh handicaps from the club" button at the top: it compares the game with each member's BNN profile (not GHIN), shows
only the differences (index old → new, course handicap old → new or "stays N"), and saves only the ticked ones. A course
handicap set by hand starts unticked. Guests and members with no club handicap are listed as not checked. Teams, matchups,
groups and flights never move. Players get the usual notice (not while the game is a draft). Off once anyone has a score —
checked again at the server's copy on Update. Review reminds the organizer when a club handicap has moved since setup.
Rules: lib/handicap-refresh. Tests: lib/handicap-refresh.test.tsx; ci/test-refresh-handicaps-fit.cjs (a real browser: the
button and Update are visible without scrolling at 320–430 px); lib/cup-e2e.tsx "refresh" (the real database).

## 212.196.261227 — Every Ryder Cup format tested end to end on a real database; five bugs it found, fixed

Stacks on 212.195. No migration. Owner, Dec 27: "why not do all of the work?"
- **The test** (lib/cup-e2e.tsx, run by ci/test_cup_e2e.sh): the real screens talk through PostgREST (what Supabase runs) to
  a real PostgreSQL with the whole migration chain — row rules, triggers, RPCs, scoring-device claims, one phone and sign-in
  per person. 24 runs: all seven formats with even and uneven sides — sign-ups, captains' pairings, Create from the tee
  time, each group's card kept on its own scorer's phone, the scores read back from the database, Results, End game, the
  tee time closed, the Cup session FINAL, the points against hand-written rules. Plus the organizer taking over a group's card
  mid-round, and Plays along from Manage Game.
- **Trifecta 2 v 1**: the uneven group's three points never reached the Cup (lib/competition); the line-up card left out its
  singles too (lib/lineup).
- **Team Colosseum / team singles**: the groups button built 2 v 2 groups — players left without one, Create stayed off, and a
  singles match could be split across groups.
- **Randomize groups with someone playing along** could leave one contestant alone in a group; riders are now placed after.
- **Scramble**: a player playing along had a card with nowhere to enter a score.
- **Manage Game** said "Setup items remain" for as long as someone played along.
- Pinned in `npm test`: lib/cup-e2e-findings.test.tsx; Randomize groups in lib/screen-workflow-uneven.test.tsx.
- The database run needs PostgREST, so it is NOT part of the GitHub checks: run it before a release.

## 212.195.261227 — Team after every name in group pickers; the Ryder Cup Colosseum can be created again, uneven too

Stacks on 212.194. No migration. Owner, Dec 27 evening (two reports from staging).
- **Colosseum.** Since 212.186 no Ryder Cup Colosseum could be created, even or uneven: Review counted its PAIRINGS (it has
  none), read "0 matches" and switched Create off (sessionMatchesMade asked matchOneStep before Colosseum). Uneven sides had
  more in the way: the Players hint asked for even teams; the session form took one "players a side" number, so 5 v 4 could
  not be planned; and a field bigger than planned blocked. Now: matches = A x B; the hint accepts uneven sides; the form
  takes each side's players (5 v 4 = 20) and reads them back; the session follows the field up as well as down while the Cup
  schedule is open (Review says the points change); a locked schedule can't grow (0262) and Review says what to do.
- **Team after each name.** One shared tag (components/game/team-tag): Create and Manage Game Groups in every team format,
  Cup and club; a club Lowdown shows the Lowdown team; the four-ball / trifecta / alternate shot pickers, riders, Trifecta
  singles and first-driver lists; scramble / Lowdown Pick my own incl. plays-along and no-shows; the captains' panel chips;
  the Cup session's Players step.
- **Rebalance wiped the teams** in a Cup scramble / Lowdown inside Create. Same cause as the missing tag: that draft never
  carried a player's Cup side (212.184 said it was covered; it was not).
- Players hint for uneven singles and four-ball / trifecta 4 v 3 now says how they play instead of asking for even sides.
- Tests: lib/screen-workflow-uneven.test.tsx + 7 Colosseum cases and tag / Rebalance checks in every format (236; the same
  test fails on 212.194 for every Colosseum case); lib/team-tags-colosseum.test.tsx (17); ci/assert-uneven-colosseum.sql.

## 212.194.261227 — Screen-driven workflow test completed: the game room, the closed tee time, the FINAL session

Stacks on 212.193; no migration. Owner, Dec 27: "Complete the test."
- lib/screen-workflow-uneven.test.tsx now runs the whole chain through the screens (113 checks): after Create's save,
  the GAME ROOM boots from it (offline, Amit's primary device) and Amit enters his 18 holes by tapping holes and strokes
  (the hole-skip question answered like a person); Results reads "All matches in" with every match Final (singles
  double-up, singles plays along, four-ball 2 v 1, four-ball plays along). Then, with the game ended: the TEE TIME shows
  GAME COMPLETE, no RSVP/Change, organizer buttons gone, nothing written on open; the CUP PAGE shows the session FINAL,
  Edit schedule hidden, no "needs attention".
- Found and fixed: a game with a player playing along nagged "1 player not yet in a matchup or foursome — Open setup"
  on every open; a plays-along (or no-show) player is in no match by design (components/tournaments).
- Still by hand: Manage Game's "Plays along" after the game exists (server round-trip), the Cup Lowdown / Colosseum
  rooms, and the SQL replay of the recorded panel calls.

## 212.193.261227 — The uneven-sides workflow driven THROUGH THE SCREENS

Stacks on 212.192; no migration. Owner, Dec 27: "we need to revisit the automated tests and ensure each screen works
step by step from the code" — 212.190's logic-level test missed a dead "+ Add a match" button and a missing row.
- lib/screen-workflow-uneven.test.tsx (87 checks). ONE RULE: a step may only do what a person can see on the rendered
  screen — pick an option that is in the dropdown, click a button that is rendered; no state built by hand. Chain for
  singles (double-up; plays along), four-ball 4 v 3 (2 v 1) and 5 v 4 (plays along), trifecta 4 v 3, scramble pairs
  5 v 4, Lowdown pairs 5 v 4, alternate shot 5 v 4: the captains' pairings panel against a fake server that applies the
  SQL's rules (0259/0262/0263, incl. "trailing empty matches are dropped") → both confirm → Create Game from the
  session with the seed the Cup page builds (steps, Along ticks, alternate shot's "tees off first", Review line, the
  one save: every player on a card, plays-along saved, match count) → the Cup engine scores the saved singles game.
  Plus "+ Add a match": the row stays on screen until filled, nothing sent for an empty row. The panel's calls are
  written to .testout-screens/fixtures for a later SQL replay.
- Found and fixed: a Cup scramble / Lowdown session with someone playing along — the Teams step's balanced view said
  nothing about them (no "Along ✓" row); the players list now shows whenever someone plays along or is a no-show
  (components/game/scramble-teams-builder).
- Not yet through the screens: scoring (the engine is run on the screen's own save), the tee time after the game ends,
  the Cup page's FINAL state, Manage Game's "Plays along" after the game exists.

## 212.192.261227 — Pairings panel: the double-up row shows, "+ Add a match" works

Stacks on 212.191; no migration. Owner (staging, Dec 27): singles 3 v 2 showed two rows and "+ Add a match" did nothing.
- Root cause: the panel's row count used the pre-212.191 rule (smaller side) so the third row never appeared, and
  "+ Add a match" sent an empty match the server drops by design (trailing empty matches are removed).
- Fix: rows follow who is in matches (plays-along players don't count); singles with uneven sides shows one row per
  player on the bigger side, so the double-up row is there from the start (lib/cup-pairings suggestedMatches). In every
  format "+ Add a match" keeps its empty row on screen until a player is put in it. No approval beyond the usual
  per-side confirm (none was added in 212.191).
- Tests: lib/cup-pairings.test.tsx (+6: row counts; 3 v 2 panel renders three rows with "(2nd match)" on Blue's slot;
  with one playing along, two rows).

## 212.191.261227 — Singles with uneven sides: one player may play two matches, if the captains agree

Stacks on 212.190. **Migration 0263** (staging, then production, before the code). Owner, Dec 27: "the odd singles
player playing a second match — we should enable in the Ryder Cup as an option if the captains agree."
- Captains' pairings panel: in a singles session with uneven sides, a player on the SMALLER side can be picked for a
  second match ("(2nd match)" in the slot list) — one player, two matches at most; the captains agree by confirming as
  before. The other way out, the odd player playing along, stays. Server rule to match (set_session_pairings): singles
  only, smaller side only, one player, twice at most.
- The hand-off keeps the doubled player's two matches in one group (a threesome); Create Game's matchups rule accepts
  3 v 2 when every bigger-side player is matched (its message names both ways out); the matchups builder offers the
  smaller side's player again, once; "Build groups — two matches each" keeps his two matches together. The Cup engine
  already scores a player in two matches (club singles did) — both count for points; Review reads "3 of 3 planned ✓".
- Four-ball and trifecta 2 v 1 unchanged (owner). Tests: ci/assert-singles-double-up.sql (fresh-db chain);
  lib/cup-pairings.test.tsx (+5), lib/uneven-cup-workflow.test.tsx (+4: 3 v 2 doubled, scored Blue 2–1).

## 212.190.261227 — The uneven Ryder Cup, tested end to end, every format

Stacks on 212.189. No migration; no product change — two tests that now run in the bar and the fresh-database chain
(owner, Dec 27: "an automated workflow test to go through each game type and ensure that in the event of uneven teams
the game can be played and the code handles it properly — start with the Ryder Cup and follow it all the way through").
- lib/uneven-cup-workflow.test.tsx (61 checks): for singles 3 v 2, four-ball 5 v 4, trifecta 5 v 4, alternate shot 5 v 4,
  scramble 5 v 4 (teams of 2), Lowdown 5 v 4 (teams of 2) and Colosseum 4 v 3 — the captains' plan (the odd player must
  be marked plays-along; then complete), the hand-off, Create Game's line-up checks, the rider placed with a group (never
  a fifth on a cart), the Review line (a notice, not a block), and the Cup scoring engine on real hole scores (the rider
  shoots 1s and changes nothing; Red's 4s beat Blue's 5s; the match count is what was made).
- ci/assert-uneven-cup-workflow.sql: the 5 v 4 trifecta on the database — roster, session, captains' plan with the rider
  (who can't then be placed in a match), create_game_complete with the rider on his own card (group 3), the session link
  (the validate trigger accepts a plays-along row), the planned count 9 → 6 logged, scores on every card, the game
  complete, the session final.

## 212.189.261227 — A player playing along always has a card

Stacks on 212.188. No migration. Owner, Dec 27 (a 9-player trifecta, one playing along): "tells me that one player
doesn't have a group even though I have him marked as playing along in his own group. There is also no scoring card for
this player." Cause: the riders picker's "Own group" meant NO tee group — and in the four-ball family the cards are the
groups, so no group = no card, and Setup counted him as ungrouped.
- A rider rides with a group once any groups exist: the builders (balanced matchups, even groups, the Cup plan's groups)
  put them in the smallest group with room, else a group of their own (lib/grouping placeRiders); the riders picker
  offers "Rides with group N" or "Own group (group N+1, their own card)"; Review flags a rider without a group.
- Applies to Create Game (all branches) and Manage Game's builders. Tests: lib/plays-along.test.tsx (+5).

## 212.188.261227 — Lowdown: the match ledger, and groups apart from the teams

Stacks on 212.187. No migration. The owner's items 3 and 4 from the Dec 27 end-to-end test.

- **Lowdown match ledger** (owner: "I cannot see the scores for the opposing team — even though it shows the match play
  score I cannot follow how we got there"). Cause: tapping a match on the Lowdown board opened the viewer's own team card;
  the other team's counted scores appeared nowhere. Now a match opens its ledger — hole by hole, each team's members'
  nets with the counted ones highlighted (best N), ◀ ▶ who won the hole, the running state — with each team's card one
  tap further. The live page shows the same ledger under every match in play (components/game/lowdown-ledger.tsx, one
  engine with the board: lib/lowdown's cards and match).
- **Lowdown groups apart from the teams** (owner: 12 players in a 3 v 3 Lowdown "needs to be 3 foursomes if the course
  won't allow 4 threesomes to go out but there is no way to do this"). Cause: a Lowdown's tee groups were derived from
  its teams like a scramble's ("a team never splits") and no groups editor was offered. A Lowdown is own-ball: a team
  scores from its members' cards wherever they play. Now: Create Game's Teams step gets the groups builder under the
  team builder (free, any 2–4 mix; Build even groups; Start over = each team in its own group again); Manage Game's
  Groups tab is the same free builder for a Lowdown. Scoring unchanged. Scramble untouched.
  Known limit: a Ryder Cup Lowdown's MATCHES (team v team) are set at Create Game / by the captains' plan; Manage Game's
  Groups tab no longer doubles as the match editor for it (it was the 3-v-3-slots builder). Change the matches by
  recreating the game before scoring, as for alternate-shot pairs. Hand-set groups aren't kept in a resumed local draft
  (it falls back to each team in its own group).
- Cold review (independent agent): the ledger read a shotgun start in hole order (wrong hole winners) → rows walk the
  play order, as the singles/Colosseum views do, tested with a start on 2; saving a Lowdown's teams re-derived every
  group → a team edit now only groups players with no group yet; a Cup Lowdown with no matches lost its "build the
  matches" dice → kept when there are none; Setup certified groups as done with none set → done only when everyone is
  grouped; the team builder's own "groups on the course" block hidden for a Lowdown; a re-suggested field drops hand-set
  groups. Not done: the match column uses "2 UP" in the leader's colour (no names); club-Lowdown groups builder doesn't
  tag each player's team; ledger shows all holes (long on a 4 v 4 phone) — next pass.
- Tests: lib/lowdown-ledger.test.tsx (11).

## 212.187.261227 — Feedback from the end-to-end test: closed tee time, final session, who is in a round

Stacks on 212.186. **Migration 0262** (staging, then production, before the code). Three of the owner's five Dec 27 items;
the Lowdown groups step and the Lowdown match ledger (items 3, 4) wait for the next release — scoped and mocked up
("BNN — 212.187 feedback: root causes and fixes").

- **A tee time whose game is complete is closed** (owner: "now that the game is marked complete, the tee time should mark
  this game as such and not allow responses to be editable"). Cause: the freeze was "done AND not an organizer", and the
  server had no end check. Now: GAME COMPLETE banner with the game's name and "Open the game"; responses, guests and the
  waitlist read-only for everyone, organizer included; upsert_tee_time_rsvp refuses; the reminders skip it.
- **A Cup session is final once its game is complete** (owner: "each session should lock once the underlying game has
  been played and marked complete"). Cause: the only lock was the manual schedule-wide one. Now a trigger freezes the
  session row (format, name, order, date, points, planned matches, tee time, game link, team sizes) and refuses its
  deletion while the linked game's status is 'ended'; set_session_actual_matches refuses too. The lock follows the game:
  reopening the game unfreezes the session. The Cup page shows FINAL on the session and drops Edit schedule. The
  schedule-wide Review & lock / Reopen are unchanged.
- **Captains' pairings panel, uneven sessions** (owner: a 5 v 4 trifecta — "I cannot choose playing along in the Ryder
  Cup set up screen; it expects all 12 players instead of just 9"). (a) Plays along for every format — the panel's
  PLAYS ALONG buttons were alternate-shot-only (the server never limited it); checkPlan now treats an unplaced player
  the same way in every format: pair them or mark them as playing along. (b) A session with no tee time has an
  IN THIS ROUND list (captains or the organizer tick who is playing; competition_session_pairings.absent, set_session_absent —
  refused when the session has a tee time, or for a player placed in a match; marking someone out also takes them off
  plays-along). The field everywhere (panel, Create Game, live page) is the roster minus the absent.
- Cold review (independent agent, no P1): the organizer's Mark in/out, In/Out and Move up stayed live on a closed tee
  time → gated, and the server's own message shows; direct table writes on a closed tee time → a trigger on
  tee_time_rsvps refuses them; set_session_pairings / set_session_play_along → refuse a player ticked out of the round;
  the live Cup page shows "not playing" only for sessions without a tee time; "Setup needs attention" no longer nags a
  final session; the SQL test's last assertion proved the wrong thing → fixed, plus the cascade-delete case pinned.
- Tests: ci/assert-session-final.sql (fresh-db chain); lib/cup-pairings.test.tsx (+4). Security contract: one new RPC.

## 212.186.261227 — Plays along: a side one short, before or after the game exists

Stacks on 212.185. **Migration 0261** (staging, then production, before the code).

Owner, Dec 27, after seeing that an uneven field (6 v 5 after a drop-out) blocked Create in singles, alternate shot, Colosseum
and scramble/Lowdown ("5 matches — the session planned 6"): "we need the ability to pick a player that will sit out and
whose scores won't count, even though they will play the round and keep their score on the group card … even if the
schedule is locked, things can happen where players don't show up."

- **Plays along** — a player status (game_players.plays_along). On the course, in any group or none, keeping a full
  card; the round posts to their own history and handicap. They count for nothing in the contest: no match, no team
  score, out of the Colosseum field (scores or not), out of season standings and the recap, in no four-ball side,
  alternate-shot pair or scramble team. Tagged PLAYS ALONG on the card, the group list and the lineup.
- **Where it's set** — Create Game: a square "Along" toggle after each name in the team editor (singles, four-ball
  family) and the scramble/Lowdown team builder; when the game comes from a Cup session, whoever the captains' plan left
  out of the matches (plays along / sits out) arrives already ticked and IN the game (they used to be dropped). Manage
  Game: "Plays along" beside No-show on each player; turning it on after the game exists drops their match — the
  stranded opponent plays along too, or, when each side has a stranded player, the two are offered to each other as a
  new match (one tap). No-show stays what it is: not on the course, no card.
- **The planned-match line** — fewer matches than planned is a gold notice, not a block ("5 matches — the session
  planned 6; creating the game sets it to 5 (Vikram plays along)"); more than planned still blocks. On Create, and when
  someone is marked plays-along later, the session's planned count is set to the matches actually made through
  `set_session_actual_matches` — logged in the Cup's schedule events with who, when, old → new and the reason, and
  allowed while the schedule is LOCKED (down only; the lock refuses everything else). Points available and the clinch
  maths follow. The Cup page shows the last two changes under the session.
- Checks that skip a plays-along player: matchups (team singles equal sides), groups (they count for the 4-a-cart cap, not
  the 2 floor, and need no group), the four-ball family's derived units, the Review lines, balance-by-handicap.
- Server: setup-lock and non-organizer guards treat plays_along as no_show (organizer only; frozen on an ended game);
  get_live_scorecard / get_live_lineup / get_live_competition send it; `competition_schedule_events` gains
  action 'matches_adjusted' + session_id/old_count/new_count. Security contract updated (one new RPC, authenticated).
- Groups: a plays-along player rides with any group — a "Rides with group N" picker under PLAYS ALONG in the team-groups
  builder, their own unit in the match-play groups builder; the auto-builders (balanced matchups, even groups, Cup
  scramble teams) leave them where they are. Once scoring has started, a player already in a matchup or group can only
  be marked No-show (the server freezes matchups and groups then); the policy says so.
- Cold review (independent agent): P1 "plays-along player couldn't be put on a group card" → the riders picker above;
  P2 "toggle after scoring hit the server's frozen-matchups guard" → blocked in the policy, flag written before structure;
  P2 "scramble/Lowdown Cup sessions lost the plan's play-along" → one seeding effect for every format; P2 auto-builders;
  P2 Stableford/stroke leaderboard ranked them → filtered; game-row text "Played along"; re-pair ignores team-less players
  and clears alternate-shot first drivers; draftAlong reset on format change / start fresh; SQL test covers the linked
  game's organizer. Not unit-tested: the Manage Game re-pair flow (inline in tournaments.tsx) — exercise it on staging.
- Tests: ci/assert-plays-along.sql (fresh-db chain); lib/plays-along.test.tsx (23).

## 212.185.261227 — The team after every name when building groups and matchups; Cup Review counts every format

Stacks on 212.183 (212.184 was cut and superseded before upload — same content minus the four-ball fix below). No migration. Owner, Dec 27 (after the Cup flow worked end to end): "for team matches when assigning groups put the team name after each player so it is easier to create groups — all formats where teams are playing, Ryder Cup or not."

- **Groups builder** (four-ball, alternate shot, trifecta, match play groups; Create Game and Manage Game): each player's team name follows the name in the team's colour — on the unit rows ("Amit Sud RED"), on both players of a match unit ("Amit Sud RED v Mo BLUE"), and in each group card's member list.
- **Scramble / Lowdown team builder**: the Cup side after the name in the player list.
- **Matchups builder** (match play, skins teams): "· Red" after the name in each side's picker.
Any game with two teams gets it, Cup or club.
- **Cup Colosseum could not be created** (owner, 10:43): Review said "0 matches — the session planned 36" because the planned-match check counted pairings, which Colosseum doesn't have. It now counts A × B (every player on one side v every player on the other), so 6 v 6 reads "36 of 36 planned ✓".
- Checked the same line for every session format (owner, 10:56): four-ball/trifecta counted only exact 2 v 2 groups, so a 2 v 1 group (uneven sides, allowed since 212.178) was missed and would block Create the same way. Now every group with players on both sides counts. Singles, scramble, Lowdown, alternate shot were already right.

## 212.183.261227 — A Cup tee time with no session never makes a club game

Stacks on 212.182. No migration. Owner, Dec 27 morning: started from a Cup tee time, created a Colosseum, and got the club's Teams step ("Team 1 / Team 2", everyone "no team yet"). That screen is the club path — it appears only when the tee time is marked for the Cup but **not yet picked by a Cup session**, so the Cup hand-off (212.180) had nothing to hand off to and the old club Create game showed. Now a Cup tee time without a session shows "This tee time is for <Cup> but isn't a session yet — in the Cup, add a session and pick it under FROM A TEE TIME" with Open the Cup ›, and no club create. Also: on a Cup session's Teams step the sides are re-applied from the roster even over a resumed draft (nobody can be "no team yet").

The order, once more: Cup + roster → tee time for the Cup → sign-ups → Cup → add session FROM A TEE TIME → (captains' pairings) → Create the Cup session's game (from the tee time or the session).

## 212.182.261227 — Cup session game: roster players addable; Cup teams always carried

(212.181 was cut twice on Dec 26/27 with the same number; this is the second cut, renumbered — one version, one name.)

Stacks on 212.180 (same day; 180 was not uploaded). No migration. Owner: "if people have not yet RSVP'd and the sign-up has concluded I can still add players to the game." A Cup session's Create Game now lists the **Cup's roster** (not the whole club) with the sign-ups preselected; anyone on the roster can be ticked on — they join on their team (`GameSeed.rosterIds`; participant teams cover the whole roster). The server still refuses anyone outside the roster (0142). Same from the Cup's own "Set up this session's game". Before creating, the organizer can also answer for people under NOT RESPONDED on the tee time.

Also (owner, Dec 27, a Cup Colosseum from a tee time opened on Teams showing "Team 1 / Team 2" with nobody assigned): a Cup session's game **always** carries the Cup's two team names and sides-on at create (`buildCreatePayload` reads them from the seed, not from the form state), a resumed setup draft can no longer override them, and a Cup Colosseum lands on the game overview after create (its teams are the roster's; nothing to assign) instead of the Teams tab.

## 212.180.261226 — Scan a scorecard to add a course

Stacks on 212.179. **No migration.** Uses the existing `GEMINI_API_KEY` (round analysis, 0123) — nothing new in Vercel. Optional env: `GEMINI_SCAN_USER_DAILY_LIMIT` (default 2), `GEMINI_SCAN_DAILY_LIMIT` (default 100). Mockups: "BNN — Scorecard scan to course" page (Oak Quarry example).

**Owner, Dec 26: "to add courses that are not a part of the golf course API … upload a picture of a scorecard and that data is then captured to create a course in the app". Decisions: any member, saved to their club; 18 holes par + stroke index and one tee with rating/slope required, anything missing flagged; printed totals must match before saving.**

- **Round setup → 📷 Scan a scorecard** (next to "Add a course manually"): take a photo, choose photos or a PDF (up to 4; photos are shrunk on the phone to ≤1800 px, PDFs ≤3 MB; nothing is stored). "Read the scorecard" → `POST /api/courses/scan` → Gemini (flash, temperature 0, JSON) reads the card into the ScanResult contract (lib/scorecard-scan: facility, layout, location, 18 pars, stroke index, a second forward index when printed, each tee's rating/slope — and women's pair when printed — 18 yardages and the printed OUT/IN/TOT). Daily cap through `bump_ai_usage('scorecard')`.
- **Review** before anything is saved: a scorecard-shaped grid (par, stroke index, each tee's yardages, forward index), every cell editable; read totals with the card's printed totals under them; amber = the reader was unsure, red = missing; tees editable (rating/slope, women's pair, add/remove). **Checks**: missing cells, stroke index 1–18 once (both indexes), front/back/18 par and yardage totals against the printed ones — any of these blocks "Use this course"; a women's-only tee, unreadable yardages and the card's own notes are warnings.
- **Save**: the checked scan becomes a Course in the directory's shape — a tee with a women's pair becomes its own "(W)" tee (as the API's do), holes carry par + the main stroke index, the forward index is kept as `siForward`, `source: "scorecard · checked by <name>"` — then goes through the normal save (favorite_courses + club link, dedup by name/facility/location) and is picked for the round.
- lib/gemini-models (model discovery shared with the new route; analyze-round keeps its copy).

**Also, from the owner's staging run of 178/179 (Dec 26 evening):**
- **A Cup round's game can be made from the tee time, with the teams recognised.** "Create game from this tee time" on a tee time that feeds a Cup session let the organizer pick the whole club and then asked for teams — the tee time knew nothing of the roster. Owner: "the tee time sets the players for the round, and a game created from that round carries the players and responses forward to build a game for the Ryder Cup session … with the teams recognised". Now that tee time shows "This round is a Ryder Cup session" with **Create the Cup session's game from this tee time**: the sign-ups who are In are the field, the Cup's roster gives each player's team, the captains' pairings (if set in the Cup) become the groups and play-along/sit-out players are left out, the session gives the format, name and points — exactly the seed the Cup's own "Set up this session's game" builds. "Open the Cup ›" (Games → Ryder Cup → that Cup) is beside it for the pairings. (home/tournaments: `openCupId` handoff; `onSpawnGame` now takes a full GameSeed.)
- **Cup TEAMS card**: the two teams stack on a phone (side by side only when there is room — the fixed two-column grid overflowed the width); names never clip; one **CAPTAIN** select per team replaces the "Set captain" pill against every name.
- Simulating sign-ups on staging: the poster or a club admin can answer for anyone under NOT RESPONDED (In / Out buttons) — that was already there.

**Cold review (one P1, fixed):** the Cup handoff id wasn't cleared on leaving the Games tab, so every later Games entry (Open game from Profile/Rounds, resume) landed on the Cup — cleared with the other handoff state. Also: the tee-time Cup button is shown only to who can link the session (the Cup's organizer or a club admin — the tee-time poster alone would have had the game deleted on the failed link); an unfinished pairings plan now asks before leaving players out, same as the Cup's button; a session that already has a game offers "Open the session's game"; printed "card" totals are editable in the review (a misread total no longer forces a wrong hole value); review edits are re-bounded; a women's-only rated tee counts as rated; a half-read forward index must be finished or removed; HEIC/corrupt photos get a plain message; a 4 MB check before upload; the daily limit comes from the server's constant; `maxDuration` on the route; the captain select is disabled while a change saves.

**Tests:** lib/scorecard-scan.test.tsx (24, the Oak Quarry card as fixture: parse + bounds, all checks pass on the real card, wrong par / missing SI / duplicate SI / wrong yardage / no rated tee each caught, → Course with (W) tees, the review grid and its flags).

## 212.179.261226 — Tee Times (Release C): invite-only tee times, invite more / open up, tee time types per club

Stacks on 212.178. **Migration 0260** (`0260_tee_invites_kinds.sql`): staging first, then production, before the code. No data change (existing "Scheduled" tee times keep their key and now read "Club game"). Mockups: "BNN — Release C mockups" page (Dec 26) and the design canvas, boards 5–7.

**Owner, Dec 26: "create a tee time and invite certain people from the club — a selective invite"; "the ability to invite more people should always be there — I invite 8 people first and then open it up to others if some can't make it"; "Scheduled, Major, Friendly doesn't always apply … customizable for each club, done by the admin"; "list the names with the avatars as a list (sorted alphabetically)"; "we should be able to select what is default, perhaps make Club Game as a default to start"; "my name in black … hard to read on a green background".**

- **Who's it for** on a new or edited tee time: **Whole club / 🏆 A Cup / Invite only**. Invite only shows the club's members as an alphabetical avatar list (tap to tick; Select all / Clear). Posting notifies the invited alone ("Post #2711 · notice goes to the 8"). `tee_times.invite_only`, `tee_time_invites`; visibility through `tee_time_visible_to` / `tee_time_readable_to` (the invited, the poster, club admins); the RSVP RPC, deadline reminders and policies follow. Switching an existing tee time to invite-only drops the RSVPs of the uninvited (as switching to a Cup does).
- **Invite more… / Open to the whole club** stay on the tee time for the poster or an admin until it has passed. Invite more lists the not-yet-invited; the newly invited get the notice then, everyone already invited keeps their response (`invite_tee_time_members`). Open to the club turns it into an ordinary club tee time, responses kept, the rest of the club told once (`open_tee_time_to_club`). The tee time shows "✉ Invite only · 8 invited" (list and detail) and an **Invited** list with each person's response; "Not responded" counts only the invited.
- **Tee time types per club** — Club settings (admins): rename, colour (six readable badge pairs), reorder, remove, add (up to six), and tap the circle to make one the default (pre-selected on a new tee time). Every club starts with **Club game (default)**, Major, Friendly. A type an upcoming tee time uses can't be removed; renaming renames it on every tee time (the label is looked up by key). `groups.tee_kinds`, `set_group_tee_kinds`; lib/tee-kinds.
- **Sign-up rows**: names and index were near-black on the green card; now cream and sage. Section headers on the Tee Times screen in caps (NEEDS YOUR RESPONSE, IN — 1 OF 12 SPOTS, MAYBE, OUT, INVITED, NOT RESPONDED), as ALL UPCOMING already was.

**Cold review (one P1, fixed):** switching an existing club tee time to invite-only flipped the flag before the invites existed, so the trigger would have dropped everyone's RSVPs — the invite RPC now takes `p_make_invite_only`: invites in first, then the flag, and the CI test covers it (an invited member's RSVP survives, an uninvited one is dropped, nobody is re-told). Also: a create whose invites fail no longer leaves the form open (a second tap would have posted twice) — it closes, keeps the tee time and says to use Invite more; editing an invite-only tee time back to the whole club goes through `open_tee_time_to_club` so the rest of the club is told; a tee time that feeds a Cup session can't change audience; opening a past/cancelled tee time refused; a poster who left the club no longer reads old tee times; a 'scheduled' tee time whose club dropped that key reads "Club game", never today's default; the new-player sign-up link is hidden on invite-only tee times; a resumed draft naming someone who left is filtered; the 0258 helpers are dropped.

**Tests:** ci/assert-tee-invites-kinds.sql (posting an invite-only tee time notifies nobody; inviting notifies the new people once; who sees it; RSVP by the invited only, in the RPC and by insert; only poster/admin invites, members only; deadline reminder audience; open to the club notifies the rest once and keeps RSVPs; back to invite-only drops the uninvited RSVP; types: admin only, one default, known colours, unique keys, a key in use can't be removed, null restores the built-ins); lib/tee-kinds.test.tsx (22: defaults, lookups, key generation, validation, the picker). Fresh-db chain through 0260.

## 212.178.261226 — Trip sign-ups (Release B): the captains' pairings, seeded into the game, on the live Cup page

Stacks on 212.177. **Migration 0259** (`0259_cup_pairings.sql`): staging first, then production, before the code. No data change. Mockups: canvas "Trip sign-ups to Cup matchups — mockups", Pairings board.

**Owner, Dec 26: "the captains will decide the players and match ups for each round"; uneven fields: "the odd player gets matched up against another player if possible — so one player might face off against 2 from the opposing team. if its a format where even players are required then the extra player will not count towards the team score"; "a summary page for the trip — somewhere all members can open and see all the games and matchups".**

- **Pairings on a session card** (before its game exists; not Colosseum) — each captain fills their OWN side's slots, match by match, from their players who are **in** on the session's tee time (the whole team when the session has no tee time); the other side is read-only names. The organizer or a club admin edits either side. "Confirm Red's side" per captain; any change to a side clears that side's confirmation. Status: "Red confirmed · Blue pending". "＋ Add a match" for more. Table `competition_session_pairings` (one row per session: `matches` [{n,a[],b[]}], `play_along`, per-side `*_confirmed_at`); RPCs `set_session_pairings(session, side, slots)`, `confirm_session_pairings`, `set_session_play_along`; `is_cup_captain(competition, side, user)`. Server checks: own side (or manager), roster side, in the field, no duplicates, ≤ 4 a side, frozen once the session's game exists.
- **Uneven sides, by format** (lib/cup-pairings): four-ball and trifecta — one player takes on two, the match is seeded **1 v 2** and the app scores it (the 2-v-1 foursome 212.1xx already supports); alternate shot — pairs only, the extra player is marked **"plays along, not scored"** and is left out of the game; singles — one v one, the odd player **sits out** (Create Game needs equal sides). The panel names what is still wrong ("Not placed: Vik — pair them or mark them as playing along", "Match 2: at most 1 a side").
- **Seeding the game** — "Set up this session's game with the pairings": the plan becomes the Create Game line-up — a tee group per match (the four-ball family's foursomes follow), singles pairings by player, play-along and sitting-out players left out of the game's players. The organizer can still set it up before both captains confirm (the button says so) and can re-group on the lineup page as before. `GameSeed.lineup`; components/tournaments.tsx applies it once when the draft starts.
- **Live Cup page** (`/live/cup/[token]`, and the in-app Cup) — a session without a game now shows the captains' planned matches by name, "Planned by the captains, both confirmed", who plays along and who sits out; before any plan, how many have signed up and the course. `get_live_competition` (0259) adds per-session `tee_time`, `field` and `plan`, and `is_captain` per player.
- **A Cup tee time's field is the roster** (owner, Dec 26: "it should limit the field for the applicable sign ups") — on a trip tee time, "Not responded", the reminder count and the captain picker count only the Cup's roster, never the whole club (components/tee-times.tsx `fieldFor`).
- **Tee Times list** (owner, Dec 26): ALL UPCOMING in caps; tee times picked for a Ryder Cup are grouped under the Cup's name inside it, the club's own under the club's name after them.
- **Tee Times colours** (owner: "they are not always visible") — the In / Maybe / Out accents were dark green, amber and red on green cards (1.4–4:1, "In" near invisible); now light accents (≥ 5:1 on every green), with dark variants on the sage "Your response" strip; the "Left" tile was green-on-green, now cream; the form's error line reads on its dark card.
- Captains and the trip: captains are roster members (212.177), so they see the trip's tee times and the Cup; the Cup page in the app shows the panel to captains and the organizer.

**Cold review (no P1):** fixed — four-ball plans now follow Create Game's rule (2 v 2 groups, at most ONE 2 v 1; a 3 v 2 field is one 2 v 2 and a player sits out — the old check would have accepted a plan the groups step then refused); a placed player who has since gone out is named ("Dropped out: … — replace them"), struck through, and dropped from what is sent and seeded; a player in a match can't also play along (panel disables, server refuses, both ways); setting who plays along clears both confirmations; a trailing empty match is dropped so one can be taken away; a match listed twice is refused; setting up the game from an unfinished plan asks first and names who would be left out; the live page shows "Sitting out" only once both sides confirmed; one leftover dark-green accent on the sage strip. Noted: the public Cup link now also carries each session's tee time (course, date, start times).

**Tests:** ci/assert-cup-pairings.sql (own side, out-of-field and wrong-team refused, duplicates, confirmations clear per side, organizer override, non-captain refused, play-along rules, trailing match dropped, match listed twice, live page JSON with plan/field/tee time/captains, frozen after the game); lib/cup-pairings.test.tsx (24: side sizes, uneven rules, matches a field allows, checkPlan per format, planToLineup, status, the panel for a captain: own side editable, other side read-only). Fresh-db chain through 0259.

## 212.177.261226 — Trip sign-ups (Release A): tee times for every club, trip-only tee times, Cup sessions from a tee time, captains

Stacks on 212.176. **Migration 0258** (`0258_trip_signups.sql`): staging first, then production, before the code. No data change. Mockups: canvas "Trip sign-ups to Cup matchups — mockups" (owner, Dec 26).

**Owner, Dec 26: a 12-player January trip, six rounds over four days, not everyone plays every round; "tee time notifications should go only to the people in the trip"; "we have Ryder Cup functionality, just some things need to be added".**

- **Tee Times for every club** (owner: "we might as well use it") — the tab was TGC-only; the feature was always multi-club. Help cards updated (one-pagers regenerated).
- **A tee time for a Ryder Cup** — "Who's it for" on a new or edited tee time: the whole club, or one of the club's Cups. For a Cup: only its roster sees the tee time and its RSVPs, can RSVP (or be RSVP'd), gets the new-tee-time notice and the deadline reminder; the rest of the club sees nothing. `tee_times.competition_id`; `tee_time_visible()`; policies, `notify_tee_new`, `send_tee_reminders`, `upsert_tee_time_rsvp` all narrowed. Rows and the detail show "🏆 Trip Cup · session 2" or "— roster only, not in a session yet".
- **A Cup session from a tee time** — the session form offers FROM A TEE TIME (this Cup's trip tee times and the club's, not yet taken); choosing one fills the date and name. The session card shows **Field: 9 of 12 in · Red 5 · Blue 4**, maybes, who's sitting out, and "uneven sides" when they differ. "Set up this session's game" seeds the game with the **field** (whoever is in) and the tee time's course, and links the tee time to the game; it waits while fewer than two are in. `competition_sessions.tee_time_id` (one session per tee time; same club; a trip tee time only feeds its own Cup).
- **Captains** — on the Cup's TEAMS, the organizer taps "Set captain" (one per team; a "C" marks them). `competition_players.is_captain`; allowed after the roster locks. Release B gives captains the pairings step.
- Not in this release: the pairings step and seeding the game's matchups (Release B, early January); the live Cup page's field line for sessions without a game.

**Cold review:** no P1 left. Fixed: the poster and club admins always see a trip tee time even off the roster (`tee_time_readable`); a tee time under a session can't be re-targeted to another Cup; switching a club tee time to a Cup drops non-roster RSVPs; a locked schedule keeps its tee times; the tee-time draft keeps the audience; a Cup session's setup draft stays the Cup's; captain change clears the team first. Known: the new-tee-time notice goes out on posting only — pick the audience before posting (the form says so).

**Tests:** ci/assert-trip-signups.sql (notice and reminder audiences, poster off the roster, re-targeting refused, RSVPs dropped on switch, locked schedule, visibility, RSVP by RPC and by insert, cross-club refusals, one session per tee time, captains incl. after lock) in the fresh-database chain; lib/trip-signups.test.tsx (the field from sign-ups). Security-contract snapshot updated (new helper + two trigger functions, narrowed policies).

## 212.176.261225 — the scoring banner says WHICH device is primary

Stacks on 212.175. **Migration 0257** (`0257_scoring_device_label.sql`): staging first, then production, before the code. Replaces `claim_scoring_device(uuid,uuid,boolean)` with `claim_scoring_device(uuid,uuid,boolean,text)` (4th argument optional — every existing caller still works); adds `scoring_devices.label`. Security contract snapshot updated for the signature change (that one EXECUTE grant moved, nothing else).

**Owner, Dec 25: "Scoring is active on your primary device — but it doesn't tell you what that primary device is." / "the app assigns an ID, this way it knows if a different ID is being used"**
- Each device sends its identity when it claims or checks in — the one 212.135 already mints per installation and stamps on every request (lib/device-identity): its name as the browser says it (**iPhone - home-screen app**, **Windows PC - Chrome**, **Android - Chrome**) plus a **4-character code** from its id (`deviceLabel`, lib/scoring-device.ts). The server keeps the holder's label; a viewer is told it and when the holder was last seen.
- The banner now reads: "Scoring is active on **your iPhone (home-screen app), code 3F9A**, last active 3 min ago. You can view here, or make this device primary…". The scorecard's "Viewing scores — scoring is available on …" says the same.
- **Profile › THIS DEVICE**: "iPhone - home-screen app · code 3F9A", and whether it is the primary scoring device or viewing (naming the holder). The code is the installation's — it survives sign-out, and changes only if site data is cleared — so two phones of the same kind are told apart by matching the code.
- A holder that predates this release has no label yet: the banner says "your primary device" until that device is next opened (it labels itself within 20 s). A viewer's own label never overwrites the holder's.

**Cold review:** no P1. Fixed: a takeover by a device without a label no longer keeps the old holder's label; the scorecard's viewer line subscribes to the holder (so it updates after a revocation); SQL assertions null-safe; holder cleared on account change.

**Tests:** ci/test-scoring-device.cjs and ci/test-multitab-storage.cjs (the controller now loads the device identity; + holder/last-seen phrases, a stable 4-char code, every claim sends a label, a passive device learns the holder), ci/assert-primary-scoring-device.sql (+ holder label and last_seen_at returned to a viewer, a viewer can't overwrite the label; grant check on the new signature). Full local migration chain + rebuild assertions: PASS.

## 212.175.261225 — Admin tab regrouped (option B) + one coloured emoji set

Stacks on 212.174; **no migration**, no data change. Mockups approved Dec 25 (canvas "Admin tab regrouping and emoji set — options").

**Admin tab (owner: "group like functions together")**
- The fifteen system tiles sit under four job headings: **PEOPLE & CLUBS** (Users, Clubs oversight, Club requests, Player admin) · **GAMES & COURSES** (Games oversight, Course data, Sandbaggers) · **REPORTS & INSIGHT** (Analytics, Club reports, Feedback) · **OPERATIONS** (Operations, Friction review, Activity log, Diagnostics, System tools). Club admin (Members, Club settings) unchanged.
- **NEEDS ATTENTION** strip at the top of System: a chip per kind of thing waiting (stale rounds, flags, clubs to approve, club requests, feedback), each opening its panel; the strip is gone when nothing waits. Tiles keep their badges.
- Every tile's emoji sits on a pale round pad so the colour pops on the green.

**One coloured emoji set — one glyph per meaning, the same glyph wherever it appears**
- Admin: 🌐 Users (👥 stays the club's Members), 📨 Club requests (was 🏳️), 🪪 Player admin (was 🗂), 🏆 Games oversight and 🗺️ Course data (were both ⛳ — ⛳ is left to Rounds), 🏟️ ⚠️ ⚙️ in their coloured forms.
- The trophy means games and winning only: personal best → ⭐ (recap card, round email); the club's story → 📖 (Clubs page row).
- Clubs page matched set: 📖 story · 📈 Season standings · 📋 Club report · ⚔️ Head-to-head & partners.
- Badges: Broke 85 🎿 → 🥇, Birdie on a par 3 🎽 → 🪶 (the only change members see on their own screens).
- Notifications (the bell and the Notifications screen): one mark per kind in front of the message, keyed off the row's `type` (the push sender's vocabulary) with the link and whole-word cues as fallback — 🏆 game, 💵 money, ⏰ tee time, 📖 story / report, ⚠️ warning, 📨 sign-ups and club requests, 🗺️ course data; none when the kind isn't clear (`notifMark`, components/manage.tsx).
- 🪶 and 🪪 are Emoji 13 (iOS 14.2+ / Android 11+); older phones show a box for those two.

**Cold review:** no P1. Fixed: notifMark keyed on `type` (a member called Owen no longer turns a game into 💵; tee reminders use the real `tt=` link), the Club requests tile keeps a fixed key, bell rows get the mark too, `type="button"` on tiles.

**Tests:** ci/test-admin-home.cjs (actual AdminHome, modelled RPC: four groups in order, 17 tiles with no duplicate emoji, the strip shown/hidden, chips open their panel, singular/plural chips; notifMark by type, link and wording) — in ci:app after test-stale-ops.

## 212.174.261225 — the club's story under Clubs: published year-end stories only, two on show

Stacks on 212.173; **no migration**.

**Owner, Dec 25: "the club summary should show up as a clickable link under the Clubs menu, just once a year"**
- The gold row under Clubs now lists only **published** year-end stories (the Dec 31 send writes the snapshot), newest first — the **two most recent** on show, older ones behind **"Earlier years (n) ▾"**. In production there is no "— so far" row any more (the /api/club-story preview still answers for the share link).
- Staging keeps the "The club's 2026 story — so far" row for testing; a deep link (`/?club-story=YYYY`) still opens the live preview for an unpublished year.
- `clubStoryRows(published, thisYear, staging)` in components/club-story.tsx holds the rule (6 tests).

**212.173's CI failure ("season entry 9 → 6, season wrapped 28 → 24")** — the commit carried 212.173's assertion baseline but the OLD `lib/season-render.test.tsx` and `lib/season-entry-render.test.tsx` (6 and 24 are exactly 212.172's counts): two files of the package never reached the repo. This package carries both again, plus **`ci/tree_manifest.json`** (sha256 of every packaged file, written last) and **`ci/check_tree_manifest.py`**, now the first step of `ci:app` (the application lane, and `npm run ci` locally): a checkout that is not the tested package fails at once and names every missing or differing file.

## 212.173.261225 — Season Wrapped: one "SEE THE ROUNDS ›" row per card (option D) + a way back to where you started

Stacks on 212.172; **no migration**, no data change.

**Tap affordance (owner, Dec 25: "the underline doesn't look so great" — mockup D chosen)**
- The figures on every Season Wrapped card are plain text again — no dotted underline, no chevrons in the prose.
- One gold row at the foot of each card — **SEE THE ROUNDS ›** (headline, grind, badges, clubs, short season), **SEE THE ROUNDS BEHIND THE CHART ›** (index), **OPEN THIS ROUND ›** (best day), **SEE EVERY BIRDIE ›** (birdies), **SEE THE MATCHES ›** (head to head) — opens BEHIND THE NUMBER with a **section per figure** on that card (e.g. "YOUR ROUNDS THIS YEAR", "WHERE YOU PLAYED"); a card with one figure opens that list alone. The closing card has no row. (components/story-player `SeeRow`; lib/season-summary `sections` drill.)

**Back navigation (owner: "there must be a way to click back all the way to where I started")**
- The story's back button is a labelled pill, **‹ Story** (`BackPill`, components/season-drill) — one shape, always saying where it goes.
- Opening a round or a game from the list no longer loses the story: the round's back button reads **‹ Back to the list** and returns to BEHIND THE NUMBER at the same list; ‹ Story returns to the **card you left** (the player resumes there, paused until you tap play or move). A game's back does the same via the Rounds tab. (components/home `seasonResume`; `SeasonWrappedEntry` `resume`; `StoryPlayer` `initialIndex`.) Tapping any nav tab drops the trail. × anywhere closes the lot.

**Club story (owner, Dec 25: "Season standings are for club games — it's not clear")**
- The standings card is headed **SEASON STANDINGS · CLUB GAMES** and says underneath: wins in the club's ended games this year (the formats listed), players with five or more club games, rounds played on their own don't count.

**Tests:** season render (one row per card and nothing else tappable, row labels, sections panel with 26 rounds in the first section, back pill, player starts on the card it was left at); full bar green.

## 212.172.261225 — club story polish II (owner's Dec 25 list) + Season Wrapped club rounds told from solo rounds

Stacks on 212.171; **no migration**. One-off data repair (owner's own misfiled game round), staging then production:
first `select count(*) from rounds r join games g on g.id = r.game_id join profiles p on p.id = r.user_id where p.email = 'amitsud@gmail.com' and r.deleted_at is null and r.group_id is distinct from g.group_id and not public.is_test_group(g.group_id);` (expect 1), then the same as `update rounds r set group_id = g.group_id from games g, profiles p where …` with that `where`. (The test-club guard keeps 0251's trigger from aborting the statement; the SQL editor runs as postgres, so the account/device triggers don't object.)

**Club story (mockups approved Dec 25)**
- Player: a gold **timer bar** runs left → right along the bottom of the card as the 20 s go by (the segment at the top still fills).
- How much golf: "28 games · 8 members" with the **formats** underneath ("14 Match Play · 14 Stroke Play"); then **ON THEIR OWN** — "N individual rounds · M members, rounds logged outside any club game" (lib/club-year-rounds `solo`; loader now reads rounds.game_id).
- Hole by hole: friendliest and nemesis **side by side in small type**, three each — fits a phone without scrolling.
- The regulars: **ties share the rank** ("1, 1, 3") and everyone tied for first is gold (List takes a sort value).
- On the way up: **percentage** improvement — the average index over a member's first half of club rounds vs the second half, ranked by the share taken off ("9.2 → 8.3 · −10%"); four readings minimum (MIN.improvedReadings 3 → 4), 3.0 floor on the starting average. Fewer members qualify on a small club.

**Club story — the same rule (cold review):** a member's round counts for THIS club's story only if it was played in one of this club's games, or is a solo round filed under this club (lib/club-rounds-load). Before, a member of two clubs had their other club's game rounds in both stories. Single-club members: no change.

**Season Wrapped club card (owner, Dec 25: "13 rounds in The 19th Hole but the underlying rounds are under LEMG")**
- A solo round is filed under whichever club was selected when it was logged, so it could read as a club round. Now a **game round counts for the game's club**, and solo rounds are their own figure: "You played 14 rounds in LEMG games · 12 on your own, filed here · #2 in the club", each tappable to its rounds (`gameClubs` from the season's games; `gameDrill` / `soloDrill`). The RPC and rank are unchanged (by filing). Two members belong to more than one club (owner + one); checked both with the SQL in the chat — only the owner's one game round was misfiled (the update above).

**Cold review:** no P1. Fixed: the club-story club rule above; hole columns show the hole number in the value ("#14 · 19%") so a long course name can't hide it; the club card falls back to the plain line when the game/solo split doesn't account for every filed round (a game not yet ended); MIN.improvedReadings used directly; formats from the period's games; timer bar inside the card's padding; wording.

**Tests:** club-year-rounds 42 (solo), club story render 51 (formats, solo line, columns, ties, timer), club-report (percentage + halves: Ann 11.6 → 9.8, 16%), season-summary (+4: game vs solo per club), season-render 24.

## 212.171.261225 — Season Wrapped: every number opens the rounds behind it; one story player for both stories

**Owner (Dec 25):** "it shows I played 13 rounds in the club The 19th hole — but I cannot tell which rounds these were. I want to redo this such that every data point can be clickable and shows the underlying data" and "make the scrolling the same as the club summary". Deploy THIS build (stacks on 212.168–170); **no migration** (0256 from 212.168 still applies if not yet run).

**What changed**
- `components/story-player.tsx` — ONE player for Season Wrapped and the club's story: 20 s a card with a countdown, ‹ › arrows, PAUSE / PLAY, tap right/left, hold to pause, last card stops, tall cards scroll. `Tap` is the tappable figure (dotted gold underline + ›); the player ignores taps on it.
- `lib/season-summary.ts` — every card keeps the rounds behind its figures as `SeasonDrill`s (rounds by id · holes · games · courses): headline rounds / holes / courses / scored-in-BNN / team rounds; index low, the rounds that moved the index, every round behind the chart; best day → its round; birdies (all, eagles, favourite hole, each recent one); the grind (first five, last five with putts, fairway rounds, first half → second half); head to head (won, lost, halved, rival — by game); badges (the round that earned each); clubs ("you played N of the club's rounds" → those rounds, by the rounds' group_id); played-with-most (games together); the short season. `lib/season-matches.ts` adds `gameId` to each match and `gameIds` per partner.
- `components/season-drill.tsx` — "BEHIND THE NUMBER" panel over the story: a row per round (course · tee · date · gross · to par · differential), per hole or per game; a row opens the round (RoundDetail on the Rounds tab) or the game. Rounds no longer in the list are counted but not shown.
- `components/season-wrapped.tsx` / `home.tsx` — the modal takes `onOpenRound` / `onOpenGame`; opening one closes the story.
- The club's story (212.170) now uses the shared player; nothing else there changed.
- Season Wrapped is computed on open from the rounds the app already has (205.0), so a 2026 story opened on Jan 3 drills just the same — nothing is stored.

**Cold review:** no P1. Fixed: the story's clock stops while a drill panel is open; the club drill says how many team rounds the figure also counts (and lib/team-rounds now carries the game's club); the index low is found by round id (two rounds on one day); scored-in-BNN note; played-with-most labels for scramble games; the panel sits under the sheet's ×; a tap that starts on a figure never flips the card.

**Tests:** lib/season-summary.test.ts (+16 drill assertions), lib/season-render.test.tsx (23: taps, the drill panel, the shared player; .testout-screens/season-drill.html), club story tests unchanged (48).

**Staging:** Rounds → "2026 season summary" (or the Dashboard card) → tap "26 rounds", a badge, "You played N of the club's rounds", won/lost, best day → the panel lists them → tap a row → the round opens. ‹ › and PAUSE as in the club story.

## 212.170.261225 — club story polish (owner, Dec 25, after seeing 212.169 on the phone) + "so far" link under Clubs

Deploy THIS build instead of 212.168/212.169; **migration 0256 unchanged**, nothing new to run.

**Owner's list, all done**
- The story plays **20 s a card** with a countdown filling the current segment, **‹ › arrows** and a **PAUSE / PLAY** button at the bottom; hold still pauses; the last card stops.
- Best gross: score · name · course · date. Best net the same, with the **gross in brackets**.
- "How much golf": the members ladder now picks its rungs from the club's own numbers (from 2/3/5/10/20/30/50/100: only rungs with a smaller, non-zero count than the one before; more than four → the first, the last and two spread evenly between) — never a "0 played 50 or more". Under the club-games line: "N individual rounds recorded by M members". The "averaging N rounds each" line is gone (owner: not useful).
- The regulars: **top five** by club rounds and **top five** streaks (names and figures); the single "most rounds" highlight is gone.
- Friendliest and nemesis holes: **three each**, as ranked lists (by rate, ≥ 20 plays).
- Most improved: **top three** (handicap index first → last reading); closest rivalry: **top three**. The report builder keeps the runners-up in `year.topRounds / topStreaks / topImproved / topRivalries`; a snapshot without them (212.169) still renders the single-winner cards.
- **The link under Clubs, before Dec 31:** the club page card now shows "The club's 2026 story — so far" for the current year until the edition is published. It is built on request by `GET /api/club-story?club=&year=` (service role; only for an ACTIVE member of that club or a BNN admin; never a test club or an inactive club — every refusal is a 404 so nothing is learned from the status; nothing stored, nobody notified; `Cache-Control: private, no-store`). The club page never shows the card for a test club.. From Dec 31 the same card reads the published snapshot. The sheet says "SO FAR THIS YEAR · PUBLISHED DECEMBER 31" at the top while live.

**Cold review:** no P1; fixed the status-code leak, inactive clubs, cache header, last-card progress, pause cleared on ‹ ›, progress bar clear of the ×, rung spread, rivalry tie-break, test-club card, and the ladder fallback for a 212.169 snapshot. On Jan 1 the card becomes "2027 — so far" beside 2026 (a quiet year until the first rounds) — by design.

**Tests:** lib/club-year-rounds.test.ts (41: rungs incl. four-row cap and no zero rung, three friendliest/nemesis, gross on best net), lib/club-story-render.test.tsx (48: lists, brackets, controls, progress). The route has no unit test — it composes tested loaders; staging test below.

**Staging:** Clubs → members pane → "The club's 2026 story — so far" (2–4 s to build) → read every card against the list above; ‹ › and PAUSE; let a card run its 20 s. Admin preview unchanged.

## 212.169.261225 — the club's year in ROUNDS: "how much golf we played collectively"

**Owner (Dec 24, after seeing 212.168):** the story focused on club games; he wants the club to see how much golf it played collectively — games *and* every individual round: members who played at least one round, 2+, holes played, a gross and net scoring breakdown for the club, how many strokes we all took "to make it more fun and engaging". Mockup approved Dec 24 (Design canvas "Club 2026 story — mockup v2 (all rounds)"). Supersedes 212.168 before it ships: deploy THIS build; **migration 0256 is unchanged** (run it if not yet run; nothing new).

**What changed**
- `lib/club-year-rounds.ts` — `buildClubRounds(rounds, holes)`: every 18-hole round logged this year by club members who share rounds with the club (profiles.share_rounds_with_club, on by default — the Season standings › Rounds rule), club games and solo rounds alike; same-member/course/day duplicates collapse to one; net off the round's course handicap by stroke index (allocateStrokes); putts, penalties, sand and fairways over the holes where stats were recorded (holeStatsRecorded). Members ladder (1 / 2+ / 10+ / 50+), strokes, gross bands (under 80 / 80s / 90s / 100+) with best, median, average; net bands (under par / level–+4 / +5–+9 / +10+) with best, average to par, net birdies; six hole results; par-or-better %; friendliest and nemesis hole (≥ 20 plays); rounds by month, busiest month and day, winter rounds, days played.
- `lib/club-rounds-load.ts` — loads the members' rounds and holes for a year (server client when publishing; the admin preview works because admins read all rounds and holes).
- `buildClubReport(club, period, games, yearRounds?)` — the year extras gain `rounds`; the tick and the admin preview build it for the `<year>-YEAR` period.
- `lib/club-story.ts` — with rounds behind it (and ≥ 5 rounds) the story runs: cover (members who teed it up, first to last round) → how much golf → every stroke → gross → net → hole by hole → month by month (rounds) → the club games as one card → the people cards as before (courses, regulars, birdies in club games, on the way up, rivalry, standings) → closing. A snapshot without rounds (built by 212.168) still renders the old story. Share card and share text: rounds, holes, strokes, members, club games, birdies — no names.
- Names: only the best gross and best net rounds name their player; every other number is the club as a whole. No 2025 comparison this year (owner, Dec 24).

**Deploy:** 0256 on staging if not yet → this build → Admin → Club reports → period "2026" → "Open as the club's story" (the preview now reads every member round, ~1–3 s) → PR → 0256 on production if not yet → merge by Dec 28. Fallback and known edges as in 212.168 below; two more edges: a member who turned off "share rounds with club" is not in any club-wide number, including the members count; and the story is only queued for a club with a finished club game this year (0256), so a club whose members log only solo rounds gets none.

**Tests:** lib/club-year-rounds.test.ts (32, hand-checked fixture incl. duplicates, incomplete rounds, stats rule, friendliest/nemesis), lib/club-story-render.test.tsx (41: the rounds story rendered with the real components; .testout-screens/club-story-rounds.html), club-report tests unchanged.

## 212.168.261224 — "Club 2026": the club's year as a story, December 31 at noon

**Migration 0256** (`0256_club_year_story.sql`): staging first (or the nightly mirror), then production BEFORE the code, and before December 31. It recreates `save_club_report` and `due_club_report_emails` and adds the `club-year-story` pg_cron job (Dec 31, 17:00 UTC = noon Eastern). No data change.

**Owner (Dec 24):** "we should have a year end club summary — something like what the club did in 2026 … viewable on the app like a story … we should plan on sending Dec 31st as well." Season Wrapped (9 a.m.) is each member's year; this is the club's, three hours later.

**How it works.** A third club-report period, `<year>-YEAR` (`yearPeriod()` in lib/club-report), through the existing pipeline: the cron job queues one report per club with games this year → the round-email tick builds the snapshot with `buildClubReport`, which for a year period also gathers the **year extras** (games per month, courses and the most-played one, members with 5+ rounds, gross birdies club-wide, holes scored, busiest month, first and last game) → `save_club_report` publishes it and notifies every active member once: "<Club>'s 2026 story is ready — tap to see what the club did this year." linking `/?clubstory=2026&club=<id>`. The year edition is **never emailed** (`due_club_report_emails` skips it) and the club page's "latest report" card ignores it; it has its own card.

**The story** (components/club-story, cards from lib/club-story): cover → by the numbers → month by month (bars; busiest month in gold) → where we played (home course, toughest course) → the regulars (most rounds, longest streak) → the best rounds (best gross/net, the completed-18 rule stated) → birdies (club-wide count, most net birdies, friendliest and nemesis holes) → on the way up (most improved, standouts) → closest rivalry → season standings top five → closing. Cards with nothing to say are skipped; under five games the story is a "quiet year" card and the closing. Same mechanics as Season Wrapped (auto-advance, tap right/left, hold to pause, "see it all at once"), and a share card with the club's headline numbers only — never a member's score, never rank, never money. Entry points: the club page ("The club's 2026 story" card, every published year), the push's deep link (opens the club, then the story), and **Admin → Club reports → period "2026" → "Open as the club's story"** — the real 2026, from the real games, sends nothing. On staging that is production's data, so the owner can read the actual story before the 31st.

**Known edges (by design):** the job runs at noon Eastern on the 31st and the tick builds the snapshot minutes later, so a game that ends later that afternoon is not in the story — a club whose only game of the year is a Dec 31 afternoon round gets no story at all. Months and first/last dates use the UTC calendar day (the quarterly report's convention), so a round that ends after 7 p.m. Eastern on the last day of a month lands in the next month's bar. Holes scored counts a shared card (scramble, alternate shot) once per side; birdies count members' own cards only. A club with fewer than five finished games gets the two-card "quiet year" and its members still get the push (the cold review flagged this for the owner's confirmation).

**If 0256 lands after December 31** the cron has already passed for 2026. The fallback (the owner's "Jan 4") is one statement in the production SQL editor, which runs as `postgres` and so passes `round_email_server_session()`: `select public.queue_club_reports('2026-YEAR', '2026', '2026-01-01', '2026-12-31');` — the round-email tick then builds each club's snapshot and sends the pushes within ten minutes. Safe to re-run (on conflict do nothing).

**Tests:** lib/club-story-render.test.tsx (in `npm test`): the year extras from the real engine on a season shaped like the owner's club (28 games April–October, three courses), a quarterly report has none, every card kind present, quiet-year and no-extras paths, share numbers equal the report, no money, every card rendered with the real components, no undefined/NaN; writes .testout-screens/club-story.html. ci/assert-club-reports.sql: the year edition queues, notifies once per member with the story text and link, and is never due for email in either recipients mode. assert-notification-links: the new link carries no tab. Full local chain 0001–0256.

**Deploy:** 0256 on staging; push; open the staging app → Admin → Club reports → club "Livingston Early Morning Golfers", period "2026" → "Open as the club's story" and read it. PR. On production: 0256, then merge — **by December 28.** On the 31st: Wrapped at 9 a.m., the club story push at about 12:10 p.m. (the tick builds the snapshot within ten minutes of noon). Nothing to do by hand.

## 212.167.261224 — System health in Admin, and a push when a nightly job fails (fourth cut; the crash is found)

**Migrations 0252, 0253, 0254, 0255** in that order (skip any already in the ledger): staging first (or let the nightly mirror apply them), then production BEFORE the code. 0252 adds `ops_runs`, `ops_record()`, `get_system_health()`; 0253 replaces both functions and adds two columns; 0254 replaces `get_system_health()`; 0255 moves the write function to the server-only `ops` schema as `ops.record()` (SCHEMA.md). No data change.

**Third CI run (Dec 24, 18:24) — the crash located.** With the test split into labelled statements, STEPS 1–6 passed on the real Supabase image: the writes, the figures, the alerts, the dedupe. The server segfaults at **STEP 7**: a member (role `authenticated`) attempting to call the revoked `public.ops_record()` inside the error-trapping helper `pg_temp.allowed()`. Being *refused* the function crashes that build; nothing in the feature path does. The two earlier theories (live cron read, `pg_database_size`) were wrong — 0253 and 0254 stay (they are applied in the ledger chain and are harmless), the real change is **0255**: the function moves to `ops.record()` in a schema the API never exposes (usage revoked from app roles, like `archive`), so a member cannot address it at all, and the test judges the privileges from the catalog (`has_schema_privilege`, `has_function_privilege`, no policy, RLS on) instead of attempting the call. The backup workflow calls `ops.record()`. Negative-tested: a stray `grant usage on schema ops to authenticated` fails STEP 7.

**Second crash (Dec 24, 18:06):** 212.165's `database` lane segfaulted again, in the same test block, with 0253's function that reads nothing but `ops_runs` — so the live cron read was not the cause (or not the only one). The one call left in the function that nothing else in the chain makes is `pg_database_size(current_database())`, present in both crashing versions. **0254** removes it: the size shown is the one the backup job measures and records with its row (`ops_runs.db_bytes`, at most a day old, what the growth figure uses anyway), with an "as of" on the line. `get_system_health()` now touches only `ops_runs` and `now()`. **ci/assert-ops-health.sql is rewritten as separate labelled statements** (STEP 1–7) instead of one block, so that if the server still dies the log names the exact statement; findings accumulate in a temp table and the verdict is a single raise at the end. Negative-tested: the grant, the account filter and a stray select policy each fail the right step. Honest status: the crash is not understood; this cut removes every system-level call and makes the next failure, if any, diagnosable.

**Why 0253 exists (Dec 24, 13:34):** 212.164's staging CI `database` lane — the fresh Supabase rebuild with the real pg_cron — died with a **segmentation fault** (signal 11) in the server process at the first admin call of `get_system_health()`, the first thing that ever read `cron.job_run_details` from inside a function called by a signed-in session. Everything before it passed; the local chain (a stub for pg_cron) could not show it. A function that can take the server down when an admin opens a screen is not shippable, so the live read is gone: the backup job already reads that log every night as a plain query (ci/backup_cron_health.sql, proven on production) and now passes the count and the failed-run list to `ops_record()`; `get_system_health()` is a plain SQL definer over `ops_runs` + `pg_database_size()`, the same shape as `get_ops_metrics`. The scheduled-job line reads "N failed · the 24 h before <last backup>", and a failed scheduled job now also pushes an `ops_alert`, naming the jobs. The old 5-argument `ops_record` is dropped (no overload). Rehearsed: the record step from the committed YAML writes the figures (a failed run with a quoted message survives the JSON); ci/assert-ops-health.sql covers the figures reaching the health line and the new alert.

**Owner (Dec 24):** "Admin — I like the health check"; alerts by push rather than SMS (SMS would need a paid Twilio account; pushes and GitHub's red-run email cover it); database is 36 MB of the free plan's 500 MB.

**What changed**
- **Admin → Operations → System health** (`SystemHealth` in components/manage.tsx, from `get_system_health()`): Backup (ok / FAILED / overdue when the last good one is older than 26 h, with its detail line), Staging mirror (latest finished run), Scheduled jobs (failed runs in the last 24 h straight from pg_cron's log, listed), Database (size, change over 30 days, the 500 MB free-plan ceiling; amber at 250 MB, red at 400 MB).
- **The backup workflow's last step** (`if: always()`) records its own result and the latest finished mirror run (read from GitHub; the mirror job itself still never touches production) through `ops_record()` — the one write backup-production makes to production. If 0252 is not applied yet or the database is unreachable the step warns and the run's result stands.
- **ops_alert push**: a failed backup or mirror notifies every active system admin ("The nightly backup FAILED — <detail>. Open Admin → Operations → System health."), delivered as a push by /api/push (new type `ops_alert`, default push, title "BNN system alert"). The same run is never recorded or announced twice. GitHub's own red-run email still arrives first for a failure the job cannot record (e.g. the secret is wrong).
- ci/assert-ops-health.sql (in both chain checks): admin sees the figures, member gets `{}`; good runs alert nobody; a failed backup alerts exactly the active admins (not a suspended one, not members) with the right text/link; the growth baseline is the newest row ≥ 30 days old; a repeat record of the same mirror run is neither duplicated nor re-announced; members and admins can neither call `ops_record` nor read `ops_runs` directly. Security contract updated (+2 functions). public_tables.json + `ops_runs`.

**Verification:** full local migration chain 0001–0252 with every assertion (incl. the new one), the stale-concurrency test and the security contract; the record step rehearsed against the chain database (success and failure rows, db_bytes captured); full `npm run ci`, build, preflight, cold review.

**Staging check:** open Admin → Operations: a "System health" block with four lines. Until the first nightly run after this merge the backup and mirror lines read "none recorded yet" (grey); the scheduled-jobs and database lines are live immediately. Staging's own numbers are staging's (its cron log, its size).

**Production check (the morning after):** the backup line reads "ok · today 3:1x" with the dump size; the mirror line shows the previous night's mirror; database ≈ 36 MB. To see an alert without breaking anything: nothing to do — the next genuine failure will push.

## 212.163.261224 — restore tooling: any date into staging, one game back, the whole database back

**No migration. No app change.** Workflows and scripts only; none of them ever runs on its own.

- **mirror-staging** gains `backup_date`: load any night's backup (90 days) into staging to look at it.
- **restore-rows** (new) + `ci/restore_rows.sh` (new): one game (id or code) or one round (id) from a dated backup into staging or production. Dry run by default (summary: per table, rows in the backup vs on the target). Scope for a game: games, game_players, rounds, holes, game_contests, game_contest_entries, game_alt_shot_scores, score_audit; a round: rounds, holes. Written in one transaction with those tables' user triggers disabled (they would refuse an ended game's scores, or fire "you were added to a game" notifications); rows the scope has now but the backup did not are removed (children first), the backup's rows upserted by primary key (`overriding system value` for score_audit's identity id), identity sequences advanced, triggers re-enabled and checked, counts proven equal to the backup's. Columns are intersected with the target's (the schema may have moved on). The id is validated (uuid or code characters only). Production needs `confirm` = `RESTORE PRODUCTION <date>`.
- **restore-production** (new): manual, from `main` only, `confirm` phrase checked before anything, pre-restore backup (dump + auth export, encrypted) uploaded as `bnn-production-prerestore-<date>T<time>` BEFORE the restore, then `ci/mirror_staging.sh` with `TARGET=production`.
- `ci/mirror_staging.sh` gains `TARGET` (default staging): production mode requires `RESTORE_CONFIRM` = `RESTORE PRODUCTION <BACKUP_DATE>` and a URL carrying the production ref; the dump's webhook triggers are restored (they are production's own) and counted after; push_subscriptions restored; auth users upserted, never deleted (members who joined after the backup keep their sign-in); summary says PRODUCTION. Staging mode unchanged.
- `ci/check_mirror_contract.py`: 33 checks (the restore workflows are manual and main-only, the phrase is demanded, the pre-restore backup precedes the restore, the id is validated, dry run writes nothing).

**Rehearsed:** `ci/test_mirror_staging_local.sh` now also runs the script in production mode against a drifted stand-in: refused without the phrase and with a wrong date (target untouched), then hooks kept (3), push_subscriptions equal to the backup's, the post-backup member kept, row counts equal, the summary says PRODUCTION. `ci/test_restore_rows_local.sh` (new): a dump of the fixture chain as the backup; a game damaged (hole deleted, score changed, player removed, a hole and a round added since); the dry run changes nothing; production without the phrase refused; the restore makes the game equal to the backup row for row (md5 over every scoped table) while another game and every table outside the scope are unchanged and no trigger stays disabled; the round scope; an unknown code fails cleanly. Full `npm run ci`, build, preflight.

**Independent cold review (one pass): no P0, no P1 — no path writes production without the typed phrase; the script runs as a non-superuser table owner (proven). P2s fixed:** a NOT NULL column added to the target since the backup aborted the surgical restore (temp tables now copy no constraints, the column takes its default); row counts by `wc -l` miscounted a value with a newline and reported a committed restore as failed (counted in SQL now; rehearsed with a two-line game name); the summary said APPLIED before the write (now "applying…", then **Restored** or **ROLLED BACK — nothing written** from an exit handler; rehearsed with a failing constraint); production mode applied every migration on main above the backup's ledger, including ones not yet deployed (ceiling is now the pre-restore ledger; the skipped ones are listed; rehearsed); the outage window and the empty-on-failure state were undocumented (said plainly in BACKUPS.md, the error text, and the run's warning); `disable trigger user` and the sweep took exclusive locks with no timeout (`lock_timeout` 10 s / 15 s). P3s taken: inputs passed via env; a pre-restore stamp accepted by mirror-staging (look before undoing) and both artifact names tried; the undo instruction names the phrase; the pre-restore copy is checked before the restore; the failure log prints only error lines; the http-caller check is a warning in production mode; a hole whose round comes back with the restore is in the delete filter too; round-scope and after-the-backup-member semantics documented. Not taken: the production environment's deployment-branch policy (a repo setting: production → Deployment branches → main — recommended to the owner); the rehearsal scripts stay local (they need two databases).

**Deploy:** merge. Nothing to run. Worth doing once: restore-rows with `apply` off against staging for a real game code, to see the dry-run summary.

## 212.162.261224 — mirror fix: hyphenated webhook trigger names

**No migration. No app change.** One fix in `ci/mirror_staging.sh`, found by the first real run of 212.161 (Dec 24, 9:24): production's webhook triggers are named `push-on-notification` and `round-email-tick`. pg_dump quotes such a name in the CREATE TRIGGER statement and leaves it unquoted in the restore list, so the filter built from the statement did not match the list entry; both triggers stayed in the restore, which then failed on `schema "supabase_functions" does not exist` and rolled back (staging empty, default privileges put back by the exit handler, production untouched — the designed failure mode). The filter now strips the quotes, and two checks run BEFORE the restore: the number of list entries removed must equal the number of webhook triggers found, and the restore script generated from the filtered list must not mention `supabase_functions` at all. The rehearsal's production stand-in now carries `"push-on-notification"` and `"round-email-tick"` beside the plain-named one, and asserts all three are kept out. Mirror contract: 25 checks.

**Deploy:** merge, then Actions → mirror-staging → Run workflow (the morning's backup already has the auth export). Expected summary line: "Webhook triggers in the dump, kept out of staging: 2 (none on staging now)".

## 212.161.261224 — staging mirrors production every night

**No migration. No app change.** Two workflows and two scripts: `.github/workflows/mirror-staging.yml` (new), `ci/mirror_staging.sh` (new), `ci/test_mirror_staging_local.sh` (new, rehearsal), `ci/check_mirror_contract.py` (new guard, in `npm run guards`), `backup-production.yml` (dump now carries grants; exports `auth.users`/`auth.identities` after the dump as a second encrypted file `…auth.tar.gpg`; the scratch restore ignores grants), `ci.yml` and `staging-integration.yml` (comments only: their existing `bnn-staging-integration` concurrency group is now shared with the mirror). Docs: docs/BACKUPS.md (new section), HANDOFF.md (secrets; two superseded staging lines), BACKLOG.md.

**Owner's design (Dec 23):** "run a job nightly that updates all data from production into staging … and we store the backup data"; no from-production flag needed because nothing flows staging → production; restores to production only with the developer on the line, from a backup first seen on staging. **Secret added by the owner (Dec 24):** `BNN_STAGING_DB_URL` on the `production` environment (staging's session-pooler string).

**What a run does** (after every successful backup, and on demand): download + decrypt that backup's artifact → empty staging's own public objects (extensions and other schemas untouched) → merge production's auth users by id (staging-only users removed; the owner's staging session survives) → take Supabase's default privileges away, `pg_restore` the dump minus the public schema entry, DEFAULT ACLs and **every trigger that calls `supabase_functions.http_request`** (production's Database Webhooks: filtered out of the restore list, so never live on staging; the run fails if one exists after the restore, and an exit handler drops any leftover and replays the default privileges if the script dies part-way), put the defaults back (grants then match production exactly — verified object by object in the rehearsal, 381 objects) → prove no HTTP-calling function came across → re-add the realtime tables, empty `push_subscriptions`, stamp the schema comment → apply the staging branch's migrations above the ledger, one transaction each, each must record itself → invariants. Summary: counts before/after, auth, hooks dropped, migrations applied, invariant table. The job never holds a production URL; a staging URL with the production ref is refused.

**Independent cold review (one pass) and what it changed:** P0 — a second `concurrency:` key in ci.yml's staging-integration job (GitHub rejects such a file; PyYAML keeps the last key, so every local guard passed) → removed, the existing `bnn-staging-integration` group is shared instead, and the mirror guard now parses every workflow with a strict duplicate-key loader; P0 — production's webhook triggers were created by the restore and dropped a few statements later (live for seconds, or for good if the script died in between; staging's cron inserts into the tables they watch) → filtered out of the restore list, hard gate first thing after the restore, exit handler; P1 — the runner's `pg_restore` would have been PostgreSQL 16's (Debian's wrapper) and cannot read a 17 dump → `/usr/lib/postgresql/17/bin` on PATH and asserted; P1 — the first-run paragraph told the owner to mirror a backup with no auth export, which cannot restore (foreign keys to `auth.users`) → refused before staging is touched; deploy steps rewritten. P2 — default-privilege revoke unprotected → inputs validated before anything destructive, exit handler replays the grants, before/after compared by content; auth columns intersected with staging's (Supabase rolls auth schema changes per project); "sessions kept" was false on the first merge → wording fixed; restore failures print error lines only (a "Command was:" line can carry the webhook secret or a member's row); the mirror follows the scheduled backup only; migrations run as the SQL editor would (no outer transaction). Not taken: a download round-trip of the artifact (same bytes).

**Rehearsed locally** (`ci/test_mirror_staging_local.sh`, two sandbox databases, the fixture chain as production, chain-through-0250 plus junk as staging): staging junk gone; every table's row count equals production's (push_subscriptions 0); table/function/policy counts equal; grants identical on 381 objects and a function 0123 revoked stays revoked; webhook trigger dropped; staging-only auth user gone, shared user refreshed, counts equal; realtime membership back; a pending migration applied and recorded, its table carrying the default grants; a migration that forgets `record_migration` fails the run with the right message; default privileges identical before and after; a forced death between the revoke and the restore puts the defaults back and reports 0 hooks; a run without the auth export is refused with staging untouched. The sandbox cannot show Supabase's non-superuser ownership, the pooler or auth-schema drift: the first real run is the proof of those, which is why its summary is read before trusting the nightly. The backup workflow's steps re-run against the sandbox: auth export 18 rows, both files encrypted/decrypted, scratch restore 0 errors.

**Deploy:** merge (staging → main as usual; no SQL). Then, in this order: **Actions → backup-production → Run workflow** (the summary gains an "Auth export" line), then **Actions → mirror-staging → Run workflow**. A mirror run against a backup from before this merge is refused (no auth export) with staging untouched. Read the mirror summary: profiles/rounds after should equal the backup summary's; "Webhook triggers in the dump, kept out of staging: N (none on staging now)"; "Pending migrations: none". Then open the staging app on the phone (sign in again if asked — the first merge gives your staging account production's id): your real clubs, rounds and the App Testing club are there. From then on it runs itself after each nightly backup.

**Day to day (docs/BACKUPS.md):** staging holds real member data from now on and is wiped at ~3:45 a.m. ET; migrations pushed to `staging` are applied by the next mirror (or by hand as before — the ledger decides); a red mirror leaves staging empty until the next successful run, production untouched.

## 212.160.261223 — 212.159 re-cut, no changes

Owner (Dec 23): "there was a problem deploying it … no changes". Identical to 212.159 except the version. Per the versioning rule a re-issued zip gets a new number; the FEATURE.EDIT.YYMMDD form has no room for "212.159.1", and the build stamps the date, so this is 212.160. Deploy and first-run checks are 212.159's.

## 212.159.261223 — the backup artifact is encrypted (AES-256), and every night proves the passphrase opens it

**No migration. No app change.** Stacks on 212.158. Owner (Dec 23): "we should encrypt sensitive data"; the passphrase was generated in the password manager and added as `BNN_BACKUP_PASSPHRASE` on the `production` environment before this was built.

**What changes in `backup-production.yml`.** After the dump: `gpg --symmetric --cipher-algo AES256` (SHA-512 key derivation, 65M iterations) with the passphrase passed on a file descriptor — never the command line, which other processes on the runner could read — and the plain file is deleted; only the `.dump.gpg` is uploaded. The artifact is then DECRYPTED from the uploaded copy with the same secret, and that decrypted file is what the scratch restore and the invariants run on: a night that passes proves the backup on file can be opened with the passphrase on file. The workflow refuses to run without the secret, or with one shorter than 20 characters, rather than ever uploading plain. A hash was the owner's first thought: a hash is one-way (right for passwords, which are only ever checked), a backup must come back, so encryption. Why symmetric: one secret, one owner, no key pair to manage; the trade is that the passphrase is now the thing that must never be lost (docs/BACKUPS.md says so, and where it lives).

**First-run checks (owner, after merging).** (1) Actions → backup-production → Run workflow. The summary's Dump line should read "… plain, … encrypted (AES-256); artifact … decrypted and restored on this run", then "0 pg_restore error line(s)". The artifact on the run's page is a `.dump.gpg`. If a passphrase step fails, the run is red at "Encrypt the dump" or "Decrypt the artifact copy" and nothing unencrypted has been uploaded. (2) Once, by hand: download that `.dump.gpg` and open it with the command in docs/BACKUPS.md, typing the passphrase FROM THE PASSWORD MANAGER — the nightly check proves the GitHub copy of the secret works, not that the password-manager copy matches it, and the password manager is the only recovery. (3) Delete the plain artifact from the Dec 23 first backup (run page → artifact → ⋯ → Delete): it is an unencrypted dump of every member's name, email, GHIN and phone, downloadable for 90 days by anyone with read access to the repository. The encrypted run of the same day has the same artifact name under a different run id.

**Rehearsed locally** with the workflow's own `run:` steps against the local Postgres: dump 796 KB → encrypted 172 KB → decrypted, 63 tables → scratch restore 0 errors → invariants. Negative: a wrong passphrase on the artifact copy fails with "Bad session key"; an unset passphrase stops the run at the first step. Independent cold review (one pass): nothing above P3; confirmed by strace that the herestring on fd 3 is a pipe (no temp file) and the passphrase is in neither gpg's argv nor any log; the summary now says plainly which step failed instead of claiming "decrypted and restored" when the encrypt step did not run; the "artifact copy" decrypted is the local file that was uploaded (same bytes), not a download round-trip.

**Opening a backup by hand** (docs/BACKUPS.md): `gpg --decrypt --output bnn.dump bnn-production-YYYY-MM-DD.dump.gpg`, passphrase from the password manager. Backups taken before 212.159 (the first run on Dec 23) are the plain `.dump`; they expire in 90 days.

## 212.158.261223 — the test club is an island: the contract, two app-side leaks closed

**No migration.** Stacks on 212.157. Owner (Dec 23): "i want to ensure that Test rounds in App Testing are not touching ANY part of BNN just live on their own little island." The honest answer at the time was "not entirely": the island had been built wall by wall (0106 rounds, 0231 club reports, 0235 analytics, 0249 team rounds, 212.70 head-to-head and Season Wrapped in the app), each its own implementation, and nothing proved the whole. This release is the proof, plus what it found.

**The audit.** Every database function whose latest definition reads games, rounds, holes or game_players without being scoped to one game or one club (68 of them) was classified: per-row guards and triggers (no aggregate), admin tools, or cross-club aggregates. The aggregates already use `is_test_group` (0234/0235/0249) except where noted below. Every app file reading `games`/`game_players` was classified the same way. Admin tools that count test-club games BY DESIGN and stay that way: `account_activity` (the merge/remove preview must show everything an account did), `admin_game_oversight` (oversight sees every game), `get_admin_todos`.

**Found and fixed (app).** (1) Admin → Standout watch read every ended game of the year with no test-club filter — App Testing games could appear as standouts. Now `withoutTestClubs`. (2) Logging a personal round looked across ALL the member's games for an unfinished one at the same course to show "you're in a game here" — an unfinished App Testing game would nag a member logging a real round. Now filtered. (3) Found by the review: the Rounds tab's **Team rounds** section still listed a tester's App Testing scrambles — a 212.151 choice ("they're the testers' own games") that predates the island rule; the Rounds tab now passes `excludeTestClubs` (home.tsx). A club's own game list still shows its games, inside the island. (4) `fetchTestClubIds` now fails CLOSED (throws on error) instead of returning an empty set that would let every caller silently show test clubs; the two new callers handle it (the standout watch shows its error, the nag is skipped). Notifications are deliberately inside the island: a test-club game notifies its own players (that is how pushes are tested — owner, Dec 22) and nobody outside the club.

**The contract, two halves, both negative-tested.**
- `ci/assert-test-club-island.sql` (database): a real club and a test club get IDENTICAL activity through the real path — an 18-hole stableford ended with scores, a nine-hole game, an ended scramble (a team round, games-derived), two members — and 38 cross-club reads are snapshotted before and after the test club's twin exists: season_wrapped_preview, team_rounds_in_year, get_admin_analytics, get_admin_extra_stats, get_admin_engagement, get_ops_metrics, analytics_participation, get_power_users, get_admin_todos, all 23 `admin_stat_users` stats, the real club's standings, the member's rounds (Rounds list / BNN index / personal bests), member badges, activity-log counts, notifications to someone outside the club. The snapshots must be byte-identical. Negative tests: with `is_test_group` forced to false and the 0251 trigger off, nine reads leak (power users, member rounds, participation, admin analytics, engagement, the real club's standings, two admin stats, Season Wrapped) and the assertion names them; `team_rounds_in_year` redefined from 0213 without 0249's filter is caught on that key; with only the posting guard lost, the rounds check fires. Setup checks refuse a vacuous run (the real club must have posted rounds and a team round). Honest limit: member badges, activity-log counts and notifications outside the club are snapshotted but not exercised by this fixture. Wired into both fresh-database chains.
- `ci/check_test_club_island.py` (app, in `npm run guards`): every file that reads `games`/`game_players` across clubs — through `.from("games")` or the paged helper `fetchAllIn(db, "games", …)` — must USE lib/test-clubs on a non-import line, or be listed with its reason (14 listed, all scoped by construction — one game, one club, one competition); a file that filters is never listed, so removing just the filter call fails the build (negative-tested on Standout watch). Out of scope on purpose: readers of rounds/holes/member_badges (a test club has no rounds) and `.rpc` calls (the database half covers them).

**Adding a cross-club reader from now on:** filter it with lib/test-clubs (app) or `is_test_group` (SQL), and add it to the snapshot in assert-test-club-island.sql. The guard and the assertion will say so if you forget.

**Independent cold review (one pass), fixed:** the Rounds-tab team rounds (P2, above); `team_rounds_in_year` was vacuous in the first fixture (no scramble) — now exercised and negative-tested; the app guard missed `fetchAllIn` readers and accepted an import line as a filter — both closed; `fetchTestClubIds` failed open — now throws; the negative-test count in this entry corrected (nine, not five).

**Verification.** Island assertion PASS on the clean chain with 0251 (38 reads unchanged); all 77 assertions pass; security contract unchanged; full `npm run ci`, build, preflight.

## 212.157.261223 — test-club (App Testing) rounds were reaching the Rounds list and the BNN index (0251)

**Migration 0251 + a one-time repair script.** Owner (Dec 23): "rounds from App Testing are showing up in my list of rounds played and impacting the BNN calculated index. anything in App testing has to be excluded from all summaries." Stacks on 212.156.

**Cause.** 0106 (release 106) added `if public.is_test_group(g.group_id) then return` to `post_game_rounds_internal`. 0109, 0110, 0139 and 0161 each recreated that function for other reasons from a copy without the line, so from 0109 on every ended test-club game posted a round per player, exactly like a real game, and every Rounds-based summary counted them: the Rounds list, the BNN index, season standings and the club round standings, personal bests. The comment in ci/assert-test-clubs.sql ("Rounds-based stats never saw them: 0106") recorded the rule, not the state; nothing tested it. "One rule, two implementations" — the rule lived only inside a function body that gets rewritten.

**Fix (0251), enforced twice.** (1) Both posting functions recreated from 0161 with the guard restored (diffed: one added line each). (2) A `BEFORE INSERT OR UPDATE OF group_id, game_id` trigger on `rounds` refuses any row **entering** a test club — by its group, or by its game's group — whichever path writes it: the posting functions, a personal round saved while App Testing is the active club, any future function. Leaving a test club is always allowed: the repair's soft delete, the detach that `delete_group_safely` / `admin_delete_group` / `admin_delete_stale_game` do (`group_id = null`), a merge into a real club, anything on a soft-deleted row. The table is the one rule, so a rewrite of a function cannot lose it again.

**Threat-model line (SECURITY_CHECKLIST).** New surface: `game_group(uuid)`, SECURITY DEFINER, executable by members, answers one id (a game's club) for a game id the caller already holds — the trigger needs it so the rule holds for a caller who cannot see the game under RLS (an outsider pointing a round at a test-club game; tested). It reveals nothing a member cannot already learn from the game code and is classified in ci/assert-game-permissions.sql as a read-only answer, like `game_exists`. The trigger function itself is not definer and is revoked from browser roles. ci/security_contract.json: +1 privileged function (221 → 222), nothing else. `post_game_rounds_internal` stays off-limits to browser roles; `post_group_rounds` keeps its grant. No columns changed.

**Test (ci/assert-test-club-rounds.sql), negative-tested on the real chain.** Through the real path (`create_game_complete` → `finish_game_and_post_rounds`): an identical game in a real club and a test club; expects 2 and 0 posted rounds; the test-club game still ends normally; a re-post (organizer correction / stale-game job) stays silent; a personal round in the test club is refused and the same round in the real club accepted; a direct insert tied to the test-club game is refused, also by an outsider who cannot see the game; a planted pre-fix row can be soft-deleted, detached and merged into a real club but not moved into the test club; `delete_group_safely` on the test club succeeds. Run against the chain at 0250 it fails with "TEST CLUB POSTED 2 ROUND(S)" — the bug reproduced — and passes at 0251. Wired into both fresh-database chains. All 76 assertions pass on a clean chain with 0251 in the sandbox (a real Postgres 16 with a pg_cron stub); GitHub's fresh-Supabase rebuild remains the final gate.

**Independent cold review (one pass), fixed.** P2 — the first cut of the trigger refused the detach that club deletion does, so a test club holding any round (exactly what the repair leaves) could never be deleted; the trigger now judges only the destination, and the assertion covers deletion and merge. P3 — the game lookup ran under the caller's RLS, so an outsider could tie a round to a test-club game he could not see; now a definer helper, with an outsider case in the assertion. P3 — the repair script's `coalesce` missed a round carrying a real club but a test-club game (no path creates one; now the same OR rule as the trigger). P3 — two personal-round entry points reached the trigger late: a mid-setup draft resumed while App Testing is active now gets the notice instead of the setup screen (home.tsx), and the editor shows "Rounds aren't recorded in a test club … Discard it and switch to your club" instead of the "couldn't back up, retrying" banner when the server's refusal is this one (round-editor.tsx, by the error's `hint = 'test club'`). An in-progress draft started in App Testing before this release still ends there — discard it; test scores only.

**Deploy order.**
1. Run **0251** in the Supabase SQL editor on **staging**, push, check the PR is green.
2. On staging, run `docs/sql/repair_test_club_rounds_212157.sql`: step 1 lists the test-club rounds (look: they should all be App Testing games), step 2 soft-deletes them (`deleted_at`, reversible), step 3 must return 0. Open Rounds on the phone: they are gone; the BNN index no longer counts them.
3. **Production, before merging:** Actions → backup-production → Run workflow (first, since this is a data repair); then 0251; then the repair script, same three steps; then merge.
4. Nothing to test beyond a normal round after the merge. Not Dec 29–31.

**What this changes for testing in App Testing.** Games there still work fully (scoring, money, live page, recap); they never post rounds, which is what 0106 intended. A personal round cannot be logged while App Testing is the active club — switch clubs first. The app says so at the start: "＋ New round" in a test club shows "Rounds aren't recorded in App Testing — it's a test club. Switch to your club to log a round." (components/home.tsx) rather than letting the editor's autosave fail silently and the final save throw after 18 holes. If the owner would rather allow personal rounds in a test club (and hide them), that is a one-line change to the trigger; the default here follows "anything in App Testing is excluded".

## 212.156.261223 — nightly production backup, proven restorable, with the scheduled-job readout

**No migration. No app change.** Stacks on 212.155. Owner (Dec 23): Supabase's free plan has no backups ("confirmed"); hosted Postgres is 17.6.1.127. The design was the owner's: back up nightly and (212.157) mirror into staging so staging is never more than a day behind production.

**What ships.** One workflow, `.github/workflows/backup-production.yml`, and two SQL files it runs: `ci/backup_invariants.sql` (checks on the restored copy) and `ci/backup_cron_health.sql` (failed scheduled jobs on production, read-only). `docs/BACKUPS.md` is the owner's page: where the backups are, how to take one now, how a restore works. Nightly at 3:13 a.m. Eastern (08:13 UTC; off the hour because GitHub delays :00 schedules) and on demand; artifact kept 90 days; production only ever read.

**Deploy order.**
1. The secret is already in place (owner, Dec 23): `BNN_PRODUCTION_DB_URL` on the `production` environment = the Session pooler string with the password filled in.
2. Push to staging, PR, merge. The workflow runs from `main`.
3. Then press **Actions → backup-production → Run workflow** once and read the run summary: dump size, "0 pg_restore error line(s)", the invariant table (expect 0 FAIL; WARNs are information), the scheduled-jobs table. That first run is the real proof — the sandbox has no Supabase. Send me the summary.
4. Not Dec 29–31 for the merge; the workflow itself is harmless any day.

**Why there is no migration and no Diagnostics line yet.** The sandbox cannot run the fresh-database chain against pg_cron, so a migration in this drop would have had GitHub as its first test. The cron readout therefore lives in the backup run's summary (the workflow already has read access), and a red run emails the owner. The Admin → Diagnostics line comes with 212.157, where the staging mirror gives a safe place to rehearse the migration on real data.

**Rehearsed locally, properly.** A Postgres 16 server was stood up in the sandbox with a pg_cron stub, the shim and all 248 migrations applied, seeded from four assertion fixtures (18 profiles, 5 games, 14 rounds, 214 holes), then the workflow's `run:` steps were extracted from the YAML and executed against it (with the pooler-host check widened to accept the local socket, and the apt, artifact-upload and GitHub-env steps stubbed): dump (63 tables with data) → restore into an empty scratch database → invariants → cron query → summary. Two defects found and fixed by that rehearsal, neither visible by reading: (1) `sed '/pg_cron/d'` deleted the shim's whole extensions line — pgcrypto and citext share it — so every citext table failed to restore (58 errors); now only the pg_cron statement is removed, and citext is installed in whichever schema production keeps it (read from `pg_extension` first). (2) The post-data section's foreign keys to `auth.users` cannot be satisfied in a scratch database; the restore now takes `--section=pre-data --section=data` only. Result: 0 pg_restore errors. Negative test: a hole numbered 19, an orphan hole and a 44-stroke hole were planted; 3 FAIL rows, run would go red. The cron query was tested with a planted failed `season-wrapped` run.

**Independent cold review (one pass), fixed:** P1 — when citext lives in Supabase's `extensions` schema the shim's `create extension … schema extensions` ran before the schema existed; the scratch now creates that schema first. (A second rehearsal then showed BNN's production must keep citext in `public`: migration 0015 declares a `citext` variable inside a function pinned to `search_path = public`, which fails on a database with citext elsewhere — so the P1 was latent here, and the fix is for robustness.) P2 — the "reason" input was interpolated into a `run:` script (shell injection for anyone who can dispatch); now passed via `env`. P2 — a mis-encoded password made libpq print fragments of it; the connection error is now withheld and replaced by a plain hint. P2 — several checks were stricter than the server's own rules (par 3–6 vs the server's 1–9; strokes 1–20 vs 0–30) and orphan checks are reachable (no FK holes→rounds or game_players→games; a game can be hard-deleted after its players were inserted), so a legitimate row would have turned every night red: the data checks are now WARN with a repair query each in the file's header, and only what the database makes impossible stays FAIL (unknown statuses, hole numbers outside 1–18, duplicate holes). P3s — the cron-health fallback now stays green only for a permissions error, not any failure; the citext schema is read into a variable before `GITHUB_ENV`; the schedule is off the hour; docs say who GitHub emails and who can download the artifact (members' names, emails, GHIN and phone numbers — one collaborator today); HANDOFF's secrets section lists the new secret.

**What the first GitHub run can still find.** Postgres 17 vs the local 16; the pooler; Supabase's `postgres` role reading `cron.job_run_details` (if it cannot, the step records "cron schema not readable" and the run stays green); the runner's `apt` for the Postgres 17 client. Each is a one-line fix, hence step 3 above.

**Invariants (FAIL turns the run red; WARN is listed).** FAIL (impossible by construction): unknown game or round status; hole numbers outside 1–18; duplicate hole in a round. WARN (reachable, with a repair query in the file): holes without a round; game_players without a game; rounds without a profile; strokes outside 0–30; par outside 1–9; final rounds whose gross_score ≠ sum of 18 scored holes; ended games with a non-no-show player who has no scores; in-progress rounds older than 7 days; profiles in no club. Promote a WARN to FAIL only after nights at 0 on production and a guard on the write path.

## 212.155.261223 — the minors: Next 16.5.3, recharts 3.11.3, supabase-js 2.121, and five npm advisories cleared

**No migration. No code change.** Stacks on 212.154. Owner (Dec 22): "we should fix 1" — the five open `npm audit` advisories found on the 212.154 tree.

**Deploy order.** Push to staging (PR checks are the test; open the app once and check `/app-version.json` says 212.155). Merge. Nothing to test on production beyond a normal game: no sender, runtime or library major changed. Not Dec 29–31.

**What moved.** Direct dependencies, all same-major: next ^16.4.6 → ^16.5.3; recharts ^3.10.1 → ^3.11.3; @supabase/supabase-js ^2.119 → ^2.121; @types/react → 19.3.4. Then `npm audit fix` moved the advisory chain: `source-map-js` 1.3.0 (under postcss), `es-toolkit` 1.54.0 (under recharts), `semver` 7.8.6 and the nested 6.3.2 under @babel/core, `cross-spawn` 7.1.2 (Windows-only, dev tooling under ESLint), `zod` 4.6.7 (under eslint-plugin-react-hooks). The two Next/recharts bumps did not themselves clear the advisories; `audit fix` did. None of the five was reachable on a phone or in the push/email path; `npm audit` now reports 0 vulnerabilities.

**Next 16.5.3 is also a security catch-up.** 16.5.2 (Dec 15) closed eight advisories affecting 16.0.0–16.5.1, including an unauthenticated DoS on streaming route handlers (GHSA-88fg-wmqf-r2vf), a Server Action redirect disclosure and a middleware query-param bypass. This app has none of those surfaces (no Server Actions, no middleware, no streaming handlers, no next/image), so there was no exposure; the record is that 16.4.6 was in the affected range and is now out of it.

**Transitive changes worth knowing (no runtime effect):** `victory-vendor` 37 → 38 under recharts (its changelog says no changes; the number tracks the victory monorepo); `clsx` removed (recharts 3.11.2 inlined it; nothing in the app imports it); `@next/safe-image-optimization` added as a Next 16.5 dependency, inert unless `experimental.imgOptSafeMode` is set, which it is not. Playwright stays at 1.65.1 on purpose: 1.66 ships a newer Chromium and `test-update-redirect-browser` is sensitive to the browser (see 212.153), so it gets its own drop. `npm ls` reports no invalid peers.

**recharts 3.11 behaviour checked.** The app uses BarChart, Bar, ComposedChart, Area, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine, LabelList, Rectangle and Text; 3.11 changes YAxis `width="auto"` re-measurement on data change (every YAxis here is auto — the dashboard's Last 5/20/Season/All switch), ResponsiveContainer's first measurement, and Tooltip touch behaviour. `ci/test-chart-layout.cjs` (1,393 assertions over 324 data/viewport cases, touch close/reopen) and `ci/test-analytics-browser.cjs` (81) pass on the new version.

**Verification.** Full `npm run ci`, `test:diagnostics`, `test:charts` (recharts), `next build` (Next minor), clean-extract preflight over the 212.154 tree, independent cold review (one pass: no P0–P2; three P3s on this entry's wording, fixed). Known sandbox-only red: `test-update-redirect-browser` (Chrome 159), green on GitHub at 212.153 and 212.154.

## 212.154.261222 — web-push 3.6.7 → 4.0.0; nodemailer 10.0.14 → 10.6.11 (infrastructure only)

**No migration.** Stacks on 212.153 (Node 26). Owner (Dec 22) chose option B: nodemailer stays on the 10.x line — 11.0.0 and three patches to it were all published on Dec 22, too fresh to put under the round emails nine days before Season Wrapped; nodemailer 11 gets its own drop in mid-January.

**Deploy order.** Push to staging; `/app-version.json` says 212.154; play a short game. Staging can send neither a push nor an email — it has no private VAPID key and no notifications webhook (`/api/push` and `/api/push/test` answer 503 before the sender runs), and no Gmail credentials (the email routes answer 503 likewise) — so staging proves only that the routes build and load with the new libraries; web-push 4 is imported there, never run. Then merge and, within minutes of the production deploy: Settings → **Send a test push** (web-push 4's first real send) and finish one short solo round in the test club and confirm the round email arrives (nodemailer 10.6.11's). Instant Rollback if either fails. Not Dec 29–31: the Season Wrapped push goes at 9 a.m. ET on Dec 31.

**web-push 4.0.0 — one code change.** The package is now ESM with named exports and no default export, so `import webpush from "web-push"` is `undefined` in the Next bundle. It still type-checks (esModuleInterop synthesises a default) and the unit suite still passes (its seam never calls the real sender) — it fails only in production, with a 500 on every push. That is why `ci/check_vapid_contract.py` now asserts the named-import form in `lib/push-send.ts` (negative-tested against a default and a namespace import). `lib/push-send.ts` now imports `setVapidDetails` and `sendNotification` by name; signatures unchanged. `@types/web-push` 3.6.4 stays (4.0.0 ships no types; the two functions' types are the same). The error shape `push-send.ts` reads (`WebPushError.statusCode`) is unchanged — confirmed from the package source. Executed proof on Node 26.15.1, outside the test seam: a real `sendNotification` to a local TLS push endpoint — VAPID header present, `aes128gcm` encryption, TTL 2419200, 201 accepted; and a 410 from the endpoint surfaces as `WebPushError` with `statusCode 410`, which is the permanent-failure branch.

**nodemailer 10.6.11 — no code change.** Same major; 29 releases since 10.0.14; the changelog names no advisory, and two entries (10.1.1 credential stripping on cross-origin redirects, 10.1.2 bounding per-message work) read as hardening. Executed proof on Node 26.15.1: a full SMTP session against a local TLS server with the routes' exact `sendMail` shape (from, to, subject, html, text, List-Unsubscribe headers) — EHLO, AUTH, MAIL FROM, RCPT TO, DATA, 250 queued; and `service: "gmail"` still resolves to smtp.gmail.com:465, secure. The pin stays exact (`"nodemailer": "10.6.11"`), as before.

**Also in this entry:** 212.153's step 2 and its "nodemailer 11" sentence corrected (see below). Independent cold review (one pass): no P0–P2; five P3s fixed — the exact pin, the guard above, and three wording corrections.

**Verification.** Full `npm run ci` (lanes, lint, tsc, `npm test`, guards), `test:diagnostics`, `test:charts`, `next build`, clean-extract preflight on the zip over the 212.153 tree, independent cold review. Known, unchanged: `test-update-redirect-browser` fails in the sandbox only (Chrome 159 vs Playwright's Chromium), green on GitHub.

## 212.153.261222 — Node 22 → 26, ESLint 9 → 10, jsdom 25 → 31 (infrastructure only)

**No migration. No app change.** Owner (Dec 22): "lets do Node 26 + ESLint 10 + jsdom 31"; web-push 4 and nodemailer follow in their own drop (212.154: web-push 4 with nodemailer 10.6.11; nodemailer 11 deferred to mid-January) so a push or email problem points at one change.

**Deploy order (no step outside the repo is required):**
1. Push to staging; Vercel builds and runs on Node 26 because `engines.node` in package.json overrides the project's Node setting (Vercel docs, "Supported Node.js Versions", updated 2026-10-29). Production stays on 22 until this commit is merged, whatever the dashboard says. Optional, for tidiness: Vercel → Settings → Build & Deployment → Node.js Version → 26.x.
2. On staging: check `/app-version.json` says 212.153, play a short game. No push can arrive on staging (no VAPID keys there, by design); the push is tested on production in step 3. (Corrected in 212.154 — the 212.153 zip said "confirm a push arrives" on staging, which was wrong.)
3. Merge. On production, press Settings → notifications → **Send a test push** within a minute of the deploy. Rollback if anything is off: Vercel → Deployments → previous → Instant Rollback (no migration, so a rollback is clean).

**What changed, and the one file the upgrade forced.**
- `.nvmrc` 22 → 26; `package.json` engines 22.x → 26.x (and the lock's root engines); `@types/node` ^20 → ^26.6.12; `ci/check_ci_runtime_contract.py` now asserts 26. The four workflows that run Node (ci.yml, production-security, external-api-contracts, staging-integration) read `.nvmrc`; robustness and production-schema-guard run no Node. None was edited.
- `tsconfig.screens.json` lib ES2021 → ES2022. `@types/node` 20 carried its own typing for `Array.prototype.at()`; 26 leaves that to the TS lib, so `lib/compact-team-editor.test.tsx` (3 lines) stopped type-checking. Both Node majors have run `.at()` for years; this is a declaration, not behaviour. `tsconfig.json` (the app) was unaffected.
- `eslint` ^9.39.5 → ^10.17.0, `@typescript-eslint/parser` ^8.66 → ^8.77 (first parser line that declares ESLint 10). `eslint-config-next` **removed**: `eslint.config.mjs` never loaded it (only the parser and `eslint-plugin-react-hooks`), and it was the only thing pulling in eslint-plugin-import / jsx-a11y / react, whose peer ranges stop at ESLint 9. The lock file's package entries went 559 → 329; `npm ls` reports no invalid peers. Negative-tested: a conditional `useState` still fails `lint:hooks` under ESLint 10.
- `jsdom` ^25.0.1 → ^31.3.0 (`lib/test-dom.ts` only; `@types/jsdom` stays 30.0.0, the latest).

**Independent cold review (one pass):** no P0–P2. P3s fixed: the release-check assertion now also requires no background image (`backgroundColor` alone would have let a gradient through); the deploy order above corrected (the Vercel dashboard setting is overridden by `engines.node`, so it is optional, not a prerequisite); the workflow count and the package count stated precisely; a Node-22 comment in `lib/test-dom.ts`. Left as is: README 212.115 entry and the audit files, which are historical records.

**Proof — old vs new on the same inputs.** The 212.152 tree was run on Node 22.24 and this tree on Node 26.15.1 (the build Vercel ships), same Chrome, same fixtures: `tsc`, `lint:hooks`, the full `npm test` (output byte-identical except the working-folder name in two expected-error stack traces), the scoring-device / round-editor / game-recovery / ci-workflow / setup-nav lanes, the lifecycle guards, the ticking clock, `test:diagnostics`, `npm run guards`, and `next build` (identical route table, identical static-asset count). Every dependency's `engines` field accepts Node 26; `npm ci` on 26 prints no engine warning.

**Known, not from this change.** `ci/test-update-redirect-browser.cjs` ("login reached exactly once") fails identically on 22 and 26 in the review sandbox, which has to use Google Chrome 159 because Playwright's Chromium download is blocked there; GitHub runs Playwright's own Chromium and this suite was green at 212.152. Flagged for the Playwright 1.65 → 1.66 bump later: a newer bundled Chromium may trip the same assertion. `test-update-browser` timed out once inside the long guards chain on 26 and then passed 2/2 in isolation on each Node — flake under load.

**Still to verify on a real device (cannot be done in the sandbox):** one push and one round email after deploy, as above. The HTTP/2 default of Node 26's `fetch` on Vercel is the one runtime behaviour change that touches us (GolfCourseAPI, Supabase REST from the server); staging will show it, and `VERCEL_FETCH_DISABLE_H2=1` is the documented one-line fallback (functions only). Vercel also notes that over HTTP/2 `response.statusText` is empty; the server code never reads it (only two browser-side reads in components/course-change-picker.tsx and admin-players.tsx, which run on the phone, not on Vercel).

## 212.152.261213 — Scramble and alternate shot follow the hole each group teed off on (shotgun starts included)

**Migration 0250_side_score_start_hole.sql required** (after 0249; apply before the code). (Owner, Dec 13: "scrambles are typically shot gun style specially for large groups. If not a shotgun, and every group starts at the same hole then the scoring by group will give it away for the game"; "if so build it".)

212.149 put own-ball matches in play order, from when each group's scores reached the server. Scramble and alternate-shot team scores are stored per hole with only a last-updated time, so they stayed in hole order. Now:

1. **When each team hole was first scored (0250).** `game_alt_shot_scores.first_scored_at` is set by the server only: a client value is ignored, and a correction keeps the original time. Rows from before 0250 have none. Their last-updated time stands in, and that IS the first entry for every hole never corrected, so **past games are covered too.**
2. **Each group's start hole (0250 recompute_side_start_holes).** Per group (foursome), each hole's time is the earlier of its two teams' first entries. The start comes from the same rule as own-ball groups (`compute_start_hole`, 0247). A shotgun is handled with no setting: every group gets its own start.
   **Owner's fallback:** a group with fewer than 3 timed holes is unclear and takes the start most clear groups in the game share. With no clear group, it keeps what it had.
   The start goes on the group's players (`game_players.start_hole`, server-only since 0247), which every match engine already reads. Kept in step by triggers on every team-score save; resets are honoured.
3. **The app:** scramble matches now walk each group's play order in the results, the recap, the Cup tally, the live share page and the live summary. Alternate shot already read the players' start hole. Stroke-play scramble leaderboards don't depend on order and are unchanged.
4. **Backfill:** every alternate-shot and scramble game with team scores gets its groups' start holes. No team-score row is modified. An ended scramble MATCH whose group teed off after hole 1 can change its margin (the point of the change). Stroke-play scramble results can't change. Before applying 0250 on production, the read-only check in the reply shows which games are involved.

Independent cold review — no P1/P2. Found and fixed (P3):
- **0247 and 0250 could overwrite each other.** A player's own score write in a scramble made 0247 recompute that tee group, and the next team-score save flipped it back. 0247's rule now leaves alternate-shot and scramble games with team scores alone: one rule per game.
- **A hole corrected after the end could move the start.** On rows from before 0250 (whose last-updated time stands in), a corrected hole 1 gave start 2. Such a hole now has no time, and a scored-but-untimed hole just before the computed start is taken as the start.
- **Early in a shotgun, the first group to score 3 holes set everyone's start.** The shared-start fallback now applies only once at least half the groups are clear, or once the game has ended.
- **SKIP LOCKED could leave one player on an old start for good** (no later save repairs it here). It's a plain update now; the lock order allows it.
- **Tests added:**
  - an alternate-shot game with members (keyed by account), 9 holes, scored through updates;
  - early in a shotgun;
  - a player's own score write no longer moving the group;
  - a correction after the end.

Tests: ci/assert-side-start-hole.sql covers:
- a group playing 10 → 18;
- a shotgun group on 15 (both teams);
- a one-hole group taking the shared start;
- a correction or a client-supplied time can't move the start;
- rows from before 0250 found from their last-updated times alone;
- a reset with nothing scored since keeps the starts;
- internal only.

lib/scramble-render.test.tsx: the same scores give 10&8 from hole 1 and "2 up" after all 18 for a group that teed off on 10.

Deploy: 0250 in the Supabase SQL editor (staging first, after 0248 and 0249), then push.

## 212.151.261213 — Held groups locked to the take-over; "I'll keep score" can't race a take-over; test clubs out of team rounds; recap says "the last hole"

**Migration 0249_scoring_groups_guard_and_test_club_team_rounds.sql required** (after 0248; apply before the code). Follow-ups from the 212.150 review and the Season Wrapped dry run on production data (owner, Dec 13: "lets do a dry run for season ended recap from production … then lets 3 and 4").

1. **Held groups are written only by take-over / hand-back (0249).** `guard_scoring_holders` now keeps `games.organizer_scoring_groups` unchanged on any other write, as it already did the holder column. Before, the organizer could add or drop a held group with a direct API write, skipping the marker hand-over and the notices; the app never did. A new game starts with none held.
2. **No race between "I'll keep score" and a take-over (0249).** `claim_group_marker` locks the game row first, as the take-over does, so a claim at the same moment waits, then sees the group held and is refused, instead of leaving a stray marker inside a held group.
3. **Test clubs are out of team rounds (0249 + lib/team-rounds).** `team_rounds_in_year`, used by the Season Wrapped club card, and the app's team-round reader, used by the Season Wrapped headline, skip scramble and alternate-shot games played in a test club. Owner, Oct 29: "all stats in that club must be excluded like they don't exist". Own-ball rounds were already out, because test clubs never post rounds.
4. **Recap wording:** "6 of 10 singles went to the last hole" (was "…to the 18th"), right for a group that teed off on 10 (212.149). Display only. It isn't in the recap's announce signature or the round email's fingerprint, so nothing is re-sent.
5. **Not changed: the "you skipped a hole" warning.** The 212.149 review suggested having it read the server's start hole. Tried and reverted. Its rule (expect the hole after the last one scored, wrapping 18 → 1) already handles a start on 10, and using the start hole made it worse after a stray entry on 18: the last hole "in play order" became 18, so the next hole was expected to be 1, which was already scored, and no warning showed.
6. **Season Wrapped, from the dry run (owner, Dec 13):**
   - **"BNN calculated handicap: x / GHIN: y"** on the index card, each on its own line, and **BNN INDEX** + **GHIN** on the share image. GHIN is the index the golfer entered in their profile (`profiles.handicap_index`; GHIN is the source of truth, BNN's converges with it). Not shown when none is entered. Real data: Karan BNN 8.2 / GHIN 6.5; Amit BNN 12.1 / GHIN 14.6.
   - **"15 rounds — 10 of them scored hole by hole in BNN"** (owner: rounds entered as a gross score only "were not played using BNN"). Every round still counts; the line shows only when some weren't scored hole by hole. Holes count only holes scored.
   - **No "index … after it" on the best day while BNN's index is still building** (under 20 differentials). The WHS build-up table starts low (Karan: "index 5.5 after it" in June, GHIN 9 then). It reads "BNN index 12.2 after it" once established.
   - **Club card: no change needed.** In the dry-run report, App Testing appearing and "the club's rounds" meaning every round a member logged anywhere both came from an outdated query in my export (0180's). Production counts only rounds played in each club (0181), and test clubs never post rounds, so App Testing can't appear and a multi-club golfer sees each club's own rounds. The one real gap, a test club's scramble or alternate-shot game counting as a team round, is fixed in 3 above.
7. **Season Wrapped dry run tooling:** `docs/sql/export_season_wrapped_dryrun.sql` (read-only; user ids replaced by stand-in codes, no photos) and `scripts/season-wrapped-dryrun.cjs` (the export through the app's real Season Wrapped code). Run Dec 13 for two members. Findings are in the project to-do.

Independent cold review — no P1. Found and fixed:
- **P2:** the claim's new game-row lock was FOR UPDATE, which could deadlock with an ordinary score save. The save locks the player row, then its trigger updates `games.last_score_change_at`. It is now **KEY SHARE**, which still waits for a take-over's FOR UPDATE (the race stays closed) but not for the trigger's update.
- **P2:** the dry-run export carried the live-link token, the lineup slug, the game code and raw account ids. It now drops those, and replaces every account id inside pairings, foursomes, teams and flights with its stand-in code (tested on a fixture: no raw id or token in the output). It also uses production's club logic (rounds played IN the club, plus team rounds), exports each member's clubs and profile GHIN, and has placeholders instead of names.
- **P3:**
  - the test-club filter on team rounds applies to Season Wrapped only (an option), so the Rounds tab and games list still show the testers' own scrambles;
  - no "0 of them scored hole by hole" line;
  - no "BNN calculated handicap: —" line when there's no BNN index yet;
  - the race test is labelled as what it checks: a claim after a take-over is refused. The lock order itself can't be exercised in one session.

Tests: ci/assert-scoring-takeover.sql (a direct write can't release a held group; a claim after a take-over is refused and leaves no marker); ci/assert-test-clubs.sql (a test club's scramble is not a team round; a real club's is); ci/assert-score-owner.sql's setup now sets held groups through the take-over flag.

Deploy: 0249 in the Supabase SQL editor (staging first, after 0248), then push.

## 212.150.261213 — Admins can take over a group's scoring; a prompt for putts keyed as penalties; recap nets at the game's allowance

**Migration 0248_scoring_takeover_by_admins.sql required** (after 0247; apply before the code). (Owner, Dec 13, production game 155630: a marker keyed putts as penalties for three players, and neither the organizer nor an admin could see how to fix it in the app. Owner: "the organizer should be able to modify anyone's scores before the game has ended, and also a prompt to a marker that is making this mistake"; "yes sytem admins too"; "we can only have ONE person scoring at a time, would need to barge in and take over, then relinquish control"; "even 2 holes in a row is fine"; the recap "should keep the adjusted handicaps … if we are all using 85% allowance then that is the net score"; round emails "use the unadjusted handicaps and state it as such … and can state that the game actually used 85% handicap allowance so the net score for the game was x".)

Found: the organizer take-over already existed (212.55: Group Card → "Take over scoring", one scorer at a time) but only the organizer could use it, it was only reachable by opening the Group Card, and the server recorded no holder — the owner of the scoring was always the game's creator.

1. **Admins take over too (0248):** `games.organizer_scoring_holders` records who holds each tee group's scoring (`{"2": "<user id>"}`), written only by the take-over / hand-back functions (guard trigger: a direct write keeps the old value). `organizer_take_group_scoring` now allows the organizer OR a system admin; the group's marker and any previous holder are told. `organizer_release_group_scoring` allows the organizer, the holder or an admin. While a group is held, ONLY the holder can save its scores and stats (`guard_score_owner` reads the holder; new RLS policy `scoring_holder_can_update` lets the holder write that group's rows); the old marker, other players and the organizer (when an admin holds it) are refused; `claim_group_marker` is refused for a held group. Members' own stats stay theirs, as before. One scorer at a time: take over, fix, hand back.
2. **"Need to fix a score?"** — a box on a live game, for the organizer and admins, when the game has tee groups: it explains take-over and opens the Group Card in one tap. The Group Card's take-over says who holds the group ("An admin is keeping score…").
3. **Putts keyed as penalties (lib/putts-as-penalties):** when a marker saves a penalty of 1–3 on a hole with no putts and the hole before or after looks the same (2 in a row), the app asks "Putts, not penalties?" — **Move to putts** moves those holes' values to putts (penalties cleared), **They're penalties** keeps them and doesn't ask again for that player in this game. Real 155630 data is a test case.
4. **The game recap at the game's allowance (lib/game-highlights):** every net in the recap — the net top 3, net birdies and eagles, best net hole, best group, front/back net, net vs par — uses the playing handicap: the course handicap (unrounded) × the game's allowance, rounded once (lib/golf applyAllowance, as the matches). Standout rounds stay at the full course handicap (a differential is measured against the index). Footer: "Net uses each player's playing handicap — their Course Handicap at the game's 85% allowance, as the matches do." (a 100% game keeps the old wording). The recap card's "You shot 87 (net 75)" line follows. **No re-announce:** the recap's announce signature comes from each format's own scoring, not the highlights, so no past recap is sent again.
5. **The round email of a game at an allowance is at the game's playing handicap throughout** (owner, Dec 13: "keep it simple - if the game allowance is 85% then the net score is based on that playing handicap for everyone. And we can instead have the email add at full handicap allowance your score was x net"): net and the subject, the position ("1st of 16", now the recap's TOP 3 NET basis), net birdies and eagles and the scorecard's net row; one line adds "Net at the game's 85% allowance (playing handicap 12). At your full course handicap (14), your net was 73." A solo round or a 100% game is at the full course handicap and says so. **No resends:** the email's change fingerprint keeps the full-handicap net and position it always had (the allowance can't change once a game has ended), tested. The posted round, the dashboard and the Rounds tab stay at the full course handicap.
   - **Personal bests beside a game's net** (the round email and the recap screen's "New personal best" box) label the net best "Lowest net (full handicap)" — personal bests are always at the full course handicap. The dashboard is unchanged.
   - **Second review (this change)** ran the old and new email code side by side on 399 generated games (18 and 9 holes; allowances 100/85/90/75/none; manual and derived handicaps; no-shows; missing handicaps), each also as a solo round: all 798 fingerprints were byte-identical. Fixed from it: **P2** a 9-hole game's email worked out the course handicap from the posted round, which is already a nine-hole figure, so it was halved twice (pre-existing, but now printed) — the email now shows the game's own course handicap, the recap's figure, while the fingerprint stays on the posted round as before; **P3** the new tests sat after their "passed" line (moved); the server side of the fingerprint's position is now tested; "(full handicap)" shows only beside a game played at an allowance. Checked: club reports take only standout rounds from the recap (still at the full handicap), so they don't change.
   - **Season standings stay at the full course handicap** (owner: "that is aggregate over a longer period") and now say so under the Games table.
6. **Also in this drop:** `docs/sql/repair_155630_putts_keyed_as_penalties.sql` — the one-time repair already run on production (kept for the record).

Tests: ci/assert-scoring-takeover.sql (players and outsiders refused; an admin takes over, the holder is recorded, the old marker is told and loses the marker flag; the admin fixes scores and stats; the organizer and the old scorer are refused while the admin holds it; claim refused while held; a direct holder write is kept; the organizer takes over from the admin; a player can't hand back; the admin hands back and claiming works again). lib/putts-as-penalties.test.ts (12, incl. 155630). game-highlights and round-email tests for the allowance and the unchanged fingerprint.

Independent cold review — found and fixed: **P1** an admin's take-over never saved scores — the app's save step still treated a held group as the creator's (scoreLockedForRow now reads the holder, as the server); **P1** "Move to putts" rebuilt the card from the copy taken before the question, so a score entered meanwhile could be overwritten — it now re-reads the latest card and changes only the flagged holes' putts and penalties; **P2** a hold outlived the game — the holder's write policy now stops at the end; **P2** the organizer or admin who loses a held group (and doesn't play in it) wasn't told — now they are; **P2** "Move to putts" also moved a lone real penalty elsewhere on the card, wrapped 18 → 1 for every group, and forgot "They're penalties" on reload — now only holes in a run of two move, 18 → 1 only for a group that started after hole 1, and the answer is remembered on the device; **P2** Season standings' birdie totals would have dropped for past allowance games — standings stay at the full course handicap, as before; **P3** the "Need to fix a score?" box now says when the device must be made primary first. Not changed (noted): the organizer can still set held groups directly through the API (pre-existing, 212.55); the round email's position box is at the full course handicap, labelled under YOUR ROUND, while the group's TOP 3 NET above it is at the game's allowance.

Deploy: 0248 in the Supabase SQL editor (staging first), then push. Staging check: as an admin who isn't the organizer, open a live game with tee groups → the "Need to fix a score?" box → Open the Group Card → Take over scoring → change a score → Hand back.

## 212.149.261212 — Matches, skins and the round clock follow the hole a group teed off on

**Migration 0247_start_hole_play_order.sql required** (after 0246; apply before the code). (Owner, Dec 12, production game 795575 — a Colosseum at Essex Fells that teed off on hole 10: "be smart and recognize which 9 the group teed off on by looking at the pattern of holes scored and the timestamps thereof"; apply to all games, past included; nines and sixes stay by hole number.)

Found: the app never stored where a group started. On a complete card every hole is filled, so play order couldn't be guessed, and every match engine walked holes 1 → 18 — the running UP/DN, the close-out ("7 & 5" where "7 & 6" was played) and skins carry-overs. The round clock stopped when HOLE 18 was scored, so a group starting on 10 "finished" at the turn (795575: 2 h 1 m for a 3 h 58 m round).

1. **The start hole (lib/start-hole.ts = SQL compute_start_hole):** each hole's time is the lower median of the group's first-entry times (score_audit); every scored hole is tried as the start; score = the longest run of increasing times in play order − holes passed over without a score; ties → the first hole of a nine (1 or 10), then the start scored earliest; and if the hole just before the winner has no score while something was scored before the winner, that empty hole is the start ("10, then 2, 3, 4" started on 1 — the owner's example). The server recalculates it on every score write (track_start_holes, AFTER INSERT on score_audit — the audit inserts one row per changed hole, so a normal save is one recompute) and stores it on every player row of the group (game_players.start_hole); a group-mate's row held by a concurrent save is skipped (SKIP LOCKED) and picks it up on its own save, so two members saving at once never wait on each other; moving a player to another tee group recomputes both groups. Only the server writes it: keep_start_hole silently keeps the stored value on any other write. Entries before a game reset don't count.
2. **Play order everywhere the order matters:** holes carry `pos` (lib/golf withPlayStart / playOrder / mapInPlayOrder); singles, four-ball, Trifecta, alternate shot, scramble, Colosseum, Lowdown, the head-to-head card, all three skins engines, the close-out rule, played-through / missing-score flags, the recap's comeback and "Longest carry" tile (a run can wrap, "Holes 17–2"), the live share page and the Cup tally. A match uses its players' SHARED start hole; players from groups that started differently keep hole order. Front/back nine and six-hole segments, totals, Stableford, handicaps and posted rounds are untouched.
3. **The round clock** stops when the card is complete or the group's last hole AS PLAYED is scored (lib/golf roundFinished — hole 9 for a start on 10, 18 for a start on 1, so a picked-up hole doesn't keep it running), not when hole 18 is scored. 0247 backfills every complete card's finish to the time its last hole was first scored; an incomplete card keeps its stamp.
4. **History (0247 backfill):** every audited tee group gets its start hole. Replayed on the owner's production export (25 ended games, Jun 13 – Dec 12; scripts/replay-play-order.cjs):
   - 18 games have audit data (the 7 from Jun 13–21 predate it and keep hole order); 16 started on 1 — nothing changes;
   - **795575** (Colosseum, Dec 12, start 10): four of six margins change, no winner changes — A v B 7 & 5 → 7 & 6, A v C 6 & 5 → 5 & 4, A v D 5 & 4 → 4 & 3, B v D 4 & 2 → 4 & 3; "Biggest win" tile follows; scoring window 2 h 1 m → 3 h 58 m;
   - **445262** (skins, Oct 18): both groups detected on 10 (group 1's first entry was a stray on 1; group 2 keyed 11 before 10); skins unchanged (ties split — nothing carried across 18 → 1); scoring window 2 h 49 m → 5 h 23 m (two groups 80 minutes apart, ~4 h each);
   - **826246, 494730**: the round clock only (262 → 286 min, 328 → 298 min).
5. **Not covered / accepted limits:** alternate-shot and scramble team scores (game_alt_shot_scores keeps only a last-updated time per hole) keep hole order — legacy alternate-shot games (before 0140) keep their side scores on the players' rows and do follow play order. Times are when the server RECEIVED a save: a round synced in one burst after offline play gives no order and stays in hole order. Players with no tee group count as one group. Whoever keys the scores decides the order the server sees — the same trust as the scores themselves (threat model: a scorer could re-key holes out of order to move the start; accepted). A reset keeps the old start hole until the first new score. A cached older app still stamps the clock at hole 18 until it updates.
6. **The head-to-head card** (Colosseum and singles): TOT shows the final result, OUT and IN the state after each nine's last hole as played; after an early finish the holes after the DECIDING hole as played are blank (counted by holes played, so a skipped hole can't blank the decider — also a fix for live games). Trifecta and four-ball hole detail list holes in play order, and a settled Trifecta contest stops at its deciding hole.

Tests: ci/assert-start-hole.sql (12-case rule matrix; audit → rows per tee group; a stray entry outvoted by the median; member write kept; group move recomputed; reset honoured; functions private; live feeds send start_hole) — and, run by hand on local Postgres 16, a score insert while a group-mate's row was locked by another session returned in 0.04 s and the locked row took the start hole on its own save; ci/test-start-hole-parity.cjs (the SQL matrix through the TypeScript — guards); lib/play-order.test.ts (795575's real card, wrong and right answers pinned; singles, four-ball, head-to-head, both skins engines, played-through, cardComplete, roundFinished). Security contract: four SECURITY DEFINER functions added (recompute_start_holes, track_start_holes, track_start_hole_group_move — the snapshot lists the one that isn't a trigger function), none executable by anon or authenticated; no grants or policies.

Independent cold review — found and fixed: **P2** the head-to-head card's IN/TOT read the lead at hole 18 (the turn, for a start on 10) — fixed as in 6; **P2** Trifecta hole detail cut at the first N holes by number — fixed as in 6; **P2** two members of a group saving at the same moment could deadlock in the start-hole update (one save refused, retried by the outbox) — SKIP LOCKED; **P3** a picked-up hole kept the clock running — roundFinished; a group move left the old start — trigger; docs said once per statement — corrected; limits and threat-model line added (5). Noted, not changed: the reset functions clear rows before stamping scores_reset_at (harmless: no scores to order); lib/hole-skip still guesses the start rather than reading start_hole; the recap's "went to the 18th" wording for a group that started on 10.

Deploy: 0246 then 0247 in the Supabase SQL editor (staging first), then push. Staging check: open game 795575's copy on staging if you have one — or any game: a group that starts on 10 shows its running match from hole 10 and its scoring window covers the whole round.

## 212.148.261212 — Sand and penalties are known from the card; the "I recorded penalties" confirmation is gone

**Migration 0246_hole_stats_recorded_rule.sql required** (apply before the code). (Owner, Dec 12: "the default state is null for both sand and penalties — and if a hole gets stats recorded, then the state for sand and penalties gets changed to 0 … apply this same logic all the way to the beginning and then count holes that have stats and rounds where penalties were recorded or not.")

Why: penalties were stored as 0 by default, so "no penalties" and "didn't record penalties" looked the same. 212.108 answered that by asking the member to confirm each round in round detail — which almost nobody would do, so every round (all history included) sat outside penalty stats until confirmed by hand.

1. **The rule (one definition):** a hole has stats recorded once it has putts, a fairway result, a penalty or a greenside bunker. On such a hole an untouched Sand/Pen means none (0 / no bunker). On a hole with no stats both are unknown (null) — never zero. A bare 0 with nothing else on the hole is the old default, not evidence. `lib/golf.ts` `holeStatsRecorded` / `holePenalties`; on the server the holes trigger `normalize_hole_stats`.
2. **Migration 0246:** holes.penalties and holes.sand lose their 0/false defaults (sand becomes nullable); a BEFORE INSERT/UPDATE trigger on holes applies the rule to every write path — personal saves, game posting (whose bodies still coalesce to 0/false), admin edits — so none of them needed changing; every existing hole back to the first round is rewritten by the same rule (only penalties/sand change; strokes untouched, so stale-round tracking does not fire); the confirmation is dropped: rounds.penalties_tracked, set_round_penalties_tracked, invalidate_penalty_confirmation, guard_penalty_confirmation.
3. **Penalty stats (owner's choices, Dec 12):**
   - **Summary → "Penalties / round"** is now a per-hole rate across every hole with stats — partial and 9-hole cards included, score-only holes left out — shown per 18 holes ("per 18 holes · from N holes with stats"). Its trend plots each round's own rate on the same scale. The AI summary and Season Wrapped's season comparison use the same rate.
   - **Par-3 rule:** a par 3 has no fairway, so a stat-less par 3 counts as 0 penalties when every other hole of that round has stats (stats code only, lib/round-penalties.ts; the database keeps the per-hole rule, so nothing stored is guessed).
   - **Penalty-free badge:** needs a complete 18-hole card whose every hole counts (par-3 rule included) and zero penalties. Old rounds that qualify now earn it.
   - **One wording for a single round** (lib/round-penalties penaltyLabel — round detail, Rounds list, round email): the count when every hole counts ("· 0 pen"; the Rounds list shows only non-zero), "N+ pen" when only some holes have stats, nothing for a partial zero or a score-only card.
   - The AI summary receives `penaltiesPer18` and `penaltyHolesCounted` (renamed from penaltiesTotal / penaltyRounds, so a rate is never read as a total); the prompt says so.
4. **Hole editor:** Sand/Pen start unpicked, with the hint "none is assumed once putts or a fairway are in"; once putts or a fairway are entered, the 0 penalty chip shows as picked (none). Clear empties all stats including Sand/Pen. New personal and game holes start null.
5. **Round detail:** the Penalty tracking panel is removed (was "penalties not confirmed" in the header).
6. **Your data export:** holes.csv penalties are blank (not 0) on holes without stats; rounds.csv shows a round's penalties only when every hole counts.

Tests: ci/assert-penalty-tracking.sql rewritten for the rule (insert rule for score-only / putts / fairway / penalty / bunker / nothing; member edits add and remove stats; the backfill statement on legacy defaults; defaults dropped; confirmation objects gone; trigger not callable). lib/analytics-tightening.test.tsx rewritten (33 assertions): eligibility, par-3 rule (fairway-only card counts; one stat-less par 4 leaves par 3s unknown), per-hole rate across partial cards, badge and email. ci/test-penalty-tracking.cjs and components/penalty-tracking.tsx removed (gallery 76 retired); analytics browser test now checks the round reads "0 pen" and earns the penalty-free badge with no panel. Security contract: one authenticated EXECUTE removed (set_round_penalties_tracked); no grants or policies added.

Independent cold review — found and fixed:
- **P1:** the round email's change fingerprint read raw penalties/sand, so 0246 nulling score-only holes would have sent an "Updated:" email for every round finished in the last 7 days. The fingerprint now reads 0/false for empty — identical before and after the rule (unit test).
- **P2:** the penalty 0 chip did nothing visible on a hole with no stats — hint added. The AI summary got a rate under a "total" name — renamed, prompt updated.
- **P3:** partial-card wording differed between round detail, Rounds list, email and rounds.csv — one helper now. Summary wording now covers the par-3 rule ("holes counted"). 0246's header, APP_RULES, AUTO_BEHAVIORS (new D1) and HANDOFF updated. New guard ci/test-hole-stats-parity.cjs (in `npm run guards`, negative-tested: dropping the bunker from the TypeScript rule fails it) holds the SQL and TypeScript rules together.
- Noted, not changed: 0246 locks holes and rounds for the length of its backfill (seconds at BNN's size) — run it at a quiet time. If it is interrupted it can simply be run again.

Deploy: run 0246 in the Supabase SQL editor first (it is safe to run before the code: the old app tolerates null penalties/sand, and its confirmation button will simply fail to save), then push. Staging check: open an old round that has putts on every hole — no Penalty tracking panel, header shows "· 0 pen" (or its count); Summary → Penalties / round shows a number with "per 18 holes · from N holes with stats"; enter a new round, record putts on a hole and open the hole again — penalty "0" is picked.

## 212.147.261203 — New game icons; the chosen game gets its gold border; the smallest phones fit

**No migration.** Code only. (Owner, Dec 3: todo/next-release.md items 2–4. The Cup scramble split, item 1, follows as its own release.)
1. **Game icons** (owner, Dec 3: "these are the new icons"): one gold-line family drawn by the app, so it looks the same on every phone, copied from the project doc specs/game-icons.md — Stableford a scorecard with "+2", Stroke Play a ball and a stroke tally, Skins a hole flag in a prize rosette, Singles one ball top left and one bottom right with a "v", Four-Ball four balls with a "v", Alternate Shot one ball with arrows passing back and forth, Trifecta three balls in a triangle, Lowdown a team of three with the best two filled under a bracket, Scramble shots converging into one ball, Colosseum the broken-wall Colosseum. Team Singles / Team Skins use Singles' / Skins'. `components/game/game-icon.tsx` (GameIcon; currentColor so an unselected game shows in sage). Shown:
   - on the game's header bar, replacing ⛳ / 🪙 / 🏆 / 🏛;
   - on every row of the game picker in Create and Manage Game (gold when chosen, sage when not);
   - before each game's name in the Games list (option B — on the title line, so no row grows; checked at 320 and 390px).
2. **The chosen game gets the gold border** (owner: "all selections have a gold border around them except for the game selected"): the selected row in the game list carries the same 1.5px gold border as the Match play / Stroke play and Individual / Team cards, drawn inside the row so nothing moves.
3. **The smallest phones (320px):** the scramble leaderboard (a player-named team may break after a "/", even inside its held last pair when the table is squeezed), the scramble line-up's team header ("Team handicap 9" keeps its line), and the Cup roster row (on a phone too narrow for the name's 10-character floor and the three buttons, the buttons move to a second line together; the 212.74 10ch rule is kept) no longer run off a 320px screen; the team-round email's board breaks a player-named team after a "/".
4. **Held phrases can't run out of a column:** a kept-together last phrase (212.145) is now an inline-block — it moves down whole when it fits, and wraps inside itself only when it is wider than the whole column (a narrow tile on a 320px phone), instead of running past the column edge. Player-named teams may break after a "/" before their held tail (app and email).
5. **Guards:**
   - `ci/check_game_icons.py` (new, negative-tested): every game type has an icon; the header bar draws it and carries no emoji; the picker and Games list draw it; every format-step choice (family cards, Individual / Team, the chosen game) keeps its 1.5px gold border.
   - `ci/check_gallery_overflow.mjs`: every gallery screen at 320px as well as 390px.
   - `ci/check_no_split.mjs`: text held on one line must fit its own column (not only the screen), unless the code clips it on purpose. The lone-last-word rule is now: a fragment of ≤ 4 characters ("7", "4½", "3).", "Lee", a broken-off letter) always fails; a longer single word fails only at the end of a sentence-length block (6+ words) — a short label in a narrow tile that must take three lines ("Longest par-or-better / streak") may end on one full word.
   - Gallery: 90-game-icons, 91-format-picker-icons.

Independent cold review — found and fixed: the icons' tiny "v" and "+2" text broke the 11px font floor (check-min-fontsize) — redrawn as strokes; the Cup roster row had dropped the owner's 10-character name floor (its test caught it) — kept at 10ch, the buttons wrap to a second line instead, with a 44px minimum; the relaxed lone-word rule now exempts only short labels that take 3+ lines (two lines never); the scramble board's name cell may break a long one-word nickname (overflow-wrap: anywhere; the held phrase itself is never chopped — gallery 07b-leaderboard-long-nickname at 320px, negative-tested); "/" break points only between letters (not "12/3", "9/9"); the chosen row's separator line turns transparent under the rounded gold border (same height, nothing jumps); check_game_icons ignores comments and scans the whole header element (matched span pairs) (negative-tested: an emoji, a commented-out icon).

Deploy: code only (0245 from 212.144 still required if not yet applied). Staging check: start a game — every game row shows its icon and the chosen one has the gold border; open a game — its header bar shows the new icon; the Games list shows the icon before each name.

## 212.146.261202 — CI fixes for 212.145; the line-ending check runs in four fonts and with long names

**No migration.** Code only (0245 from 212.144 still required). Fixes the two red CI checks on 212.145's push:
1. **charts:** the chart pop-up's close button grew to 24px in 212.144 (tap-target floor); the pinned 212.94 copy it is compared against (ci/fixtures/chart-tip-21294.tsx) now carries the same 24px. `npm run test:charts` was missing from the local bar — the bar is now `npm run ci` itself (application + charts + build lanes), plus the fresh-database chain.
2. **application → NO SPLIT:** CI's runner has no Roboto, so its text wrapped differently from the release machine: the team-round email's footer ended on "stats." and the admin daily legend on "/ issue". Fixed both, and three more the wider check found (the recap's FINAL eyebrow, "Available on this device", the WHS line before "how?").
3. **The check is no longer font-dependent:** `ci/check_no_split.mjs` lays every gallery screen out in the page's own font and in Inter (close to the iPhone's SF), Liberation Sans (Arial / Helvetica metrics) and DejaVu Sans (wide), at 320 / 360 / 390 / 430px — and a second time with long names ("Harshvardhan Parikh", "Karan Venkataraman"; `BNN_LONG_NAMES=1` in the gallery and recap mock-ups). ~2,400 layouts; all pass.

Independent cold review (before the production merge) — found and fixed:
- **P0:** `npm test` failed at "team rounds" (the footer now carries a held phrase), and the assertion baseline had been rewritten from that cut-off run (~35 suites dropped). Test fixed; the baseline restored from 212.143 and regenerated only from a green run (the local bar now refuses to update it after a failure).
- **P2:** a Cup scramble's spaced score "1½ – ½" and "2½–½" are now held whole. Held phrases are now checked to fit the screen — which found 26 real overflows with long names (e.g. "Probir Dasgupta · 6 holes", a 26px headline "Dasgupta won 11 skins"): a trailing badge or score now rides with the last two words only when they are short (≤ 12 characters), otherwise the last word; the headline's gold score with its last word. The rule is now in DISPLAY_RULES Part 11. The legend list in 0245's team_nickname and lib/scramble-teams can no longer drift (`ci/check_legend_list_parity.py`, negative-tested).
- **Second, narrow pass** (P3s, fixed): a follower riding with the last word can no longer cut a score that ends the text; DISPLAY_RULES Part 11 states both limits (20 / 12 characters) and the guard's known gap (hand-written no-wrap spans are not measured against their own column — on todo).
- **P3:** the guard rebuilds a stale gallery (a stale build had hidden the long-name failures); comments updated. Long names also found and fixed: "· no-show", "(organizer)", "Split · …", "beat …" rows.

Found, not fixed (pre-existing, 320px phones only — the overflow guard checks 390px): the scramble leaderboard table (337px), the Cup roster's side button (347px) and the team-round email (379px) are wider than a 320px screen. On todo/next-release.md.

## 212.145.261202 — A wrapped line ends on a phrase, not a lone word (the 212.144 standard, as the owner wants it)

**No migration.** Code only. (Owner, Dec 2, on 212.144's before / after: "I'd rather see 'need 4½' on the second line instead of 'more to win' which abruptly cuts off the top line … put 'about 3)' on the second line". 212.144's balancing split sentences in the middle; this keeps the top line full and moves a short phrase down.)
1. **The rule:** a line that wraps keeps the first line as full as it fits; the last line carries at least the last two words ("need 4½", "about 3).", "or better", "Das/Parikh") — never one word, digit or score alone. Scores stay whole (212.144).
   - **CSS:** app/globals.css `body{text-wrap:pretty}`, inherited (212.144 had `*{text-wrap:balance}`) — the browser's own "no lone last word" layout. Safari (iPhone, iOS 26+) applies it to every paragraph; Chrome applies it only some of the time (short uppercase labels, some widths), so —
   - **Held in the markup as well:** lib/no-split `noSplit(text, after?)` keeps the last two words (and a following badge or " · 17–1") on one line, unless that phrase is over 20 characters (it could run off a 320px phone). Applied to the shared labels (Eyebrow, FieldLabel, StatCard), the recap (headline, notes, Cup line, tiles, standouts), insights rows, personal-best rows (with the NEW tag), the game list title (with DRAFT / FINAL), confirm titles, the Teams step, team names on the scramble board, diagnostics labels; the emails (recap, team round) do the same for every text run. The text itself is unchanged.
   - Scores "1–1", "17–1", "2½–3½" added to the held-whole list; the skins and trifecta match totals no longer wrap.
2. **Fixed a 212.144 side effect:** `*{text-wrap:…}` on every element also reset each child of a `white-space: nowrap` element back to wrapping (the text-wrap shorthand sets the wrap mode too) — so text the code holds on one line (a leaderboard name with its handicap, a "Won 7&5" cell, "Amit Sud · 14 of 14") could wrap on 212.144. On body and inherited, nowrap holds again; the guard now fails on any no-wrap text that wraps (it catches the 212.144 rule).
3. **Guard** `ci/check_no_split.mjs`: a wrapped block of three or more words fails if its last line is a single word (was: ≤ 3 characters). Every gallery screen at 320 / 360 / 390 / 430px passes; no held phrase runs off a 320px phone.

Deploy: code only (0245 from 212.144 still required if not yet applied). Staging check: the recap's field note ends "…a normal day is / about 3)."; the Cup line ends "…Hawks / need 4½".

## 212.144.261202 — No split scores or stray words on a phone; the setup line stops saying "Team 2"; tap targets

**Migration 0245** (`0245_setup_line_team_names.sql`) — apply on staging, then production. Replaces one server function; nothing else changes. (Owner, Dec 2: todo/next-release.md items 1 and 2, release 1 of 2 — the Cup scramble split is 212.145.)
1. **Global display standard — no orphans, no split scores** (owner: "9&" with just the "7" on the next line "isn't up to the standard of BNN"):
   - **Every block balances its lines** (app/globals.css `*{text-wrap:balance}`; inputs excepted): when text must wrap, a fair share moves down — never a stray word, digit or "½" alone on the last line. One rule, every screen.
   - **Scores and results never break inside themselves** — "9&7", "9 & 7", "3 up", "−4", "+12", "A/S", "T3", "3½" go to the next line whole (lib/no-split noSplit: a no-wrap span, the text unchanged). Applied to the match / result lines: recap matches and highlight tiles, the scramble status, the scramble group card, the Cup match rows, the live page. The recap email does the same for every text run (email apps ignore balancing).
   - **New guard** `ci/check_no_split.mjs`: every design-gallery screen at 320 / 360 / 390 / 430px; fails on a split score or a last line of ≤ 3 characters under a full line. Without the rule it found 20 cases (e.g. the Cup line ending "Hawks need" / "4½", the recap field note ending "3)."); with it, none. The one left after the rule — the team name's ✎ alone on a line — now stays with the last name.
   - Not a font-size change: balancing keeps the size and moves the break.
2. **The players' "you're playing" line** (server, game_setup_line): a team without a nickname reads "Your team with Raj and Dev · Group 2" (was "Team 2 with …"); a nickname is still said ("The Hackers with …"). "Team N", "Match N" and 212.142's legend defaults count as placeholders — the same test as the app (team_nickname, internal, no grants).
3. **Tap-target guard** (`ci/check_tap_targets`) now reads padding written as a number (`padding: 0`, `padding: 4`), one-value and four-value paddings, and a `height` / `minHeight`; it reads only the button's own tag. It found 17 small buttons it couldn't see before (text links such as Retry, void, Undo, "override / add tee", remove guest; a 22px close button) — each now has `minHeight: 24` (or 24px), nothing wider.

Deploy: apply 0245, then the code. Staging check: open a finished recap and a Cup session on a phone — no line ends with a lone word or number; a scramble player's "you're playing" notification says "Your team with …" (or the nickname).

## 212.143.261202 — Teams named after their players; missing scores flagged and decided; recap tiles

**No migration.** Code only. (Owner, Dec 2 — todo/next-release.md items 1–4 and the defaults he took with "build it".)
1. **Team names from the players** (replaces 212.142's legend names, every team format): "Sud/Srinivasan/Sarin/Rathore", in line-up order; "Sud +3" where space is tight (a group card's team band for a team of 3–4, the share image's ★ line, a team-v-team match row with the full names under it, the game list); two players sharing a last name in a team or match get an initial ("Patel R/Patel N"); a guest's one-word name is used as is. Nothing is stored — the name follows the players. A nickname (tap the name on the Teams step) wins, with the players shown under it on the leaderboard; clearing it goes back to the players. Ryder Cup sides keep their names. 212.142's legend names and "Team N" read as defaults (lib/scramble-teams storedName, playersTeamName, teamNameOf; scrambleTeamsOf / lowdownTeamsOf take the players). The players' "you're playing" line from the server still says "Team 2 with Raj and Dev" for a team without a nickname (it reads the stored name — a migration to change it, not done).
2. **Missing scores — flagged, never silent; decided only when the game ends:**
   - **On the card:** a blank on a hole the group has moved past (someone on the card has a later hole) is marked "no score" and listed above the card ("Hole 5: no score for Raj"), in every format (a team's score in a scramble / alternate shot; not a no-show, not a Lowdown sit-out). The skipped-hole pop-up (212.111) still catches a hole nobody scored.
   - **End game / Finish my group:** the prompt now says what will happen to a hole still missing a score — match play: lost by the side without one (halved if neither); the Lowdown's leaderboard: the team counts its best N from those who scored; otherwise the hole doesn't count.
   - **Once the game has ended**, one rule in every match engine (lib/golf holeOutcome, resultHoles): a side with no score on a hole loses it; neither side → halved. Singles, Team Singles, four-ball (best ball and shootout), Trifecta (each leg), alternate shot, match-play skins (1:1 and 2 v 2), the Colosseum, the Lowdown team v team, the scramble team v team, the head-to-head card, the live page, the Cup tally, season and head-to-head records. While the game is live nothing changes: the hole stays open.
   - **The Lowdown:** a team counts its best N from those who scored once it has moved past the hole (or the game ended); the blank is still flagged and the recap says so ("Sud/Rathore, hole 5: no score for Raj — counted the best 2 of the rest").
3. **Lowdown ties stay ties** (owner) — no change.
4. **Recap tiles:** a tile with a lot in it (a tie, a pair, a long line) or an odd one out takes the whole row instead of a tall half-width box; short tiles still pair up (lib/recap-tiles). Top 3 pairs stack, each full width; Top 3 gross / net sit side by side only when every name is short and nobody ties at the cut. The recap email lays its highlight tiles out the same way.
5. **Defaults the owner took with "build it":** the recap's "Field avg (net)" line wraps on a small phone instead of running off it; the recap email carries the Lowdown (its board or matches) and each team's ★ line. **Held back:** the third default — a Ryder Cup scramble at 3 v 3 / 4 v 4 in its own tee groups — was built, then reverted after the cold review (the Cup group card and the Groups builder still read a scramble's matches from shared tee groups, so the split showed the wrong card and let Manage Game rebuild it). Back on todo/next-release.md.

Cold review (independent, before handoff) — found and fixed: the live page and the Cup tally weren't told the game had ended (now pass status); the Cup's scramble branch read raw holes; an early End would have decided holes nobody reached (now only holes the group played through — lib/golf playedThrough / closedMask; a shotgun start reads from its first hole); a side that never scored (no-show) would have "lost" every hole 10&8 (now unchanged); a no-show's own blanks flagged on the team column; two teams on the board with the same last names now get initials across the whole board; a nickname equal to an old legend default was silently dropped (now refused with a message); the recap's missing-score notes capped at 4 lines + a count and added to the Cup branch; the email and the app now share one tile layout (tileRows). Gallery guard: the scramble leaderboard's player-named team ("Sud/Rao/Das/Parikh") ran to 417px on a 390px phone — it now breaks after each "/". Follow-up fix: an ended game whose group skipped an interior hole (hole 1 and the last hole both scored) is read from hole 1, so the gap is decided, not mistaken for a shotgun start (a stretch of 4+ unscored holes still reads as a shotgun group that ended early, e.g. 15–18, 1–3).

Records: create / structure / create-complete regenerated after the revert — identical to 212.142 (ids normalised).

Deploy: code only. Staging check: create a Lowdown or Scramble — the Teams step names each team after its players (tap one for a nickname); on a group card leave one player's hole blank and score the next hole — the cell says "no score" and the card lists it; end the game with it still blank — the prompt says what happens, and in match play the hole goes to the other side.

## 212.142.261202 — Game picker, team names, Lowdown groups and "who counted", the head-to-head card, Champion of the Colosseum

**No migration.** Code only. (Owner's to-do, project doc todo/next-release.md — twelve items, all decided Dec 2; "build it".)
1. **Head-to-head card to the BNN standard:** long names wrap onto two lines (no "…"); the Match column is the app's short state — 2UP / 1DN / AS (lib/golf matchLeadLabel, as four-ball's hole detail); uppercase headers HOLE / GROSS / NET / WON / MATCH; the hole winner's net in bold green; Out, In and Tot rows. Still fits 320–430 px (ci/test-h2h-fit). The Lowdown team card takes the same headers and two-line names.
2. **Ryder Cup Lowdown tee groups:** 3 v 3 and 4 v 4 put each team in its own group (2 v 2 shares a foursome) — lib/scramble-teams cupLowdownTeeGroups, used by Setup → Groups' build, saving the teams, and Create. A Cup Lowdown's matches are no longer re-derived from tee groups. The match row says where each team is ("Reds thru 9 · Blues thru 8") when they differ. Honour system — no sign-off.
3. **Recap — who counted:** each player's credit ("counted on 15 of 18 holes, 3 net birdies"; with the rotation "of 16 holes played") with a bar; ★ "carried the team" to the most holes counted (a tie shares it); "Show every hole" opens each member's net per hole, the counted ones highlighted, "out" for a sit-out, the team to par and a TOT row. The share image shows only the ★ line. (Email unchanged: it carries the headline.)
4. **Scramble and Lowdown are Match play → Team.** One leaderboard by default; with exactly two teams a choice "One leaderboard (lowest total) · Team v team (win holes)"; a Ryder Cup session is always team v team. The Lowdown round robin is retired: an older game saved in match play with three or more teams reads as one leaderboard (lib/lowdown lowdownModeOf). Old Create drafts load under Match play → Team as one leaderboard. Manage Game offers Team v team only with two teams.
5. **"Champion of the Colosseum":** "Raj is Champion of the Colosseum — 6 points (6-1-0)"; a tie "Raj and Dev share the Colosseum crown on 5 points"; a Cup Colosseum keeps the sides' headline and adds "Champion of the Colosseum: Raj (4-0)". Also the game list line, the live page (once ended) and Help.
6. **Lowdown sizes stay 2, 3 and 4.** Pairs with best 1 read "best ball across the whole field: every pair against every other pair" (Create, Help).
7. **Team names after golf legends:** each new Scramble / Lowdown team is "Team <Legend>" from a fixed list of fifty men's and women's greats (no two alike in a game); tap the name on the Teams step to rename. Stored in foursomes[].name (team v team: a_name / b_name); a Ryder Cup match keeps the sides' names; games saved before keep "Team N". No migration.
8. **Teams step: no re-sizing.** The team size is picked once on Format (Scramble now too: "Teams of 2 / 3 / 4"); the Teams step offers "Balanced by handicap" (default, with "Rebalance" at the same size) or "Pick my own". The 2 / 3 / 4 buttons are gone.
9. **Pairs share foursomes, balanced:** the strongest pair (lowest combined course handicap) with the weakest, and so on; an odd pair plays as a twosome; a pair never joins a 3-man team. The Teams step shows "Group 1: Team Hogan + Team Ballesteros"; a pair can still be moved.
10. **Group scorecard names its teams:** a Lowdown card's columns are grouped by team (line-up order) with the team name above each group; a one-team card shows its name.
11. **The "counted" highlight is green** (#D6EDD9 fill, #3D8B5A ring, dark ink — C.countedFill / C.countedRing, components/game/counted-mark): the Lowdown team card, the recap's every-hole view, and the group scorecard's net badge once the team's hole is complete. Replaces bold + underline.
12. **Game picker, Option A:** the family cards (kept, with their icons) → under Match play, "WHO'S PLAYING?" — two large cards, Individual ("Every player for themselves") and Team ("Partners or teams, one result") → the games as a list, each with one line on what it is and a radio: Stroke — Stableford · Stroke play · Skins; Individual — Singles · Colosseum; Team — Team Singles · Ryder Cup style · Four-ball · Alternate Shot · Trifecta · Lowdown · Scramble · Skins. Settings below. Manage Game's Format tab lists formats the same way (components/game/setup/format-list).

**Cold review (one pass) — four P2s fixed:** a Scramble's drafted teams could be left match-shaped under one leaderboard (an older team-v-team draft, or a field that grew past two teams) and hide a team — Create now re-suggests whenever the line-up's shape and the scoring disagree, and one leaderboard refuses a match-shaped line-up; a Ryder Cup scramble's Rebalance in Create used the suggested size instead of the session's — it uses the session's, and Create checks the exact size as Manage Game does; a club team-v-team Scramble's legend names didn't reach the live page (its feed carries only the match name) — the names are kept in the match's own name too ("Team Hogan v Team Webb") and read back from it, so no migration; Manage Game's team v team balanced at the suggested size (7 players → three teams, unbalanceable) — a club team v team now always splits the field in two. P3s fixed: tapping the chosen Who's-playing card reset the game to Four-ball (now ignored); a Scramble "captains only" left over hid the Lowdown's Team v team; "who counted" is left out where every score counts (it gave everyone the ★) and no-shows are left out; the best-ball wording only for pairs with best 1; Rebalance keeps names without duplicates (and keeps team-v-team names), a rename can't duplicate another team or be a bare number; a Cup Lowdown's credit blocks name their match; the rename tap target is taller; the ★ is no longer gold (gold means act); Manage Game shows Team Singles by its name; the Lowdown Teams header reads the effective mode. Left as known: the recap's one-line "Field avg (net)" row runs wide on a 320 px phone (212.74's one-line choice, not this release); ci/check_tap_targets doesn't see numeric padding.

Records: the create / structure / create-complete records were regenerated; compared with ids normalised, the saved games are unchanged except the intended ones — "lowdown:match" with 8 players (three teams) now saves one leaderboard (lowdown_mode stroke), "scramble:match · teams of 2" is now four players (two teams; eight would make four teams), and two cases are added: "lowdown:match · two teams of 3" and "cup session · lowdown 4 v 4 best 2" (Reds group 1, Blues group 2 — it was one group of 8). Review labels: "Singles · Match Play", "Team Singles · Ryder Cup style". Guard updates: format selection (the list and the who's-playing cards), state inventory (+teamVersus, scrambleSize), the results contract (uppercase NET / GROSS).

Deploy: code only. Staging check: Create → Match play → Team → Lowdown (6 players, teams of 3) → the Teams step shows legend names (tap one to rename) and Rebalance; Format offers Team v team for the two teams; score a few holes → green highlights on the card; end the game → the recap's "who counted" and ★. Open a Colosseum match for the new head-to-head card.

## 212.141.261201 — The Lowdown: own-ball teams, best N scores count

**Migration 0244_lowdown_format — run it before deploying this build** (the app saves the new settings on create).

Owner (spec Nov 27, project doc specs/colosseum-and-lowdown.md; "yes" to building it, Dec 1; allowance defaults chosen Dec 1). Teams of 2 to 4 across the whole field, everyone playing their own ball and keeping their own card; on every hole a team counts its best N net scores — "Best 2 of 3".
- **Create:** Stroke play → Lowdown (one team leaderboard) or Match play → Team → Lowdown (team v team: two teams play one match; three or more play everyone, 1 point a win, the Colosseum's tie rule). Settings: team size (the balanced-teams start; mixed sizes allowed), scores that count, and **uneven teams: rotate sit-outs** (default) or count everyone. Teams step as a scramble's (balanced by handicap; a team never splits a group; pairs share a foursome).
- **Allowance** follows the settings — USGA Rules of Handicapping, Appendix C: best 1 of 2 85% (four-ball), best 1 of 4 75%, best 2 of 4 85%, best 3 of 4 / all 100%; four-ball match play 90% (owner: 90% whenever one score counts in match play). Teams of three are not in USGA's table — the owner's BNN defaults: best 1 of 3 80%, best 2 of 3 90%, all 3 100% (shown as BNN defaults). The organizer can still type any allowance.
- **The sit-out rotation:** a team bigger than the smallest sits its extra players out in turn, by line-up order (hole 1 the first player, hole 2 the second …), so every team counts from the same number of scores; over 18 holes a three-into-two team sits each player 6 times. Shown on the Teams line-up ("sits out 1, 4, 7 …") and on the scorecard (the cell greys and reads "sits out"; a score there still saves, it just doesn't count).
- **On the game screen:** the team board under the group scorecard (Play) and on Results — 1 · the teams (leaderboard / round-robin table / matches), 2 · everyone's own card (the same individual leaderboard as the Colosseum's). Tap a team for its card hole by hole: every member's net, the counted ones bold, "out" for a sit-out.
- **Ryder Cup:** a Lowdown session (team size and scores that count set on the session; one team from each side per match; the standard BNN team score). **Everywhere else:** the recap (headline, team board), the game list (your team's place), Season standings (the winning team is a win for each player; match play into the match record), head-to-head/partner records (match play), the live share page and the Cup live page, the players' "you're playing" line ("Team 3 with Raj and Dev · Group 2"), Help ("How does the Lowdown work?"), the member guide and one-pagers.
- **Server (0244):** games.lowdown_count / lowdown_mode / lowdown_rotation / lowdown_team_size with checks; Cup sessions accept 'lowdown' (+ lowdown_count); the setup lock refuses the Lowdown settings once scoring starts (its teams are already frozen; no switch to another format after scoring); the Cup guard keeps a Cup Lowdown team v team and within the session's size; both public feeds carry the settings; the setup line names the team. ci/assert-lowdown.sql proves each, both ways.
- **Engine:** lib/lowdown (one place a Lowdown hole is decided); the round-robin ranking is now one helper (lib/round-robin) shared with the Colosseum (its table unchanged — tested).

**Cold review (one pass) — five P2s fixed:** a player marked Out mid-round froze their team (their empty holes never completed) — a player now plays only the holes they have a score on, and the team counts the rest; uneven counted numbers in match play were compared on raw totals — holes now go to the lower net TO PAR of the scores counted (identical when counts match); a no-show who never scored no longer makes a team "bigger" (the rotation runs over the players actually in the field); Create's allowance now follows the drafted teams (5 players in teams of 3 make 3 + 2 → "all 2 count", 100%) and a resumed draft keeps its saved allowance; the Play banner said "Stableford Tournament" for a Lowdown (and a scramble). P3s fixed: with the rotation off the format no longer claims one pool; the match name is no longer gold on greenLight; the back button is a standard button; a sit-out cell keeps the player's name ("out · Raj") rather than dimming; a rotation tap no longer resets a typed allowance; a Cup Lowdown's size and count are the session's (read-only in Manage Game); the "no-show on a team" setup warning no longer fires once scoring has started. Left for the owner: a 3 v 3 / 4 v 4 Ryder Cup Lowdown puts the match in one group on one card (6–8 columns) — as the Cup scramble does; and the recap doesn't yet list who counted on each hole (the team card on the game screen does).

Tests: lib/lowdown (54: + the review's repros — allowance table, rotation fairness, best-N, no-shows, own strokes at the allowance, stroke board, one match, round robin, Cup, setup problems, words), lib/lowdown-render (25: board, team card counted/out cells, round robin, Results sections, settings and allowance note, builder sit-out line, recap), ci/assert-lowdown.sql (database), the real-browser phone fit now also covers the Lowdown's leaderboard and round robin (320–430 px), create/structure/v1.0-parity records gain the three Lowdown cases (every earlier case unchanged — checked with the shifted ids normalised). Full bar green; fresh-database chain; clean-extract preflight on the zip.

Deploy: **run 0244 first**, then the code. Staging check: create a Lowdown (e.g. 5 players, teams of 3 and 2, best 2) → Teams shows who sits out which holes → score a few holes → the team board under the card and on Results; tap a team for its card.

## 212.140.261201 — Colosseum Results shows both boards; the head-to-head card fits the phone

Owner, Dec 1 (mock-up approved): "in addition to the match play scores in the Results tab I also want to see the individual scores that are shown below the group scorecard. So one below the other … labelled" and "the scorecard view when tapped between any 2 players, make it fit the width of the phone, I don't want to scroll left to right".
- **Results tab (Colosseum):** two labelled sections, one below the other: **1 · MATCH PLAY — The Colosseum** (the standings, unchanged, with the team running score on a Cup/side Colosseum) and **2 · STROKE PLAY — Individual scores** (the same leaderboard as under the group scorecard: thru, gross, net, "v you", sortable, tap for the head-to-head card). The section headings replace each board's own eyebrow so nothing is labelled twice (`ColosseumResults`, components/game/colosseum-view; `embedded` on ColosseumView and IndividualLeaderboard). The Play tab is unchanged.
- **The head-to-head card fits the screen:** no sideways scroll. A fixed-layout table at full width with percentage columns; each player's name spans their gross/net pair (long names end in "…"); par and stroke index sit under the hole number; stroke marks sit under the gross score; the header's match state ("Won 10 & 8") never wraps. Used by both the Colosseum and singles' Details ›.
- **Both Results boards fit the screen too** (found by the cold review: the stroke-play leaderboard brought onto the Results tab was 55px wider than a 320px phone even with short names, and the standings overflowed with long names). Both are now fixed-layout tables at full width with percentage columns, no side padding in cells, and long names ending in "…"; the "v you" result is 12px so "Lost 1 up" / "Won 10&8" fit. This also fixes the same leaderboard under the group scorecard on the Play tab.
- **Checked in a real browser** (ci/test-h2h-fit.cjs, now part of `npm run guards`): the head-to-head card, the card inside singles' narrower Details › panel, and the whole Results tab, each at 320 / 360 / 390 / 430 px with the longest names, 3 strokes a hole and decided matches. The page never scrolls sideways, every table ends inside the screen, the state is on one line, and no cell's content spills into the next column (only names clip). Verified to fail on a too-narrow column and on the 212.139 leaderboard (471px wide at 320). ci/check_mobile_fit_contract requires the fitted layout for the card and both boards.
- Small: the card's hole column is a touch wider (two-digit stroke index in the singles panel); its footnote now names the W / L / ½ column correctly (it pointed at "Hole").

**Cold review (one pass):** P2 (the Results boards scrolled sideways) and three P3s (the fit test missed content spilling inside cells; it didn't model the narrower singles panel; the footnote named the wrong column) — all fixed above.

Tests: lib/colosseum-render (+5: two sections, match play first, labels, no doubled eyebrows, everyone in section 2). Full bar green; clean-extract preflight on the zip.

Deploy: code only, no migration. Staging check: a Colosseum → Results tab shows both boards labelled; tap a player → the card fits the phone with no sideways scroll.

## 212.139.261127 — CI fix: the one-pager guard no longer needs reportlab

GitHub's "application" lane failed on 212.138: "one-pagers: reportlab is not installed — the generator cannot run". The guard added in 212.136 (ci/check_onepagers_sync.py, first in `npm run guards`) regenerated the PDFs, which needs reportlab; only the marketing lane installs it. My local bar and the clean-extract preflight both had reportlab, so neither saw it — the same blind spot as the original miss, one lane over.
- marketing/onepager_manifest.py (standard library only) now builds the text manifest; marketing/make_onepagers.py imports it, so the generator and the guard share one rule and its output is byte-identical (checked: content file and both PDFs unchanged against the 212.138 zip).
- The guard compares the committed manifest with what lib/capabilities.json produces — no PDF build. The manifest is exactly the sheets' content, so a stale manifest is a stale sheet; the marketing lane still rebuilds and diffs the PDFs.
- Verified with reportlab hidden from the interpreter (passes) and against a stale manifest (fails, naming the fix).

Deploy: code only. No app change.

## 212.138.261127 — Staging feedback on 212.137: the "v you" column on one line; a team Colosseum shows the standard team score

Owner, Nov 27 (two screenshots of 212.137 on staging): "the final score card results display poorly on three lines … for teams play this needs the original color and format that we show for all other BNN team scores and the status of how many matches still undecided".

(1) The leaderboard's "v you" column wrapped a finished match onto three lines ("Won / 7 & / 5"). It now prints compactly and never wraps: "Won 7&5", "Lost 1 up", "2 up", "A/S" — the margin as head-to-head records print it (lib/match-outcomes compactMargin). (2) A team (Ryder Cup / side v side) Colosseum showed its own plain sides bar. It now draws the SAME running-score block as every other BNN two-team format — team names in their colours, decided points large in Georgia with the leader in gold, "If every match ended now" while matches are out, the matches-still-out line and the clinch banner ("Orange needs 1 match point to win this session", "Mauve wins, 5–4") — because that block is now one component, `TeamRunningScore` (components/game/scoring-views), extracted verbatim from the team singles view, which uses it too. `colosseumSidePoints` now returns decided and projected points separately and counts unstarted matches as still out.

Tests: lib/h2h-card-render (+3: the 'v you' cell never wraps; a decided win reads "Won 10&8", a loss at 18 "Lost 1 up"), lib/colosseum-render (+2: the shared running-score block with its label; the matches-out / all-in line), lib/results-outlook-render (34, unchanged — team singles draws the extracted block exactly as before). Full bar green; clean-extract preflight on the zip.

Deploy: code only. Staging check: a finished Colosseum → leaderboard under the card, "v you" on one line; a team Colosseum → the running-score block (team colours, matches still out, clinch line).

## 212.137.261127 — The head-to-head card ("how am I 1 up thru 11") and the leaderboard under the scorecard

**Owner, Nov 27 (mock-up approved): "show an individual leaderboard at the bottom of the scorecard so everyone can see what everyone else is doing … clickable … shows both gross and net … look at the match progression; also in the main leaderboard when I click on an opponent, the same thing."**
- **The head-to-head card** (lib/head-to-head, components/game/head-to-head-card): one match, hole by hole — both players' gross and net with each player's own stroke dots, who won the hole on net (W / L / ½), the running state after it, the Out line; above the table "To win: win 2 of the last 7, or halve 3 · Mike needs 7 of the last 7" (or "Dormie — a half of any hole wins it" / "Dormie against you — win every hole left to halve the match"), from the one closeout rule; below it "Strokes to come" for each player and "The swing" (each player's best lead and when). The viewer's pair of columns is shaded and the viewer is on the left when in the match. One component for two formats: a **Colosseum** match (strokes off each player's own card) and a **singles** match (strokes off the difference) — singles' Details › now opens this card in place of its net-only progression table (the same MATCH PROGRESSION anchor and HScroll, so the mobile contract and the Ryder/results guards hold; three ci checks re-pointed at the card).
- **The leaderboard under the scorecard** (components/game/individual-leaderboard), on a Colosseum's Play tab beneath the group card: everyone in the field, thru, gross (and to par), net to par through the holes played, and "v you" — the viewer's match with each player, dormie and finals included; sort Net / Gross / v you; players yet to score listed beneath. Tap a player → the head-to-head card from your side; ‹ Leaderboard back. (The net/gross columns are any own-ball format's; the "v you" column appears only where there is a match — a Stableford can take the same component later.)
- **From the standings**: a player's match row (My matches, or any player's list) opens the same card; ‹ back returns to that player's list. AUTO/DISPLAY unchanged: no new idioms (table on cream, btn(), Georgia numerals), gold never on greenLight.
- **Fixed on the way (212.136 bug, caught by the card's test):** the "gives / gets" line had the sign backwards — a scratch player read "gets 4" against a 4-handicapper. The lower handicap GIVES. Engine and stakes line corrected; tests pinned.
- components/hscroll guards ResizeObserver (the render harness has none; a browser without it still scrolls).

**The cold review (one pass) and what it changed.** P2: the singles card opened from the OPPONENT's side when a team pairing is display-reversed (the viewer was tested against the stored pairing, not the swapped players) — fixed, with a reversed-pairing render case for both viewers. The three design guards failed on the first draft (a 2.25:1 placeholder dash, 24px sort buttons, off-scale cell padding) — fixed. The stroke dots were hand-drawn in the legacy colour, one circle for both bases — now the scorecard's `strokeGlyph` with the basis named by the caller (circle = course for a Colosseum, triangle = off the opponent for singles), the strokes themselves from `strokeSets` (the 185.0 one-source rule; the guard now sees the card). The running state and the swing printed beyond a decided margin (10 & 8 then "18 up") — capped at the closeout, as the headline is. Strokes-to-come was index-based (a skipped hole with a stroke went missing, a played one listed) — by holes not yet played by both. Leaderboard rows were tappable where no match exists (a teammate in a side-v-side Colosseum, a viewer outside the field) — tap, cursor and footnote only where a match exists; shared places read "T2"; no places under the "v you" sort; the same divider token as the table above. One printer of a match's state (`matchStateLabel`), `inField` exported and reused. Loss is never the scorecard's under-par red. The card's boxes keep contrast inside singles' greenLight panel. "gives 4" under an opponent's name now reads "you give 4 / Raj gives you 4". Orphaned progression code removed.

Tests: lib/head-to-head (26: rows, hole results, running state, what is needed incl. dormie both ways, decided matches, a skipped hole, strokes to come, the swing), lib/h2h-card-render (17: the card standalone, the leaderboard's rows / sort / tap / back, the standings' match tap / back), lib/match-results-presentation (+6: Details › opens the card from the viewer's side, reversed pairing), lib/colosseum (40, sign fixed). No migration.

Deploy: code only. Staging check: open a Colosseum with scores → under the group card, the leaderboard; tap an opponent → the card, "To win" line, strokes to come; Standings → My matches → tap one → the same card; a singles game → Details › shows the card.

## 212.136.261127 — The Colosseum: everyone plays everyone (and, in the Ryder Cup, everyone on one side plays everyone on the other)

**The format (owner, Nov 27).** A new own-card format beside Singles under Match play → Individual. Every pair of players in the field is a match read off the scorecards everyone already keeps — 8 players is 28 matches (n(n−1)/2), nothing extra to enter, no pairings to set. A hole goes to the lower NET on each player's OWN strokes: full course handicap × the game's allowance ("haircut"), by stroke index — the Stableford basis, so the dots on the card ARE the strokes in every match (the owner chose this over strokes off the lower handicap per pair: one card, one rule, the same in all 28 matches). 1 point a win, ½ a halve; a match still in play counts as it stands; ties on points break by the matches between the tied players, then aggregate holes up. A match between tee groups counts through the hole both have played. Match state (thru, "3 & 2", Halved) comes from the ONE closeout rule, so a decided match freezes at its margin like a singles match. APP_RULES 8d.
- **Engine** lib/colosseum (`colosseumMatches`, `colosseumStandings`, `colosseumPlayerMatches`, `colosseumSidePoints`); every reader of a game's results uses it — the game screen, the recap, head-to-head, the live page, the Cup.
- **Game screen** components/game/colosseum-view: the standings table (pos, name + course handicap, W/H/L, points, holes up) with the signed-in player's "My matches: 4 up · 1 down · 2 halved so far" strip above it; tap any name for that player's matches (opponent, gives/gets N, group, state, thru). One row a player however big the field — never a card per match (16 players is 120). The Scorecard is the existing group card, untouched.
- **Create**: Match play → Individual → Colosseum; setup is field, handicaps, tees and groups, straight to Play. The Players hint counts the matches; three is the smallest field. Side contests stay; six-hole segments and skins are off (`leg_config` none, as alternate shot). Allowance defaults to 100%, editable as for every format. The format can be switched with Stableford / stroke / individual skins once scoring has started (same cards reread; 0243 widens the server's setup lock to match), never with a team format.
- **Team Colosseum / the Ryder Cup** (owner, later the same day: "every person plays a match against each individual on the opposing team"): with two sides only cross-side pairs are matches — 6 v 6 is 36, not 66 — each worth the session's points, ½ each halved; the sides need not be equal. A Cup session format "Colosseum" plans PLAYERS A SIDE (matches = that squared, up to 10 a side) and defaults to ¼ point a match so a 6-a-side session is worth 9, beside a four-ball's 3; the organizer can change it. The session's Create flow is Individual → Colosseum with the Team tile on and the Cup's sides; the game screen shows the sides' score above the table; the Cup page shows decided/total and sends you to the game for the table rather than listing 36 cards; the Cup live page scores it through the shared legs engine. Outside the Cup the same Team tile makes a side-v-side Colosseum.
- **Everywhere else**: recap (the table, "X won the Colosseum with 5½ points (5-1-1)", biggest win, unbeaten; a team Colosseum's headline is the sides' score), head-to-head records (every decided pair, tappable to the game), the game list's result line ("T2nd of 8 · 4-2-1 W-L-H · 5 pts"), the season standings (Stableford/stroke/best ball/trifecta + Colosseum: a first place is a win — never each of the 7 match wins; every match goes into the match record), the club report's rivalries, the live share page (the table) and its summary, the line-up (match count), Help (two answers), the data export, Manage Game's Format picker. Rounds post to history exactly as Stableford's (GHIN panel, personal bests, badges, insights).

**Server** migrations/0243_colosseum_format.sql: `guard_game_setup_locks` (0222's body verbatim) with 'colosseum' in both own-card lists; the Cup session format check gains 'colosseum'. No grants or policies change; `game_type` has no constraint. Registered in docs/sql/check_what_is_applied.sql (0185–0243) and MIGRATIONS.md; ci/assert-setup-locks.sql gains the Colosseum cases (Stableford ↔ Colosseum allowed after scoring, four-ball → Colosseum refused; negative-tested against the old body).

**The cold review (one pass) and what it changed.** HIGH: a four-ball's or team match's two teams carried over on a format switch to Colosseum, silently making it side v side with no way back (Manage Game had no toggle for it) — `buildFormatPatch` now stashes and clears the teams on a switch TO Colosseum, and Manage Game → Players offers "Everyone plays everyone / Side v side" for a Colosseum (before scoring), restoring the stash. MEDIUM: the public live page scored a team Colosseum two ways (the team standings cross-side, the table every pair) — the table now carries the sides; the match count was written three times (header, line-up, view) — one rule, `colosseumMatchCountFor`; a player marked Out mid-round vanished from every match including decided ones — now, as in singles, a player who has scored stays in the field and their matches stand on the holes played (a no-show who never scored is not in the field), and the confirm says so. DISPLAY: gold on greenLight (DISPLAY_RULES 7) in the strip, the tap-through and the viewer's own row → cream; "T" on shared places from the engine (`pos`); the ½ printer once (`fmtHalf`); W-L-H column order as the recap and game list print it; the back button on btn(). LOW: the Cup planner plans a square, so a Cup Colosseum's Create requires equal sides; the strip's "so far" clears on the player's own matches; eighths print as glyphs (¼ a match halved); "tied on 1 point". Tests for every one (policy ×8, structure ×2, engine ×8, render ×2).

**Tests**: lib/colosseum (40: hand-worked 2- and 4-player fields, allowance, closeout, cross-group thru, tiebreaks, no-shows, unstarted, the Cup filter and side points), lib/colosseum-render (15: table, strip, tap-through and back, column order, sides' score, recap table and headlines), lib/competition (+1: a Cup Colosseum at ¼ a match, 2 × 3 = 6 matches, Team A on the left), lib/game-type-coverage (walks GAME_TYPES: label, shape, payload — this is what forced every switch to say what it does for the new type), create-game-format / create-behaviour (22 reachable shapes: + colosseum, colosseum:team; golden regenerated — the existing cases differ only by the renumbered fixture ids, checked), structure / create-complete behaviour (34 cases incl. the Cup session; golden recaptured on the local chain), ci/check_capabilities_formats.py, ci/check_competition_contract.py (+1), ci/check_team_play_altshot_contract.py updated for the leg_config line. Full bar green; clean-extract preflight on the zip.

**Post-hand-off fix (GitHub "Marketing one-pagers in sync" failed on the first 212.136 commit).** The one-pagers are generated from lib/capabilities.json, which gained the Colosseum; the sheets were not regenerated before hand-off because no lane of the bar ran the generator. Fixed in this tree: marketing/onepager-content.txt and the two PDFs regenerated, and a new guard ci/check_onepagers_sync.py (first in `npm run guards`, so the clean-extract preflight runs it) regenerates and fails when the committed content was stale. Lesson → guard.

Deploy: **0243 first**, then the code. Staging check: create a Colosseum with 3–4 players, enter a few holes on the group card → Play shows the table and your strip; tap a name; end the game → the recap table; Profile → head-to-head gains the matches. Cup: add a Colosseum session (players a side, ¼ pt) → create the session game → the sides' score above the table.

## 212.135.261127 — A deleted game is deleted on the phone too; "Game not found" is said; unsyncable entries are cleared; the activity log names the device

**What the owner hit (Nov 27, staging game 610175 "Trifecta / Forest / Aug 29").** Deleting or reopening the game gave "Couldn't delete that. Try again" — error P0001 with no message shown. Running `admin_delete_game` by hand said "Game not found": the game had been deleted by the system-admin Delete from his phone at 23:11 Eastern the evening before, but the phone kept its snapshot, score backups and active-game pointer, so Profile still listed it as "not synced", it could still be opened (FINAL, with the admin repair panel), and "Reopen" logged "System admin reopened game …" without the server having done anything. Three gaps, each closed:
- **The system-admin Delete now does the same local wipe as the organizer's Delete** (components/tournaments.tsx `adminDeleteGame`: archive, `clearAllGameScores`, `clearActiveGame`). The organizer's path had it since 212.26; the admin's never did.
- **The server tells the truth on a missing game** (migrations/0242_deleted_game_truth.sql): `admin_reopen_game` and `admin_delete_game` raise `Game not found` (P0002) instead of returning quietly, and log their own activity rows — with the device — only when they did something. The app logs only on success, so a false "reopened" line cannot be written again.
- **Rule messages are shown** (lib/errors.ts): P0001/P0002 are the app's own rules refusing — "Game not found", "Only a system admin can delete this game" — and are now the advice line instead of "Try again".
- **A game the server no longer has is recognised when the phone is online** (`load` in the game room): a "no row" answer is followed by `game_exists` (SECURITY DEFINER, membership-blind, so a member who was merely removed from a game is not mistaken for a deleted one); when the game is gone its local copy is archived and cleared, "This game was deleted. Its copy on this phone has been cleared." is toasted, and the room closes.

**Unsyncable entries are cleared automatically (owner decision: "Yeah automatic").** Profile's notice (and the sign-out check) now asks the server for the status of every pending entry's game (`games_states`: the status of the member's own games; a game that exists but the member is not in reads `not_member` and is left alone — the cold review's point that a member REMOVED from an active game must not be told it was deleted) and retires the member's OWN entries for games that are DELETED or ENDED — they can never be sent. A recovery copy is archived first (Profile → Download saved scores), the entries and their watermarks are removed, a deleted game's snapshot goes too, and the row says "Unsynced entries for 1 deleted game and 1 ended game were cleared — they could no longer be sent." Offline or refused: nothing is cleared on a guess; when the archive cannot be written (a full phone) the note says so instead. Entries for active games, and another identity's outbox on a shared phone, are untouched — the cold review's first draft of this release judged every identity's entries by the signed-in member's game list and would have removed another account's scores without a copy; fixed before hand-off and pinned in ci/check_sign_out_contract.py. AUTO_BEHAVIORS A8, HANDOFF standing rule. This is what clears the owner's eight stale items (341750 ended Oct 28; 610175 deleted) without a tap. lib/sign-out `splitRetired` / `retireItems` / `retireUnsyncable` / `retiredSummary`.

**The activity log names the device (owner, Nov 27: "add a device ID and a decipherable name").** lib/device-identity: a per-installation UUID minted once and kept across sign-out (`bnn_device_id_v1`), and a name from what the browser says — "iPhone - home-screen app", "iPhone - Safari", "Windows PC - Chrome", "Mac - Safari". Browsers expose neither a computer's name nor an iPhone's model, so this is as decipherable as it gets without asking the member to name the device. Both travel as request headers (`x-bnn-device-id`, `x-bnn-device-name`, beside the existing `x-bnn-scoring-device` token); every client-logged action stamps `details.device = {id, name, token}` (lib/activity `loggedDevice`), and — owner, mid-build: "for ALL activity that we track, include device ID and name" — a BEFORE INSERT trigger on activity_log (`activity_log_stamp_device`, 0242) stamps the same shape from the request headers onto EVERY row that arrives without one, whoever writes it: the app, a server function, a trigger. A scheduled job has no request and gets no device, which is the truth. Members cannot call `request_device()` or the trigger function directly. Admin → Activity shows it on the row ("… · iPhone - home-screen app (3f2a9c10)"). The client no longer logs the admin reopen itself (the server row would have been duplicated). Existing rows stay `details: null` — the device is known from this release on.

Tests: lib/sign-out (65), lib/sign-out-row-render (4), lib/device-identity (9), lib/errors (29, rule messages — checked before the message regexes, so a rule saying "has expired" is not read as a sign-in problem), ci/test-scoring-device (the device headers are sent), ci/assert-deleted-game-truth.sql (reopen/delete of a missing game refused; both log the device's token, id and name; a plain client insert is stamped, other details are kept, a device the row already names is kept, and a row written outside a request carries none — negative-tested by dropping the trigger; `games_states` reports own games' status and `not_member` for the rest; anon has nothing — by privilege; negative-tested against the old reopen body); `game_exists` classified in ci/assert-game-permissions.sql. Security contract: `game_exists(uuid)`, `games_states(uuid[])` definer-execute for authenticated.

Deploy: **0242 first**, then the code. Staging check: Profile → the eight stale items are replaced by the one-line "were cleared" note; Admin → Activity → the newest rows end with the device name.

## 212.134.261126 — CI fix for the 0241 assertion; the Profile's unsynced-scores notice opens the game and names the holes

GitHub's database lane failed on 212.133 at ci/assert-my-data-exports.sql:52 — "server closed the connection unexpectedly" — the Supabase stack's Postgres backend closed the connection during the assertion's anon block, which switched the session to `anon` with a bare top-level `set local role anon;`. No other assertion file does that: ci/assert-anon-boundary.sql checks anon by privilege, ci/assert-draft-private.sql switches inside a DO block via execute. The local chain (plain PostgreSQL 16) ran it fine, which is why it was not seen before hand-off.
- ci/assert-my-data-exports.sql: anon (and members' write privileges) are now checked with has_table_privilege / has_function_privilege — no role switch. Negative-tested (granting anon select fails it).
- ci/check_recurrence_guards.py gains K: a top-level `set role anon` in any ci/assert-*.sql fails the guard (negative-tested). Lesson → guard.
**Profile → the unsynced-scores notice (owner, Nov 26: "that should be clickable to take you to the game directly").** Each item is now a button: "Saturday Stableford · #481207 · Amit: 2 holes not yet synced · holes 3, 7 · Open ›" — the holes whose phone entry differs from the server's copy are named, and tapping opens the game; opening the scorecard is what sends the entries (the outbox runs there). lib/sign-out `unsyncedWork` items carry `gameId` and `holes` (lib/draft `pendingHoleNumbers` — the one rule; `rowPendingHoles` is its length); components/sign-out-row renders them on the head-to-head row's standard; ProfilePanel passes `onOpenGame` through. Tests: lib/sign-out (45), lib/sign-out-row-render (2).
**What "not yet synced" means, written down (docs/sql/inspect_unsynced_game.sql, read-only, for the owner's two staging games).** The game room keeps, per player row THIS phone scored, a backup (the phone's entries) and a watermark (the server's copy as last confirmed). A hole is pending when they differ on strokes, putts, fairway, penalties or sand. The outbox resends pending entries only while the scorecard is open on the PRIMARY scoring device and the game still accepts scores — so a never-confirmed entry stays pending for good when the game ended first (ended cards refuse writes), another device became primary, or the scoring version moved on. A confirmed entry never goes pending again (a later correction on the server is taken on the next open). The other direction matters too, and the cold review corrected the first draft of this note on it: on a still-active game, opening it from the primary phone RESENDS a pending entry, so the phone's value wins over an organizer's later correction or the staging randomiser — pending work is the phone's unfinished business, not a record of the server. "Sync now" on a phone that is no longer the scoring device now says so instead of doing nothing. And the backups belong to the PHONE, whoever the player is: a keeper scoring the group holds one per player, which is why other players' unsynced scores appear on the keeper's Profile and hold the keeper's sign-out (game 341750). The script shows the server side per player so it can be compared with the holes the notice names. Product question left with the owner: when a game is ended, pending entries that can never upload should probably be archived and cleared rather than flagged forever; and whether a pending entry should ever overwrite a server correction on an active game.

Deploy: code only (0241 before the code where not yet applied). Staging check: Profile → the amber notice → tap an item → the game opens.

## 212.133.261126 — Head-to-head records open their games; "Email me my data" under Profile

Owner (Nov 26): "we should make head to head records clickable that shows the summary of the game that created the record (lost 4&3 to x on Nov 3rd at Francis Byrne)"; "implement … download my data and put that under profile with an email to the registered address". (His correction on the way: the round detail's "Post to GHIN" panel already exists — the proposed email block was withdrawn.)

**1. Head-to-head & partners (Profile).** Every row is tappable: it opens the matches behind the record, newest first, each as "Lost 4&3 · Nov 3 · Francis Byrne" (partners' lines add "with …"), and tapping a match opens that game's recap; the Back from the game returns to Profile. lib/match-outcomes: outcomes now carry the course; `H2HRow`/`PartnerRow` carry `matches` (`RecordMatch`); `recordMatchLine()` is the one line format. The rows themselves (W/L/H, the partnership rate, the best partner) are unchanged.
- The cancelled-games question: there is no cancelled state — a game is active, ended or deleted, and the record counts only ended games with decided matches — so a surprising entry is an ended-but-abandoned game or one the daily job completed. Now the member can open it and see. A "Void this game" for organizers remains the owner's call.
- Test: lib/head-to-head-render (7, +4): hidden until tapped; the line reads as the owner asked; tapping opens that game; tapping the row again closes.

**2. Your data (Profile → YOUR DATA).** "Email me my data": the member's rounds, holes and games as three CSV files — rounds.csv (one row per round: date, course, tee, rating and slope, par, gross, to par, course handicap, net, Stableford points, differential, adjusted gross, putts, penalties, GIR, fairways, source and game code, club), holes.csv (one row per scored hole: par, stroke index, yardage, strokes, to par, strokes received, net to par, putts, fairway, penalties, greenside bunker) and games.csv (one row per club game played: code, name, date, course, format, players, status, your result, your gross, your match results) — emailed to the ADDRESS ON THE ACCOUNT, never one typed in (the request carries no address; the route reads the recipient from the session). Excel-friendly: a UTF-8 byte-order mark, CRLF, YYYY-MM-DD dates, quoting only where needed. Only the member's own data; opponents' and partners' names in match results only; nothing from Money. Test clubs' games are left out as everywhere in stats.
- **Migration 0241_my_data_exports.sql:** the ledger (user, when, to, status, counts, error) — members read their own rows; only the server writes; `my_data_export_next_allowed(user)` is the once-a-day rule (successful sends only), used by both the route and the card. Security contract: +1 policy (own rows, select), +1 grant (authenticated select) — the snapshot diff is exactly those seven lines; registered in the applied-check (0185–0241), MIGRATIONS.md and both fresh-database scripts.
- app/api/my-data/route.ts: GET reports the state for the card (address, next allowed, last send, whether mail is configured); POST verifies the signed-in caller, enforces the day, loads the member's rows with the service client (every row, paged), builds the files, sends from the round-email Gmail sender with the three attachments, records the ledger row; a mail failure is recorded as failed (and does not consume the day) and reported honestly; without the mail keys (staging) it says so with a 503 and sends nothing.
- components/your-data.tsx: the card — the address it will go to, the button (disabled with the reason when not allowed or not configured), "available again …" for the day, "Last sent … to … · N rounds, M games". The card sits above Sign out. Help gains "How do I get a copy of my data?" and "Where can I see the games behind my head-to-head record?"; AUTO_BEHAVIORS lists the export among explicit-tap actions.
- Tests: lib/my-data-export (15: CSV mechanics, both rounds' figures against the app's own functions, holes per row with received strokes and net, the game rows, no Money); ci/test-my-data-route.cjs (12, in the suite: the actual route — signed out 401, account address only, three attachments, ledger row, 429 within the day, failure recorded, 503 without keys, GET state, and the route reads no recipient from the request); ci/assert-my-data-exports.sql (own rows only; no member insert/update/delete — negative-tested with an opened policy; the day rule ignores failed attempts; anon has nothing); lib/your-data-render (6: the card's states and a tap).

**The cold review (docs/REVIEW_BRIEF.md) and what it changed.** The review read the verification logs before the author did and found the bar had NOT passed: 0241 had not registered my_data_exports.user_id in the account-merge registry (0190; the fresh chain stopped at assert-account-merge), the table was missing from ci/public_tables.json, the export read a round's stored course_handicap directly (the two handicap guards), and the Profile return path changed a literal the lifecycle guard pins. All four fixed; the bar then run to completion and every log read. It also found the route did not check account status (a pending or banned account could use the shared Gmail sender) and that failed attempts were unthrottled — the route now refuses any account that is not active/unbanned (the canonical rule), writes the ledger row BEFORE sending ('sending' holds the day, so two taps cannot both send), and a failed attempt holds 15 minutes. Worst case, written down: one email a day to the member's own address from an active account; nothing else reachable. Also from the review: one handicap rule for the whole export (rounds.csv's course handicap and net now come from chBasis like holes.csv's received strokes); games.csv consistent by format (shared-ball formats carry the team result and team, never a personal gross; match lines only for ended games); the card's dates in local time; the email no longer claims to be "everything"; an always-true test assertion fixed; the recipient test now checks the full to/cc/bcc set and that POST takes no request; partners' lines and newest-first ordering tested. Not taken: concurrency beyond the write-first ledger (good enough for one member tapping twice); the GIR/fairway attempt counts in rounds.csv (holes.csv has them per hole).

Full suite, lint, all guards, the application lane, the update and diagnostics lanes, the fresh-database chain (0001–0241 with every assertion file and the security contract) and the clean-extract preflight pass — run to completion after the review, every log read.

Deploy: apply migration 0241 on staging, then the package; on production, 0241 (after 0238–0240) before the code. Staging sends no email (no mail keys), so the card shows the button disabled with "Email isn't set up on this server (staging)"; the real send is checked on production with the owner's own account. Staging check: Profile → Head-to-head → tap a name → tap a match → the game opens → Back returns to Profile.

## 212.132.261126 — iOS 26's blurred top edge; the cold review's sign-out corrections; the review brief as a standing step

Owner (Nov 26): "the top border is blurred in the app … I have noticed this in production as well … figure out why this is happening in the first place"; keep the independent reviewer on security, integrity, display consistency, workflow, and compliance with every documented ground rule; "yes go ahead and fix all of this".

**1. The blurred top edge (installed app, iOS 26).** Not the app's CSS — nothing in BNN draws a blur. The app ran with `apple-mobile-web-app-status-bar-style: black-translucent`, which puts the page UNDER the status bar; since iOS 26 the system fills that strip and roughly 45–60pt below it with its Liquid Glass scroll-edge effect, so the top of whatever sits first (the staging frame; in production the logo card and the club chip) is smeared. It appeared in production without a code change because the phones updated. No CSS or meta switch turns the effect off.
- app/layout.tsx: `statusBarStyle: "default"`. The web view starts below the status bar; iOS paints the bar from `theme-color` (#0E3B2E, the app's green, so it looks the same); no page pixels sit under the glass. `viewport-fit=cover` stays for the home-indicator inset. When installed, `env(safe-area-inset-top)` becomes 0; the viewport rule (installed → layout viewport, lib/viewport-height.ts) is unaffected, and ci/check_shell_geometry.py gains the "iPhone 15 Pro Max, 212.132" profile (top inset 0) — passes.
- **Caveat the owner must know:** iOS reads this value once, when the icon is added to the Home Screen, and caches it. An existing install keeps the blur until the icon is deleted and re-added; the browser tab (most members) gets it on the next load. The on-device proof is the standing one: re-add the staging icon, look at the top edge, and read Admin → Diagnostics VIEWPORT DIAG (appH_var = innerHeight, navBottom = innerHeight).
- Honesty note: one PWA maintainer reported the band persisting after this change; others report it gone. On-device is the only proof.

**2. Sign-out, corrected (from the independent review of 212.130).** Four gaps between the sheet's promise and the code, each now closed and tested (lib/sign-out.test.ts 26 → 35):
- The saved-score verification's "Recovery copies" (`bnn_verified_score_recovery:*` — a member's overwritten local scores, which the app tells them stay available) were removed by sign-out. They are now kept, like the scoring archive.
- An outbox saved before the account was identified (`bnn_device_scores::<token>:…`) was listed as at risk, then removed without being archived. Any outbox whose identity is not the signed-out member's is now kept.
- If the recovery archive could not be written (a full phone — the very case of 212.130 §3) the member's outbox was removed anyway. Now the archive is written BEFORE the sign-out call (it is non-destructive), and if it fails the member is asked a second question, still on the app's own sheet: sign out anyway and the scores stay on this phone and reappear at the next online sign-in here — which they do, because the outbox AND the device-owner marker are kept (the cold review of this release found that keeping the outbox alone left it unreachable: the next sign-in minted a new token). Nothing is toasted after the sign-out, when the screen that shows toasts is gone. Profile → "Download saved scores" no longer depends on writing the archive first (it threw on exactly that phone and the tap did nothing): the file is built from the live keys plus the archive.
- A legacy, unprefixed score key (pre-outbox) is treated as the signed-in member's: listed, archived, and kept on the full-phone path.
- The paused-account screen now mounts the Toaster and ConfirmHost, so its sign-out question and errors use the app's own sheet rather than the browser's dialogs (APP_RULES popup rules; found by the review).
- The sheet listed another account's pending scores as "will not resume" although they are kept. The sheet now lists only the signed-out member's own items and says that the other account's are kept; the Profile row likewise.
- ci/check_sign_out_contract.py now holds the keep-rules and the new order (scan → ask and archive → await → clear; nothing toasted after the clear), and its "every auth.signOut() is inside the flow" rule is whitespace-insensitive over the file and also catches aliases, bracket access and any local-storage sweep outside lib/sign-out.ts (negative-tested with a two-line call). lib/sign-out.test.ts: 42.

**3. The "phone nearly full" notice actually shows.** The first failed cache save usually arrives while the page's own files are loading, before Home's Toaster exists, so 212.130's notice was dropped. components/toast `notifyInfoInApp()` holds an in-app notice until the Toaster mounts (never a native alert); test lib/held-notice.test.tsx (5).

**4. Housekeeping from the reviews.** ci/check_test_discovery.py now counts only scripts REACHABLE from `test`, `guards`, `ci:app`, `ci` or a workflow (a script nothing runs no longer counts), and covers ci/test-*.cjs|mjs and ci/check*.py as well (invoked by a reachable script, a workflow or a ci/*.sh, or named as optional with the reason — three are). That found two passing guards no script ran (authorization hardening, mobile fit — now in `npm run guards`) and one asserting an argument removed in 183.0 (ci/check_trifecta_scoring_argument.py — deleted; the three "failures" it reported were correct calls). A one-line guard holds the status-bar value. SeasonStandings: the duplicate scope-reset effect was removed (club-hub already keys the component by club). A stale file reference in lib/season-rounds fixed. 185 lib test files, none orphaned.

**5. The review brief — docs/REVIEW_BRIEF.md.** (HANDOFF.md carries the new standing rules.) The standing step: every drop is reviewed cold before hand-off — data loss, security and integrity, correctness (one rule, one implementation), display consistency against DISPLAY_RULES, workflow, compliance with APP_RULES / DISPLAY_RULES / AUTO_BEHAVIORS / SECURITY_CHECKLIST / the HANDOFF standing rules as its own severity-ranked section, and tests that do not test — reported as a ranked table with EXECUTED / SOURCE-INSPECTED / MODELLED labels; the author assesses, the owner decides scope. This release was itself reviewed cold before hand-off (see the entry's closing line).

Reviewed cold twice. The first pass found the two full-phone gaps and the paused-screen dialogs above (fixed). The second pass found that writing the archive before the sign-out meant three FAILED sign-outs (offline, "Sign out anyway" each time) pushed earlier recovery entries — another member's included — out of the 3-entry archive: a failed sign-out now puts the archive back exactly as it was (test: three failures, archive unchanged; lib/sign-out.test.ts 44). It also found the full-phone question over-promised: the kept scores come back only if no other device has scored for the member since (the server's rule, 0166); the wording now says so and points to Download saved scores otherwise. And a pre-existing crash it made reachable: on a phone still full, the device claim's own archive write threw and the claim aborted on every launch ("Could not change or restore this scoring device") — the claim now completes and leaves the old outbox in place. Two guard gaps closed (an alias of the auth object or a destructured signOut; a guard invoked only from a shell script nothing runs). Left for the owner: the saved-score Recovery copies carry no user id and are never trimmed, so on a shared phone the next member can see the previous member's copies in the review screen; and a normal sign-out still removes the device-owner marker, so signing back in on the same phone within six hours asks "Make this device primary?" — both pre-existing. Full suite, lint, all guards, the application lane, the update and diagnostics lanes, and the clean-extract preflight pass.

Deploy: code only (no migration); the drop DELETES ci/check_trifecta_scoring_argument.py (the full-tree routine handles it). On production, 0238 → 0239 → 0240 still apply once if not yet applied. Staging check: delete the staging icon from the Home Screen and re-add it; the top edge should be crisp and the status bar the app's green; VIEWPORT DIAG as above. Profile → Sign out behaves as in 212.130.

## 212.131.261126 — The remaining six review findings: unsubscribe asks first, standings errors per tab, summaries instead of holes, two member-write doors closed, the orphaned test runs

Owner (Nov 26), on the six findings left after 212.130: "yes go for it".

**1. Unsubscribe-on-GET (P2).** Opening the email's "turn off" link wrote the preference at once; mail scanners and link previews fetch links in incoming mail, so a member on a work address could be opted out of round emails without tapping anything.
- app/api/round-emails/unsubscribe/route.ts: GET shows a confirmation page with one button and changes nothing; POST — the button, or a mail client's RFC 8058 one-click (`List-Unsubscribe=One-Click` posted to the link URL) — makes the change. Both kinds (round summaries, club reports) and the forged-token refusals as before.
- app/api/round-emails/route.ts: every email (round, club report, team round) now also carries `List-Unsubscribe-Post: List-Unsubscribe=One-Click`, so Gmail's and Apple Mail's own unsubscribe buttons keep working with the POST route.
- Test: ci/test-unsubscribe-route.cjs (12; in the suite) executes the actual route — GET asks and writes nothing (negative-tested: the old route fails it), button and one-click write exactly one row, another member's token and an empty post are refused, and the sender's headers are present on all three email kinds.

**2. The sticky standings error (P2).** `SeasonStandings` kept one error for both tabs: a failed Rounds load hid the Club games already on screen, and a retry could not clear it.
- components/season-standings.tsx: an error per tab, shown only on its tab, with a **Try again** that clears it and loads again. A `loaders` prop is the test seam (held in a ref, so an inline object never re-runs the loads).
- Test: lib/season-standings-screen (18, +5): Club games load → Rounds fails → back on Club games the standings are still there → Rounds still shows its error → Try again loads (negative-tested against the old component).

**3. Standings hole-by-hole (P1 in the review, a contract fix in practice).** The owner's rule for the Rounds tab is "aggregates and ranking only, no hole-by-hole"; 0237 returned every sharing member's hole rows to any club member and the phone aggregated them.
- **Migration 0239_club_round_standings_summaries.sql:** `club_round_standings_data` returns ONE SUMMARY ROW PER COMPLETE 18-HOLE ROUND — par, gross, putts (null unless every hole has them), net birdies, net eagles, longest par-or-better run, plus the round's member, date, course and course handicap — and never holes. The stroke allocation for net birdies is `club_round_strokes_on_hole()`, lib/golf allocateStrokes written in SQL (hardest hole first by stroke index, wrapping; the handicap rounded once, JavaScript-style; a plus handicap taken from the easiest holes). Same authorisation as 0237/0238 (SECURITY DEFINER, member-only, sharing members, final rounds of the UTC year, nothing for a test club). Less data over the wire on every open.
- lib/season-rounds: `summarizeRound()` is the same arithmetic in TypeScript, kept as the oracle; `roundsStandings()` now takes summaries (the per-member averages, bests, floor and same-day collapse are unchanged). The ten engine tests run through summarizeRound.
- **One rule, two languages — guarded three ways.** ci/assert-club-round-standings.sql checks the SQL allocation against a table generated from allocateStrokes (eleven handicaps including -3, 10.5, -10.5, 19, 40) and two fixture rounds against literal figures; ci/test-rounds-summary-parity.cjs (in `npm run guards`) regenerates that table from the TypeScript and summarises the same two fixtures, failing when either side drifts (negative-tested: a changed allocation rule, and `round()` in place of JavaScript's half-up, both fail). The assertion also fails if the response carries `holes`, `strokes` or `hole_number` anywhere (negative-tested against 0238's body).
- Not changed, by the owner's standing rule for the tab: every round a sharing member logs counts, at any course.

**4 and 5. Two member-write doors (P1 and P2 in the review; both need a hand-crafted database call against the member's own data).**
- **Migration 0240_hole_parent_and_penalty_confirmation_guards.sql.** (a) `guard_posted_round_holes` checked only the NEW parent on update, so `update holes set round_id = <my personal round>` moved a hole out of a posted card, which kept its posted total — confirmed on the real schema before the fix. A member can no longer change a hole's round at all (the app never does), and the posted check runs against both parents; admin and server paths unchanged. (b) `rounds.penalties_tracked` was a plain column under the own-round policy (the posted-round guard leaves it out on purpose), so a direct write skipped `set_round_penalties_tracked`'s completeness and snapshot review and could put legacy zeros into the penalty averages. A new INVOKER trigger refuses a member's change of the flag unless the RPC has marked the transaction for that round (`set_config('bnn.penalty_confirmation', …, true)`), and refuses a member's insert with it true; the RPC body is otherwise 0236's; the server-side invalidation on score edits is untouched.
- Tests: ci/assert-posted-rounds.sql — three re-parent cases (posted→personal, personal→posted, personal→personal) refused and the posted card still has 18 holes (two were ALLOWED before 0240); ci/assert-penalty-tracking.sql — a direct `true` and a direct `false` refused, an unrelated own-round write with the flag unchanged still works, an insert already confirmed refused, every 0236 path as before (negative-tested with the trigger dropped). Security contract: unchanged (no new privileges).

**6. The orphaned test (P3).** lib/release-check.test.tsx (colour-token contrast contract, btn() roles, backdropDismiss — 22 assertions) existed but no script ran it. It now compiles with the screens suite and runs in `npm test` (it passes).
- **Guard:** ci/check_test_discovery.py (in `npm run guards`): every lib/*.test.ts(x) must be executed by some package.json script, and every test listed in tsconfig.screens.json must be run; a retired test is deleted, never left behind. Negative-tested (removing the two new test steps fails it). 184 test files, none orphaned.

Also in this release: the assertion-count baseline records the new suites (sign-out, release check, season standings screen 18).

Full suite, lint, all guards, the application lane, the fresh-database chain (0001–0240 with every assertion file, the security contract and the harness), the update and diagnostics lanes and the clean-extract preflight pass.

Deploy: apply migrations 0239 and 0240 (in that order) on staging, then the package; on production, 0238 → 0239 → 0240 before the code (0237 first if it was never applied). Staging check: Club tab → Rounds tab shows the same ranked members as before (0239 applied and summarising); open a round email's "turn off" link — a page with one button, nothing changes until it is tapped.

## 212.130.261125 — Three review findings: sign-out can no longer lose scores, the December 31 standings boundary, and a full phone no longer stops an online start

Owner (Nov 25), on the external review's findings: "i agree we need to fix the sign out and dec 31" and, once the service-worker change was explained in plain terms and checked against the code, "yes do all of them together".

**1. Sign-out (was P1: "Signing out can permanently discard unsynced scores").** Both Sign out buttons (Profile; the paused-account screen) called `clearAllLocalState()` — every `bnn_*` key, the recovery archive and other identities' score outboxes included — and only then `supabase.auth.signOut()`, un-awaited. A sign-out that failed (offline, the default global scope returns an error and keeps the session) had already deleted the phone's unsynced scores.
- **lib/sign-out.ts** — the one flow, `signOutSafely`: (1) `unsyncedWork()` scans the phone for scores that exist only there, under ANY identity and runtime token — game scores with holes past the server watermark, team score edits, a personal round with scores and no server acknowledgement, unsaved round edits — named by game, code and player; (2) if any, the app's own sheet lists them and the member must choose **Sign out anyway**; (3) the sign-out is awaited — an error leaves the phone untouched and says so; (4) only then is the member's pending work archived (`bnn_scoring_recovery_v1`, which sign-out never removes) and local state cleared, SCOPED to the signed-out identity: another identity's outbox and the archive stay. `clearAllLocalState` is retired (removed).
- **components/sign-out-row.tsx** (Profile): when unsynced work is found the row says so above the button and offers **Download saved scores** beside it. The paused-account button runs the same flow.
- Decision taken for the owner (open question from the review): sign-out with pending work is not hard-blocked — the member is told what would be left behind and chooses; a recovery copy is kept on the phone either way.
- **Guard:** ci/check_sign_out_contract.py (in `npm run guards`): no `clearAllLocalState` anywhere; every `auth.signOut()` in the app is inside the flow (the Google account switch excepted — it signs straight back in); the flow keeps its order (scan → await sign-out → archive → clear) and its exemptions; the test is wired. Negative-tested (a button put back on the old pattern fails it).
- **Test:** lib/sign-out.test.ts (26) — the three cases the review's harness showed being deleted (a pending personal round, another identity's pending game score, the recovery archive) each survive; a declined question changes nothing; a failed sign-out changes nothing and tells the member; a confirmed one archives once, then clears mine and keeps the other identity's; nothing pending → no question.

**2. December 31 (was P2: "the Rounds standings year filter drops timestamped December 31 rounds").** `rounds.played_at` is a timestamptz (0001); 0237 compared it with `<= make_date(y, 12, 31)` — midnight. The app writes the date alone and the game stamp (0045) writes a DATE, so those rows sit on midnight and were fine; a row carrying a time (older rows stamped `default now()`; the Home fallback that stamps `new Date().toISOString()` on a round with no date) fell out of its year on December 31, and the comparison depended on the session's zone. Season Wrapped and the year-end standings run on December 31.
- **Migration 0238_club_round_standings_year.sql:** the year is the UTC calendar date of `played_at` — the date the app itself reads from the value (`String(played_at).slice(0, 10)`) — in a half-open range `[Jan 1, Jan 1 next year)`, evaluated with an explicit zone so no session setting can move it. Date-only rows are unchanged; a timestamped December 31 round is now in its year. Nothing else in `club_round_standings_data` changes (SECURITY DEFINER, member-only, sharing members, final rounds, no test clubs; same grants). Registered in the applied-check (0185–0238) and MIGRATIONS.md.
- Not America/New_York, which the first plan said: `at time zone 'America/New_York'` would move every date-only round (midnight UTC) back to the previous evening, and a January 1 round out of its year. The local fresh-database chain runs in America/New_York and Supabase in UTC, which is why the fixture uses explicit UTC instants.
- **Test:** ci/assert-club-round-standings.sql — a member "Edge" with rounds at 2026-12-31 23:30 UTC, 2026-01-01 00:00 UTC, 2026-12-31 00:00 UTC (date-only), 2027-01-01 00:00 UTC and 2025-12-31 23:59:59 UTC: 2026 holds exactly the first three, 2027 only the fourth, 2025 only the fifth. Negative-tested against 0237's body in both a New York and a UTC session (each drops a different boundary round). The Club games tab is unaffected (`games.played_at` is a DATE).

**3. Service worker (was P2: "cache quota failure can stop an online app from loading").** `public/sw.js` served a script or stylesheet by fetching it and AWAITING `cache.put` before handing it to the page — the navigation path two lines above already saved its copy in the background ("cache quota cannot block a fresh page"). On a full phone the save threw `QuotaExceededError`, the response was rejected, and an online restart failed to load a chunk. Now the fresh response is handed over at once and the copy is saved in the background, its failure reported to the phone diagnostics like the navigation path's. Offline readiness is unchanged: the offline shell is `cacheShell`'s job (install and every navigation), not this line's, and old caches are already pruned (bnn-cleanup-shells).
- **Notice** (components/phone-diagnostics PhoneDiagnosticsRecorder): the first `QuotaExceededError` cache failure in a session shows, in the app only (never a native alert on a public page), "Your phone is nearly out of storage, so BNN may not open without a connection until some space is freed. Saved scores are not affected." The app cannot free a phone's space; it can only say.
- **Tests and guard:** ci/test-automatic-worker.cjs — an uncached script on a full phone still reaches the page and the failure is reported; with room, the copy is still saved (negative-tested: the old worker line throws "quota" here). ci/check_pwa_update_contract.py gains "fresh script/stylesheet survives a cache quota failure" and forbids the awaited put.

Not done, by design: the rest of the review (club standings' hole-by-hole shape, the posted-hole guard, penalty confirmation, the sticky standings error, unsubscribe-on-GET, the orphaned release test) waits for the owner's call on scope and sequencing.

Full suite, lint, all guards, the application lane, the fresh-database chain (0001–0238 with every assertion file, the security contract and the harness) pass locally.

Deploy: apply migration 0238 on staging, then the package; on production, 0238 (and 0237 if not yet applied) before the code. Staging check: Profile → Sign out with nothing pending signs out as before; score a hole offline in a game, go to Profile → the amber line names the game and the Download button appears; Sign out → the sheet lists it, Cancel keeps you signed in; Club tab → Rounds tab still shows the ranked members.

## 212.129.261117 — Rounds list: the score and points in a results column

Owner (Nov 18): "the better way would be to show the score 90 +19 on the right and then the stableford points below it, so we have more room for the round description on the left".

- components/rounds-list RoundRow is now the same two-column grid as the Games list (212.128): the description (course · tee, GAME badge, date, rating/slope, holes, GIR / FW / putts) on the left with the full width it needs; a fixed 96px results column on the right with the gross score (Georgia 20/800, the list-card headline figure) and to-par (14/700), "thru N" beneath for a partial round, and the Stableford points chip beneath that. The stats nudge runs the full width underneath.
- Content unchanged: the screens test (67 checks — every round shows its gross, readable contrast) passes as before. Gallery 13-rounds-list re-rendered; before/after attached.

Full suite, lint, all guards, the application lane, and the diagnostics and chart lanes pass (the known machine-only redirect test aside; the chart lane's intermittent tooltip wait recurred once under load and passed when rerun alone).

Deploy: code only. (0237 from 212.117 still applies once, before this code, on production.)

## 212.128.261117 — Games list: a dedicated results column, and every format's final result checked

Owner (Nov 18): "much cleaner and neater if the results are shown for complete games on the right with a dedicated margin"; "have you gone through all game formats to come up with the desired final result?" — not systematically before this release; now done (matrix below).

**Layout.** A finished game is a two-column grid: the description on the left, a fixed 96px RESULTS column on the right. The headline (place, margin, or "W-L-H" over the record) sits at the top; each match's own result sits level with its line; lines with no result of their own (your gross line, the opponents) run the full width.

**Every format, its final result:**
- Stableford / stroke play (gross or net): your place among finishers ("T2nd of 8"); a no-show says so; an incomplete card says why there's no place.
- Match play, singles: "Won 3&2" / "Lost 2 up" / "Halved", v the opponent. Team match play (two teams): plus "Team · Reds  Won 3½–1½".
- Best ball (best-ball or Shootout): your match with margin, v the opponents · with your partner; with two teams, the team score too.
- Trifecta: "W-L-H" over the record, one line per match (Singles / Four-ball v …, its result in the column), and the team score.
- Skins: your skins (holes won, never money); team skins (1-v-1 and 2-v-2): the team's total, your share in the column.
- Scramble and alternate shot (shared ball): the team result and your team — never a personal score (shared-ball rule).
- Open games: no result; draft badge as before. Every game shows its code.
- New in lib/game-list-summary: teamResultLine (the same team standings the game screen shows — lib/game-results singlesTeamStandings, foursomeTeamStandings, trifectaResults); no-show handling. Not shown by choice: segment (sixes/nines) winners and side contests — available if wanted.

Tests: lib/game-list-summary (28 — adds the two-team score for best ball and trifecta, and the no-show). Gallery 81 re-rendered. Full suite, lint, all guards, the application lane, and the chart and diagnostics lanes pass (the known machine-only redirect test aside).

Deploy: code only. (0237 from 212.117 still applies once, before this code, on production.)

## 212.127.261117 — Games list cleanup: no repeats, match margins, a readable trifecta record, a code and result on every game

Owner (Nov 18), on 212.126: titles that already say the format, course and date shouldn't repeat them; trifecta "W-L-H and the result underneath … what did I win and what did I lose?"; "a final game with no game code or result — why not?"; "Won 3&2 or Lost 2up instead of Won / Lost".

- **No repeats.** The meta line adds the format, course and date only when the title doesn't already say them (titleMentions): format synonyms (best ball / four-ball, stroke play / medal, alternate shot …), course names with or without "Golf Course / Country Club / GC / CC", dates as "Nov 15", "November 15", "11/15" or "11-15". An auto-named game ("Stableford / Course / Date") shows just the player count; a custom name ("Saturday Game") gets all three.
- **Match margins.** Every match outcome carries its margin from the scoring functions (lib/match-outcomes: matchStatus / fourballStatus / altShotStatus / computeTrifecta "result", compacted: "3&2", "2 up"). One match reads "Won 3&2", "Lost 2 up" or "Halved", with a line naming the opponents (and your partner in best ball).
- **Trifecta.** "W-L-H" captioned over the record ("2-0-0"), and one line per match: "Singles: Won 2&1 v Amit Sud", "Four-ball: Won 2&1 v Amit Sud & Vikram Rao · with Nihar Shah".
- **Every finished game has its code and a result.** 212.126 hid the code on finished games (my choice) and showed no result for formats without a single place — skins and undecided matches — which is the game the owner saw. The code is back on every row; skins show your skins (a count of holes won, never money; team skins as the team's total with yours beneath); an incomplete card says "Your card wasn't completed, so there's no place"; an undecided match says "No match was decided".

Tests: lib/game-list-summary (23 — redundancy for auto, custom and partial names; course suffixes and format synonyms; places; best ball and match play margins with opponents and partner; trifecta caption, record and one line per match; skins; incomplete card; open game; scramble; your line last; margin compaction; no money). Gallery 81 re-rendered with an auto-named Stableford, a custom-named trifecta, match play, skins and an open game. Full suite, lint, all guards, the application lane, and the chart and diagnostics lanes pass (the known machine-only redirect test aside).

Deploy: code only. (0237 from 212.117 still applies once, before this code, on production.)

## 212.126.261117 — Games list: a richer row for every game

Owner (Nov 18): "under Games — right now we just list the game name and the club played — we should add some more description like how many players, once the game is FINAL, the person score and stableford points, differential, perhaps some summary stats".

- **Every game:** format · number of players · course, and the date once FINAL (an open game keeps its join code).
- **Once FINAL, on the right:** your result — your place among the finishers in Stableford and stroke play ("2nd of 8", "T2nd of 8" for a tie), your match outcome in best ball and singles match play (Won / Lost / Halved), your record across a trifecta's matches (W-L-H 1-1-0). Skins show no single place.
- **Once FINAL, beneath:** your own line from your posted round for that game — gross (to par) · Stableford points · differential · net birdies — the Rounds tab's figures (lib/golf strokesOf, diffOf, stablefordDisplay, roundDifferential; net birdies off the round's stroke allocation).
- Rules honoured: no money anywhere in the row; scramble and alternate shot show the team result and your team, never a personal score or differential; the list only shows games you play in. List-card idiom (title 15/700, one headline result 14/700, meta 12 sage, 13px 16px padding — one off-scale padding retired).
- **Built on what exists:** lib/game-list-summary (pure; places from the player-scoring ranking, outcomes from lib/match-outcomes, team results from lib/team-rounds); components/game/game-list loads players, your posted rounds and their holes once after the games arrive, and a failure there leaves the plain row. GameRow is its own component (rendered by the design gallery: 81-games-list-before / -after, sample games).
- Guards: the recorded-round course-handicap read is registered (as for the Rounds standings); the rounds read is declared bounded (your own round, at most one per game shown).

Tests: lib/game-list-summary (13 — meta line, places and ties, best-ball outcome, trifecta record, skins none, open game, scramble team result only, your line's gross / points / differential / net birdies, no money). Full suite, lint, all guards, the application lane, and the chart and diagnostics lanes pass (the known machine-only redirect test aside).

Deploy: code only. (0237 from 212.117 still applies once, before this code, on production.)

## 212.125.261117 — CI fix: the confirm-sheet fallback calls the global dialog functions

GitHub's application lane failed on 212.124 in ci/test-personal-round-editor.cjs: "Not implemented: window.confirm", then the save didn't happen.
**Cause.** When no sheet host is mounted, askConfirm / askText (and the toast) fall back to the native dialog. 212.122/124 wrote that as window.confirm / window.prompt / window.alert. The round-editor test runs in jsdom, which does not implement window.confirm, and supplies its answer through the global confirm — which the old code (a bare confirm()) used. In a real browser the two are the same function, so members were not affected; the fallback now calls the global (globalThis.confirm / prompt / alert), identical in the browser.
**Also fixed:** ci/check_match_length_management_182_0.py quoted the un-awaited setup guard; updated to the awaited form (the gate is unchanged).
**Why it slipped:** the release checks run locally were the suite, the guards and the chart/diagnostics lanes — not the application lane (npm run ci:app). Every lane in .github/workflows/ci.yml is now part of the pre-release run (database aside, which needs Postgres and runs only on GitHub). ci:app passes in full here except the known environment-only redirect test.

Deploy: code only.

## 212.124.261117 — Presentation D1 + D2: no native pop-ups left anywhere in the app

Owner (Nov 17): "do both D1 and D2 show me before and after".

**Built.** askText (components/confirm) — the app's own replacement for prompt(): a sheet with the question, the detail, a text field and Cancel / the action; resolves the text, or null on Cancel, exactly as prompt() did. questionFrom turns a plain-sentence question into title + detail (the first sentence is the title; a blank line or further sentences become the detail, paragraph breaks kept) and names the button after a leading destructive verb (Reset, Remove, Suspend, Delete …, in red); askConfirm and askText use it for every string question.
**Migrated (129 sites, 20 files).** D1 — Manage Game and setup (components/tournaments: 16 questions, 41 errors), scorecard take-over, round editor and round setup, scoring device, side contests, tee times, round detail, course history, groups, competitions, feedback, the course picker, scramble settings. D2 — admin (components/manage 31, admin-players 10, pending sign-ups, club requests, account gate, admin courses). Questions → askConfirm, typed inputs → askText, errors → notifyError, notices → notifyInfo.
**Safety.** Every function that became async was audited against 212.123: the two whose results are used — the Manage Game setup guard allowSetupChange and confirmPastDate (round editor, round setup) — now return Promise<boolean> and all 32 of their call sites await them (the compiler does not flag an un-awaited `if (!guard())`, so each was checked). Contract and sandbox tests updated to the awaited forms: check_game_setup_policy_contract (31 links), check_setup_rules_server_parity (14 rules), test-game-reset, test-game-tee-options (161 assertions), scramble screens (51).
**Guard.** ci/check_native_dialogs.py reached zero and now BANS confirm()/alert()/prompt() in the app (the two host fallbacks excepted).
**Tests:** lib/confirm-sheet (11: question sheet, sentence splitting, destructive-verb button, typed input returns text / null, initial value). Gallery 79 (Manage Game reset) and 80 (admin suspend with a typed reason); before/after rendered. Full suite, lint, all guards and the browser lanes pass.

Deploy: code only.

## 212.123.261117 — Presentation B and C: one square control for choosing a view, the Personal bests and Money fixes, and the type, spacing and list scales

Owner (Nov 17): "i think i like square buttons better than rounded pills"; "keep going on B … do this and C together".

**B.**
- **Segmented** (components/ui) — the one control for choosing a view or a sort: square buttons (radius 6, 12px, 8px 12px), the chosen one gold with green 700 text, the rest sage on greenLight — or on greenMid when the control sits on a card (onCard), so unchosen buttons still read as buttons. Used for the dashboard range (Last 5 / Last 20 / Season / All — the model the owner liked), the Season standings sort (was rounded pills) and the admin friction tabs (was rounded pills). Semantics: a tablist of tabs; the analytics and chart browser tests now select them by role tab.
- **Personal bests card (Home):** its rows were a table with Georgia figures — the standings mismatch. Rows now follow Data rows: labels 13/700 cream in a 156px column (no wrapping), figures sans 14/700; the hero "78" stays Georgia (a display numeral).
- **Money headings:** five section titles in Georgia 17/800 (Guests, Aggregate Club-level Balances, Untangle payments, Settle up, Activity log) are now the Eyebrow every other section uses. The gold money totals stay Georgia (money is a game surface).

**C.**
- **Type scale** (DISPLAY_RULES Part 5, ci/check-design-scale.py): seven text steps 11 · 12 · 13 · 14 · 15 · 20 · 22, display numerals 24 and up. They already carried 92% of text; the in-between sizes (16, 17, 18, 19, 21) are frozen per file and retire as screens are touched. Nothing resized.
- **Spacing scale:** eight paddings drawn from use — 4px 10px · 6px 12px · 8px 12px · 8px 0 · 12px 14px · 13px 16px · 11px 20px · 16px. The rest frozen per file; moved only when their screen is re-rendered, never in a bulk sweep.
- Design-scale baseline now: 0 radius, 558 padding and 139 font-size uses off-scale, none new allowed.
- **List idiom guard** (ci/check_list_idiom.py, in npm run guards): avatars only 22 (inline chip), 28 (data row), 32 (list card), 48/64 (profile hero), and no serif person names inside lists; 29 legacy sites frozen per file.

Before/after rendered (Personal bests card, dashboard range, standings sort). Full suite, lint, all guards and both browser lanes pass.

Deploy: code only.

## 212.122.261117 — Presentation A: the app's own confirm sheet replaces the browser's pop-ups (member-facing screens)

Owner (Nov 17): "how the app looks and presents is super high on the priority list" — start with A.

**Why.** 171 native confirm()/alert()/prompt() calls. On a phone each is a grey system box headed with the web address ("birdienumnum.vercel.app says…") on every Delete, Remove, Discard and error — off-brand, and it reads like a fault.
**Built.** components/confirm.tsx — askConfirm({ title, message, confirmLabel, danger }) returns Promise<boolean>, rendered by one ConfirmHost (mounted beside the Toaster in Home) as the standard BottomSheet: the question as the title, the detail beneath, Cancel and a confirm button (red text for destructive ones). A new question cancels an unanswered one. If no host is mounted it falls back to the native dialog, and the toast now does the same, so nothing is ever silently skipped.
**Migrated (member-facing):** components/game/scoring-views (matchups start-over, the setup-policy confirmations — now awaited — remove foursome, errors), components/money (close event, unmark payment, every error and notice), components/home (delete a game round, discard unfinished rounds, delete an unfinished round, every error and notice). Errors to notifyError, notices to notifyInfo. 42 sites; 129 remain (tournaments, admin and other screens — release D).
**Guard.** ci/check_native_dialogs.py (in npm run guards): the 129 legacy sites frozen per file in ci/native_dialogs_baseline.json; counts may only go down, a file at zero can never gain one. ci/check_game_setup_policy_contract.py updated to the awaited gates (still gated); ci/test-round-recovery.cjs sandbox given notifyError/askConfirm (58 assertions pass).
**Tests:** lib/confirm-sheet (5: shows title and message, yes closes, no closes, a new question cancels an unanswered one). Gallery 78-confirm-sheet; before/after rendered. Full suite, lint and all guards pass.
Owner preference recorded for release B: square buttons over rounded pills (the shared segmented control will be square, and the standings sort pills will follow).

Deploy: code only.

## 212.121.261117 — Lists across the app: two idioms, written down and applied

Owner (Nov 17): "do it now, consistency is important and ultimately what users see — show me what you find, before and after mockups."

**Found.** Lists come in two shapes, and the inconsistencies sat within each: (1) ROWS INSIDE A CARD — admin analytics users (34px avatars, 14/500 names), the Cup roster pick rows (30px, 14/800); (2) LIST CARDS, one card per item — the Players admin (40px avatar, body-size name, 12px 16px padding), club-members admin (48px avatar), competition names 15/800, tournament names body-size/800, the Rounds list's to-par at body size beside a 20px score, team-round results 14/800. The Rounds list, team rounds and Your courses otherwise already followed the card idiom.
**Rule (DISPLAY_RULES "List cards — one card per item", beside "Data rows"):** title 15/700 cream, meta 12 sage, padding 13px 16px, 32px avatar for a person, at most one headline figure on the right (a score Georgia 20/800; a result phrase or to-par sans 14/700). Rows inside a card follow Data rows (13/700, 11 sage, figures 14/700, 28px avatars). Pick-control rows use Data rows.
**Applied:** components/manage (analytics users → data rows; Players admin and club-members admin → list cards, 32px avatars, 13px 16px padding), components/competitions (Cup roster names 13/700, 28px avatars; competition titles 15/700), components/tournaments (tournament titles 15/700), components/rounds-list (to-par 14/700; team results 14/700). The design gallery gains 13-rounds-list. Before/after rendered for the Rounds list, team rounds, Cup roster and Your courses (unchanged). One off-scale padding retired (the design-scale baseline lowered). Full suite and all guards pass.

Deploy: code only.

## 212.120.261117 — One standard for data rows: the Club tab's tables brought into line

Owner (Nov 17): "this is basic display stuff … there needs to be consistency. Look at the font for the members table below as well. Audit it now and fix it."

**Audit.** The app had no written standard for data rows; each table was built to its author's taste. On the Club tab: the stats rows 12px; the standings (212.119) 12px with 22px avatars; head-to-head cells 13px regular; the members list body-size names at 800 with 40px avatars and 12px meta. Avatar sizes across the app's lists run 20–48px.
**Standard (DISPLAY_RULES "Data rows — one standard"):** outside a live game surface, every list or table of members, players or figures uses: names/labels 13px/700 cream (800 for the viewer's own row), captions and counts 11px sage, figures sans 14px/700, avatars 28px, an Eyebrow heading, 1px separators with 8px padding, pills at 4px 10px. Georgia numerals stay on game surfaces and hero tiles. (Weights are 500/700/800 only — a guard enforces it, and caught a 600 on the way.)
**Applied to:** components/season-standings (names 13/700, avatars 28), components/club-engagement (format rows and scoring labels 13/700, counts 11), components/groups MEMBERS list (names 13/700, avatars 28, meta 11), components/head-to-head (names 13/700, figures 14/700). Admin tables (components/manage) and the game surfaces are untouched. Tests: standings (13), groups (10) pass; the full suite, the design-scale, weight and contrast guards pass.

Deploy: code only.

## 212.119.261117 — Season standings on the Club tab's idiom (the font and size mismatch)

Owner (Nov 17, two staging screenshots): the standings card next to the club stats table — "completely lost the consistency".

**Why.** The display rule "Georgia for numerals" is the GAME surfaces' idiom (leaderboards, recap, money, share card). The Club tab and the stats cards (components/club-engagement) use a compact idiom: Eyebrow headings, 12px rows, sans 14px/700 numerals with 11px captions, 22px avatars. The standings card was built in the first idiom beside a card in the second, so it read a size larger and in another face. The heading itself was already the shared Eyebrow.
**Fix.** The card restyled to the Club tab's measurements: tabs and pills 11–12px on-scale paddings, rows 12px (cream 500, bold for the viewer), counts 11px sage, figures sans 14px/700 (sage when unranked), avatars 22px, the note 11px. DISPLAY_RULES gains "Which idiom, where": a new card takes its neighbour's idiom; Georgia numerals stay on game surfaces and hero tiles. Tests unchanged (13 screen checks pass); gallery 60/62 re-rendered; the design-scale and contrast guards pass.

Deploy: code only (0237 from 212.117 still applies once).

## 212.118.261117 — CI fix: the 0237 assertion test's fixture

GitHub's database lane failed on 212.117 in ci/assert-club-round-standings.sql: the test inserted club memberships without group_members.email, which is NOT NULL. The migration (0237) applied cleanly and the function ran; only the test fixture was wrong. Fixed to insert the email, as ci/assert-club-isolation.sql does. No app change; migration 0237 is unchanged (apply it once, as for 212.117).

## 212.117.261117 — Season standings: the Rounds tab, the Profile switch, and the refinements from the real data

Owner (Nov 17–18): "2 tabs — one for games and one for individual rounds"; aggregates and ranking only, no hole-by-hole; the switch in Profile, on by default; top 5 with the rest behind Show all; unranked figures shown; top-3s only with five or more finishers.

- **Migration 0237_club_round_standings.sql:** profiles.share_rounds_with_club (default true) and club_round_standings_data(group, year) — SECURITY DEFINER, since holes are otherwise readable only by their owner: returns sharing members' FINAL rounds of the year with their holes, only to a member of that club, nothing for a test club, 42501 to an outsider. Registered in the security contract, the applied-check (0185–0237), the migration ledger and MIGRATIONS.md. Test: ci/assert-club-round-standings.sql (the sharer's round is returned with its hole; a non-sharer's is not; last year's and an in-progress round are not; an outsider is refused; flipping the switch makes a round appear) — in both fresh-database runs.
- **Rounds engine (lib/season-rounds):** from the club's real 2026 export — 18-hole rounds only; a member's rounds on the same course and day collapse to one (three such duplicates in the data); putts rank only members whose counted rounds all have 18 putts; five rounds to be ranked; ties share the place. Scoring averages to par (gross, and net off the round's recorded course handicap); net birdies and eagles off the round's stroke allocation (lib/golf allocateStrokes, as the Rounds tab); best gross / net; most birdies in a round; longest run at gross par or better; rounds logged. The reads guards record the recorded-round exemption (ci/check_course_handicap_reads.py ROUND_FILES, ci/check_handicap_single_source.py). Test: lib/season-rounds (10).
- **The card (components/season-standings):** tabs Club games / Rounds (the Rounds data loads on first open, one RPC); TOP 5 for the chosen metric with the viewer's row if outside, "Show all N (M with fewer than 5 games/rounds)" opens the rest; an unranked member's figure shows in sage with no place; a tapped row shows every number; the Rounds note says who it covers and where the switch is. Games engine: a top-3 counts only with five or more finishers. Tests: lib/season-standings-screen (13).
- **Profile → "Include my rounds in the club standings"** (components/player-card ShareRoundsToggle, beside the card-visibility control; standard btn() so the contrast guard passes): club games always count; this covers rounds the member logs — results, not scorecards.
Real-data note (from the export): the Rounds tab will rank eight members this year (Amit 31 rounds, Karan 13, Ashutosh 11, Probir 9, Jigar 8, Gaurav 6, Nihar 6, A Masud 5); most members' logged rounds are their club games — which is why the count is on every row.

Deploy: apply migration 0237, then the package. Staging check: Club tab → Rounds tab shows the eight ranked members with those counts; Profile → the switch off → your rounds leave the tab; back on → they return.

## 212.116.261117 — Season standings: the club's order of merit, one table sortable nine ways

Owner (Nov 17): a season leaderboard, variant A after mock-ups ("there are so many ways to slice the club data"); only data that exists in the app ("this app might not be the primary app used by all club members") — nothing index- or personal-round-based.

- **Engine (lib/season-standings):** ENDED club games in the four own-ball formats — Stableford, stroke play, best ball (four-ball) and trifecta; skins, scramble, alternate shot and the Cup excluded; members only; test clubs never reach it. Per player: games; **wins** (an individual first place OR a won best-ball / trifecta match — aggregated, the owner's rule); top-3s; match record W–L–H; **average Stableford points computed from the hole scores for every own-ball game** (one yardstick across formats); best gross and best net; net birdies and eagles; segments won; side contests won; standout features. **Five games to be ranked; ties share the place** (1, 1, 3); below the floor a player is listed, unranked, with no average. Every figure comes from the helpers the game screens use (positions, points, match outcomes, segments, standouts, the course-handicap accessor — the reads guard caught a direct read during the build).
- **The card (components/season-standings) on the Club tab** above the latest report: pills to sort by wins, average points, best gross, net birdies, match record, top-3s, games, segments won, contests won; the viewer's row highlighted; a tapped row shows every number. Loads the club's year with paged reads and one batched contests query.
- **The quarterly report** carries a standings snapshot for its period from the same engine (top five by wins), with a line in the email pointing to the full table — one source for the numbers the two share. Its own awards are unchanged.
Tests: lib/season-standings (15: which games count, wins aggregated, three matches a head across best ball + trifecta, gross from hole scores, contests credited, segments, standouts, birdies, ties 1,1,3, the floor, low-first sorting); lib/season-standings-screen (7: default sort, the viewer's row, re-sorting by pill, the detail on tap, ranked vs unranked). The design gallery renders the real card (60); the overflow guard passes.

Deploy: code only. No migration.

## 212.115.261116 — @supabase/ssr 0.5.2 → 0.12.7 (the auth-cookie library), on its own

Owner (Nov 17): "make sure the current version of supabase and vercel (both free versions) support the upgrade and then proceed". Confirmed from the package: 0.12.7 needs only supabase-js ≥ 2.114 (we run 2.119) and cookie 1.x (Node ≥ 18; we run 22). Vercel's free plan runs Node 22; Supabase's free plan is the hosted auth service every version of the library talks to over the same API. Nothing blocks it.

**What the library does:** stores the signed-in session in browser cookies and reads it back; BNN uses it in three places — the browser client (the app), a read-only server client in API routes (reads the session, never writes cookies), and the sign-in callback route. **What changed between 0.5 and 0.12** (its release notes): cookie-chunk encoding reworked in 0.6 and later reverted after breaking loosely wired server-side integrations; a cookies.encode option (0.8); a token-refresh race fixed (0.8.1); the 0.12 line is cookie-handling bug fixes (deduplicated server writes, domain-scoped deletion, PKCE verifier flushing). BNN's server side only writes cookies at sign-in, so its exposure to the 0.6-era breakage is small — but verified, not assumed (below).
**One code change:** lib/supabase.ts typed the client as ReturnType<typeof createBrowserClient>, which with 0.12 collapses to `any` (8 implicit-any errors in the pages that subscribe to auth state); the client is now typed directly as SupabaseClient. No behaviour change.
**Verified on the new version:** types, lint, the suite (447,399 checks, 115 suites), the guards (security posture included), the chart / analytics / diagnostics lanes, the build.

**Deploy: on its own, after 212.114 is in production** (so a sign-in problem, if any, points at one change). **Staging pass, sign-in focused:** sign in on 212.114 → deploy 212.115 → reopen WITHOUT signing in: the session must carry over; then sign out and in again; fully close and reopen the installed app and confirm you stay signed in; open the line-up and live links signed out; send a push to yourself. Worst case for a member if a stored session can't be read: one sign-in prompt; nothing else is affected.

## 212.114.261116 — The skipped-hole check for personal rounds; the standouts heading names its basis; the safe dependency batch

Owner (Nov 17): "do the code items and dependency batch in this next release".

- **Skipped-hole check for PERSONAL rounds** (owner: "why wouldn't it fire for an individual round as well?"): the Rounds editor uses the shared entry card (ScoreEntryCard), which now runs the same rule as the group card (lib/hole-skip; here "the group" is just the card's holes). Tapping a still-unscored hole that isn't the next expected one asks "Hole 3? — Hole 2 hasn't been scored yet", with "Score hole 2" / "Score hole 3"; the editor's own Next never skips, so only a tap is checked. Tests: lib/hole-skip (14): the ask, the switch, the continue.
- **Standouts heading names its basis** (owner, Nov 15, option 1): "STANDOUT ROUNDS · best against the field (8+ scored), on a course that played N shots hard" with eight or more scored; "· best against their own handicap (fewer than 8 scored, so not against the field)" below — card, share image and email. The 8-player switch stays, as decided. Tests in lib/recap-additions (25).
- **Dependency batch (same-major updates, proven by CI):** Next 16.3.8 → 16.4.6, React / React DOM 19.2.8 → 19.3.1, supabase-js 2.108.1 → 2.119.0, Playwright 1.62.1 → 1.65.1, eslint-config-next 16.3.0 → 16.4.6, @types/react and @types/react-dom to 19.3.0, the testing-library packages. package.json minimums lifted to match; the lock file pins them. Everything ran on the new versions: types, lint, the suite (447,399 checks, 115 suites), the guards, the chart / analytics / diagnostics browser lanes, the build.
Not taken (each its own decision and staged release): @supabase/ssr 0.5 → 0.12 (auth cookies), Node 22 → 24, TypeScript 5 → 7, ESLint 9 → 10, jsdom 25 → 31, web-push 3 → 4.

Deploy: code only. No migration. GitHub's CI runs `npm ci`, so it installs exactly the lock file's versions.

## 212.113.261116 — Housekeeping: the root cleared of records and stale copies; history archived and kept out of the package

Owner (Nov 17): "it feels like this app is carrying a lot of bloat which we should clean up from time to time"; chose archive-and-exclude over deleting.

- **54 per-release records** (RELEASE_VERIFICATION_*, RELEASE_CONTENTS_*, PRODUCTION_HANDOFF_*, the manifests, the release-verification/ folder) moved from the root to docs/history/releases/. Nothing in ci/, scripts/ or the workflows reads them.
- **DEPLOY_NOTES.md keeps 212.x** (199 KB); the 815 KB of entries before 212.0 are archived to docs/history/DEPLOY_NOTES_through_211.md with a pointer at the foot of the live file. The version ledger and verify_release read only the newest entries.
- **Four stale duplicates deleted from the root** — test_fresh_db_local.sh and test_fresh_db_rebuild.sh (the real ones are in ci/), sw.js and app-version.json (the real ones are in public/). All four differed from the real files and nothing referenced them.
- **ci/check_scoring_integrity_181_12.py retired**: the one incident check nothing runs (the other two incident-named checks, 181_13 and 182_0, are live guards in package.json and stay).
- **docs/history/ never ships:** excluded from the deploy (.vercelignore) and from the hand-off package. The rules are in APP_RULES.md ("Housekeeping").
Result: root files 119 → 61. No code change; every guard and test unchanged.

Deploy: code only (no runtime change). No migration.

## 212.112.261116 — The CI failure on 212.111: version-date drift between package.json and the stamped build

GitHub's "application" lane failed on 212.111 in ci/test-phone-diagnostics-browser.cjs: the worker answered 212.111.261115, the test expected 212.111.261116.

**Cause.** The version's date segment is AUTO-STAMPED at build time to the US/Eastern date (scripts/write-version.mjs); that is the version the app and the service worker carry. package.json's date is hand-typed. 212.111's date was typed as 261116 at 03:37 UTC on Nov 16 — still Nov 15 in New Jersey — so the build stamped 261115. The test compared the worker (stamped) with package.json (typed) and failed.
**The fragility it exposed.** Two browser tests used package.json's version as "current": the phone-diagnostics check, and the update-redirect test, which also uses it to rewrite sw.js when it simulates an upgrade. Any build on a different Eastern day from the typed date fails the first and breaks the second's simulation. That is also why the update-redirect test failed on the development machine on the untouched 212.108 last week (typed 261114, built on Eastern Nov 15) — wrongly put down to the Chromium build at the time.
**Fix.** The phone-diagnostics test now compares the worker with the STAMPED version (lib/app-version.ts, which the writer produces); the update-redirect test is unchanged — its scenarios pass on GitHub (the 212.111 run shows them PASS) and it serves its own fixture versions. Rule: package.json's date is the Eastern date of the day the version is cut; the build stamps the real date; tests compare against the stamped one.

Deploy: code only (a test). No migration.

## 212.111.261116 — Group card columns in the foursome's order (the trifecta swap); a skipped hole asks before scoring

Owner (Nov 16): "while scoring the trifecta game today the order of players in the scorecard swapped the position between Probir and me in the group card"; "put in a check / warning to prevent a score being entered when a hole is being skipped".

- **Column order (components/game/scorecard-views):** for four-ball and trifecta the card put pair A then pair B, but within a pair it kept whatever order the player rows arrived in — and the rows are reloaded as scores sync, with no ordering asked of the database, so two players on the same pair could swap columns mid-round. Each side now follows the FOURSOME's stored order (set by the organizer, fixed for the round). Every format without its own rule (stroke play, skins) is now alphabetical instead of row order, for the same reason. Test: lib/card-column-order (3): trifecta and four-ball columns identical whatever order the rows arrive in; stroke play alphabetical. Negative-tested.
- **A skipped hole asks first (lib/hole-skip, the card):** the expected next hole is the one after the group's last scored hole, wrapping 18 → 1 (a shotgun start on 10 works). Opening a still-unscored hole that isn't the expected one, while the expected hole has no score from anyone in the group, shows "Hole 3? — Hole 2 hasn't been scored yet. You're probably on hole 2." with "Score hole 2" (opens hole 2 instead) and "Score hole 3" (continues; not asked again for that hole). No warning when nothing is scored yet, when the opened hole is already scored (an edit), or when anyone in the group has scored the expected hole. Test: lib/hole-skip (11): the rule including shotgun and wrapped runs, and the screen (tap hole 3 after hole 1 → the ask; "Score hole 2" opens hole 2). Negative-tested.

Deploy: code only. No migration.

## 212.110.261114 — The Summary filter (dropdowns in the app's field style, Reset / Apply / X); the line-up title's doubled date; a description for the live link

Owner (Nov 14): "look at the filter in the main screen and how it chooses the courses and tees — make it conform to the display rules at BNN. there should be a clear way to reset the filters and dismiss the popup"; "fixing the line up description which includes the date twice"; the live link description.

- **Summary filter (components/analytics-filters):** dropdowns kept (owner: a list of every course "doesn't make sense" past a few), in the app's own field style — inputStyle and the uppercase FieldLabel every other select uses — each course option with its round count ("Oak Hollow · 3 rounds"), the tee dropdown only once a course is chosen (a note when no tee names were recorded). The footer changed: "Clear filters" only cleared the draft (two taps to clear, and it looked like nothing happened); now **Reset** applies no filter at once and closes, **Apply** commits and is live only when something changed, the **X** dismisses without applying. Tests: lib/summary-filter (9); the analytics browser scenario (85 assertions) updated to the new footer with every behaviour check kept; the gallery renders both states (75, 76).
- **Line-up title:** an automatic game name already ends with the date ("Stableford / Oak Hollow / Nov 14, 2026"), and the title appended "Sat, Nov 14, 2026" after it. The title adds the date only when the name carries none (nameCarriesDate, matched by shape so differently set-up phones work). A typed name without a date still gets it.
- **Live scores link:** it had no server-side metadata, so chat previews showed nothing useful. app/live/[token]/layout.tsx now gives it a title and description in the line-up's shape: "Live scores · <game> · <date unless the name has it>" / "<course> · N players · <format> — the scorecard and leaderboard as they happen." (after the end: "<game> · final"). Tests in lib/lineup-meta.
- ci/check_gallery_overflow.mjs honours PLAYWRIGHT_CHROMIUM like the gallery script (the development machine's Chromium layout changed; the GitHub install is unaffected).

212.109 was the first cut of the same work with the courses as a list of option rows, superseded the same day (a list doesn't scale past a few courses); 212.110 is the dropdown form. Nothing from 212.109 shipped.

Deploy: code only. No migration.

## 212.108.261114 — approved Summary filters and analytics follow-ups

Use the owner-approved three descending horizontal lines beside the time-range controls; green without a course/tee filter and yellow after Apply. Popup criteria are course and dependent tee only. Remove the round-length selector while keeping raw nine-/eighteen-hole comparisons separate. Partner table and highlighted record now rank by qualified points rate, not accumulated points. Fairway/GIR peer verdicts require five rounds plus fifty recorded opportunities. Penalty averages/trends/coaching use explicitly confirmed complete cards; legacy/default zeros remain unknown. Round-detail confirmation is acknowledged, reversible and invalidated by later score/penalty edits.

Migration 0236 required. All earlier SQL migrations remain byte-identical. Includes all 212.102–107 work relative to the reported production 212.101 baseline; verify actual applied migration IDs before any production SQL. See ANALYTICS_212.108.md and RELEASE_VERIFICATION_212.108.md. Native staging/production gates remain required; no production approval or merge has occurred.

## 212.107.261114 — analytics quality and repeat use

212.106 GitHub CI is green per the owner. This candidate implements the approved analytics cleanup in the existing screens: missing-handicap net awards, complete putting samples, established-index trends, separate raw 9/18-hole comparisons, course/tee/length scope, prior-period Insights, tied personal bests, per-stat evidence and bounded peer proxies, scope-aware AI, consistent admin populations, mature activation/retention cohorts, cleanup-stable game lifecycle counts, observed feature/repeat/reminder outcomes and visible error/retry/freshness states. See ANALYTICS_212.107.md for definitions and preserved contracts.

Migration 0235 required; all earlier migration SQL remains unchanged. Full local release evidence is recorded in RELEASE_VERIFICATION_212.107.md. Native GitHub/Supabase CI, Vercel staging and the existing production data-profile review remain external release gates. This is not production approval.

## 212.106.261114 — scheduler permission-test correction

Staging test candidate. Native GitHub/Supabase CI and Vercel staging validation remain blocking release gates; this is not production approval.

The concurrency helper directly updated provider-owned cron.job to pause and restore the daily job. Supabase rejects both writes, producing the two errors in the reported CI failure. Replace both writes with cron.alter_job, restore the original enabled state independently of fixture-cleanup success, and verify restoration. Extend the existing recurrence guard to reject direct scheduler metadata writes, including multiline SQL.

Local evidence includes the full 232-migration chain and a restricted non-superuser reproduction: the old helper fails with the two reported errors; the corrected helper passes actual competing sessions with initially enabled and disabled jobs; an injected setup failure remains a failure and restores the scheduler. These checks supplement the native Supabase gate.

No additional migration. All existing SQL migrations, including 0234, and application behavior source remain byte-identical to 212.105. Generated version metadata advances to 212.106. Analytics is paused and no analytics changes are included. See RELEASE_VERIFICATION_212.106.md.

## 212.105.261114 — fresh-database permission-test correction

The new daily stale-game test attempted to call EXECUTE-revoked maintenance as an authenticated member. This repeats the Supabase-image crash pattern documented in 208.4 and HANDOFF.md. Replace that call with has_function_privilege(current_user, ...), preserving the real timestamp-tampering and admin/member RLS checks. Add all seven private maintenance helpers to the existing central privilege assertion. Extend the existing recurrence guard with app-role direct-call detection and nine executable canaries.

No application behavior, scoring rules, migration SQL, database grants or policies change. Migration 0234 remains byte-identical to 212.104; no additional migration is required. The full source includes all 212.104 functionality. The screenshot proves a lost backend connection in the app-role DO block; confirming the native supautils crash signature requires the expanded database diagnostics. Hosted GitHub/Supabase and Vercel staging checks remain release gates.

## 212.104.261114 — Daily stale-game maintenance

- Migration 0234 replaces app-open maintenance with one server job at 4 a.m. Eastern, rescheduling the same named daily job across DST without changing other jobs' timezone.
- Delete genuinely empty games seven Eastern calendar days after the later of creation/play date. Preserve Test clubs, future games, financial/contest records, posted rounds and Cup schedules (unlink the empty session game only).
- Complete scheduled 9/18-hole individual or canonical shared-ball cards after 24 hours without scoring; guests count and explicit no-shows are excluded. Existing posting/handicap rules remain authoritative.
- Send one existing in-app game notification to the organizer for inactive partial cards after 48 hours. New scoring resets the review flag; partial scores remain unchanged.
- Retain completed/failed daily run counts and bounded technical details; reuse Operations for schedule/result visibility. Remove the old Home sweep calls and browser execution grants.
- Track actual score changes; optional stats do not restart the timer. Existing unfinished cards receive an installation-time grace baseline because older personal/initial-insert score timestamps were not recorded reliably.
- Reuse the existing personal-round finish helper for complete saved 9/18-hole plans. No deletion of personal rounds. Source migration and rollback/concurrency assertions run in both fresh-database gates.
- Includes the 212.102 tee fix and 212.103 yellow recovery-panel consolidation. No dependency update.

## 212.103.261114 — One yellow round recovery panel

- Reuse the yellow Resume design for local-only, server-only and matching local/server unfinished rounds.
- Match with existing stable round/draft-session identity; distinct rounds remain separate. Prefer local draft for Resume, preserving unsynced scores.
- Keep Mark complete/Delete/Discard all under Round options. Pending local changes route completion through the existing scorecard save flow.
- Clear matching local recovery only after successful completion/deletion; bulk discard clears only draft IDs returned by the server.
- No migration, dependency update or stale-game automation change. Includes 212.102 tee correction.

## 212.102.261114 — Organizer saved-tee selection

- Use the same validated library/saved-player tee options for displaying and saving individual tee selections.
- Keep library precedence, optional yardages, setup confirmations, handicap calculation and reload behavior.
- Show a recovery message if a requested tee is unavailable; exclude missing/non-finite/non-positive rating or slope.
- No database migration, dependency update, course refresh overwrite or stale-game policy change.

## 212.101.261113 — readable diagnostics and retained update results (candidate)

- Add an expandable, readable device summary: installed app, actual controlling-worker version, waiting-worker state, latest/last-known release, last version-check timestamp/result and diagnostic-storage status. Opening queries the worker without activation; Refresh summary rechecks version/worker. A mismatch/no reply is reported without guessing its cause. Available at the existing member, sign-in and Admin diagnostics entry points.
- Preserve verified update success/failure as Last update attempt in settings and diagnostic exports after the eight-second success banner expires. Keep bounded metadata in this tab's session storage for up to seven days; restores do not replay the success banner. Download/installation, activation and restart failures have distinct recorded phases. Only the actual running version verifies a requested restart. Existing pending-update policy, retry, no forced reload, protected reconnect and score preservation remain.
- Add a 500-character optional What went wrong? field. It appears only in the manually exported JSON as userDescription, never in automatic events or device storage, and resets on panel remount/reload. Whitespace/control characters are normalized. Explicitly warn that typed context is included verbatim and should exclude sensitive information. Share/cancel/download/failure/retry behavior remains.
- Give the signed-out screen its own vertical scroll container so expanded diagnostics and sign-in remain reachable inside the app’s locked body. Keep the context field in the standard app font.
- No database migration, dependency, scoring, service-worker cache/activation-policy, API or Vercel protection change. This full-source candidate requires external CI/Vercel and the same open physical-phone 212.100 → 212.101 banner/update/retained-score test before production approval. See RELEASE_VERIFICATION_212.101.md.

## 212.100.261112 — exportable phone diagnostics (candidate)

- Add automatic, local support history for startup/focus/background, connectivity, authentication outcomes, update/worker transitions, first-party/Supabase HTTP status/timing/correlation, save queues/acknowledgements, held/failed score sync, local backup outcomes, device-role/storage failures, sampled realtime state and unexpected browser errors. No request/response bodies, authentication headers, cookies, query strings, names or score values are collected.
- Export structured JSON from More → App version & updates, Admin → Diagnostics, or the sign-in screen. Use the phone share sheet when available and a download fallback otherwise; busy, cancellation, failure and retry are explicit. Export is user-initiated and never automatically uploaded. Existing score-recovery exports and opt-in legacy tools remain separate.
- Bound evidence to 150 events / 48 KiB of text per session, four sessions, seven days. Storage denial/quota falls back to memory without deleting scores. Account-bound history is filtered on export; sign-out clears diagnostic memory/history with existing local-state cleanup. Timeline entries retain their original app version across upgrades. Reports include origin/backend origin, build, UA/time offset, actual controlling-worker version, install/cache/asset-failure metadata, viewport and notification-permission snapshots, registration states and shell-cache versions; stored backup counts are explicitly not an unsynced-score verdict.
- Instrument existing save helpers without changing arguments, callback order, write payloads, queue rules, acknowledgement/rollback behavior or results. Do not export the old raw save trace because it contains player names/scores; bridge only fixed categories/reasons/error codes. Realtime observation is read-only sampling, not channel/message logging.
- Add privacy/persistence/transport tests, 116 executed baseline/current save scenarios, export UI outcomes, real-browser version/worker/history/quota tests, and read-only worker status checks. Preserve 212.99 redirect/cache safeguards and all prior update/recovery tests. No database migration, dependency, authorization, scoring-calculation or deployment-protection change.
- Limits: records start after this version loads; they cannot reconstruct the original 212.97 incident, inspect HttpOnly authentication cookies or expose hidden cross-origin redirect headers. HTTP 200 alone is not a successful business action. Full local/external validation status: RELEASE_VERIFICATION_212.100.md. Production remains pending external gates and physical phone export/update checks.

## 212.99.261112 — preserve redirects during app navigation (candidate)

- Correct the worker regression introduced in 212.84: forward navigation redirect responses to the browser before considering saved-HTML fallback. A deployment sign-in redirect must not be replaced by the old app. Preserve explicit update activation, normal successful navigation, offline scoring and all saved data.
- Refuse to cache followed redirect responses or unmarked 200 login/error pages as an offline application shell. A non-visible RootLayout marker identifies BNN HTML before cache admission. Redirected or HTML sign-in responses cannot count as downloaded JS/CSS assets; an incomplete shell retains the old offline copy. Keep existing version/access diagnostics and the explicit recovery route; no new automatic navigation, sign-out, storage cleanup or protection bypass.
- Permanently execute historical/current worker redirect comparisons for 301/302/303/307/308 and same/cross-origin destinations. Add same-installation 212.98→candidate→next-fixture update tests, normal navigation and explicit reconnect recovery, cross-origin login/non-excluded callback, repeated access loss, server/offline failure and retry, verified target version and draft preservation.
- Add handler-model checks for opaque/status redirects, followed-login cache safety and outage fallback. Existing older-window, active-entry, missing-asset/cache-quota and stale-page/retry tests remain mandatory. No database migration, dependency, scoring, chart or CI workflow change.
- The original phone's 302 is observed, but its initiating session event and Safari's 20-redirect chain remain unresolved. This candidate does not silently renew Vercel access or deliver code to an installation whose downloads are denied. Use the owner's working 212.98 installation for physical same-installation validation. Do not count a new shortcut as a passing update test.
- Local validation and remaining external gates: RELEASE_VERIFICATION_212.99.md. Not approved for production while GitHub/Vercel/protected-iPhone checks are pending.

## 212.98.261110 — protected-deployment update recovery (candidate)

- Keep deployment protection enabled. Detect denied/redirected version requests, HTML responses, malformed data, server errors and timeouts; report the last attempt and distinguish a failed check from a version never checked. Explicitly send same-origin cookies and inspect redirects without silently following a deployment login.
- Show an access-recovery banner and Reconnect to app link after a denied/redirected check. Recovery is explicit navigation through /auth/deployment-access, which existing workers already exclude from offline fallback. Vercel still authenticates before the route executes; the route only redirects to a fixed same-origin Home path after access. No token or deployment-protection bypass is introduced.
- Keep normal update activation explicit. Reconnection warns to save current input before navigation; persisted scores/drafts are not deleted. No automatic sign-in navigation or forced reload is added. Recovery cannot promise to renew an authentication session silently.
- Add real-browser protected-gateway simulation with actual worker and recovery route: blocked metadata, no background redirect, explicit login, HTTP-only session, fixed return, successful check and preserved drafts. Add access/error/retry UI scenarios. No migration, dependency or scoring change.
- Full-source candidate. Live protected staging and installed-iPhone validation are required before claiming recovery works in the user's installed environment. A pre-fix installed client does not yet contain the recovery link; the initial protected delivery/reauthentication remains an external validation step. See RELEASE_VERIFICATION_212.98.md.

## 212.97.261109 — reliable chart touch selection and CI interactions (candidate)

- Use click-triggered tooltip selection for touch input inside the existing dismissible profile/admin chart frames; retain hover for mouse input. Close remains explicit and the next deliberate point tap reopens the tooltip. Hybrid mouse/touch changes work in the same mounted chart. Existing dashboard default tooltips, chart values, axes and 20% recent-form calculations are unchanged.
- Replace arbitrary screen-coordinate second taps with locator-based taps that re-scroll and wait for stable geometry. Wait for committed fixture renders and visible outcomes rather than assuming that 80/120ms is enough. Preserve the full chart matrix and close/reopen assertions; also verify new-point content and touch→mouse→touch transitions.
- A slower-browser reproduction failed before the correction and passed focused tests at normal, 4× and 8× CPU slowdown afterward. No test was skipped or retried until green. Full-source candidate; no migration or dependency change.
- The phone report of installed 212.95 not detecting staging 212.96 remains a separate investigation. User-supplied live metadata confirms staging 212.96; an unauthenticated external request redirects to Vercel login, which does not establish the phone's authentication state. No updater policy, cache deletion or automatic reload change is included.
- See RELEASE_VERIFICATION_212.97.md for executed validation and remaining external gates.

## 212.96.261109 — recent-form charts and independent CI lanes (candidate)

- Use a 20% latest / 80% prior-state recent-form line on dashboard scoring form and all 15 clickable performance trends. Keep individual rounds as visible green/red dots, a cream recent-form line and gold overall-average reference. Add a selected-point highlight and date/course/value/baseline tooltip context.
- Show the latest five tracked rounds and compare against the preceding five only with ten eligible observations. Percentage summaries pool recorded opportunities; percentage recent form decays successes and opportunities separately at the same 20% rate. Missing observations never become zero or age the trend. Existing per-round sources, eligibility, range selection and higher/lower rules remain.
- Percentage rate baselines intentionally change from mean-of-round-percentages to pooled hit/opportunity rates. Round dots still show each round's own result. The line is display-only and does not feed handicaps, results or persisted scores. Player-card, season-story and admin charts retain their distinct calculations.
- Run database reconstruction/parity, application checks, chart browser tests and production compile independently in CI. Preserve the required verify name; it fails closed unless every applicable prerequisite succeeds, including staging integration for staging-to-main PRs. Keep all existing commands/tests and local npm run ci. Serialize automated/manual staging integration without cancelling active cleanup.
- Install only Chromium headless shell in the two new browser lanes; retain installed-browser failure behavior. Cache Next build intermediates and upload per-lane timings for measured follow-up. Runtime savings remain unmeasured until GitHub runs; no migration or dependency update.
- Full-source candidate; see RELEASE_VERIFICATION_212.96.md. External GitHub, fresh database, staging, Vercel and phone gates remain pending.

## 212.95.261107 — responsive charts and readable axis labels (candidate)

- Apply the approved chart design: Recharts automatic Y-axis width, responsive month/year labels for longer histories, and explicit separation between labels from opposite axes. Keep one observation per round, the existing rolling-average calculations and the >30-round dense-view transition.
- Fit Season Wrapped charts to their host. Use the same responsive chart rules on dashboard differential/stat trends and admin weekly charts. Dense admin counts remain available in dismissible tooltips; top-of-bar values remain only where a responsive width/glyph budget fits them.
- Render player-card form with Recharts, readable 11px labels, captions aligned to plot edges and a distinct flat-series scale label. Preserve the original form values and average-relative colours. A slightly taller label row preserves plotting height.
- Share existing tooltip close/remount behavior without changing default dashboard tooltip formatting. A 2px chart-edge safety margin and tiny inward endpoint-label shifts accommodate SVG/DOM glyph measurement rounding. New player/admin tooltips stay closed until deliberate interaction after dismissal, including touch.
- Add real-browser bounds, within-axis and opposite-axis clearance tests, responsive round trips, tooltip reopening, invalid-date fixtures and historical calculation/render differential checks. Extend the font guard to cover SVG font attributes.
- Correct a pre-existing route-test fixture that used the UTC day instead of the club report’s Eastern day near midnight; server behavior is unchanged.
- Full-source candidate. No migration, schema, scoring, handicap, score-saving, membership, report-cadence or update-policy changes. esbuild is a development-only dependency for the browser regression fixture. See RELEASE_VERIFICATION_212.95.md; external release gates remain pending.

## 212.94.261106 — gross and net club scoring (candidate)

- Show Gross and Net side by side, with separate eligible-hole counts and percentages. Labels are Eagles+, Birdies, Pars, Bogeys and Doubles+. No personal names or rankings.
- Use existing full course-handicap statistics basis for individual cards and saved team-handicap rules for shared cards. Respect manual/scratch/plus/nine-hole snapshots. Unknown or invalid handicaps do not become scratch; incomplete allocation data is excluded and disclosed. No net-eligible holes displays dashes.
- Shared team holes count once; existing gross/participation/course/format totals and 30/90/YTD behavior remain unchanged. Historical personal-round reads include existing saved handicap fields; no schema change.
- Share the existing gross category classification with Net, including zero/negative net outcomes. Existing gross hole inclusion and classifications are preserved by differential tests. No game-result, handicap computation, score persistence, report cadence, permissions or updater-policy change.
- Full-source candidate; see RELEASE_VERIFICATION_212.94.md for executed/modelled checks and pending external gates.

## 212.93.261106 — readable club dates and explicit member total (candidate)

- Show club play periods as Oct 8 – Nov 6 rather than ISO dates. Include years on both ends when a range crosses a year boundary. Format civil dates consistently in every viewer time zone; date/query boundaries are unchanged.
- Label the existing membership tile Total club members. Preserve the current active non-support member count, independent of the play window; keep invitations separate. Include the actual membership summary in the candidate preview instead of omitting it.
- No aggregate/scoring, period selection, endpoint, membership permission, report-cadence, dashboard or updater changes. No migration or dependency change. Full-source candidate; see RELEASE_VERIFICATION_212.93.md.

## 212.92.261106 — club play periods and aggregate engagement (candidate)

- Add Last 30 days, Last 90 days and Year to date using US Eastern calendar dates. Update all club play totals together; keep app-open activity explicitly separate.
- Add repeat-player count (2+ distinct qualifying rounds), completed-game format mix, recorded holes and gross eagles/birdies/pars/bogeys/doubles+ totals. Reuse the existing gross scoring buckets. Shared Scramble/Alternate Shot holes count once per side; personal game posts do not count twice. Missing par is disclosed and excluded from score classification.
- Keep details expandable/collapsible inline, no Activity tab, no player names or performance rankings in the aggregate section. Keep the published report, member directory/phone/profile/Say hi, club permissions and actual Settings invitation controls.
- Remove the redundant Invite members shortcut from the club header. Club name remains cream.
- Owner selected shorter dashboard copy to fit one line: “Stats: 5 rounds · WHS index: best 8 of 20” (round count changes with selection). Sage text, 11px minimum; no scoring/index calculation change.
- No migration, report-cadence, dependency, scoring persistence or updater-policy change. Full-source candidate; executed/modelled evidence and pending external gates: RELEASE_VERIFICATION_212.92.md.

## 212.91.261106 — simplify Clubs and expose the published report (candidate)

- Remove the Activity tab. Members and Club settings remain; member search/filter state survives the round trip.
- Expand/collapse course rankings inline in the existing engagement summary, without changing the selected section. Reset expansion on club change.
- Show the latest published club report directly in Members, with its actual period label, existing expand action, distinct loading/absent/error states and Retry. Do not duplicate it in Settings.
- Existing reports are scheduled July 1 (January–June) and October 1 (July–September); no monthly schedule is added or implied. Production schedule/publication status has not been checked here.
- No SQL, report-generation, scoring, engagement-counting, authorization or updater behavior changes. Full-source candidate; see RELEASE_VERIFICATION_212.91.md.

## 212.90.261106 — one club member directory (candidate)

- Combine Players and Clubs into a Clubs hub with Members, Activity and Club settings. Keep legacy Players links and Admin shortcuts working.
- Retain player cards, contact links, handicap editing and club role/removal actions. Add search and member/admin/invited/missing-handicap filters.
- Summary counts current members, members who opened BNN within 30 days, and invited players (club admins) or club admins (members). Exclude support memberships from directory counts; app opens are explicitly not club participation. Unknown activity is labelled.
- Paginate memberships/profile reads, reset per-club state on switching, preserve rows on read failures and show Retry. Reject failed role/removal writes before success side effects; club deletion is unavailable when membership reads fail.
- Activity shows only a saved report; absent reports and failed reads have distinct empty/error states. No sample report, report-generation job, SQL migration, scoring or updater changes.
- Live 30-day engagement: qualifying member rounds, participating members, courses, participation percentage and the three most-played courses. Includes finalized club-linked personal rounds and shared-ball participation; game-posted rounds count once. Club-member-authenticated read-only endpoint returns aggregates only. No published report required.
- Full-source candidate. Local/external evidence: RELEASE_VERIFICATION_212.90.md.

## 212.89.261102 — consistent match result cards (candidate)

- Keep team names and players in Four-ball/Alternate Shot; reuse the Trifecta row to emphasize the leading side and show the official closeout. Existing detail toggles remain.
- Keep Trifecta thru counts on one line and allow long names to wrap. Singles final ties show Halved on both sides with Final beneath the hole count; live neutral display is unchanged.
- Label Team Skins best-ball pairs with their team names; skins totals/carries remain unchanged.
- Preserve the original Scramble layout: white match title, gold result at roster size, leading roster gold, each player and team handicap listed once. Field leaderboard unchanged.
- No scoring-engine, persistence, updater, database or member-description changes. Full-source candidate; external gates remain required. See RELEASE_VERIFICATION_212.89.md.

## 212.88.261102 — portable CI browser discovery (candidate)

- Fix update browser tests throwing ENOENT when /opt/pw-browsers does not exist on GitHub Actions. Use the Playwright-installed browser by default when no local provisioned binary exists; preserve PLAYWRIGHT_CHROMIUM override precedence.
- Add launch-policy regressions for CI/local/override/stale installations and genuine failures. Browser tests still run and still fail if Chromium cannot launch.
- No app update-policy, scoring, draft, membership copy or database changes. Version metadata bumped consistently. Full-source ZIP; see RELEASE_VERIFICATION_212.88.md.

## 212.87.261102 — keep the update prompt until applied (candidate)

- Remove Later/Dismiss from pending updates. Update now is the only banner action; old session dismissal flags are ignored.
- A fresh server check confirming a withdrawn release clears obsolete failure feedback; a later new release restores the prompt.
- Keep failure and retry feedback visible. Confirmed success remains visible briefly, then clears automatically after8seconds; expiry can never hide a pending release.
- Explicit activation, no unfinished-round gates, fresh online navigation, stored scores/drafts and worker compatibility are unchanged from212.86.
- No migration or capability-description changes. Full local verification and external gates: RELEASE_VERIFICATION_212.87.md.

## 212.86.261102 — explicit update banner (candidate)

- Workers download in the background and wait for explicit activation, preserving older production pages that reload on controllerchange. Existing production SKIP_WAITING messages remain supported, without score-state checks.
- Restore a dismissible new-version banner and Settings Update now action, with one shared status. No unfinished-round gate.
- Version checks run on startup/reconnect/focus; numeric version ordering prevents requesting an older release.
- Explicit update rechecks the server, requests the worker update, and navigates with a fresh URL. A restart target survives reload; success requires the running version to meet that target. Errors/timeouts identify the installed version and allow retry.
- No forced reload on deployment/focus/controller change, no score/draft deletion or automatic uploads. Member capability descriptions remain as212.85, pending owner review.
- No migrations. Actual iPhone/staging verification remains required. See RELEASE_VERIFICATION_212.86.md.

## 212.85.261102 — refresh what members can do (candidate)

- The shared in-app capabilities list and both downloadable one-pagers now include Scramble, Alternate Shot, Ryder Cup events and round recaps.
- Help's Formats answer covers all8 supported game types, with new Scramble and Ryder Cup guidance; Games with friends no longer implies only Stableford/match play.
- Course-correction wording reflects per-club changes before global approval. Offline wording describes saved scores and reconnection rather than guaranteeing that scores can never be lost.
- Add a supported-format coverage guard to local CI and the one-pager workflow, plus a release checklist requirement to refresh member guidance with future features.
- Quiet automatic updates unchanged. No banner, migration, email send or email schedule. Full codebase delivery; see RELEASE_VERIFICATION_212.85.md.

## 212.84.261101 — automatic updates (candidate)

### Behaviour changes
- Supersedes212.79–212.83 update deferral: background installation is automatic, and a fresh open/refresh loads current server code. No manual Update button, update banner, round-completion gate or correction checklist.
- An already-open document keeps running; no focus/controllerchange/deployment reload is added. Returning to a suspended window does not restart the game. The new worker may activate/change controller, but the new page does not reload itself on that event.
- No game/round data is deleted, discarded or automatically uploaded. Normal score saving, pending uploads and single-primary-device controls remain unchanged.
- Complete offline shell dependencies are cached before root HTML is committed. Old assets are retained while other documents may need them; cache errors do not prevent successful online navigation.

### Delivery and checks
- Full codebase ZIP; no database migration. Recap-stat fixes retained. Settings shows current/deployed versions and explains next-open behavior; earlier recovery copies remain exportable.
- Actual212.83-worker upgrade, new-version transitions, legacy/sleeping and active windows, unsaved entry, offline-before-first-refresh, draft/outbox survival, cache pruning and API bypass are exercised in Chromium. Fault-injected worker checks cover missing assets/cache quota failures. See RELEASE_VERIFICATION_212.84.md for final results and live staging gates.

## 212.83.261101 — open the item that needs correction (candidate)

- Warning titles and saved-score reviews link to their exact game or personal-round ID and show the source club. Covers player-score backups, team drafts, tracked games and personal rounds/edits.
- Club names come from authenticated record joins, persisted item metadata or matching boot-cache club IDs; unknown club is labelled unknown, never substituted from the current picker.
- In-app taps resolve access and select the source club before opening the game/round. UUID links support TST test-game codes. Copy/open links also resolve on startup, before automatic resume. No changes to existing six-digit game links.
- Repeat navigation remounts the game/editor so stale component state cannot keep the prior item open. Update-details sheet closes on a correction link. Missing/offline/inaccessible records show an explanation without modifying saved scores.
- No migration. Full source ZIP; staging/GitHub and affected-iPhone checks remain external gates. See RELEASE_VERIFICATION_212.83.md.

## 212.82.261101 — verify saved scores and resolve update warnings (candidate)

- Home/start/focus/update checks verify pending player-score backups against authenticated, RLS-protected Supabase reads; up to four checks concurrently, bounded reads, no automatic uploads.
- Matching current-version scorecards refresh their local sync confirmation; real differences, missing/hidden rows, offline failures, malformed data and reset versions remain protected.
- Settings shows current-version success independently of pending scoring. Verify saved scores shows per-field scheduled-position differences and identifies player/game.
- Explicit completed-game Use database version re-reads both sides, requires the same review, no mounted editor and only one service-worker window; archives the old scores before replacing the local backup. No database writes. Recovery copies can be downloaded; export before sign-out/site-data clearing. Active games cannot use this path.
- No database migration. Full codebase ZIP. Run staging integration and GitHub CI, then check the actual iPhone flow; local evidence in RELEASE_VERIFICATION_212.82.md.

## 212.81.261101 — validate recap stats from saved scorecards (candidate)

- Fairways use canonical hit/miss/left/right values, require a valid entry on each scheduled par-4/5 and preserve explicit all-miss zero. Fixes false 0-of-14 tie in game 947286.
- Putts require nonnegative integer values on scheduled holes only. Extra slots cannot qualify a missing hole or inflate the total; recorded zeros remain valid.
- Bounce-back tiles retain each player's actual birdie/eagle and preceding double/triple/higher score and hole numbers.
- Labels describe par-or-better streaks, birdies-or-better counts, exact best-net-hole results and the score-entry time window honestly.
- App net-birdie/eagle positions preserve golf-style ties; email includes every player tied at the fifth-place cutoff.
- Canonical string-valued fixtures replace Boolean fairway mock data. New real production-data fixture (identity UUIDs sanitized) verifies recap/app/share/email values.
- No score/data mutation, migration, update-policy change or stale-game auto-ending change in this stats release. Stale-game investigation is separate and read-only.
- Full source delivery; evidence and staging checklist in RELEASE_VERIFICATION_212.81.md.

## 212.80.261101 — actionable update results and dismissal (candidate)

- Fix the silent Updating -> banner loop: the worker returns accepted/refused results with blockers. Missing acknowledgement, installation/download errors and restart timeout have explicit feedback; no navigation bypass of a waiting worker.
- One shared update controller for banner and Settings. Success is reported only after the installed version matches the requested target after reload.
- Dismiss hides the notice for that release, including later passive checks/reopens. Settings remains available; a different release can announce itself.
- Live local checklist identifies games by name/code, personal rounds by course/date, pending rows by player/count, failed local checks and other-tab refusals. Instructions preserve drafts and say to continue playing rather than end a live game for an update.
- Existing update protection, handicap fix and scoring calculations retained. No migration or obsolete-file cleanup.
- Full source ZIP; local/staging/GitHub evidence in RELEASE_VERIFICATION_212.80.md.

## 212.79.261101 — defer app updates during scoring (candidate)

- Active game/personal-round sessions hide update controls and defer update-driven reloads, including after navigation away.
- Pending score/stat/deletion outboxes and failed local storage prevent updates after the game ends. No database or scoring-rule change.
- Worker activation requires acknowledgements from every open window. Unknown/legacy/frozen tabs veto; no timeout may be interpreted as completion.
- Settings uses the same policy. Deferred controller-change reload runs only after protection clears.
- First rollout: already-open older clients lack the responder, so close all BNN tabs/windows after finishing and syncing, then reopen to install. No forced update during play.
- Full source ZIPs from this release; obsolete-file cleanup is deferred.
- Verification and outstanding staging/GitHub checks: RELEASE_VERIFICATION_212.79.md.

## 212.78.261101 — manual-handicap comparison correction (candidate)

- Fix recap/field comparisons reading missing Handicap Index as zero. An explicit zero remains valid.
- A manual course handicap uses a game-specific equivalent index: `(manual CH - (saved rating - saved par)) * 113 / saved slope`. It takes precedence over a recorded index for this comparison only. This estimate is not written to profiles or used to replace the manual scoring handicap.
- Without a numeric manual override, use the recorded game-row index. Without a usable comparison basis or saved rating/slope, omit that player's differential comparison. A manual override without enough tee/course data is unavailable rather than compared against a conflicting recorded index.
- Keep existing 18-hole/full-card eligibility, field thresholds, adjusted-gross calculation, format scoring, net scores, team handicap totals and points rules. The 9-hole scoring/override rules remain unchanged; no new 9-hole standout conversion is introduced.
- Shared highlight builder feeds app recap, share image, emails, club reports and admin Standout watch.
- No database migration or stored-data rewrite. All 212.77 fixes remain present.
- Regression examples use Rajat/PJ's reported CH/rating/slope with **assumed saved par70**; the scored cards in the regression are synthetic, not the latest production game. Latest game-specific totals still require saved game data.
- See RELEASE_VERIFICATION_212.78.md. Candidate is not declared deployable until required checks pass.

## 212.77.261030 — agreed audit fixes (candidate; not deployment-ready)

- Settlements require the caller to be an active member of the payment's club, preserving party/admin authorization and historical counterparties.
- Participants cannot clear ended cards. Organizer correction/reset and administrator paths remain authorized.
- Public scoring retains manual course-handicap source across scoring adapters. The organizer notice explains hole count and separate format allowance.
- New reports use registered user IDs and current readable profile names; historical game rows and published reports remain unchanged. Unavailable profiles keep the saved name; failed profile reads stop generation.
- Migration: `0233_club_score_and_report_contracts.sql`. Staging first. See `RELEASE_VERIFICATION_212.77.md`; remote gates remain required.

## 212.76.261030 — One source for a live player's course handicap; the handicap audit (index, tees); audits 3–7 (names reach games, Cup points on the recap)

Owner (Oct 30, after 947286): "shouldn't the handicap be derived from one place for all calculations and displays? … is it worth doing an audit?" Yes; and the index and tee rules confirmed as designed.

**The audit of 31 direct reads of a stored `course_handicap`:** 12 are a posted ROUND's snapshot (correct, kept: round detail and editor, round prep, the round maths, personal bests, season summary, badges, the round fingerprint); 4 were stale-prone DISPLAYS of a live player — the leaderboard label (212.75), the organizer panel's "course handicap N · plays M" line, its group list, the setup summary; 9 were PRESENCE checks reading the stored number; 3 are deliberate reads of the stored / previous figure (the manual editor's starting value, the "was N" message, the row passed into the accessor). The public line-up and team balancing already computed correctly.
**Now:** `courseHandicapOf` and `hasCourseHandicap` (lib/game-shape, beside the scoring basis) serve every label, summary, line-up, balance and presence check — the scoring basis, rounded for display. The stored number is written by joins, tee changes and overrides, and read only as a round's snapshot. **Guard:** ci/check_course_handicap_reads.py fails on any other read (it catches the old leaderboard line when put back). **Round-trip test** (lib/course-handicap-one-source, 6): join → override 13 → clear → a stale row from the old code → a tee change → no handicap; at every step the leaderboard label, the organizer line, the setup summary, the accessor and the scoring basis agree. With the old leaderboard line restored, two steps fail.
**Audit 1 — handicap index:** no game screen reads the profile's index; every game read uses the row, filled from the roster at creation or by the organizer; the creator's index at Create writes back to the profile. The running index is never used by a game. Working as designed.
**Audit 2 — tee rating and slope:** scoring reads the row's snapshot (9 reads, under the accessor); the live tee table serves only the tee picker's options (merged with row snapshots), the scorecard's yardages and setting a tee (which refreshes the row); the daily freshness check reports and never touches game rows. Consistent; now written down in APP_RULES.md ("Handicap figures — where each one comes from").
**Audits 3–7 (owner: "proceed with the audit for 3-7"):**
- 3 course par and holes — CLEAN: every read (223) uses the game's own copy; the live course serves only the tee picker and yardages.
- 4 names and avatars — INCONSISTENT, fixed: an avatar change reached the profile, every game row and the club memberships (set_my_avatar); a NAME change updated only the profile, so every game kept the old name on the leaderboard, recap and emails. **Migration 0232:** set_my_display_name mirrors set_my_avatar (the profile and every game row, finished games too); the Profile's name save calls it. Test: ci/assert-name-change.sql (the profile and both game rows carry the new name; another member's row untouched). The security contract snapshot records the one new grant.
- 5 stored totals — CLEAN: posting sums the holes, the repost reuses it, the personal editor lets the server recompute.
- 6 money postings — CLEAN by construction: "stale" means posted nets differ from the live nets, so an organizer correction after the end flips it.
- 7 Cup standings — INCONSISTENT, fixed: the Cup page and the email score each session at its points per match; the recap scored every match as 1 point (a 2-point session read "1–1" on the recap, "2–2" on the Cup page), and only scramble sessions used the session score at all. buildRecap takes the session's points (the card and the email sender pass them from the Cup data they already load) and applies them to every team format. Test: a four-ball session at 2 points a match reads 2–2.
Also carries 212.75 (clearing an override stores the derived figure) and its repair script (docs/sql/repair_derived_course_handicaps.sql, one-time).

**Deploy: apply migration 0232** (after 0231; "Run without RLS"), then the package; the repair script once, if not yet run.

## 212.75.261030 — Clearing a course-handicap override left the old number behind (production game 947286)

Owner (Oct 30): on 947286, Ankur Tiku (index 13, course handicap 18 on his tee) showed CH 18 on the group card but CH 13 on the leaderboard, after an override of 13 had been set and then cleared.

**Cause:** clearing an override set the row's source back to "derived" but left the manual number in `course_handicap`. The group card recomputes the figure from the index and tee (18); the leaderboard prints the stored number (13). The two screens read the same row two ways and the clear left it inconsistent.
**Fix:** clearing now stores the DERIVED figure in the row (the same formula a join or a tee change uses), so every screen agrees. The save is a pure helper (lib/manual-handicap: manualHandicapPatch) — tested: clearing stores the derived figure; setting stores the manual number, who and when; clearing with no tee data stores no figure. The 0153 rules test (lib/manual-handicap.test.ts) is unchanged.
**Repair for rows already in that state:** docs/sql/repair_derived_course_handicaps.sql — step 1 lists every derived row on an unended game, for a player with no scores yet, whose stored figure differs from the derived one (expect Ankur on 947286: 13 → 18); step 2 corrects them. Run on production, "Run without RLS".

Deploy: code only, plus the repair script once.

## 212.74.261029 — The recap's field line on one line; the Cup roster row with avatars, 10+ characters of the name, short team labels

Owner (Oct 30): "the round summary Field Average needs to fit on one line, maybe call it Field Avg (net), and can do out / in"; "the selector for the Ryder Cup must show the avatar picture and keep at least 10 characters before the name is truncated. Instead of spelling out the full team name, truncate them to the first few letters"; variant C of the personal bests card (already in 212.73).

- **Field line:** "Field avg (net) 70.8 (−1.3) · out 35.3 (−0.8) · in 35.5 (−0.5)" — one line (never wraps; ellipsis if a phone is narrower still), on the share image, in the app and in the email.
- **Cup roster row:** the member's avatar (initials when none); the name column never narrower than 10 characters; the team buttons carry a short label — the name itself up to 7 characters, otherwise the first four letters of its first real word ("Americas" → "Amer", "The Magnificent Eagles" → "Magn", "Hawks" stays) — with the full name as the button's title. The design gallery renders the row with avatars and long names; the overflow guard passes.
Tests: lib/cup-roster-row (5): the short labels, the avatar, the 10-character minimum, the buttons' labels and titles; lib/recap-additions (22): the field line's wording and that it is one line, in the app, the share and the email.

Deploy: code only.

## 212.73.261029 — GitHub's CI fixed (the overflow guard finds Chromium); personal bests: the dashboard card and the celebration

**The CI failure on 212.72** (owner, Oct 30): ci/check_gallery_overflow.mjs looked for Chromium at /opt/pw-browsers — the development machine's pre-provisioned path, which GitHub's runner doesn't have. The guard now uses Playwright's own Chromium when nothing is pre-provisioned, and names the fix plainly if neither exists; the workflows (ci.yml and staging-integration.yml) install it (`npx playwright install chromium --with-deps`) after `npm ci`. The guard itself is unchanged in what it checks.

**Personal bests** (approved Oct 23; the design chosen Oct 30 from three rendered mock-ups: variant C). From a member's finished rounds, exactly as the dashboard loads them (test clubs never post rounds, so none of theirs count): lowest gross, lowest net, best Stableford, most birdies in a round, best nine (front or back, or a nine-hole round), fewest putts (when every hole has them), longest par streak (3+). Eighteen-hole rounds set the round bests; nine-hole rounds set only "best nine"; in-progress and deleted rounds set nothing. Each best knows the round it came from, the best it beat ("beat your 81 by three shots" / "your first"), and whether it is NEW (set within the last 30 days).
- **The dashboard card** (above Recent rounds): the latest new best as a hero — "78 · New lowest gross · Oak Hollow · Blue · Oct 25 · beat your 81 by three shots" — and the rest as rows with a NEW tag where earned; with nothing new in 30 days, rows only. Tapping a best opens that round. The card is absent until the member has a full round.
- **The celebration:** a gold "🏆 New personal best" box at the top of the game recap (the app view, the viewer's own; never on the share image) and at the top of the round-summary email (the recipient's own), each line naming the best, the value and what it beat. lib/personal-bests-load: one loader for the card, the recap and the email.
Tests: lib/personal-bests (16) — the engine on synthetic rounds (which best, which round, what it beat, 9-hole and in-progress rules, NEW within 30 days, the bests one round set, the beat lines), the card (hero / rows-only, tap opens the round), the email box. The design gallery renders the real card (53-pb-card-real); every gallery screen passes the overflow guard.

Deploy: code only. Staging: the dashboard shows the card from your real rounds; end a game whose round beats one of your bests and the recap shows the gold box.

## 212.72.261029 — Recap's field total, the live link's form, the Cup roster's width (and a guard against sideways overflow)

Owner (Oct 29, staging 212.71): "the Field avg dropped the total, i only see front and back"; "the live scores link should have the same format" as the line-up link; "Ryder Cup Roster Selection does not fit in the width of the phone screen. This breaks the display rule we already have in place".

- **Field average total:** it only showed with 8+ finishers (an older rule) while the new net nines show from 2 — so smaller games lost the total. Now the total shows whenever the nines do (2+ finishers). lib/game-highlights test updated (7 players: a field average; 1 player: none).
- **Live scores link** in the same readable form as the line-up link ("…/live/oak-hollow-oct25-k7m2px"); the server already resolved the slug for the live page (get_live_scorecard accepts it), so this is the app's link only. The long private token is never shown. Test: lib/share-links-form (2); the draft-games links test updated.
- **Cup roster selection** ran off the phone: each row holds the name, "In" and two TEAM-NAME buttons, and the buttons never shrank. The row is now its own component (CupRosterRow): the name truncates, the two team buttons share the remaining width and truncate, so a row is never wider than the phone.
- **The guard the rule needed:** ci/check_gallery_overflow.mjs — every design-gallery screen is laid out at 390px and the right edge of every element is measured (a clipping frame hides sideways scroll, so content, not scroll, is what's checked); any screen wider than the phone fails. The Cup roster joins the gallery with long team names — with the old buttons it fails at 540px. Runs with the guards.
Also answered: the game recap in the app is on the Play tab of every ended game, for everyone who can open the game — every player and their clubmates, not only the organizer.

Deploy: code only.

## 212.71.261029 — The game recap: segments, side contests in the email, stats and streaks, standouts on the share; no money anywhere

Owner (Oct 29): segments were missing from game 494730's summary; "lets exclude money from all summaries period"; stats tiles and streaks; the share image is one phone screen (today's card, 943px, is the limit — "flex the amount of people to show in Net birdies … to top 3 if we need space (or eliminate it entirely)"); standout rounds bump the net birdies; the field average as "Field average (net) · 73 (+1) · front 36 (E) · back 37 (+1)"; the toughest / easiest holes say who made par or better. Iterated on rendered mock-ups (the design gallery: lib/recap-mockups), every format reviewed on its own card.

**Modified, not rebuilt** — the recap engine (lib/game-highlights, lib/game-recap-sections), the body (components/game/recap-body), the card and the round-summary email:
- **Segments** — Stableford and stroke play, following the game screen (sixes unless set to nines or off): on the share a line ("Sixes · 1–6 Raj 14 · 7–12 Nihar & Amit 13 · …", or "<name> swept all three"), in the app a box, in the email a section. Points or net strokes; never money.
- **Side contests** — now in the email too (one shared loader, lib/contests loadContestLines, for the card and the sender).
- **Stats and streaks** — fewest putts, most fairways, longest par streak, a bounce-back birdie (a birdie straight after a double): only stats the field entered. The app and email show every one; the share keeps the NOTABLE ones (putts ≤ 30, streak 5+, fairways 10+, any bounce-back), two at most, in the tile grid. Shown for team formats too ("shows who really played well").
- **The share image** — net birdies top 3; standout rounds take net birdies' place when there are any; tighter rows in the leaderboard and net-birdies boxes; "Tied at the top" dropped when it repeats the headline; toughest and easiest on one line with par-or-better counts. Heights (the 943px limit): Stableford / stroke 844–866, match 897, four-ball 894, alternate shot 844, skins 883–913, Cup session 955, trifecta 995 (accepted: its six results).
- **Field average (net) · 70.8 (−1.3) · front 35.3 (−0.8) · back 35.5 (−0.5)** — net nines (new: frontBackNet) against each nine's par; app, share and email.
- **Trifecta** had no results table (in v1.0 either): now its six contests — two singles and the four-ball per foursome — ordered by the winning side.
- **No money in any summary**: the card's "Winnings posted in Money" line removed; the email never had it.
Reviewed and unchanged: match play, team match play, four-ball, alternate shot (no individual stats, by the shared-ball rule), the three skins styles, scramble (field and team v team — drives not shown, by decision), the Ryder Cup session card (the Cup standing box).
Tests: lib/recap-additions (20) — segments (sixes, nines in net, off), stat tiles (entered only; notable on the share, two at most), the net nines adding to the field average, the share's field and hole lines, segments line vs box, contests line, standouts in net birdies' place and top 3 without, the app's box and tiles, the email's sections, NO money in app / share / email, trifecta's six results; negative-tested. Every existing test passes unchanged.

Deploy: code only.

## 212.70.261029 — The App Testing club's games don't exist for stats (migration 0231)

Owner (Oct 29): "exclude all matches played by the app testing group — that is literally meant for testing only, all stats in that club must be excluded like they don't exist."

**Where they were counted.** Test clubs (groups.is_test, 0106) never post rounds, so everything built on the Rounds table — the Rounds tab, handicap index, trends, profile stats, standout checks, badges — already left them out, and the admin analytics honour the flag. Two readers are built on the GAMES themselves and had no filter: head-to-head / member insights (every ended game the member played, across clubs) and Season Wrapped (matches, "played with most", team rounds). And a test club's quarterly report could be emailed.
**Now:** one shared rule (lib/test-clubs: the test clubs' ids, and "drop their games") applied to head-to-head and Season Wrapped — and to be applied to every game-based stat that follows (personal bests, streaks). Migration 0231: due_club_report_emails skips test clubs.
Tests: lib/test-clubs (2); ci/assert-test-clubs.sql — a test club's report is never emailed, a real club's is; negative-tested. Full migration chain + every assertion pass on local PostgreSQL 16.

**Deploy: apply migration 0231** (after 0218–0230; "Run without RLS"), then the package. Head-to-head and Season Wrapped recompute on open, so test-club games vanish from them immediately.

## 212.69.261028 — The Ryder Cup session walkthrough: Eagles v Hawks, 5 a side, through the real Create screen

Owner (Oct 28): "simulate a Ryder Cup with 10 players 5 a side … two teams Eagles and Hawks". 212.68 left the Cup-aware hint and the planned-match line untested; now the Create walkthrough runs that exact session.
A four-ball session planned as 2 matches, the Cup's seed with 5 Eagles and 5 Hawks: one step; the Players hint reads "Eagles 5 · Hawks 5 — … Eagles: untick 1 (4 play); Hawks: untick 1 (4 play)"; one sit-out unticked a side → "Eagles 4 · Hawks 4 — 2 matches of pairs"; the Teams step's team card is LOCKED ("The Cup set the sides …", no Edit names, no Start over, every side button disabled, Eagles / Hawks shown); Build even groups; Review shows "2 of 2 planned ✓"; Create game is ONE save with the Cup's name and team names, 8 players with their sides, 2 foursomes and side contests off; the game is linked to the session only if still unlinked. 154 checks in the walkthrough; the v1.0 parity check unchanged at 32 of 32.

Deploy: code only (tests).

## 212.68.261028 — Ryder Cup sessions in the one-step Create flow, checked field by field against the v1.0 record

Owner (Oct 28): sessions plug into the one-step Create; the Cup's sides locked; sit-outs unticked on the Players step for every format (a scramble session keeps its team size); a planned-match check on Review; the link to the session with v1.0's safety; side contests off; straight to the scorecard.

**Create for a session:** Course → Game (format fixed by the session) → Players (every Cup member on their side, pre-ticked; the hint reads the sides — "Eagles 5 · Hawks 5 — a 2 v 2 session needs the same number a side in pairs: Eagles: untick 1 (4 play); Hawks: untick 1 (4 play)") → Teams (the Cup's sides, names and colours shown on a LOCKED team card — no picking, renaming, balancing or Start over; then the captain's choices: the 2 v 2 groups and first drivers, the trifecta pairings, the singles matchups, or the scramble teams built within each side at the session's team size, side v side) → Review (the usual lines plus the session's planned matches: "2 of 2 planned ✓", or amber "1 match — the session planned 2") → Create game: one save that carries every player's side (a scramble's too — Cup scoring reads it), then the link to the session exactly as v1.0 made it (only if the session is still unlinked; otherwise the game is removed again and the organizer told), then the scorecard.
**The record corrected on the way** (212.67's transcription): v1.0 built a session's rows with side contests OFF (bets false); and a session is played 4 a side, so the session scenarios gained an eighth member (Dev Kapoor) in place of the absent guest — v1.0's record with 7 would have stored a 2 v 1 group that Cup scoring skips. Every club record is byte-for-byte unchanged; the three records (Create, structure, server equivalence) agree.
**The v1.0 parity check now runs all 32 scenarios** — the 26 club formats and the 6 sessions, each driven through the real Create screen with the Cup's seed — and compares the game row, every player row, teams, groups, foursomes, matchups AND the session link with v1.0's record: 32 of 32 match. It caught two gaps while the step was built: a Cup scramble sent no sides (Cup scoring needs them), and the session rows' bets.
Not yet under test: the Cup-aware Players hint's wording and the planned-match line (the record has no planned count) — covered by the staging check below.

Deploy: code only. Staging: open a Cup session → Create game: the locked team card, the groups, Review's planned-match line, Create game, then the Cup page shows the session linked.

## 212.67.261028 — Ryder Cup sessions: the v1.0 snapshot, before any change to their flow

Owner (Oct 28): sessions should plug into the one-step Create — and, after this week, no flow changes without a v1.0 yardstick first.

**Recorded, exactly as v1.0's Create handles a Cup's seed** (transcribed from the code, not from memory): the game named "<cup> · <session>", the Cup's team names, Team match on (a singles session is a team match), side contests off, the Cup's scramble team size in "match" mode, each row already on its Cup side (participantTeams), no guests; afterwards the game linked to its session (competition_sessions.game_id, only if the session is still unlinked — otherwise the game is deleted again) and the organizer landing in Manage Game (matchups for singles, groups otherwise). Six scenarios — four-ball, trifecta, alternate shot, singles, scramble in teams of 2 and of 4 — join the three records: ci/golden/create-behaviour.json (32 cases), the structure record in ci/assert-structure-behaviour.sql (31; a session's rows arrive with their sides, so the organizer never sets teams there — the fixed names skip the absent guest), and the server equivalence test ci/assert-create-game-complete.sql (31 cases: one call stores exactly what the two steps store). Every pre-existing record is byte-for-byte unchanged.
No behaviour change in this release: sessions still take the old route (Create → Manage Game). Next: the session Teams step in one-step Create (the Cup's sides locked; groups, first drivers, matchups or scramble teams chosen there; one save, the link, the scorecard), and the v1.0 parity check extended to the six session scenarios so the new route is checked field by field against this record from its first build.

Deploy: code only.

## 212.66.261028 — The v1.0 parity check: every golden scenario, driven through the real Create screen, compared field by field

Owner (Oct 28): "When we started this project we took a snapshot of what the existing workflow and output looked like and the goal was to compare this to the new workflow and output. I want to ensure this has been done thoroughly and completely for all scenarios."

**What existed.** The snapshot (212.38–212.40): v1.0's Create step recorded for 26 scenarios (ci/golden/create-behaviour.json — every format combination, nine-hole, four-player, captains, team-size variants), v1.0's Manage Game structure step recorded for each (ci/assert-structure-behaviour.sql), and a proof that the one-call save stores what the two steps stored FOR THE SAME INPUTS. What was never done: driving the new Create SCREEN through the scenarios and comparing what it sends — where both of this week's bugs lived.
**Now (lib/one-step-v1-parity.test):** for every golden scenario the REAL Create screen is seeded with the scenario (its format replayed through the same rules the golden used, the golden course and roster, and the golden line-up choices — RED v BLUE, groups 1 and 2, the four matchups, first drivers, the trifecta swap, scramble teams in roster order — as a saved draft), resumed, walked through its line-up step as an organizer would (so its effects run), and the real Create game button pressed. What it sends is compared FIELD BY FIELD with v1.0: every game column (code and id aside), every player row, and teams, groups, foursomes and matchups by player name. The scenario v1.0 refused (split skins above four players) must be refused with nothing saved. Any difference fails CI naming the scenario and the field.
**Result: 26 of 26 match v1.0** — after one fix it found: v1.0's Create refused split skins above four players; the one-step save had no such rule and would have created the game. It does now. Negative-tested: with the 411862 bug (the scramble suggestion storing foursomes) reintroduced, 10 scenarios fail; an earlier version of the check that opened straight on Review missed it, which is why every scenario now walks through its line-up step.
What it proves: for every scenario the project snapshotted, the new screen's draft-to-save path produces the same stored game as v1.0's two steps. What it doesn't: it seeds the line-up rather than clicking every editor control; the editors are shared components covered by the Create walkthrough and Manage Game's tests.

Deploy: code only.

## 212.65.261027 — v1.0 parity, every format: best-ball team skins is a 2 v 2 game (teams + foursomes), not matchups

Owner (Oct 27): "Have you checked other game types to see where 2.0 might differ from 1.0? Focus on what the code displays in both versions for each game type."

**Method.** The game room displays only the game's data, so for every format the question is whether v2.0's one-step Create SENDS the same structures v1.0's two-step flow stored. The game row comes from the same payload builder in both; the structures from the same builders (four-ball foursomes, trifecta's swap, alternate shot's first drivers, scramble teams, match-play matchups — the code Manage Game used, moved verbatim); the 0219 equivalence test proves the save stores what the two steps store for the same inputs. So the risk is where Create CHOOSES a different structure — the class of the 212.64 bug. The walkthrough now captures the real save payload for every format (WALKTHROUGH_DIR/payloads.json) and asserts the structures.
**Found: best-ball team skins.** v1.0 had two team-skins styles — head-to-head (teams + 1 v 1 matchups; Stroke play → Skins → Team skins) and BEST-BALL (teams + 2 v 2 foursomes, built in the scorecard's own 2 v 2 setup; Match play → Team → Skins). v2.0 routed both through the match-play Teams step, so a best-ball team skins game would have been created with 1 v 1 matchups and NO foursomes — a different game from v1.0's. Now best-ball team skins takes the four-ball-family Teams step (team card, 2 v 2 groups that are the matches, the four-ball field-size rules) and stores teams + foursomes; head-to-head keeps teams + matchups. Two type-keyed decisions learned the shape: the groups builder's 2 v 2 path and the groups→foursomes derivation (so Manage Game → Groups for a best-ball skins game now offers the same 2 v 2 builder four-ball has).
**Every other format matches v1.0** (payloads checked): Stableford / stroke play — no teams, matchups or foursomes; individual skins — the same; individual match play — matchups only; team match play — teams + matchups; four-ball — teams + 2 v 2 foursomes + groups; trifecta — the same with each foursome's `swap`; alternate shot — the same with each side's first driver; scramble — its teams as foursomes + groups. Post-creation the only v2.0-specific things on screen are the new organizer features (correct scores, take over scoring) and, when groups are used in match play, the match-by-match card labels (212.62).
Tests: the Create walkthrough gains both team-skins styles (146 checks) and asserts, for every format, the structures the save carries (teams, matchups, foursomes). No migration.

Deploy: code only.

## 212.64.261027 — The double view in match play: foursomes stored where v1.0 never had them (migration 0230 repairs existing games)

Owner (Oct 27, staging game 411862, screenshots): the Strokes section showed the singles matchups AND "MATCH 1 / 2 / 3" boxes laid out as 2 v 2 team matches (MEET v ZOOM per group) — "shows groups and match which has the same data twice … This was certainly not the behavior in v1.0."

**Verified from the code.** The Create screen's "suggest balanced scramble teams from the groups" step was written when scramble was the only one-step format outside the four-ball family, so its condition was "one-step and not four-ball family". When match play, skins, Stableford and stroke play joined the one-step flow (212.58–212.59) it ran for them too, built scramble-style "teams" from the organizer's groups, and the save sent them as FOURSOMES. The game room draws foursomes as 2 v 2 team-match boxes — hence the second structure on top of the real singles matchups. v1.0 never stored foursomes for these formats (its save sent none), and the one-step save stores only what it is given, so the game room code is unchanged: the data was wrong. (My earlier explanations — groups, labels — were wrong; the owner's screenshots settled it.)
**Fixed:** the scramble suggestion runs for scramble only; the save sends no foursomes for match play, skins, Stableford or stroke play. **Migration 0230** clears the foursomes already stored on such games (the 2 v 2 best-ball team-skins variant — teams and no 1 v 1 pairings — keeps its foursomes). After it, 411862 shows the singles matchups only, as v1.0 did.
Tests: the Create walkthrough asserts the save carries NO foursomes for all five shapes (140 checks); negative-tested — with the old condition the save carries "Match 1" foursomes for match play and "Team 1" for skins, exactly the bug. Full migration chain + every assertion pass on local PostgreSQL 16.

**Deploy: apply migration 0230** (staging first is fine here — it is a data repair; production has no such games yet, but apply it there too in order after 0218–0229), then the package.

## 212.63.261027 — v1.0 parity after creation: groups are optional again for Stableford, stroke play, skins and match play

Owner (Oct 27): "see how we showed the pairings and scorecards in the prior set up (v1.0) and then compare that to version 2.0 … There shouldn't be a difference once the game has been created."

**The inventory.** The game room is driven by the game's data, so a difference after creation can only come from data v2.0 creates differently. Element by element (group buttons, the "who's keeping this group's card?" prompt, scorer notices, a card per group vs one card, the Strokes card, the match / skins / four-ball / scramble views): every changed element traced to ONE cause — 212.61 made groups REQUIRED above four players for Stableford, stroke play, skins and match play (individual and team). In v1.0 those formats went straight to the scorecard (Stableford / stroke) or to the matchups (match play) with everyone keeping their own card; groups were for organizers who wanted one person keeping a foursome's card (Manage Game → Groups). Forcing groups put every such game into group-card mode: group buttons, scorer prompts, a card per group — the confusing screen on staging game 411862. The four-ball family and scramble are unchanged (their groups ARE their matches in both versions); the 0219 equivalence test already proved the one-step save stores the same data as v1.0's two steps.
**Now:** groups are OPTIONAL again for those formats — the Players hint says "everyone keeps their own card; groups are optional (3 groups of 3 or 4 if you want one scorer per group)", Review shows "Groups: None — everyone keeps their own card", and Create game goes to the same scorecard v1.0 did. Kept from 212.61 / 212.62 for organizers who DO use groups: the builders (Randomize groups now works in Create; "Build groups — two matches each"), groups must be complete and sized 2–4 once used, a matchup can't be split across groups, and in match play a group is named by its matches with the card laid out match by match.
Tests: the Create walkthrough (135) — six-player Stableford and individual match play reach Review with no groups, as in v1.0; the builders, Start over, the complete-once-used rule and the one create call as before. No migration.

Deploy: code only.

## 212.62.261027 — Match play in the game room: everything by match, not by group

Owner (Oct 27, staging game 411862): "in team matches (individual) once the game has been created, it should just show the matches, and not the groups anymore. what matters is match 1 or 2 etc. the app shows your group, other group and then match 1 and match 2. also the way my group is being shown is confusing".

**What was shown.** The same four players three ways: the scoring groups ("Group 1", "Group 2" — now always present, since Create requires groups), the Strokes card with "YOUR GROUP / OTHER GROUPS" (which for match play were your match and the others, mislabelled), and the match list.
**Now, in match play, everything is organised by match.** The group is only who keeps the card, so it is NAMED by its matches: the group buttons and the card read "Matches 1 & 2" or "Match 3" instead of "Group 1". The card's columns are ordered by match — opponents side by side — with a MATCH 1 / MATCH 2 tag over each pair and a divider between matches. The Strokes card says "YOUR MATCH / OTHER MATCHES". Every scoring message follows ("Take over scoring for Matches 1 & 2", "You're keeping score for Match 3"). Nothing changes underneath: a card per group, one scorer per group, the match list as before.
Tests: lib/match-card-layout (5) — columns ordered by match, a tag over the first column of each match only, opponents side by side, a divider between matches, the card named by its matches. No migration.

Deploy: code only.

## 212.61.261027 — Groups are required above four players; a unit moves as one save in every format

Owner (Oct 27): "make sure this logic works for other formats as well … go through all formats"; "why are groups optional? if there are 10 players playing stableford don't they need to be grouped into foursomes?"

**Groups required.** Stableford, stroke play, individual skins and individual match play: once there are more than four players, Review needs everyone in a group, groups of 2 to 4 ("Put everyone in a group — 6 players still without one"; "Group 1 has 5 players — groups are 2 to 4"); four or fewer play as one group and need nothing set ("One group (4 or fewer)"). The Players hint says what's needed ("10 players make 3 groups of 3 or 4"). Match play keeps its rule that a matchup's two players share a group, and the Review's Matchups and Groups lines now each report their own status. The four-ball family already required its 2 v 2 groups; scramble's teams are its groups.
**Building groups.** Individual formats: "Randomize groups" in Create now makes balanced threes and fours (guests with their sponsor) — the same rule as Manage Game; it did nothing in Create before. Match play: "Build groups — two matches each" seats the matches two to a group (an odd count leaves one twosome).
**The unit audit, every format.** Scramble: a team IS a group (saved whole). Four-ball, trifecta, alternate shot: a group is the 2 v 2 match itself; a player moves between slots one at a time, by design. Match play and team match play / team skins: the matchup is the unit — in Create it now moves in one draft change; in Manage Game it moves in ONE server call (set_tee_groups) instead of one call per player, so a failure can't leave half a match moved. Individual formats: the unit is the player.
Tests: the Create walkthrough runs Stableford and individual match play with six players — Review blocked until everyone is grouped, Randomize groups → two groups of three, Build groups → the three matches seated two to a group, Start over, Review ready (135 checks). lib/groups-unit-move (4): moving a matchup in the groups builder is one save with both players when a unit save is offered, and member by member otherwise. No migration.

Deploy: code only.

## 212.60.261027 — Match play in Create: a matchup moves as one unit; Start over for matchups and groups; a split match blocks Review

Owner (Oct 27, testing 212.58/212.59): "If I create a singles match and then assign that match group 1, and subsequently change it to group 2, it only moves 1 player instead of the paired matchup … I cannot clear it out or fix it"; "the teams button is yellow but review is green"; "There is no start over button for build balanced matches or groups".

**The bug.** The groups builder already treats a matchup as the unit — moving a match sets each of its two players' group in turn. Create's draft handler rebuilt the line-up from a STALE copy on each call, so the second player's move overwrote the first's: one player moved, the match was split, and nothing could put it right. (In Manage Game each call saves to the server, so both land.) Now every draft change — team, group, slot moves, Start over — is applied to the LATEST line-up, so a matchup's two players move together.
**Review.** Groups are optional, but a matchup's two players must be in the same group (or both ungrouped): "Raj Mehta and Karan Patel play each other, so they belong in the same group." — so a split match now turns the step and Review amber instead of leaving Review green while the Teams step showed a problem. (In the step bar the CURRENT step is gold and a visited, complete step is green; before this release the split groups didn't count as a problem, which is why Review stayed green.)
**Start over:** the matchups builder offers "Start over" (clears every matchup, and so the groups built from them) in Create; the groups card offers Start over for match play too — it was hidden there with the Randomize button, which stays hidden because shuffling individuals would split matches.
Why it was missed: the walkthrough built the matchups and checked Review, but never assigned a match to a group, never moved one, and never checked the step colours — and I had reused the generic groups builder without checking what the unit of a group is in match play. Tests now: the Create walkthrough puts a match in Group 1, moves it to Group 2 and checks BOTH players moved, both Start over buttons, Review ready with the match grouped, and Start over clearing the groups (130 checks); negative-tested — with the old handler the move leaves the match split and Review blocked. No migration.

Deploy: code only.

## 212.59.261027 — Phase 4 complete: Stableford and stroke play in the one-step Create flow — every format is one step

Owner (Oct 24–25): a game is created only when fully set up. With Stableford and stroke play, every club format now goes through the one-step flow (scramble 212.41, the four-ball family 212.43, match play and skins 212.58). Ryder Cup sessions keep the old flow.

**Create:** Course → Game → Players → Groups → Review. The step is named for what it holds — "Teams" when there are teams to pick, "Matchups" for individual match play, "Groups" for Stableford, stroke play and individual skins. Groups are optional (the Players hint says so: "4 players — groups are optional"); Review shows "Groups: Not set (optional)" or "2 groups"; flights work as before (the shared payload). Create game → one call → the scorecard. The step bar has five steps for every format from the start (the default format, Stableford, is one-step), so it never changes shape mid-way.
Tests: the Create walkthrough gains two shapes (Stableford, stroke play — 16 checks) and reads the step names (Teams / Matchups / Groups); 125 checks in all. No migration.

Deploy: code only.

## 212.58.261027 — Phase 4 part 2: match play and skins in the one-step Create flow

Owner (Oct 24–25): a game is created only when fully set up. Scramble (212.41) and the four-ball family (212.43) went first; now MATCH PLAY (individual and team) and SKINS (individual and team 1:1) — the 2 v 2 team skins variant is reached through four-ball and was already one-step. Ryder Cup sessions keep the old flow.

**Create:** Course → Game → Players → Teams → Review. On the Game step the "Team match" / "Team skins" switch stays, but team names and colours move to the Teams step (as for four-ball). The Players hint reads the count ("4 players make 2 matches"; "— one player has a bye"; "two teams of 2, with 2 matches"; an odd team field: "can't split into two equal teams"). **The Teams step**, by shape: individual match play — the matchups builder (the scorecard's own 1 v 1 builder, "Build balanced matches", every change into the draft), then groups (optional); team match play and team skins — the compact team card (teams, names, colours, Balance by handicap, Start over), the matchups across the teams, then groups; individual skins — groups only. **Review** is blocked until everyone is on a team (team variants), the teams are the same size, every player is paired (an odd individual field: one bye) and each matchup pairs one player from each team; it shows Teams, Matchups ("2 matches") and Groups ("Not set (optional)"). Create game → one call (create_game_complete, with the matchups and team places) → the scorecard. A draft left mid-way comes back with its matchups.
Tests: the Create walkthrough gains 28 checks across the three shapes (individual match, team match, individual skins): step bar, the Game step names teams later, the Players hint, the right builders on the Teams step, Review blocked before teams / before matchups, Review ready, Create enabled, one call with 2 matchups and 4 team places (team match) or none. Its click helper now prefers an exact label ("Team" the format vs the "Teams" step). lib/one-step-create: matchLineupProblem, the hint. No migration.

Deploy: code only.

## 212.57.261027 — Permission audit, part 4: posted rounds and profile flags match the app (migrations 0228, 0229)

Owner (Oct 26): "its fine do a full audit — lets do this the right way". Part 4 (outside games) begins with the table rules.

**The inventory.** Outside the game tables only seven tables take direct writes from a signed-in member: clubs (admins), membership and invites (admins; a creator seats themselves), the course library (any member adds; admins change), Ryder Cup competitions (their creator or a club admin), the activity log (by meaning, already reviewed) — all matching their screens — and ROUNDS and HOLES. Everything else (profiles, Money, tee times, badges, notifications, devices) is written through functions only.
**Found.** The rounds and holes rules let a player update ANY column of their own rounds and holes directly — the hole-by-hole scores, totals and course handicap of rounds posted from games, which feed their stats, trend and handicap index. The app never offers that: a posted round is corrected through its game (212.54), and the app's only direct writes to a player's own rounds are logging one (a gross score), soft-deleting one and saving its analysis.
**Migration 0228:** for a round with a game behind it, its player may change deleted_at and ai_analysis directly and nothing else, may not delete it, and its holes are read-only to them. Personal rounds (no game) are untouched. Club admins keep Manage's round editing (a round's handicap). Server paths — posting at the end, the organizer's re-post, personal-round saves — are unaffected: the two rules run as the writer (SECURITY INVOKER), which is how a direct write by the signed-in role is told apart from a server function. System admins and maintenance unaffected.
Tests: ci/assert-posted-rounds.sql — 13 attempts (totals, handicap, date, soft-delete, analysis, delete, hole change/add/delete, personal round change/delete, club admin's handicap edit, club admin's hole edit) plus the server path (end the game → round posted; correction + re-post → round updated). Negative-tested — without 0228 it lists the seven gaps by name. (The first run caught that the rules, written as the database owner, never saw a direct write — hence INVOKER.) Full migration chain + every assertion pass on local PostgreSQL 16.

**Part 4b — profiles (migration 0229).** The profile guard already locks identity, the owner / admin flags, banned and the account status (checked: a member can't give themselves admin), and the editor's own fields stay the member's. Two flags were open: is_test (a member could mark themselves a test account and drop out of stats and club reports) and deactivated (a system admin's action in Manage; the join page lets a member reactivate themselves). Now is_test changes only through a system admin; deactivated can be set only by a system admin (anyone may clear their own). Test: ci/assert-profile-flags.sql (7 attempts; negative-tested).
**Part 4, the rest — consistent with the screens, no change:** clubs (admins), membership and invites (admins; a creator seats themselves), the course library (members add; admins change), Ryder Cup competitions (creator or club admin), Money (any member adds an expense; only its creator or a club admin changes it; settlements by the parties), tee times (creator or club admin; RSVPs by members), notifications (create_notification: a game's organizer to its players, a club admin to members, oneself; send_nudge: same club, labelled, 140 characters, one per 6 hours per recipient), events and guests. The notify_* functions are triggers and can't be called directly.

**Deploy: apply migrations 0228 and 0229 to production FIRST** (after 0218–0227; SQL editor, "Run without RLS"), then staging, then the pull request. Then check_what_is_applied.sql: 0185–0229 all "applied".

## 212.56.261027 — Permission audit, part 3: who may change a score matches the app (migration 0227)

Owner (Oct 27): in a team match a non-scorer "can also enter their own stats for a team match when they are not a scorer — like FW hit, putts, S / penalty etc. They cannot edit their score."

**Found.** The app locks each row's score to whoever OWNS it, but the server only checked table rules: a non-scorer's own score sent through the app's own scoring route was ACCEPTED (and so was the organizer's save of a score another group's scorer owned, and a group member's score for a guest in a group with a scorer). Reachable only by using one's own login outside the app.
**Migration 0227** makes the server match the app's ownership exactly: a change to a row's scores (or clock) is accepted only from the row's owner — the organizer while they hold the group (0226); else the group's scorer; else the whole-game scorer; else the player keeps their own card (a guest's card: the players in the guest's group; and the organizer). Stats — putts, fairways, penalties, sand — stay the player's own, as before. Scramble and alternate shot are untouched (their team-score functions already decide who may score a team); an ended game is decided by 0222/0225. The refusal says who keeps score ("Sam Lee is keeping score for this group — only they can change its scores. You can still enter your own stats"; the organizer is told to take over the group's scoring first).
No app change: the app never sends a score for a row it doesn't own.
Tests: ci/assert-score-owner.sql — 21 attempts across four situations (a group scorer; the organizer's hold; a whole-game scorer; nobody keeping score): non-scorer's own score refused, own stats allowed by both routes, the scorer scores the group and its guest, the organizer can't override another scorer (and can when holding the group), the whole-game scorer scores everyone, guests only by their group; negative-tested — without 0227 it lists the four gaps by name. Full migration chain + every assertion pass on local PostgreSQL 16.
**Part 2 (direct saves to the other game tables) — already consistent, now pinned** in ci/assert-game-permissions.sql: games are written directly by the creator only; team scores and side contests have no direct writes at all (functions only); a new permissive write rule on those tables fails the test until reviewed.

**Deploy: apply migration 0227 to production FIRST** (after 0218–0226; SQL editor, "Run without RLS"), then staging, then the pull request. Then check_what_is_applied.sql: 0185–0227 all "applied".

## 212.55.261027 — The organizer can take over any group's scoring during the round, and hand it back (migration 0226)

Owner (Oct 27): "allow the organizer to jump in and take over scoring, the existing scorer is notified but doesn't need to give permission, and then I can hand the scoring back to anyone else who is a member of the group and chooses to score". (Option 1; option 2 — correcting after the end — shipped in 212.54.)

**On the Group Card** (any group, during the round): the organizer sees "Take over scoring for Group N" — a confirmation names the current scorer ("… they'll be told, no permission needed"). The group's scorer steps down and gets a notification ("<organizer> took over scoring for Group N … You can still enter your own stats"). While the organizer holds it: they keep every score in that group; its players can still enter their own stats; nobody in the group is offered "I'll keep score" (and the server refuses it) — the group's players see "The organizer is keeping score for Group N"; the group buttons show it as covered and the card names "<organizer> (organizer)". "Hand back scoring" (with a confirmation) notifies the group's players that the card is open; anyone in the group can then tap "I'll keep score". One scorer per group at a time throughout. Not on an ended game (the organizer corrects scores directly then).
**Migration 0226:** games.organizer_scoring_groups (the groups the organizer holds — a group's scorer is otherwise a player IN it, and the organizer usually isn't); organizer_take_group_scoring / organizer_release_group_scoring — organizer only; claim_group_marker refuses while the organizer holds the group.
Tests: ci/assert-organizer-group-scoring.sql — a player can't take over or hand back; the organizer takes over (once, even if asked twice); the old scorer steps down and is told exactly once (non-scorers aren't); the old scorer can't grab it back; the organizer's score saves; the hand-back tells both players; a member then keeps score; not on an ended game; negative-tested (without the hold the old scorer grabs it back). The score-recovery test runs the REAL lock check: in a held group the organizer may save its rows and its own players may not. Register: both functions classified (organizer). Guard: the take-over / hand-back controls and the held-group lock. Full migration chain + every assertion pass on local PostgreSQL 16; permission contract updated.

**Deploy: apply migration 0226 to production FIRST** (after 0218–0225; SQL editor, "Run without RLS"), then staging, then the pull request. Then check_what_is_applied.sql: 0185–0226 all "applied".

## 212.54.261027 — After the game ends, the organizer can correct any score; rounds re-post when they confirm (migration 0225)

Owner (Oct 27): "once the game has ended and marked as such, the ability to edit any score and logged accordingly, with the changes flowing through" — and the posted rounds should "Ask the organizer to confirm the re-post". (Taking over a group's scoring mid-round — the owner's option 1 — follows next.)

**How it worked before.** The server already let the organizer save any score — but the app had no way to: scores are locked to whoever keeps that group's card; "Take over scoring" doesn't override a group's own scorer, and "I'll keep score" only works for your own group. And once a game ENDED, the 0222 late-score rule refused every score, the organizer's included.
**Now.** On an ended game the organizer sees "Need to fix a score? → ✎ Correct scores". While it's on, the Group Card unlocks for the organizer only — any group, any player, finished groups too, scramble and alternate-shot team scores as well — and "Done correcting" locks it again. Every hole changed is logged automatically (score audit: old, new, who, when — Manage Game → Score history). After a correction, a prompt appears: "Scores were corrected after the game ended … Re-post rounds" — on confirmation every player's posted round is updated from the corrected card (an update, never a duplicate). Posted Money winnings already show their own "Review & re-post" when a score changes.
**Migration 0225:** the late-score rule exempts the game's ORGANIZER (and system admins); a score from any other phone is still refused (BN164); setup on an ended game stays locked for everyone. games.scores_corrected_at (set when an ended game's scores change; maintenance doesn't) and games.rounds_reposted_at; repost_game_rounds(game) — organizer only, ended games only.
Tests: ci/assert-setup-locks.sql — a PLAYER's late scores refused (own card through the app's route, scramble team score); the organizer corrects a card, a card with stats and a scramble team score; logged under the organizer; noted for the re-post; a player can't re-post; the organizer's re-post is recorded after the correction; negative-tested (without the exemption the organizer is refused). Register: repost_game_rounds classified (organizer). Guard: the correction controls — organizer only, after the end, card unlocked only while correcting, re-post behind its confirmation. The score-recovery test runs the REAL lock check with the switch: while correcting, a row another scorer owns is open to the organizer; switched off, it's locked again (the first CI run caught that its sandbox didn't yet supply the switch). Full migration chain + every assertion pass on local PostgreSQL 16; permission contract updated (repost_game_rounds).

**Deploy: apply migration 0225 to production FIRST** (after 0218–0224; SQL editor, "Run without RLS"), then staging, then the pull request. Then check_what_is_applied.sql: 0185–0225 all "applied".

## 212.53.261027 — Permission audit, part 1: what a player can change on player rows matches the app (migration 0224)

Owner (Oct 26): "its fine do a full audit — lets do this the right way". Part 1 of 4 (players' own rows; then every direct save by role, the scoring roles, and clubs / membership / Money / tee times / profiles).

**Found.** Table rules let more than any screen offers: "edit own scores" let a player change ANY column of their own row — handicap index, course handicap, tee, team, group, no-show, name, bets, even the guest flag; "join as self" accepted any values; a player could delete their own row; group players could add and remove guests. Reachable only by using one's own login outside the app; the handicap part moves net results (and so bets).
**The app lets a non-organizer do exactly four things to player rows:** join a game (own row: name, avatar, the game's tee, an empty card); fill in their OWN handicap and tee while it is missing ("Complete your setup") — never change one already set; score their card and correct their group's entries incl. guests (the owner's "player card" decision); set their avatar and take the scoring roles. **Migration 0224** makes the server match: anyone other than the organizer (or a system admin) can change scoring fields only, plus those two app flows; handicaps, tees, teams, groups, no-show, flights, names, bets and guests are the organizer's; only the organizer removes a player or guest. Deleting a WHOLE game (every player — e.g. a Ryder Cup session) stays with the functions that do it and their own checks. Maintenance without a signed-in caller is unaffected. (0221/0222 are WHEN; this is WHO.)
Checked the app side: its only direct player-row saves by non-organizers are joining and completing a missing setup — both allowed and tested; the scoring views' team picker is unused; the organizer console was already organizer-only.
Tests: ci/assert-game-permissions.sql gains 10 direct saves (player vs organizer) + "complete your setup" + joining with/without pre-set fields; negative-tested — without 0224 it lists every gap by name. Three older tests brought in line, each explained: the 0194 guest-scoring test now writes a scoring field (scored_by) rather than a guest's handicap; the policy-review test expects only the organizer to add or remove guests; a scramble test's setup step drops its leftover signed-in identity. Full migration chain + every assertion pass on local PostgreSQL 16.

**Deploy: apply migration 0224 to production FIRST** (after 0218–0223; SQL editor, "Run without RLS"), then staging, then the pull request. Then check_what_is_applied.sql: 0185–0224 all "applied".

## 212.52.261027 — Game setup is the organizer's (and system admins'), not every club admin's; who-can-do-what is tested (migration 0223)

Owner (Oct 26): "a club admin can save a game's teams and groups even if they are not a part of the game? that doesn't make sense" → "Organizer + system admins only (match the app)", and "audit 'who can do what' and add it to the sync check".

**The audit.** The app shows Manage Game only to the game's creator. Six server rules also let ANY active admin of the game's club act — even one not playing and not the creator — though no screen ever offered it: saving the line-up (apply_game_structure), saving groups (set_tee_groups), sending a draft (announce_game_players — added in 0219 on the same pattern), turning a player's bets on or off (set_player_bets), side contests (is_game_organizer: create, change, delete, void), and seeing a draft (drafts_private). Everything else that changes a game already allowed the creator only; the tee-time link checks the TEE TIME's admin, as it should; club admins keep their club powers (members, the Money tab, tee times).
**Migration 0223:** all six become organizer + system admin — each function its current definition with only the club-admin condition swapped, messages corrected. Drafts are now "only I see it until I send it" (plus system admins).
**Who-can-do-what test** (ci/assert-game-permissions.sql): six people — the organizer, a player in the game, a club admin not in it, a club member not in it, an outsider, a system admin — try 13 game actions (line-up, groups, send a draft, see a draft, bets, side contests, move a group, share, date, course, reset, end, delete); each attempt rolled back. The organizer can do all 13 (so every action is valid); nobody else can, except system admins for the six setup rules (they use their admin tools for the rest). A REGISTER classifies every game function signed-in members can call (organizer, system-admin tools, scoring roles, read-only, the Money tab) — a new one fails the test until it is classified. Negative-tested: the old club-admin rules put back are caught by name; an unclassified new function is caught. The app ↔ server sync check now also pins the app's side (Manage Game for the creator only).
An older test updated to the decision: the 0220 draft test now expects a club admin (not the organizer) NOT to see a draft. Permission and core-rules contracts updated deliberately. Full migration chain + every assertion pass on local PostgreSQL 16.

**Deploy: apply migration 0223 to production FIRST** (after 0218–0222; SQL editor, "Run without RLS"), then staging, then the pull request. Then check_what_is_applied.sql: 0185–0223 all "applied".

## 212.51.261026 — No more silent saves: refused changes say why, edits confirm, and the add-player forms show the reason

Owner (Oct 26, testing staging): "Once the game has started, I can still enter details for a guest, including their handicap. It doesn't look like it saved successfully, there is no message either way."

**What was wrong.** In a team contest once scoring has started (or an ended game) adding players isn't allowed — but Manage Game → Players still showed the add-guest form: you could type a name and handicap, the "+ Add guest" button was disabled yet LOOKED enabled (its fading only checked that the boxes were filled), and its reason was a hover tooltip, which phones never show. Separately, about a dozen setup saves on the game screen ignored the server's answer — harmless while the server never said no, but since 0221/0222 it refuses what the app refuses, so a refusal became a silent failure, and a success gave no sign either (e.g. a guest's handicap edit just reloaded).
**Fixed:** when adding players isn't allowed, Manage Game → Players shows the reason in place of the forms (e.g. "Players cannot be added after scoring starts in a match or team contest…"; on an ended game, reopen first); when it is allowed (an individual format mid-round, after a confirmation) the forms work as before, and the button looks disabled when it is. Every setup save now reports the server's answer through one routine — a refusal shows the server's own reason ("Couldn't save Guest's handicap — This game has ended. Reopen it before editing this setting.") — and handicap, course-handicap, tee, allowance and reopen edits confirm when they land ("Guest's handicap saved (index 14, course handicap 16)."): completing setup, handicaps, manual course handicaps, tees, no-show, removing a player (stops at the first refusal), renaming, the date's rename, the allowance, reopening, clearing scramble groups.
Checked on a real database first: mid-round, adding a guest is refused in a four-ball and saved in a Stableford; a guest's handicap edit saves in both — so the server was right; the screen had to say so.
Tests: lib/add-player-blocked (4) — four-ball underway and an ended game show the reason, Stableford underway and four-ball before scoring show the forms; negative-tested with the old always-show form. Guard: ci/check_setup_saves_report.py — 11 setup saves must report the server's answer; negative-tested with the handicap save ignoring it again.

No migration. Deploy: code only (0222 from 212.49 still needed if not yet applied).

## 212.50.261026 — The phone's late-score handling, tested

Owner (Oct 26): "have you done automated testing on 212.49? if not do it". 212.49 had the full CI, every database test from a fresh database, and preflight — but the PHONE's reaction to a refused late score was only checked as present in the code, not run. Now it is: the decisions moved verbatim into lib/late-scores (which code means "the game has ended", the one-time message, hold while ended / resume on reopen, which formats keep team scores) and the game screen applies them on all three scoring routes (player scores, scramble and alternate-shot team scores).
Tests: lib/late-scores (10) — including that the phone listens for exactly the code the server raises (read from migration 0222), negative-tested by changing the phone's code; a reset (BN163), a setup lock and success are not mistaken for it; the message's wording (one / several / unknown); hold while ended, resume once reopened. The app ↔ server sync check now also requires all three scoring routes to use lib/late-scores.
End to end: ci/test-game-score-recovery.cjs runs the game screen's REAL score-sending code (lifted from components/tournaments.tsx) with the real lib/late-scores loaded — a late-score scenario beside the reset one: a BN164 refusal is not reported as saved, the queue holds, the player is told, and (unlike a reset) the kept scores stay recoverable. Negative-tested by removing the handling from the sending code. (The first CI run caught that this sandbox didn't yet supply the helper.)
No behaviour change. No migration. Deploy: code only (0222 from 212.49 is still needed if not yet applied).

## 212.49.261026 — The server enforces every setup rule the app does; late scores after the end are refused (migration 0222)

Owner (Oct 26): "doesn't it make sense to do a full inventory of offline functionality and ensure that the server side is handled similarly in order to keep the app in sync?" — then "Yes, enforce rules 1–11" and, for scores that arrive after a game has ended, "Refuse them: once ended, scores only change if the organizer reopens".

**The inventory.** The app's setup rules live in lib/game-setup-policy; the server enforced only some (the Ryder Cup contract, scoring-device and reset-version checks, team changes inside the structure step, groups since 0221). Only SCORING works offline (a durable queue, already guarded by the scoring device, reset version and validation); setup changes are online only and fail cleanly. The server is the safety net for any phone with an out-of-date picture — offline, a second phone, an old app version.
**Migration 0222** — the server refuses every "block" rule (the "confirm" rules — handicap, tee, allowance, scoring mode, skins ties, side games, no-show, a format change within its family — are allowed changes and stay allowed): 1 an ENDED game can't be changed (its name, sharing and date excepted) — reopen it first; 2 course and 3 number of holes locked once scoring starts; 4 format only within its family; 5/6 the team structure (skins style, individual/team match) locked — team names and colours can always change; 7 matchups and 8 foursomes (incl. first drivers and trifecta singles) locked; 9 no players added mid-round in match/team formats; 10 no removing a player with scores (No-show / Out instead); 11 no team change for a scored player. Exempt: maintenance without a signed-in caller, and system admins (the admin tools). Clearing scores (a reset, which reopens) and deleting a whole game stay possible.
**Late scores (BN164):** a score or stat for an ENDED game — a phone that was offline when the organizer ended it — is refused with its own code. The phone stops sending for that game (no endless retries), KEEPS the scores, and says once: "This game has ended, so N scores on this phone weren't added. They're kept on this phone — ask the organizer to reopen the game if they should count." Reopening resumes sending. Both player scores and scramble / alternate-shot team scores.
**Keeping them in sync:** ci/check_setup_rules_server_parity.py reads the app's rules and fails CI if any action the app can block (14 today) has no server test — negative-tested with a pretend new rule — and guards the phone's BN164 handling.
Tests: ci/assert-setup-locks.sql — each rule refused at the server; confirm-level changes, team names, within-family formats, resets and whole-game deletes allowed; late scores refused through the app's own routes (save_game_score_bundle, save_scramble_score_fenced); negative-tested. Two older tests relied on things the app forbids and were brought in line: the 0184 line-up test now saves the foursomes before a player scores (as a real round would); the policy-review test now expects the organizer to REOPEN an ended game before removing a guest (rule 1). Full migration chain + every assertion pass on local PostgreSQL 16; permission contract updated (two helpers, callable by no one).

**Deploy: apply migration 0222 to production FIRST** (after 0218–0221; SQL editor, "Run without RLS"), then staging, then the pull request. Then check_what_is_applied.sql: 0185–0222 all "applied".

## 212.48.261026 — Names listed alphabetically by first name, everywhere players are picked

Owner (Oct 26): "when picking teams, rather than a random order, make it alphabetical by name so it is easier to find on the screen … even when you list names, make it alphabetical from first name."

ONE rule, lib/names (sortByName / byName — by the name as written, so first name first, ignoring capitals and accents), for every setup list of players to pick from: the **team card** (Create and Manage Game), the **scramble Teams** list, the **groups list** for individual formats (single players; groups and matches keep their order), the **matchup pickers** (match play, 1:1 skins), the 2 v 2 **"+ Add player"** picker, **alternate shot's first-driver** picker, and the team-group slot picker. Create's club roster (Players step) and Manage Game's Players list were already alphabetical — they now use the same rule. Alphabetical order is fixed, so nobody moves when given a team.
Also: the balance note ("Team 1 54 · Team 2 53") clears when the teams are renamed, instead of naming the old teams.
Guard: ci/check_alphabetical_pickers.py (11 setup lists use lib/names). Tests: lib/names (3) — first name, capitals and accents ignored, ties by the rest of the name; lib/compact-team-editor — alphabetical, and assigning never moves anyone. An older guard that pinned the Players list's sort text now pins the shared rule.

No migration. Deploy: code only (0221 from 212.47 is still needed if not yet applied).

## 212.47.261026 — Players keep their place; field sizes said up front; the server freezes groups once scoring starts (migration 0221)

Owner (Oct 26):
**Team card: players keep their place.** Giving someone a team no longer moves them to the bottom — the list stays in the order players were added (it used to sort "no team yet" first). Test: assigning or clearing never moves anyone.
**Four-ball with 6 players (owner: "keep it strict").** Four-ball and trifecta work with 4, 7, 8, 11, 12, 15 or 16 players (equal even teams, or one more on one side for the single 2 v 1 group); alternate shot with 4, 8, 12 or 16. Now said UP FRONT on the Players step — e.g. "Four-ball works with 4, 7, 8, 11, 12, 15 or 16 players — you have 6: add 1 player (for 7) or remove 2 (for 4)"; when it works: "7 players: teams of 4 and 3 — 2 groups, one of them 2 v 1 (…)" — and the locked Groups note says the same. lib/grouping fieldFitsTeamGroups / teamGroupFieldSizes (the one rule).
**Migration 0221 — group changes after scoring, refused at the server** (owner: yes). One trigger on game_players covers every route that changes a group (set_tee_group, set_tee_groups, apply_game_structure, direct updates) and mirrors the app's setup rule: a scramble or alternate-shot game whose team scoring has started — groups frozen; a player with scores, or whose group has finished and locked — their group frozen; nobody moved into a finished, locked group. A late player with no scores can still join an active group; resetting the scores frees everything; maintenance work without a signed-in caller is unaffected. Before this the server refused team changes for scored players but not group changes. Test: ci/assert-group-changes-after-scores.sql (through the app's own group functions, with the organizer's scoring device as in the app); negative-tested (without the trigger a scored player is moved). Full migration chain + every assertion pass on local PostgreSQL 16; the permission contract is unchanged (the trigger function is callable by no one).

**Deploy: apply migration 0221 to production FIRST** (after 0218–0220; SQL editor, "Run without RLS"), then staging, then the pull request. Then check_what_is_applied.sql: 0185–0221 all "applied".

## 212.46.261025 — Manage Game → Groups → Start over (only before scores)

Owner (Oct 26): Start over for the groups in Manage Game too, "subject to no scores being entered. If there are scores entered then you need to tell the organizer to reset scores and then can redo groups."

**Start over** sits beside "Build balanced matchups / Build even groups" (team formats) and "Randomize groups" (individual formats) once any groups exist. Before scores: it confirms, then clears every group — and a team format's 2 v 2 foursomes with them — in ONE transaction (apply_game_structure); the teams stay as they are. After scores (or once a group has finished and locked): tapping it explains instead — "Scores have been entered, so the groups can't be cleared. Reset the scores first (Game → Reset scores), then you can redo the groups." One rule decides it: the setup policy's new "clear_groups" action (lib/game-setup-policy), used by the button and re-checked by the handler.
Checked on a real database: clearing a four-ball's groups leaves 0 players grouped, 0 foursomes, and every team choice kept.
Tests: lib/groups-start-over (6) — allowed before scores; blocked with scores or a locked group, with the reset-scores wording; the button clears when allowed and only explains when blocked.
Note: the server refuses TEAM changes for a player with scores, but group changes are protected by the app's setup rules only (as for every group action today) — raised with the owner.

No migration. Deploy: code only.

## 212.45.261025 — The Teams step: the organizer picks; names saved on Save; start over; odd numbers play one 2 v 1

Owner feedback (Oct 26) on the four-ball / trifecta / alternate shot Teams step, all addressed:

**No team tile on the Game step** for one-step formats ("Create Team Names (Red vs Blue)", trifecta's "Two teams") — the teams are named and picked on the Teams step.
**Renaming works:** "✎ Edit names" → two boxes → **Save names** (or Cancel). Before, typing went straight into the live name, so every player's button changed as you typed and an emptied name snapped back to "Team 1". Now nothing changes until Save; a blank keeps the old name. The colour dot still sits beside each name.
**Nothing is picked by default:** every player starts with "no team yet"; **Balance by handicap** is an option. **Groups stay locked** until every player is on a team and the teams fit (the note shows where things stand, e.g. "now Team 1 4 v Team 2 3"). Once open, nothing is pre-picked: **Build balanced matchups** (like plays like) or **Build even groups** (a similar mix in each) — both, as Manage Game offers — or pick by hand.
**Start over** for the teams (clears teams and groups) and for the groups (clears the groups), shown once there's something to clear.
**Odd numbers (owner's rule):** four-ball and trifecta with an odd field play **one 2 v 1 group, scored as before** — four-ball: the lone player's ball against the pair's best ball; trifecta: the lone player plays a single against each opponent. Teams must split 4 v 3, 6 v 5 … (the bigger side even) — 9 players (5 v 4) can't make one 2 v 1 group and is told so. **Alternate shot needs an even number** (a side shares one ball between two), and Review says so first. ONE rule, lib/grouping (allowsOneShortGroup, teamSizesFitGroups, groupShapesOk), used by the Teams step, the Groups editor's READY badges ("✓ READY · 2 v 1"), Review and Manage Game's checklist; both group builders gained the option to make the leftover two-and-one the last group, used in Create and Manage Game. The server already stored a 2 v 1 group (checked on a real database: 7 players, groups 2v2 and 2v1).
"Build balanced matchups"' trifecta ordering (strong v strong singles) moved verbatim into lib/structure-ops (balancedMatchupFoursomes) so Create and Manage Game share it.
Tests: lib/odd-field (23) — which splits open the groups, which group shapes are ready, the builders with and without the option, Review for 7 in four-ball, trifecta and alternate shot. lib/one-step-walkthrough (79) — nothing picked on arrival, groups locked, Balance opens them, Start over (teams and groups), Edit names → Save (an emptied name stays empty, buttons unchanged until Save), and 7 players: four-ball balances 4 v 3, builds one 2 v 2 and one 2 v 1 (both READY), Review "2 groups — one plays 2 v 1", one create call with those groups; alternate shot stays locked and Review says it needs an even number. lib/compact-team-editor (11).

No migration. Deploy: code only.

## 212.44.261025 — The compact team card: teams named and coloured on the Teams step

Owner (Oct 26): compared the full team editor with a compact mock-up as whole screens and chose the compact card — "but want the ability to name the teams … and to pick colors".

**The compact team card** (components/game/compact-team-editor): one row per player — name, playing handicap, the two team buttons in the teams' colours (tap again to clear) — under a summary of each side: its **colour dot** (the app's own picker, TeamColourDot: five colours, picking the other side's swaps them), its **name** (type to rename), and its **player count and total playing handicap**, so balance is visible at a glance; "Balance by handicap" sits under it. A four-ball Teams step drops from about 3.3 phone screens to about 1.8. Used in **Create's Teams step** and **Manage Game's Teams tab** (the same save handlers; a player with scores can't change team — the setup policy's own rule).
**Teams are named once, where the players are:** for four-ball, trifecta and alternate shot the Game step no longer asks for team names and colours — it says they're chosen on the Teams step; their descriptions no longer say "after creating". Ryder Cup sessions keep the Cup's names; team match play and team skins keep today's naming until they move to one-step.
**Found by the guards and fixed:** text on a selected team button wasn't readable enough on red, purple, navy or maroon fills (3.77:1 on red at 12px) — it now uses lib/game-colors readableInk (dark or light, whichever contrasts more) at 14px bold, and a test checks all 14 team colours reach 3:1 (worst 4.29:1); the team-name box uses the shared field style (inputStyle); the Balance button meets the 24px tap floor. Two layout guards that pinned the old full editor in Manage Game now pin the compact card with Manage Game's own handlers.
Tests: lib/compact-team-editor (8): side totals, unassigned first, assign and clear, a scored player locked, renaming keeps the other side, readable text on every team colour, the WCAG formula. lib/one-step-walkthrough (49): the Game step points to the Teams step; a name and colour chosen on the Teams step are what Create game saves. Design gallery: 15a (today) v 15b (compact).

No migration. Deploy: code only.

## 212.43.261025 — One-step game creation, phase 4 (part 1): four-ball, trifecta and alternate shot are created in one step

The four-ball family joins scramble in the one-step Create flow (owner, Oct 25: "keep going"). Team match play and team skins follow next; every other format is unchanged.

**Create for four-ball, trifecta and alternate shot:** Course → Game → Players → **Teams** → Review. The Teams step opens on **teams balanced by handicap and balanced 2 v 2 groups** — the SAME editors Manage Game uses (the team editor and "Groups · build each match"), working on the phone's draft: re-balance, move anyone, rename the teams, choose alternate shot's first drivers and trifecta's singles, all before anything is saved. A player with no handicap can't be balanced — the step says so and leaves the teams to set by hand. If players change, the teams and groups are suggested afresh (and it says so). The line-up survives the app closing (Resume). **Review** names any gap — someone not on a team or in a group, a group that isn't two a side, or (alternate shot) a side without a first driver — and Create game stays disabled until it's fixed; Save draft is always available. **Create game** saves the game, players, teams, groups and 2 v 2 foursomes in ONE call (create_game_complete, 0219) and goes straight to the scorecard. Inside Create the team editor has no "Organizer · Manage game" header.
**One set of rules:** each draft change uses the same shared rules as Manage Game's save handlers — team balancing (lib/balance-teams), balanced groups and slot moves (lib/grouping), the foursomes derived from groups, first drivers and trifecta singles (lib/structure-ops). The server side was proven in phase 2: one call stores exactly what the two steps store for all three formats.
Tests: lib/one-step-walkthrough now drives four-ball, trifecta and alternate shot through the real Create screen (43 checks): one Teams step, Manage Game's own team editor, Review "Team 1 4 · Team 2 4 · 2 groups of 2 v 2", alternate shot blocked until the first drivers are chosen (through the same picker) and then ready, and ONE create call carrying 8 players, 8 team places, 8 group places and two 2 v 2 foursomes (with the first drivers), landing on the scorecard. Create-state inventory: the new draft line-up is classified (saved in the local draft).

No migration. Deploy: code only.

## 212.42.261025 — No personal scorecard in a scramble (or any format where you don't play your own ball)

Owner (Oct 25, staging games 376421 and 672063): at the bottom of a scramble's Results tab sat the player's own scorecard — empty, because in a scramble the team posts one score per hole and players record none (lib/round-rules). The screen hid it only for alternate shot, with its own "not alternate shot" check, so scramble was missed.

**The rule (owner):** no individual scorecard in any format where you don't play your own ball — scramble (the team's ball) and alternate shot (the pair's). A shamble, if added (best drive, then your own ball), keeps individual cards. The personal scorecard and "Share my scorecard" now follow the app's ONE rule for this, lib/round-rules countsForIndividualStats (which already excluded both formats from individual stats), instead of a screen-local check. Everything else a scramble shows is the team's: Results (the team leaderboard), the Group Card, the live page (one card per team since 212.1) and the recap.
Guard: ci/check_shared_ball_scorecards.py (the rule excludes both formats; the card and the share button use it; no screen-local copy) — negative-tested with the old check put back.
Also in the staging trial: the scoring script now marks "scoring started" as the app's own scramble scoring does — in a scramble that mark is what locks teams and settings, since players' own cards stay empty.

No migration. Deploy: code only.

## 212.41.261025 — One-step game creation, phase 3: scramble is created in one step; drafts are private (migration 0220)

The first visible piece of the one-step Create flow (owner, Oct 24–25). **Scramble** is set up end to end inside Create and saved in one server step (create_game_complete, 0219); every other format keeps today's flow, with one change below.

**Create, for every format (owner's wording):** the steps are **Course → Game → Players → Review** — Course (course, default tee, then the date; **no "your handicap index"** — a game always has several players, and all handicaps can be updated together in Manage Game), Game (the **game name**, moved here, then the format), Players, Review. Format now comes BEFORE Players for every format, so the steps never reorder mid-way. A step is ticked only once you have visited it (Format and Players used to show ✓ before you'd seen them). Back and Continue follow the step bar (they had the old order built in — Continue skipped Format).
**Scramble, one step:** a live hint on Players ("8 players can play as 4 teams of 2 or 2 teams of 4. You'll pick on the Teams step"; amber when the count can't work); a **Teams** step inside Create that opens on suggested teams balanced by handicap — the same Teams screen Manage Game uses, with Groups on the course; it says so when players change and the teams are suggested afresh; the teams survive the app closing (Resume brings them back exactly). **Review** shows everything that will be saved, names any gap, and has **Cancel · Save draft · Create game**. **Create game** saves the game, players, teams and groups at once, tells each player their team and group, and goes straight to the scorecard. Ryder Cup sessions keep today's flow for now.
**Save draft:** the game is saved but private — **only its organizer and the club's admins can see it** — with no notification, no share link and nothing in the club's activity feed. Manage Game shows a DRAFT banner; **Send to players** tells everyone at once and makes it an ordinary game. Join-by-code refuses a draft.
**Sharing lives in Manage Game → Review:** the **line-up link** and the **live scores link** (one switch: on makes both, Stop sharing turns both off), above the line-up card. Nothing can be shared before the game is created and sent; the old sharing card on the Game tab moved here.

**Migration 0220 — drafts are private at the SERVER** (owner: "let's do this the right way"). One RESTRICTIVE rule each on games, game_players, game_alt_shot_scores and game_contests, for signed-in members: while a game is a draft, only its organizer, club admins and system admins can read or change anything about it. Restrictive rules are ANDed with the existing ones, so nothing about announced games changes (before this, any club member could read any club game). set_game_share refuses a draft. Signed-out visitors have no access to these tables at all. Test: ci/assert-draft-private.sql — organizer and admins see it; its own players, clubmates and outsiders can't see, join or edit it; it can't be shared; once sent it is an ordinary game. Negative-tested (without the rule a player sees the draft). The core access-rules contract (ci/assert-core-rls-live.sql) records the two new core-table rules deliberately; the security contract is updated. Full migration chain + every assertion pass on local PostgreSQL 16.

**Proof of the flow:** lib/one-step-walkthrough drives the REAL Create screen with a sample club (22 checks): the step order, the hint, the Teams step, Review, Create game makes ONE create_game_complete call (game, 8 players, teams, group places) and lands on the scorecard, nothing shared, the activity feed told; Save draft tells no one, shares nothing, writes no activity, opens Manage Game; a draft's teams survive closing and Resume. lib/draft-games (11): who sees drafts, the banner, the share links. Create's records are built by the same code for both flows (buildCreatePayload / buildCreateRows, moved verbatim). Found and fixed on the way: the test DOM had no bare localStorage, so local drafts never saved in tests; team balancing in Create now uses the shared handicap rule (chBasis — a manual course handicap counts); the walkthrough and draft tests were missing from CI's list. Older checks updated to the owner's decisions (sharing in Review, the step list, the draft step names, the classified Create state), each still guarding the new behaviour. Design gallery: 14a–14g.

**Deploy: apply migration 0220 to production FIRST** (after 0219; SQL editor, "Run without RLS"), then staging, then the pull request. Then check_what_is_applied.sql: 0185–0220 all "applied".

## 212.40.261025 — One-step game creation, phase 2: the single server step (migration 0219)

The server step the one-step Create flow will use (owner, Oct 25). **No screen uses it yet** — phase 3 moves the Create flow over, format by format — so **nothing members see changes**, and today's Create works exactly as before.

**create_game_complete** saves a game, its players and its teams / matchups / groups in ONE transaction — everything or nothing — with the ORGANIZER's own permissions (the same row policies as today's Create), applying the line-up through the same all-or-nothing step Manage Game uses (apply_game_structure, 0184). **Only then are players told**, one notification each, with their own setup (wording owner-approved Oct 25): "… you play the Blue tees (CH 18) · Reds, with Raj Mehta, v Sam Lee & Vikram Rao · Group 1"; match play "v Sam Lee · Group 1" (team games "Reds, " first); scramble "Team 2 with Bo Li · Group 1"; Stableford / stroke / individual skins "Group 1 with Raj, Sam and Vikram". **Create now, finish later** (p_announce = false): saved NOT YET ANNOUNCED — nobody is told, not even a player added afterwards — until **announce_game_players** tells everyone at once (organizer or club admin; repeat calls do nothing).
**games.players_notified_at** (new): every existing game and every game made the old way counts as announced, so the per-player notification trigger behaves exactly as before; its text is unchanged (now built by game_added_note).
**Proof:** ci/assert-create-game-complete.sql (generated) creates every phase-1 case in ONE call with the organizer's final choices — **all 25 store exactly the phase-1 two-step record**. ci/assert-create-game-announce.sql: today's Create still notifies at once, word for word; one step tells each member once with the approved wording (four-ball, match, singles, scramble, Stableford); finish later tells nobody until announced, then exactly once; a bad line-up leaves no game, players or notifications; a misspelt field is refused; signed-out callers, non-members and strangers are refused. Negative-tested: a trigger that doesn't stay quiet (double notifications), changed wording, an empty detail, and a step that ignores groups — each fails, naming what broke. Security contract updated deliberately: announce_game_players (members; organizer checked inside) and two internal helpers (no one). Full migration chain + every assertion pass on local PostgreSQL 16.
Found by an older guard and fixed: comparisons in the new test that would silently pass on a missing value (NULL) — all 13 made NULL-safe.
Also: the phase-1 generator now tracks scramble groups in its picture of the line-up (it emitted the right calls, but handed the one-step test no groups for scrambles — caught by the equivalence test on its first run).

**Deploy: apply migration 0219 to production FIRST** (SQL editor, "Run without RLS") — CI checks the security contract against production — then staging (0219 on staging too), then the pull request. Then run check_what_is_applied.sql: 0185–0219 all "applied".

## 212.39.261025 — One-step game creation, phase 1 (part 2): what Manage Game saves, pinned on a real database

Completes phase 1's yardstick (owner, Oct 24): alongside what Create saves (212.38), a record of exactly what MANAGE GAME stores when the organizer sets teams, matchups and groups, for every format Create can make. **Nothing members see changes.**

**Shared rules, moved verbatim out of Manage Game's save handlers** (components/tournaments.tsx, components/game/scoring-views.tsx → lib/structure-ops): the payload for moving players between teams (setPlayerTeam, balance teams), the foursomes rebuilt after a group change (syncTeamPlayFoursomes), each player's group once scramble teams are saved (setScrambleTeams), alternate-shot first drivers, trifecta singles, and which players' groups the foursome editor updates. The handlers call them and make the same calls to the server. Proven identical to the old inline code: 24,000 comparisons on random games, 0 differences.
**The record** (lib/structure-behaviour → ci/assert-structure-behaviour.sql, generated): 25 cases — every format Create makes (split skins above 4 players excluded: Create refuses it). Each is created as Create creates it, then fixed organizer choices are saved through the exact calls Manage Game makes, **run as the organizer on a real database** so permissions and triggers apply as in the app; what is stored (teams, matchups, foursomes, each player's team and group) is compared with the golden record in the file. Both fresh-database runs (GitHub and local) execute it. The code-side test regenerates the file and fails if what Manage Game SENDS changes; the database test fails if what the server STORES changes.
**Found while mapping it:** Manage Game saves structure by six routes — the all-or-nothing server step, two group functions, direct game updates (matchups, foursomes), and the 2 v 2 skins foursome editor writing groups straight to the players table. The one-step flow will replace all six with one server step.
Negative-tested: un-pairing scramble teams of 2 fails the code-side test; a server group function storing one group higher fails the database test for exactly the 15 formats that use that route (scramble and 2 v 2 skins, which save groups by other routes, unaffected). Guard: ci/check_structure_behaviour.py (the handlers use the shared rules; both database runs include the test) — negative-tested against the old handlers. Full migration chain + every assertion pass on local PostgreSQL 16.
**Two older checks followed the moved code:** ci/check_competition_contract.py (Ryder Cup trifecta foursome sync) and ci/check_scramble_tee_groups.py (212.34) looked for the rule's text inside components/tournaments.tsx; they now check the rule in lib/structure-ops AND the screen's call to it. Both still fail with the original bugs put back.

No migration. Deploy: code only.

## 212.38.261024 — One-step game creation, phase 1 (part 1): what Create saves, pinned for every format

The yardstick for the one-step Create flow (owner, Oct 24): a record of exactly what today's Create step saves, for every format combination, which every later phase must reproduce. **Nothing members see changes.**

**Shared rules, moved verbatim out of the Create screen** (components/tournaments.tsx → lib/game-create): the allowance a format starts at (defaultAllowanceFor: alternate shot 50%, four-ball and trifecta 85%, the rest 100%) and how the scramble settings are put together (scrambleCreateSettings). The screen calls them; the expressions are unchanged. **Button replay** (lib/create-game-format replayFormatKey): every combination reached by the same clicks a person makes, through the same helpers, applied the way the screen applies them. **Alternate Shot added to the reachable list** — it has its own Create button but was missing: 19 → 20 combinations.
**The record** (lib/create-behaviour, pinned in ci/golden/create-behaviour.json): 26 cases — the 20 combinations, plus back nine, front nine, split skins with 4 players, and scramble teams of 2 / captains / team v team. For each: the format state, the review label, whether Create refuses it (split skins above 4 players), the saved game row, the saved player rows, where Create sends the organizer, and the game's shape. A guard (ci/check_create_behaviour.py) keeps the Create screen on these shared rules and its button handling identical to the replay. Negative-tested: changing four-ball/trifecta's default to 90% fails exactly those 4 cases; breaking 1:1 skins' replay fails its 2 cases; the guard catches a copied rule and a dropped field.
**Confirmed from the record:** 8-player Stableford/stroke play lands on Play with no groups (only 4 or fewer are grouped); both scramble types land on the Groups tab. **Found:** a game opened from a Ryder Cup session starts trifecta at 100% (four-ball 85%), while choosing trifecta by hand gives 85% — recorded, not changed.
Next (phase 1, part 2): the same yardstick for what Manage Game saves — teams, matchups, groups — on a real database.

No migration. Deploy: code only.

## 212.37.261024 — Skins counts print as fractions everywhere; the recap body credits shared (halved) holes

Owner (Oct 24) asked for one way to print skins after 212.36 showed the gap. When players tie a hole in individual skins with ties halved, the skin is SHARED — three players tie, each gets ⅓. Every place that printed a skins count got that wrong in its own way: the scoring screen and live page knew only halves (⅓ read "0", 1⅔ read "1½"); the recap email used the match-points printer (⅓ read "½"); the recap headline, "you won N skins" and the recap screen printed raw numbers ("1.6666666666666665").

**One printer — lib/skins-format fmtSkins:** whole numbers plain; halves, thirds, quarters, fifths (fields of 5+), sixths (½ + ⅓ = ⅚) and eighths as fractions (½ ⅓ ¾ ⅕ ⅚ ⅛…); anything else (twelfths) to one decimal. "⅓ skin", "1 skin", "2⅔ skins". Used by the scoring screen (its local halves-only copy removed), the team totals line for skins, the live page, the recap headline and personal lines, the recap tiles and screen, and the recap email. The recap screen's headline styling recognises the fractions.
**Found while testing it — the recap body contradicted its headline** in halved individual skins: the headline (skinsTotals) said "Raj won 6⅔ skins" while the body credited only OUTRIGHT winners ("Raj 1 skin") and called the shared holes a "Longest carry, holes 2–18". lib/game-recap-sections now credits each player's share of a shared hole (the engine's splitIds) and never calls a shared hole carried. Carry-over games are unchanged (they have no shared holes).
Tests: lib/skins-format (13): the printer, and a real three-way tie end to end — recap headline, personal line, recap body, recap email, recap screen and scoring screen. Negative-tested: each of the five old files fails. Guard: ci/check_skins_format.py (no file defines its own skins printer; the six that show skins import the shared one) — negative-tested. Design gallery: 12b-skins-thirds.

No migration. Deploy: code only.

## 212.36.261023 — The public live scorecard scores skins the way the app does (migration 0218)

Found Oct 24 while fixing 1:1 halved skins (212.35): the shared live link scored EVERY skins game as individual carry-over across the whole field. It ignored "Halved", and it ignored 1:1 and 2 v 2 team skins (the team standings summed field-wide skins by team). The app was right; only the live page was wrong. Its feed had no skins setting at all.

**Migration 0218** (get_live_scorecard): the current definition, read back from a database with every migration applied, plus ONE line — `skins_mode`. Permissions unchanged (public by share token); the security contract matches exactly. Test: ci/assert-live-skins.sql (the feed carries split and carryover, every field it carried before, still refuses bad tokens) — negative-tested against the old definition.
**Live page:** team standings and the player list now come from lib/live-skins, which hands the live data to the app's own rules (lib/game-results skinsTotals). The one translation: the live feed sends an empty foursome list where the app has none, so an empty list means 1:1. In 2 v 2 each player shows their pair's skins. "Still in play" counts every match. Skins show halves as "1½". The Carryovers box shows only for individual skins with ties carried — the one style where a field-wide pot is the game.
Tests: lib/live-skins (19): for individual, 1:1 and 2 v 2, both tie settings, the live numbers EQUAL the app's; the old live answer recorded as not the app's. Negative-tested (without the empty-list rule: 3 fail). Guard: ci/check_live_skins.py (both places use liveSkins; the only field-wide calculation is the guarded Carryovers box) — negative-tested against the real 212.35 page. Full migration chain + every assertion pass on local PostgreSQL 16.
Also: docs/sql/check_what_is_applied.sql recreated (0185–0218) — the handoff's copy was not in the package.

**Deploy: apply migration 0218 to production FIRST** (SQL editor, "Run without RLS"), then staging, then the pull request. The live page reads skins_mode when present and carries over when absent, so the order is safe either way.

## 212.35.261024 — Fix: 1:1 team skins ignored "Halved" (always carried); "skins still in play" counted one match

Found while mapping formats for one-step creation (Oct 24): Create offers 1:1 team skins with ties **halved**, but the 1:1 engine (lib/golf computeHeadToHeadSkins) had no tie setting and always carried ties over. Individual and 2 v 2 skins did respect it. Owner checked production first: **no 1:1 skins game was ever set to halved**, so no past result changes.

**Fix:** computeHeadToHeadSkins takes the tie setting — halved = every hole worth 1, a tie ½ each, nothing carries (the 2 v 2 rule); carry over unchanged and still the default. Every team skins call (1:1 and 2 v 2, in the scoring screen, the recap and the results) reads the setting through ONE rule, lib/game-shape skinsTieOf. The 1:1 screen words a halved tie as 2 v 2 does ("Halved · ½ each").
**Also fixed on that screen:** "N skins still in play" was 18 minus skins won, as if the game were one match; with two 1:1 matches 6 left of 36 read "6". It now counts every match (24 in the gallery example).
Tests: lib/skins-tie (13): the engine both ways, 1:1 halved agrees with 2 v 2 halved, team totals, the screen's wording, "still in play" with two matches. Negative-tested: the old engine fails 4 (the bug's own numbers), the old count fails 1. Guard: ci/check_skins_tie.py — every team skins engine call must pass skinsTieOf(game); negative-tested. Design gallery: 12-skins-11-halved.
Not in this release: the public live page scores every skins game as individual carry-over (it has no skins setting in its feed) — a separate fix with a migration.

No migration. Deploy: code only.

## 212.34.261023 — Scramble: small teams share a group, so one scorer keeps one card for all of them

Owner (Oct 23): with teams of 2, or captains only, teams play together on the course — but saving teams made EACH TEAM ITS OWN TEE GROUP (components/tournaments.tsx, group = team number), so a foursome of two teams had two group cards and no one could keep both.

**The rule (lib/scramble-teams scrambleTeeGroups — one rule, used by team saving and the Teams screen):** a team never splits; a group holds at most 4 players (a captain counts as one); **teams of 2 pair up by default** (two teams a group, even past a bigger team in the list); **captains default to one team per group, with the option to combine** (owner); teams of 3–4 keep a group each, as before; the organizer's choice wins wherever it fits, otherwise that team gets its own group; groups are numbered 1..n in team order. Team v team is unchanged (a match is its group). Ryder Cup scrambles have their own Teams and Groups steps — unaffected.

**Teams screen — "Groups on the course"** (shown when any team is 2 or fewer, one-leaderboard games): each group lists its teams; each team has a group picker offering only groups with room, or "Own group". It shows the SAVED groups (what scoring uses); a change pins every team's group (games.foursomes[].tee) so later team edits keep the plan. Captains are counted as teams ("2 teams · up to 4 teams a group").

**Scoring:** the group card already shows every team in its group; the server already lets a tee group's marker score any team in that group (0203/0209) — **no migration**. Proven on a fresh database (ci/assert-scramble.sql, new): a group marker scores both teams in the group, NOT a team in another group (the old layout), and a non-marker only their own team.

Tests: lib/scramble-groups (25: the rules incl. game 386503's shape — three teams of 2 → Teams 1+2 in Group 1, Team 3 in Group 2; the screen; one card with both teams). Negative-tested: the old one-team-per-group rule fails 6. Guard: ci/check_scramble_tee_groups.py (team saving must use the rule, never team position) — negative-tested. The full migration chain + every database assertion pass on local PostgreSQL 16. Design gallery: 11d-teams-groups-pairs, 11e-teams-groups-captains.

Existing games: groups change the next time the teams are saved (or use the new section). Deploy: code only.

## 212.33.261023 — Scramble: a no-show stayed on their team but vanished from the Teams screen; no-show now asks first

Owner (Oct 23, staging game 386503): after adding a player, the Teams picker listed 5 players, not 6, and Team 1 "had a player" but showed nobody. Real data: Marcus Johnson had been marked No-show (an accidental tap on the phone, owner) while on Team 1. The Teams screen HID no-shows but kept them in their team; the setup check and scoring still COUNTED him — the check said the teams were complete, and Team 1's team handicap was built with him in it. The shared line-up card hid him too, so it showed a different team handicap from scoring (in the test: 0 against 5).

**Owner's decisions:** a no-show keeps their team place ("I would leave on the team"), shown and flagged; and marking someone a no-show asks first.
1. **Teams screen** (components/game/scramble-teams-builder): no-shows are listed below the players ("No-show · still on Team 1"), with a picker that can only keep them or take them off; inside the team they are marked "no-show". Nobody disappears.
2. **Setup check** (lib/scramble-teams scrambleSetupProblem): "Marcus Johnson is marked as a no-show but is on Team 1 — take them off the team, or return them to play." — so Teams isn't "complete" until it's resolved.
3. **Line-up card and text** (components/game/scramble-lineup): show the no-show, marked, with the same team handicap scoring uses.
4. **No-show asks first, even in setup** (lib/game-setup-policy): "Mark Marcus Johnson as a no-show? They won't play in this game…" Returning a player to play before scores stays one tap. After scoring starts, nothing changes (teams are locked).
Audit of the other team screens: the Ryder Cup scramble line-up had the same gap (fixed above). The Ryder Cup tee-group picker leaves no-shows out of its slots and its counts alike, so it doesn't disagree with itself.
Tests: lib/scramble-noshow (16, from game 386503's real teams and players): the old check passing is recorded; each old file is caught (builder, line-up, policy). Design gallery: 11b-teams-noshow, 11c-lineup-noshow (the review moved the line-up's "No-show" onto its own line — it was cut off).

No migration. Deploy: code only. Game 386503 shows the flag at once — take Marcus off Team 1, or return him to play.

## 212.32.261023 — Fix: a test that failed at random on GitHub (212.31's push failed)

212.31's pull request check failed in lib/storage-tidy: "an exact duplicate under an old identity is removed". The app code is unchanged from 212.30 (byte-identical); the TEST stamped the backup and its "exact duplicate" with two separate clock reads. On a fast machine both land in the same millisecond; on GitHub's runner the clock ticked between them, so the copy was not exact and the tidy rightly kept it. Present since 212.30 — it passed there by luck. Reproduced by running the test on a clock that moves 1 ms per read: the old test fails with the CI message, the fixed test (one timestamp for the pair) passes.

**Guard (lessons become guards):** ci/test-ticking-clock.cjs runs every unit and screen suite (130) again on that ticking clock, in `npm run ci` right after the tests (~36 s). All other suites already pass that way, so storage-tidy was the only timing-dependent test. Negative-tested: with the old storage-tidy test it fails, naming the suite.

Includes 212.31 (stroke play leaderboard on par pace; many-tabs storage test). No migration. Deploy: code only.

## 212.31.261023 — Fix: stroke play leaderboard sorted on raw totals, not score to par

Owner (Oct 23, production game 494730): Nihar was "leading" at E thru 1 (net 3) while Amit was second at -5 thru 3 (net 6) — the board sorted on the raw net total (3 < 6), so whoever had played fewest holes looked best. The score column was right; the order was not. The same sort was copied into the public live page.

**Fix (lib/player-scoring strokePace, owner: "share how Stableford does it"):** stroke play now ranks the way Stableford always has — against par pace for the holes each player has played (strokes minus the par of those holes; Stableford: points against 2 a hole), the rule the six-hole segments already used. Same pace: the player further round is listed first, still tied. The app leaderboard and the live page call the one function. Finished rounds are unchanged: when everyone has played the same holes, par pace and lowest total give the same order, so results, recaps and emails (full cards only) do not move.
Real data (game 494730, as pulled from production): before — Nihar, Amit, Sanjay, Karan; after — Amit -5, Sanjay E and Nihar E (T2), Karan +1.
Tests: lib/player-scoring (the real 494730 rows, lib/game-494730.fixture, including the old wrong order); the differential test against the frozen baseline (57,460 comparisons) proves every other format and every same-holes stroke board unchanged. Guard: ci/check_stroke_pace_ranking.py (app and live page must rank through strokePace) — negative-tested.

**Many open browser tabs (owner question):** new permanent test ci/test-multitab-storage.cjs runs the real device controller with many tabs over one shared storage: ten tab hand-overs leave one backup (moved, never copied); a live old tab keeps scoring and new tabs are viewers; 50 abandoned tabs with different games use 45 KB of the ~5 MB limit. Negative-tested: with both the move and the duplicate tidy removed it fails (10 backups); the tidy alone is covered by lib/storage-tidy.

No migration. Deploy: code only (staging, then pull request).

## 212.30.261023 — Phone score backups were duplicated on every relaunch (8.7 MB); log retention (0217)

**1. The phone storage meter found a third leak** (owner, Oct 23: staging phone at 9.4 MB, 8.7 MB of score backups). When the home-screen app relaunched and resumed, it COPIED every pending backup to the new device identity and never removed the old copies — so every relaunch duplicated everything. Fix (lib/scoring-device): resume MOVES the backups; the storage tidy removes an old identity's exact duplicates whatever their age, and its fully uploaded game backups after 2 days; work not yet uploaded is never removed (kept up to 30 days, as before). Tests: lib/storage-tidy (18) — duplicates removed, uploaded old copies removed, unsent and recent kept; the device suite passes with move semantics.

**2. Log retention (0217, owner):** notifications, the activity log and the email logs are ARCHIVED, then removed from the live tables — notifications after 90 days (what members see today; 0095 deleted them outright), the activity log and the round / team-round / club-report email logs after 1 year. Rounds, scores, games and the money audit are never touched (owner). The archive is a separate schema the app's API cannot reach; run_log_retention() runs nightly ("log-retention", replacing "purge-old-notifications") and only the scheduler can run it. Test: ci/assert-log-retention.sql.

**3. Phone diagnostics log keeps 180 days** (owner).

Deploy: staging 0217 → code; production 0217 → merge (includes 212.29).

## 212.29.261023 — Fix: Reset scores was undone by the in-memory copy (212.26 regression)

Owner (Oct 23, production): "I can no longer reset scores under Manage game — the entered scores persist."

**Cause (introduced in 212.26):** each entry is also kept in memory, so a score is still sent if the phone's backup can't be stored. Reset scores cleared the phone's backups and the database, but not that memory copy — and a refresh stamped the memory copy with the game's CURRENT scoring version, so it passed the check meant to reject pre-reset entries. The old scores came back on screen and were sent again.

**Fix (components/tournaments):** each memory entry records the scoring version and time it was made; a refresh (and the writer) use it only if that version is still current and it was made after any reset — otherwise it is discarded. Every reset path clears it (Reset scores, course change, match-length change, delete game, a reset made on another device), and it is dropped once the score is confirmed saved.
Tests: ci/test-game-score-recovery (the real refresh code: a pre-reset memory entry does NOT come back; an unsent post-reset entry survives); ci/test-game-reset (the real Reset scores code clears the memory copy); the device suite passes.

No migration. Deploy: code only — URGENT for production (includes 212.28).

## 212.28.261023 — Storage audit: two more unbounded stores fixed; phone storage meter; database size report

Owner (Oct 23): after the 212.26 storage bug — "are we close to getting to memory full anywhere else?"

**Audited every place the app stores data on the phone** (~25 writes). Fixed keys are bounded (diagnostics log capped at 400; AI counter, boot cache, session and settings are single small values). The offline app copies (service worker) are cleared on every release. Found and fixed:
1. **Team-score drafts (scramble / alternate shot) could stop a save:** a full storage area made the draft write THROW, so the team score was never sent — the 212.26 bug class on another path. Now it tidies and retries; if it still fails it is reported and the score is still sent (the draft is only the offline backup).
2. **A game's score backups were never removed when the game ended** — one backup and one confirmed copy per player per game scored, forever. The storage tidy now removes a pair once fully synced (nothing pending) and over 30 days old; unsent scores are never touched.
- One storage-failure flag (lib/scoring-device noteStorageWriteFailure / storageWriteFailed) for every backup kind; the scorecard's top warning shows for either.

**Admin → Diagnostics → Phone storage:** how much BNN keeps on this phone against the ~5 MB allowance, by kind, with "Tidy now".
**ci/check_storage_writes.py (new guard):** every function that stores a score backup must tidy, retry and report a failed write — it fails the build if that handling is removed (proven).
**docs/sql/storage_report.sql:** read-only — the database's size, its 15 largest tables, and the always-growing tables (activity log, notifications, money audit, email log, holes) over the last 30 days.

Tests: lib/storage-tidy.test.ts (14): synced old backups removed, unsynced and recent kept, a team-score draft on a full area doesn't throw and is flagged, the meter adds up; the device, recovery and reset suites pass. Photographed and reviewed.

No migration. Deploy: code only (includes 212.27).

## 212.27.261023 — The score-save trace is a switch in Admin → Diagnostics

Owner (Oct 23): keep the save trace (it found the 212.26 storage bug) but make it something to switch on and off, in Admin → Diagnostics.

- **Admin → Diagnostics → "Score-save trace": On / Off** — per device, OFF by default, on any site (staging or production); only Admin reaches the switch, so members never see it. The game screen shows the trace panel only while it's on (it was always shown on staging). The trace records quietly regardless, so switching it on shows the latest events.
- lib/save-trace: saveTraceEnabled / setSaveTraceEnabled; components/save-trace-view: SaveTraceToggle, useSaveTraceOn.
Tests: lib/save-trace-toggle.test.tsx (off by default; on and remembered; off again). Photographed and reviewed.

No migration. Deploy: code only (includes 212.26).

## 212.26.261023 — Fix: a full storage area made every score backup fail silently, and entered scores vanished

Found with the 212.25 save trace (owner, Oct 23, staging): "tap … scorer yes", then "save try 1–4: not saved" with no "held" or "sending", then "refresh: … no phone backup" for every player. The save sends what is in the phone's backup; the backup write was failing — the site's storage area (about 5 MB, separate per site) was full — and the error was swallowed, so the writer found nothing to send and the next refresh showed the database's empty card.

**Why it filled:** every new device identity (a fresh install, a takeover, an unrecognised relaunch) copied all earlier identities' score backups into a recovery archive that only grew, and left those backups in place, where they can never be read again (pending work is isolated by device token). Staging, with many test games, deploys and relaunches, filled first; active members on production would have followed in time.

**The fix:**
- **lib/scoring-device:** the recovery archive (the runaway growth — repeated full copies) keeps its 3 newest entries from the last 30 days; tidyScoringStorage() also removes game snapshots not opened for 30 days, and another identity's backup only when its own timestamp is over 30 days old — never while recent, since another tab or a phone that scored offline may resume it (ci/test-scoring-device caught a first version that removed them) — run after every successful device claim.
- **lib/draft saveGameScores:** a failed backup write tidies the storage and retries; if it still fails, it is flagged (backupWriteFailed), not swallowed.
- **The save path (components/tournaments):** each entry is also kept in memory — the writer sends from it when the phone's backup is missing, and a refresh keeps it until confirmed; a plain warning shows at the TOP of the scorecard when backups can't be stored (the bottom status bar can be hidden by the navigation).
- The staging SAVE TRACE stays for one more round to confirm the fix ("sending … sent: OK").

Tests: lib/storage-tidy.test.ts — a FULL storage area packed with what staging accumulated: the backup succeeds after tidying, the archive is capped at 3, old snapshots go, an unfixable failure is flagged, and the writer sends from memory; the score-recovery and reset suites (the real refresh and save code) pass.

No migration. Deploy: staging first, confirm, then production (it carries 212.20–212.25 too).

## 212.25.261023 — Diagnostic: a save trace on staging

Owner (Oct 23, staging game 564332): in stroke play, entered scores showed, then vanished ~10 s later. The staging API logs show no save_game_score_bundle call at all — the app never sent them — and no status message was seen. The database's save works (tested on a migration-built database: the score is stored).

To find where it breaks without guessing, staging shows a SAVE TRACE at the top of the game screen (lib/save-trace, components/save-trace-view): each tap (and whether this device is the scorer), why the writer held a save (not the scorer / recovery not ready / reset in progress / offline), what was sent and the database's answer, and each refresh (scorer, phone backup missing or discarded, holes kept). Tap the title to collapse. Production never shows it (isStagingClient). No behaviour change.

No migration. Deploy: STAGING ONLY — do not merge to production until the cause is fixed.

## 212.24.261023 — Stableford & stroke play: choose the segment side contest

Owner (Oct 23): a Stableford game showed six-hole segments nobody chose, and there was no way to play front 9 / back 9 instead. The team formats had a Segments setting; the individual formats' "six-hole segments" panel under the leaderboard was always on and always sixes.

- **Setup → Format → Segments** for Stableford and stroke play: **Sixes** (default) / **Nines** (front 9 & back 9) / **Off** — saved in leg_config (no migration). The panel and its breakdown follow the choice ("FRONT 9 & BACK 9 (NET STABLEFORD)"); Off hides it.
- **TGC money games are always three sixes** — the payouts and clean sweep are built on them (owner: TGC never plays nines). The setting shows "Three sixes — the money game pays on them"; the money calculations (lib/golf computeBetting, lib/segments segOf / segLeadersFrom) are unchanged.
- lib/segments: indivSegScheme, segRanges, segValues, segLeadersFor — the general version for display; for three sixes it equals the original exactly (tested across 80 random groups, Stableford and stroke play).

Tests: lib/segments-scheme.test.tsx. Photographed and reviewed.

No migration. Deploy: code only (includes 212.23).

## 212.23.261023 — An automatic game name follows the format

Owner (Oct 22): changing Stableford to stroke play left the line-up link (and everything that reads the game's name — live link, recap, emails, the app) saying "Stableford / …". Since 208.5 an AUTOMATIC name ("Format / Course / Date") is rebuilt when the course or date changes — the course part works and is tested — but not when the format changes.

- **lib/game-create refreshedAutoName** takes the format too; Setup → Format renames an automatic name in the same update (components/tournaments setFormat). A name the organizer typed is never touched.
- **A name already left stale** by an earlier format change is recognised as automatic (any format's label), so the next format, course or date change repairs it.
- **The line-up link's description** names the format properly ("Stroke Play", not the raw "stroke").
Tests: lib/game-name.test.ts (a format change renames; a stale name is repaired; a typed name is kept; the description's label); lib/lineup-meta.test.ts updated to the label.

Note: chat apps keep the preview they fetched when a link was first shared; sharing the link again shows the new one.

No migration. Deploy: code only (includes 212.22).

## 212.22.261022 — Stroke play scorecard: net score, not Stableford points

Owner (Oct 22): in a stroke play game each score cell's corner badge showed Stableford points ("2", "3") and the legend read "box = net Stableford" — points decide nothing in stroke play. Now, in stroke play only, each played hole's badge is its net score ("net 3" — gross minus the strokes received there), the Out / In / Total boxes show the net total for that nine / the round, and the legend reads "box = net score". Stableford and the other formats keep points. Tests (tee-yardage): stroke play net badges and legend; Stableford unchanged. Photographed and reviewed.

No migration. Deploy: code only (includes 212.21).

## 212.21.261022 — Record the real score everywhere; yardage per tee

Owner (Oct 22):

**One entry limit everywhere — par + 8.** Stroke play counted a quad bogey in full, but entry was inconsistent: each player's own card stopped at net double bogey (or double par) outside stroke play, and the round editor at double par — so a 7 on a par 3 couldn't be picked there without a handicap stroke, and the real score was lost. Now every screen and format records the real score up to par + 8 (lib/golf maxHoleScore — the one rule, used by the score pop-up, the player card, the solo/round entry and the round editor). The caps stay in the calculations, which apply them: the handicap index takes each hole at most net double bogey (WHS), Stableford gives 0 points. The quick-pick buttons still stop at double bogey.

**Yardage per tee.** The group scorecard used one yardage for everyone when a group played more than one tee (the game's stored yardage). Each hole header now shows every tee in the group with its yardage, longest first ("Par 4 · Blue 365 · White 340 · SI 7"); one tee reads as before; the score pop-up shows the tapped player's tee. Photographed and reviewed.

Tests: lib/tee-yardage.test.tsx (mixed tees, one tee, the tapped player's tee, the entry limit); full suite unchanged.

No migration. Deploy: code only (includes 212.20).

## 212.20.261022 — Ryder Cup scramble: the recap headline is the session score

Owner (#17): a Ryder Cup scramble's recap headline gives the session score, as the Cup does — "Blues 1½ – ½ Reds" (leader first; level "Reds 1 – 1 Blues") — instead of listing each match result. It comes from the Cup standings' own scoring (lib/competition scoreCompetitionGame: DECIDED matches only), so it can never disagree with the standings; a match unfinished when the game ended is said in a smaller line below ("1 match unfinished — not in the score until completed, as in the Cup standings"). A scramble without the Cup's two teams keeps its headline. Tests (cup-scramble): 1½ – ½; an unfinished match; a non-Cup scramble. Photographed and reviewed.

Also: docs/sql/data_profile.sql gains Part 3 (Insights & Your courses — rounds usable, stroke indexes, putts, members ready, club courses with averages).

No migration. Deploy: code only (includes 212.19).

## 212.19.261022 — Production matches the migrations: three hand-made functions retired (0216)

The production security check (212.8) found three differences on production:
- **create_group_invite / redeem_group_invite** — the original one-time invite functions, made by hand on production before migrations and never captured in one (0015 mentions them). Redeeming already goes through begin_account (0189); creating a one-time link now uses create_group_invite_multi with 1 use and 30 days — the same behaviour, admins only (components/groups.tsx).
- **clear_my_notifications** — created by 0094, no longer callable on production, no longer used by the app.

0216 retires all three (removed on production; nothing to remove on a migration-built database), so production and the migrations match exactly. The recorded security contract changes by one line (clear_my_notifications removed). `drop function` without cascade refuses if anything still depends on one, so an unexpected dependency would stop 0216 harmlessly. Test: ci/assert-retired-functions.sql.

**Order:** apply 0216 to production, then merge promptly — until the merge, production's 212.6 "one-time link" button errors (multi-use links work).

Deploy: staging 0216 → code; production 0213–0216 → merge. Includes 212.18.

## 212.18.261022 — Insights and Your courses (0215)

Owner (Oct 2026, placed Oct 22): personal analysis from data BNN already records.

**Insights** (lib/insights.ts; components/insights.tsx). A dashboard card right after the handicap — the two strongest findings, a bold headline and a plain detail — and "See all insights" opens the full screen: what stands out (problems, then strengths, then general figures, by shots a round); against par per hole by hole type, difficulty (stroke index) and stretch of the round; consistency (within 3 of handicap; what blow-up holes cost; three-putts). From the last 20 valid rounds (lib/round-rules: 9+ holes), nothing until 5, no finding from fewer than 20 holes.
**Findings compare each hole with what the member's own game predicts** — the round's score over par spread across the holes the way handicap strokes are — because everyone drops more shots on the hardest holes; a raw comparison always "found" them. A player who pars everything gets no invented leak; a constructed +12 season shows the hardest holes 1.1 a hole worse than predicted (about 6.9 shots a round). The screen shows both: against par, and "vs your game".

**Your courses** (lib/your-courses.ts; components/your-courses.tsx), at the top of the Courses tab: each course played, most first — rounds, best and average gross (complete 18-hole rounds only), last played. Tap one: nemesis hole and best hole (their averages), and hole by hole your average against par beside the CLUB's — your figure red where you're half a shot or more worse than the club there, green where better.

**0215 course_field_averages:** the club's hole averages at a course — members can't read each other's hole scores, so only averages leave the database, nothing unless 5 rounds by 3 members (3 scores per hole), last two years, the club's own active members only. Tested: averages only, the threshold, another club / a suspended member refused, not callable signed out.

Tests: lib/insights.test.ts (messy rounds — lib/test-fixtures/messy-rounds.ts — known answers, the window, the course record, no handicap), lib/insights-render.test.tsx, ci/assert-course-field.sql. Design gallery: 5 new screens, reviewed at phone width.

**Before it reaches production:** run docs/sql/data_profile.sql on production (standing rule for statistics).

**Also: Insights reads handicaps through the one rule.** A guard (check_handicap_single_source) caught a direct read of the stored course handicap, which would ignore a manual one (0153); and the scoring rule treats no handicap as scratch (0) — right for a game, wrong for an analysis — so lib/game-shape gains chBasisOrNull ("no handicap" is none). The expected-score spread uses the one stroke allocator (lib/golf allocateStrokes, by stroke-index rank) — another guard caught a hand-written allocation. Tests: a manual handicap used as entered; no handicap → no after-handicap findings.

**CI: the Supabase images are kept between runs.** GitHub's container registry kept rate-limiting the image downloads (the retries got the database image, then the CLI needed realtime too). The workflow now restores a saved copy of the images (actions/cache, keyed on the pinned CLI 2.101.0 — keep in step), saves them after the first successful run, and the rebuild retries up to 8 times.

Deploy: staging 0215 → code; production 0215 → merge.

## 212.17.261022 — CI: the fresh-database rebuild survives registry rate limits

GitHub's fresh-database check kept failing before a single migration ran: GitHub's container registry (ghcr.io) rate-limited the download of the Supabase database image ("toomanyrequests"), and the Supabase CLI retries only twice (4s, 8s).

- **.github/workflows/ci.yml:** signs in to ghcr.io with the run's own token before the rebuild (anonymous downloads are the ones throttled); `packages: read` permission. No new secret.
- **ci/test_fresh_db_rebuild.sh:** retries `supabase db start` patiently — 15s, 30s, 60s, 120s, up to 5 attempts; downloaded layers stay cached between attempts. Only a registry rate limit is retried; any other failure fails at once. Proven with a stand-in CLI: rate-limited twice then starts (3 attempts); a migration-style error fails at once (1 attempt); rate-limited every time gives up after 5.

No app change. No migration. Deploy: code only (includes 212.16).

## 212.16.261022 — Design sweep: 21 fixes across the recent screens; a design gallery

Owner (Oct 22): "these are basic design choices that you should be proactively looking to implement rather than me having to constantly point them out." Every screen built recently was photographed at phone width and reviewed as a member would see it.

**New: the design gallery** — lib/design-gallery.tsx renders 14 recent screens with realistic sample data; `npm run gallery` (scripts/design-gallery.mjs) photographs them at 390px. HANDOFF rule: every new or changed screen gets an entry and is reviewed this way before it ships.

**Fixed (21):**
- Teams screen: a one-line explanation with the detail behind "How?" (it was five lines above every control); the selector reads "Team 1" (counts only in the menu); fixed-width selectors; the mixed-sizes note names every team; captains only — the note once at the top, not on every card, and one handicap box per team (no second gold label).
- Format settings: a one-line explanation; % beside every percentage box (they read as strokes); a value changed from the USGA's labelled in gold ("changed · USGA 25%"); drive buttons "2 each / 3 each / 4 each" on one line.
- Ryder Cup scramble groups — two real bugs: the counter assumed 2 per side ("NEEDS 0 PLAYERS" at 2 of 3 each — now "NEEDS 2 MORE"), and the explanation described pairs and Trifecta singles (now what the scramble buttons do).
- Scorecard (team v team): the match status above the table ("Blues won 6&4"); each team's score on two deliberate lines.
- Game-screen matches: each card named ("MATCH 1").
- Recap matches: match name, result, and both teams' players (it was one bare line).
- Line-up card: the working in aligned columns — Index · Course · % · Counts.
- Team rounds: "TEAM ROUNDS" heading (it wrapped); the result bold on the right.
- Season Wrapped headline: the team-round line smaller and positive ("including 3 scramble & alternate-shot rounds").
- Team-round / round email: the scramble leaderboard as the app's table (Pos · Team · Net · Gross · ±, members on their own row), and named matches with players.

No migration. Deploy: code only (includes 212.15).

## 212.15.261022 — Scramble leaderboards laid out as tables

Owner (Oct 22): the final leaderboard's layout. In the recap, each row's score — "54 net (63 gross, -18)" in large type — took more than half the width, squeezing the team and its members into a narrow column; the subtitle showed the raw word "scramble".

- **The final leaderboard (recap, shared image)** is a table: Pos · Team · **Net** (biggest — the ranking) · Gross · ± ("thru 15" under it for an unfinished round), with the members on a full-width line under each team.
- **The game-screen leaderboard:** the members on a full-width line too, instead of wrapping inside the Team column.
- The recap's format name reads "Scramble".
(The round email keeps its one-line wording.) Checked by screenshot at phone width.

No migration. Deploy: code only (includes 212.14).

## 212.14.261022 — The scramble scorecard, rebuilt

Owner (Oct 22): "the team members are crunched in a small part of the screen and the score takes up more than half of it." A scramble used the scorecard's per-player layout — a one-line team header ("Raj / Nihar / Karan / Sam · team hcp 7") and a thumb-high box per hole, eighteen times over (about eight phone screens), with a "net Stableford" legend that doesn't apply.

**Now its own card** (components/game/scorecard-views, scrambleBody — inside the same scorecard, so the score editor, drive chips, saving and permissions are unchanged):
- **a header per team** — name (or Cup side), team handicap, every member on their own line with their course handicap, and the running score ("Thru 12 · 43 gross · 38 net (-9)"); team v team side by side;
- **a compact table** — Hole · Par · SI · a score column per team — each cell with the team's stroke dots, the net in the corner and, when drives are tracked, whose drive; tapping opens the score editor;
- **Out / In / Total** with gross and net; the legend "dots = team strokes · colour = net v par".
About a screen and a half for 18 holes. Checked by screenshot at phone width (one team; team v team with drives).

Test: the card replaces the per-player layout; every member and the team handicap in the header; 18 cells and Out / In / Total; no Stableford legend; tapping a cell opens the editor for that hole.

No migration. Deploy: code only (includes 212.13).

## 212.13.261022 — Scramble recap: net, gross and net to par for every round

Owner (Oct 22): every round reads the same way — net first, then gross and net to par — "54 net (63 gross, -18)"; an unfinished round adds how far it got — "49 net (67 gross, -9 thru 15)". The headline and each player's line read the same way; teams are ranked by net to par. lib/scramble-game scrambleRowValue / scrambleScoreText — the app's recap, the shared image and the round email.

No migration. Deploy: code only (includes 212.12).

## 212.12.261022 — Scramble recap: unfinished rounds show the scores themselves

Owner (Oct 22): for a round that wasn't finished, show the net and gross scores themselves, net first — "49 net (67 gross, -9 thru 15)" — rather than "net -9 (67 − 18 strokes, thru 15)", which made players do the subtraction. Full rounds keep "net -18 (72 − 18 strokes)". The headline and each player's line read the same way; teams are still ranked by net to par (fair when teams played different numbers of holes). lib/scramble-game scrambleRowValue / scrambleScoreText — the app's recap, the shared image and the round email.

No migration. Deploy: code only (includes 212.11).

## 212.11.261022 — Scramble Teams screen: one column of players; ending a scramble

Owner (Oct 22, staging):

**The Teams screen, in the owner's layout:** every player in ONE column — name, course handicap, and a team selector on the right (No team · Team 1 … · New team; a full team can't be picked) — with the teams summarised below (players, and the team handicap by the method: USGA working, or the agreed box). Empty teams disappear when their last player moves. "Make balanced teams of 2 / 3 / 4" stays as a shortcut. (Replaces "Pick teams myself" / "Add to…" / "Move to…".) A Ryder Cup scramble still builds its matches in Setup → Groups.

**Ending a scramble said "no scores entered" for every player.** The end-of-game check read team scores only for alternate shot; a scramble fell through to players' own cards, always empty. It now checks each TEAM (lib/scramble-game scrambleFinishGaps — "Team 2: holes 17, 18"); the offline-upload check before ending covers scramble's team scores too.

Tests: the new layout (one column, New team, the selector shows the team, an emptied team disappears, full teams can't be picked); ending a scramble (fully scored: nothing missing; a team missing holes named with them).

No migration. Deploy: code only (includes 212.10).

## 212.10.261022 — Scramble recap: strokes actually taken; net to par for unfinished rounds

Owner (Oct 22, staging game 109487 — ended without all 18 holes): the leaderboard read "Team 3 · 67 gross thru 15 · -9", but the recap read "net 49 (67 − 22)". The net (49) was right — strokes are taken hole by hole, so through 15 holes the team had received only the strokes on those 15 holes — but the recap's working used the full 18-hole team handicap (22), so 67 − 22 didn't equal 49. And the headline and personal lines compared raw net totals, which can't be compared between teams that played different numbers of holes.

- **Rows:** net to par with the strokes actually taken — "net -9 (67 − 18 strokes, thru 15)"; a full round "net -18 (72 − 18 strokes)" (lib/scramble-game scrambleRowValue — the app's recap, the shared image and the round email read it word for word).
- **Headline and personal lines:** to par, the leaderboard's basis — "Team 3 wins the scramble — net -9 (thru 15)", "Your team (Team 3) finished 1st, net -9 (thru 15)" (scrambleScoreText).
- Test: a team with a team handicap of 22 stopping after 15 holes — strokes taken through 15, the row adds up, the headline says thru 15.

No migration. Deploy: code only (includes 212.9).

## 212.9.261022 — Every field uses the one field style; two documented exceptions

Owner (Oct 22), the fields the 212.0 guard found:

**Readability bugs fixed:** the contest-logging fields in the score-entry pop-up (closest to pin, longest drive — feet, inches, distance, player) and the yardage-backfill cells had **cream text on a white background**, almost invisible. Now the shared style: dark ink on the field fill.

**Brought in line (DISPLAY_RULES.md §2 — `inputStyle`, layout-only adjustments):** contests' entry fields and player menu; course history "Reason for restoring"; the live-link box; the club switcher (compact); the public line-up "Find your name" search (keeps its pill shape); the admin game-repair note; Admin → Clubs "Merge into"; Admin → Game "Reassign organizer"; the organizer's handicap-index box; the player-card note.

**Already correct (my guard's miscount):** nine fields used the shared style directly or a style built on it (money, course searches, tee-time dates). The guard now recognises every correct form.

**Two documented exceptions** (owner), marked in the code (`data-field-exception`), named in the guard, and written up in DISPLAY_RULES.md §2 "Field-style exceptions": the score-entry number picker (reviewed and kept — score entry is its own surface family; don't flag it again), and the invisible native date input under the date button.

**ci/check_field_style.py** is now strict: no allowance for old fields — any other self-styled field fails the build. Spacing: 8 fewer off-scale values; the lower baseline is recorded.

No migration. Deploy: code only.

## 212.8.261022 — Security contract on production; server-route audit; storage rules (0214)

Owner (Oct 22): finish the security work.

**The security contract now checks PRODUCTION.** It checked only the database built from migrations, so a rule or permission changed by hand in production's dashboard went unseen. 0214 adds security_contract_state() — server only, read-only — reporting exactly what the contract checks; the contract check reads this ONE function locally, in GitHub's fresh database, and on production: nightly (production-security.yml — a difference fails the job and opens a GitHub issue naming it) and on every pull request (ci.yml's production job). ci/fetch_security_contract_state.mjs fetches it with the server key; ci/check_security_contract.py --state-json compares. Proven: identical to the previous queries on the same database (132 rules, 45 permissions, 199 functions); a simulated hand edit on production ("expenses delete rule now true", "anon can read expenses") is named.

**Storage in the contract.** Avatars are the only stored files; their rules are right (anyone can view; only the member adds, replaces or deletes their own; images only, 512 KB) — and now watched: the 4 storage rules and each bucket's public / size / type settings are in the report and the snapshot. Proven: a loosened upload rule and removed limits are named.

**Server-route audit.** Nine routes use the server key (which bypasses row-level security): each has a sound gate — the job / webhook secret (round-emails, push), a signed link that only turns emails off (unsubscribe), or the signed-in member with their own data or the right role (member-stats, push test, game completed, course checks, course apply, account merge); the four acting-on-behalf functions (merge_accounts_as, apply_course_freshness_selected_as, remember_course_declines_as, record_course_freshness_checked) are server-only and check the actor's authority. No gap found. ci/check_server_routes.py (new, in the guards) keeps every future route to it: a recognised gate, and the signed-in user as the actor — never an id from the request.

**Deploy note:** apply 0214 to production BEFORE opening the pull request's checks (its production job now reads security_contract_state()).

Deploy: staging 0214 → code; production 0214 → merge.

## 212.7.261021 — Team rounds count as played: Season Wrapped, round history, recap email (0213)

Owner (Oct 22). Scramble and alternate shot record one score per team / side, never a personal round — so a member's scrambles and alternate-shot games were invisible in Season Wrapped (a scramble-only member wouldn't even get the notification), their round history and the round email.

**A team round** (lib/team-rounds.ts, and its database twin team_rounds_in_year — the same rule): a member in a FINISHED scramble or alternate-shot game whose team / side scored 9+ holes; older alternate-shot games that kept the scores on the players' own cards count too. Played — never in a personal statistic.

- **Season Wrapped:** the headline's rounds, holes and courses include team rounds ("including 3 team rounds (scramble / alternate shot) — played, not in your personal stats"); every personal-statistic card unchanged; the floor still gates the statistics (they need personal rounds). The notification, the admin preview and the club totals (send_season_wrapped, season_wrapped_preview, season_club_stats) count personal + team rounds.
- **Round history:** a "Team rounds · scramble & alternate shot" list under the member's rounds — date, course, format, team or partner, result ("1st of 4", "Reds won 2&1") — tapping one opens the game. Not in the Dashboard's statistics.
- **The team-round email:** the game's recap (recapEmailHtml, the app's recap word for word) with the member's own line, from the round-email job, on the round email's rules — opted in, active, owner-only until opened to everyone, 1 hour to 7 days after the game ends, never twice (team_round_email_log; due_team_round_emails / record_team_round_email, server only). "Open the game" uses the game's code (lib/app-links).
- 0213 classifies the new log for account merges (moves with the account, like the round-email log).

Tests: ci/assert-team-rounds.sql (9+ holes count, 5 don't; older alternate shot counts; a scramble-only member is in Season Wrapped; the email due once; server only); lib/team-rounds.test.ts (the rule, results, Cup names, Season Wrapped headline with personal cards unchanged, the email and its link).

Deploy: staging 0213 → code; production 0213 → merge.

## 212.6.261021 — Scramble simulation: hundreds of games, two bugs found and fixed

Owner (Oct 22): "run this version through simulated game tests for various combinations and confirm all works like it should."

**lib/scramble-simulation.test.tsx (in CI):** 240 seeded random games through the real code — one leaderboard and team v team; teams of 2, 3, 4 and mixed; captains only; USGA default and custom percentages, agreed handicaps (some blank); plus handicaps; drive requirements; Ryder Cup 2 v 2, 3 v 3, 4 v 4; partial and full rounds — each checked against an INDEPENDENT calculation in the test: team handicaps; strokes on the card (team only, totalling the handicap, on the right holes); leaderboard (net = gross − strokes, order, shared ties); match lead and closeout; Ryder Cup points (app = live page, a decided match worth 1); live page, line-up and recap agreeing; club-report rounds; drive tallies. 24,622 checks. A one-off 1,500-game run with another seed: 158,522 checks.

**Found and fixed:**
1. **Plus-handicap teams showed no strokes on the card** (the leaderboard was right). The card's team strokes came from a give-only allocator; now the engine's own signed allocation — a plus team gives strokes back on the easiest holes, drawn with the hollow "you give a stroke" mark.
2. **The Cup live page ignored a scramble's handicap method.** liveCupSessionScore handed the engine a cut-down game (type, allowance, mode, par), dropping the scramble settings — so every Cup scramble was scored there as USGA with the standard percentages, and agreed handicaps or custom percentages gave different leads than the app. The settings now pass through.

No migration. Deploy: code only.

## 212.5.261021 — Ryder Cup scramble: pick each match's players like the other team formats

Owner (Oct 22): "for Scramble I am supposed to be able to choose team members. It should be the same as 4 ball or alt shot or trifecta for team selection." And the Cup scramble team screen didn't fit an upright phone.

**What was wrong.** Four-ball, alternate shot and trifecta pick each match's players in Setup → Groups (the slot builder — per group, N menus per Cup side, matches derived from the groups). 212.3 gave a Cup scramble a separate editor in a different tab — a second, different way to do the same thing, with one-line rows (name, working, a "Match 1 · Reds" menu) too wide for a phone.

**Now a Ryder Cup scramble is a team-group format like the others:**
- lib/game-shape — a scramble with the Cup's two teams uses Teams + Groups (a normal scramble keeps its Teams editor);
- the slot builder (scorecard-views TeamGroupsBuilder) takes N per side — 2, 3 or 4, the session's size: N menus per side, "ready" at N v N, "Each group is one match: its Reds players are one scramble team, its Blues players the other — exactly N of each"; its menus wrap on a phone;
- groups become matches as for the others (syncTeamPlayFoursomes → deriveTeamFoursomesFromGroups); setup complete at N v N in every group;
- "⚖️ Build balanced matchups" / "🎲 Build even groups" build teams of exactly N from each side (snake-drafted by course handicap) — team i of each side in Group i — saved with the matches in one transaction (apply_game_structure);
- the control center reads "Scramble · Ryder Cup · 3 v 3 · USGA allowance";
- a Cup scramble's sides are named by the Cup ("Reds", "Blues") — scorecard, results ("Reds 2 UP thru 12"), recap, line-up, live pages (scrambleTeamsOf / cupSideNames).
212.3's separate Cup branch in the scramble Teams editor is removed (one way to build Cup matches). Normal scramble Teams screen: each player's Add to… / Move to… menu on its own full-width line, so rows fit a phone.

Tests: the setup flow for a Cup scramble 3 v 3 (format line; Teams & groups → Groups shows the slot builder with three menus per side, not the Teams editor); Cup side names in results; game type coverage (a scramble supplies teams only as a Cup session).

No migration. Deploy: code only.

## 212.4.261021 — Scramble line-up by team, with inputs and method; random scores for one-ball formats

Owner (Oct 22), from staging:

**The line-up card didn't make sense for a scramble.** There are two line-up cards: the public line-up page (which had a scramble version since 212.1) and the line-up you share from the app (components/share-card), which still laid every game out by group with individual playing handicaps. Both now use ONE scramble line-up (components/game/scramble-lineup.tsx): by team (and by match for team v team); each player's own handicap shown as the input it is ("Index 3.8 → course hcp 4.2"); the method stated with the percentages actually used for each team size; under USGA each player's "× 25% = 1.1" and the sum line ("1.1 + 2.0 + 2.2 + 2.2 = 7.44 → 7"); under agreed the agreed number with players' handicaps for reference. Each team handicap is shown prominently in light text on the card's dark green. "Copy as text" says the same (scrambleLineupText).

**Random scores (staging) didn't show in a scramble's results.** The 🎲 tool wrote individual scores to each player's own card — visible in the score history, but a scramble's (and alternate shot's) results read team / side scores. For one-ball formats it now writes team / side scores through the same fenced save as the scorecard, and for a scramble with a drive requirement records whose drive, round-robin.

**Scorecard header:** a scramble team no longer shows the handicap twice ("playing hcp" and "team hcp") — just "team hcp"; the score-entry title says "team hcp".

**"Protected Deployment – Vercel" on a shared staging link** is Vercel's Deployment Protection on the staging project (a Vercel login is required); production isn't protected that way. Not an app change — the owner can turn it off for staging, or use a protection-bypass link, in the Vercel project's settings.

No migration. Deploy: code only.

## 212.3.261021 — Scramble as a Ryder Cup session (0212)

Owner (Oct 21): "we should absolutely offer scramble in Ryder Cup … it has to be the same number of players in a team facing off against the opponent."

**A scramble session** is a set of team v team matches — one scramble team from each Cup side, both with the session's number of players (2 v 2 by default; 3 v 3 or 4 v 4) — hole by hole with team handicaps (USGA allowance with the game's percentages, or agreed). Points as other sessions: a win 1, a halve ½ each.

- **Cup → Add a session:** format Scramble, "Players per team" 2 / 3 / 4.
- **Set up this session's game:** created as a team v team scramble keeping the Cup's two teams; the form shows "RYDER CUP · 2 V 2" instead of who's on the app; handicap method and percentages as usual.
- **Setup → Teams:** "Make balanced matches" — each Cup side snake-drafted by course handicap into teams of exactly N, paired Match 1, 2, … (Team A's team on side a); "Pick matches myself"; Add to… / Move to… only offer a player their own Cup side, where there's room; each team is labelled by its Cup side. Setup is complete only when every match is exactly N v N ("Match 1: Blues have 1 of 2 players").
- **Points everywhere from one engine:** the app's Cup scoring (lib/competition scoreCompetitionGame — standings, session recap, Cup box) and the Cup live page (lib/live-scoring liveLegs) both use the scramble engine's running lead (scrambleMatchProgress) through the shared closeout, so results read like other sessions' ("2&1", "AS"); team handicaps by the one method rule (app) and its feed twin (lib/live-scramble, also now used by the scramble live page). Test: the same match scored by both agrees.
- **0212:** competition_sessions.format accepts 'scramble' and has scramble_team_size (2–4); guard_competition_game_structure — a Cup scramble is team v team and no team is larger than the session's size (its trigger now also fires when scramble_mode changes — it didn't, caught by the test); get_live_competition carries the scramble settings and entered team handicaps.

Deploy: staging 0212 → code; production 0212 → merge.

## 212.2.261021 — Scramble end-to-end check: fixes

Owner asked for a full end-to-end check. Method: every app file and database function that treats alternate shot specially (the closest format — one score per side, same score table) was checked for scramble (21 files, 10 functions), then the journey traced from creating a game to the season. Fixed:

1. **Setup rules counted a scramble mid-round as unscored.** lib/game-setup-policy judged "scoring has started" from players' own cards (empty in a scramble) plus alternate shot's side-scoring marker only. Now the marker counts for scramble too, and once set every player counts as having scores — so removing a player, changing teams or moving groups mid-round is blocked or confirmed as for alternate shot, with the message naming "scramble team scoring". (The setup screens themselves already locked correctly.)
2. **One-ball formats counted nowhere in the club report.** Since alternate shot moved to the canonical side-score store (0140), its players' own cards are empty — so alternate shot AND scramble counted no game, round or attendance (side scores fed rivalries only). Now each player carries their side's / team's card: the round counts for games, rounds and attendance, and still feeds no individual statistic; older alternate-shot games (scores on players' cards) keep counting.
3. **Scorecard view showed nothing under the card for a scramble** — other team formats show their results there; now the scramble leaderboard / matches.
4. **Admin screens showed the raw key "scramble"** — now "Scramble".

Checked and right: score resets clear team scores for any format; deleting a game removes its team scores; match length can't change once a team score exists; the primary-device rule guards the team-score table; no betting is offered on a scramble; the share-my-card buttons stay hidden (no individual card exists — the recap is the shareable result); results code for other formats is never reached by a scramble.

Tests: setup rules (blocked once team scoring starts, with the scramble wording; not blocked before); club report (a scramble and an alternate-shot game count 6 rounds, no best gross).

No migration. Deploy: code only.

## 212.1.261021 — Scramble: team strokes only; the line-up card and live scorecard show teams (0211)

**Team handicaps weren't the strokes being drawn (owner).** A 12 handicap's team showed a stroke on every hole and two on several. The team handicap was calculated correctly, but the scorecard's stroke sets (lib/game-shape strokeSets) had no scramble case, so the team's row fell through to the default — the FIRST player's own course handicap — and a second check also drew individual course-handicap dots and a Stableford column. In a scramble nobody plays their own ball: now the only strokes shown are the team's ("your team"), from the one team-handicap calculation, on the group card and the personal card alike (which kept its own copy of the stroke-basis list — now the shared type). Test: a team whose first player is 24.8 shows its 9 team strokes, not 25 — fails on 212.0.

**The line-up card shows a scramble's teams** — the method in setup's words, each team with its players and team handicap, each player's "course hcp × % = counts" under USGA (with the game's own percentages and each team's own size), "agreed" under agreed handicaps, the captain under captains only, grouped by match for team v team. No individual playing handicaps.

**The live scorecard shows a card per team** — hole-by-hole gross, the team's strokes, net and the team handicap — instead of empty player cards; the leaderboard and the cards share one calculation.

0211: get_live_lineup carries the scramble settings (method, percentages, captains only); get_live_scorecard adds captains only. Both stay public by token.

Deploy: staging 0211 → code; production 0211 → merge.

---
Entries before 212.0 are archived in docs/history/DEPLOY_NOTES_through_211.md (Nov 17, 2026 housekeeping).
