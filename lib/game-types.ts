// Shared game-domain types, extracted from components/tournaments.tsx so that the
// components split out of that file (and any hooks/repositories) can import a single
// canonical definition instead of re-declaring or depending on the mega-file. Types
// only — no runtime code — so moving them here cannot change behavior.

import type { LegConfig } from "./legs";
import type { GameType } from "./game-shape";

export type Game = {
  id: string;
  scoring_version?: number;
  group_id?: string | null;
  code: string;
  name: string;
  course: string;
  course_par: number | null;
  holes_meta: { n: number; par: number; si: number | null; yards?: number | null }[]; // par + stroke index (+ yardage) per hole
  game_type: GameType;
  stroke_basis?: "gross" | "net" | null; // stroke play: gross or net total
  skins_mode?: "carryover" | "split" | null; // individual skins: carryover (default) or split
  allowance_pct?: number | null; // handicap allowance % applied to net scoring
  marker_user_id?: string | null; // the player currently keeping score for the group
  pairings: { a: string; b: string }[]; // for match play: pkey(player) vs pkey(player)
  status?: "active" | "ended" | null;
  teams?: { key: string; name: string }[] | null; // two named teams for team match play
  foursomes?: { id: string; name: string; a: string[]; b: string[]; swap?: boolean; a_first?: string | null; b_first?: string | null }[] | null; // four-ball / trifecta: pair A vs pair B (swap = cross the singles)
  team_score_mode?: "best_ball" | "aggregate" | null; // trifecta team leg: low net vs both nets added
  leg_config?: LegConfig | null; // "Group results: legs & team points" — organizer-set scheme/metric/per-leg points
  structure_stash?: { teams?: { key: string; name: string }[] | null; foursomes?: { id: string; name: string; a: string[]; b: string[]; swap?: boolean; a_first?: string | null; b_first?: string | null }[] | null; pairings?: { a: string; b: string }[] | null } | null; // last team structure, kept when a format switch hides it so switching back restores it
  trifecta_scoring?: "match" | null; // trifecta: always "match" since 183.0 (two 1-v-1 singles + four-ball, one point each). Column kept; the Ryder Cup trigger (0146) requires it.
  share_token?: string | null; // public live-scorecard token (organizer-set); null = not shared
  lineup_slug?: string | null; // readable line-up link (0177): course-date-6chars; minted with share_token
  /** 0219 (212.41): when the players were told; null = a DRAFT — saved, but only its organizer (and club admins) see it. */
  players_notified_at?: string | null;
  /** 0225 (212.54): when an ENDED game's scores were last corrected by its organizer, and when its rounds were re-posted. */
  scores_corrected_at?: string | null;
  rounds_reposted_at?: string | null;
  /** 0226 (212.55): the groups whose scoring the organizer has taken over (and not yet handed back). */
  organizer_scoring_groups?: number[] | null;
  /** 0248: who holds each taken-over group ({ "2": user id }) — the organizer or a system admin; absent = the organizer */
  organizer_scoring_holders?: Record<string, string> | null;
  ended_at?: string | null;
  alt_shot_scoring_started_at?: string | null;
  /** 211.1: scramble settings (0203) — null for every other format. */
  scramble_team_size?: 1 | 2 | 3 | 4 | null;   // 1 = one app player per team (211.8)
  scramble_mode?: "field" | "match" | null;
  scramble_handicap?: "usga" | "gross" | "agreed" | null;
  scramble_min_drives?: number | null;
  /** 211.9 (0210): the game's own allowance percentages — {"4": [30, 20, 15, 10]}; absent size = USGA's. */
  scramble_allowance?: Record<string, number[]> | null;
  /** 212.141 (0244): the Lowdown — scores that count per hole (1–4), stroke (one leaderboard) or match play, the
   *  sit-out rotation for uneven teams (absent = on), and the team size the builder aims for (2–4). */
  lowdown_count?: number | null;
  lowdown_mode?: "stroke" | "match" | null;
  lowdown_rotation?: boolean | null;
  lowdown_team_size?: number | null;
  scores_reset_at?: string | null; // when the game was ended (stamped by trigger); drives the 3-day live window
  created_by: string;
  created_at: string;
};

export type Player = {
  id: string;
  game_id: string;
  user_id: string | null; // null for guest players (no account)
  display_name: string;
  avatar_url?: string | null; // denormalized profile photo (co-players can't read profiles)
  handicap_index: number | null;
  rating: number | null;
  slope: number | null;
  tee_name: string | null;
  course_handicap: number | null;
  /**
   * Where course_handicap came from (0153). WITHOUT this field chBasis cannot tell a manual figure
   * from a derived one, so it falls through to the index/slope/rating chain and the entered number
   * is silently ignored: a manual 12 scored as 18.87. The type dropping it was the reason manual
   * handicaps worked on surfaces that read the raw column and failed on every surface that
   * correctly used chBasis — the exact opposite of what you would expect.
   */
  course_handicap_source?: "derived" | "manual" | null;
  /** 0271: the rating, slope and par of the nine a nine-hole game is played over; the server fills it from the course library. Null: estimated. */
  nine?: { rating: number; slope: number; par: number } | null;
  /** 0268: the index was typed for this game on purpose, so it need not match the club's */
  handicap_set_for_game?: boolean | null;
  scores: (number | null)[]; // strokes per hole
  putts: (number | null)[]; // putts per hole
  fairways: ("hit" | "miss" | "left" | "right" | null)[]; // fairway result per hole (par 4/5)
  penalties?: (number | null)[]; // penalty strokes per hole
  sand?: (boolean | null)[]; // greenside bunker per hole (for sand-save %)
  team?: string | null; // team key ("A"/"B") for team match play
  no_show?: boolean | null; // organizer-flagged no-show (four-ball: scored net double bogey)
  plays_along?: boolean | null; // 212.186: on the course on their own card; counts for nothing in the team game or Cup
  is_guest?: boolean | null; // a guest player added for this game only
  guest_of?: string | null; // sponsoring member's user id (guests only) — keeps guests with their host when grouping
  bets?: boolean | null; // in the TGC money game (default true; guests default false)
  tee_group?: number | null; // which tee group (foursome) this player is in (1,2,3…)
  is_marker?: boolean | null; // keeps score for their tee group
  group_locked?: boolean | null; // this player's tee group has been finished/locked
  clock_start?: string | null; // when this player first entered a score (round clock)
  clock_end?: string | null; // when this player finished the last hole (round clock)
  /** 212.149 (0247): the hole this player's tee group started on — server-set from the score audit; null = hole order */
  start_hole?: number | null;
};

// A tee-time handoff seeding a new game (players + guests to prefill in CreateGame).
export type GameSeed = {
  teeTimeId?: string;
  course: string | null;
  playDate: string;
  memberIds: string[];
  /** 212.181: a Cup session — everyone who MAY be in the game (the Cup's roster); memberIds are the ones preselected (the sign-ups). Absent → memberIds is the whole allowed set. */
  rosterIds?: string[];
  /** 212.207 (owner, Dec 30): said Out on the tee time — not offered as players; Create game names them under the list */
  outIds?: string[];
  guests: { name: string; sponsorUserId: string }[];
  // Optional Cup-session handoff. These fields only prefill the existing Create Game flow;
  // the resulting child remains a normal BNN game.
  name?: string;
  gameType?: GameType;
  teamNames?: { A: string; B: string };
  participantTeams?: Record<string, "A" | "B">;
  /** 212.178: the captains' pairings plan — a tee group per match (by user id), singles pairings, and who is left out */
  lineup?: { groups: Record<string, number>; pairs: { a: string; b: string }[]; /** 212.211: each match's two sides, by member id */ matches?: { a: string[]; b: string[] }[]; /** 212.186: in the game, playing along (own card, no match) */ exclude: string[] };
  competitionSession?: {
    sessionId: string;
    competitionId: string;
    name: string;
    sessionOrder: number;
    format: "fourball" | "alt_shot" | "match" | "trifecta" | "scramble" | "colosseum" | "lowdown"; scrambleTeamSize?: number;
    /** 212.141: a Lowdown session's scores that count (the team size is scrambleTeamSize) */
    lowdownCount?: number;
    playDate: string;
    pointsPerMatch: number;
    /** 212.68: the matches the session planned (a trifecta foursome counts 3) — Review says when the line-up differs. */
    plannedMatchCount?: number;
    /** 212.200: the Cup's points to play for now, so Review can say what a different match count makes them */
    cupTotalPoints?: number;
  };
};

/** 212.186: a player who counts for nothing in the game's contest — a no-show, or one who plays along (0261). Their card
 *  is still theirs (a plays-along round posts to their history); every team, match and result reads skip them. */
/** 212.206 (owner, Dec 29: "playing along by definition is not a part of any game being played so they win nothing"): who the game is
 * scored over. A rider's score can't win a skin, tie a hole or set where the field started. */
export const inTheGame = <T extends { plays_along?: boolean | null }>(players: T[]): T[] => players.filter((p) => !p.plays_along);
export const outOfPlay = (p: { no_show?: boolean | null; plays_along?: boolean | null } | null | undefined) => !!p?.no_show || !!p?.plays_along;
