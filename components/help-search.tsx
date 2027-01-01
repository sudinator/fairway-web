"use client";
import React, { useState, useRef, useEffect } from "react";
import { C } from "@/lib/golf";
import { btn, inputStyle } from "@/components/ui";

// A no-LLM, no-network help search. Curated Q&A, matched on the client with a small
// keyword/fuzzy scorer. Deterministic, instant, works offline, costs nothing.
type Faq = { q: string; keywords: string; steps: string[] };

const FAQ: Faq[] = [
  {
    q: "How do I create a game?",
    keywords: "create start new game organize set up tournament begin host",
    steps: [
      "Open the Games screen.",
      "Tap '+ Start a game'.",
      "Pick the course and tee, choose a format, and select the players.",
      "Tap Create. You'll get a 6-digit code to share.",
    ],
  },
  {
    q: "How do I add or invite players to a game?",
    keywords: "invite add players join friends roster members code include",
    steps: [
      "When creating, tick the club members you want to include.",
      "After creating, share the 6-digit game code (tap it to copy).",
      "Players enter that code on their own Games screen to join.",
    ],
  },
  {
    q: "How do I join a game someone else created?",
    keywords: "join enter code existing game friend created someone",
    steps: [
      "Open the Games screen.",
      "Enter the 6-digit code the organizer shared.",
      "You'll appear in the game and can start entering scores.",
    ],
  },
  {
    q: "Where is the game code and how do I share it?",
    keywords: "code share copy six digit text invite link send",
    steps: [
      "Open the game.",
      "The 6-digit code is shown near the top of the screen.",
      "Tap it to copy, then paste it into a text or chat.",
    ],
  },
  {
    q: "How do I enter my scores?",
    keywords: "enter score strokes scorecard record putt hole input add",
    steps: [
      "Open the game and go to the Scorecard.",
      "Tap a hole and set your strokes (and putts/fairway if you track stats).",
      "Scores save automatically. You'll see a 'Synced' confirmation.",
    ],
  },
  {
    q: "How does one person keep score for the whole group?",
    keywords: "marker keep score group one phone scorer take over single",
    steps: [
      "On the group scorecard, tap 'Take over scoring'.",
      "You become the marker and enter everyone's scores on one phone.",
      "The others' own cards lock so two phones aren't entering at once.",
      "Tap it again to hand scoring back.",
    ],
  },
  {
    q: "How do I set my handicap?",
    keywords: "handicap index set change scratch course enter mine",
    steps: [
      "Open the Players tab (or your Profile).",
      "Enter your handicap index.",
      "It converts to a course handicap for the selected tee automatically.",
    ],
  },
  {
    q: "What happens if a player has no handicap?",
    keywords: "no handicap missing scratch zero default without unset",
    steps: [
      "They play off scratch (0) until a handicap is set.",
      "Set it any time in the Players tab and scoring updates immediately.",
    ],
  },
  {
    q: "How do I set up teams or matchups?",
    keywords: "teams matchups four ball fourball trifecta assign foursomes setup pairings sides",
    steps: [
      "Open the game's Setup tab.",
      "Use the Teams step to assign players to sides.",
      "Use the Matchups step to build the foursomes or 1-v-1 pairings.",
      "New team games open on Setup automatically so you don't miss this.",
    ],
  },
  {
    q: "How do I change the format after starting?",
    keywords: "change format switch stableford stroke skins match convert different",
    steps: [
      "Open the game's Setup tab.",
      "Choose a new format under Change format.",
      "Switching to a simpler format is instant; team formats may add a teams step.",
      "Adding teams is locked once play has started.",
    ],
  },
  {
    q: "What are the different formats?",
    keywords: "formats stableford stroke play skins match four ball trifecta alternate shot foursomes scramble colosseum lowdown difference explain types which",
    steps: [
      "Stableford - points per hole vs par (kindest for mixed groups).",
      "Stroke play - lowest total wins, gross or net.",
      "Skins - each hole is its own prize (carry over or split).",
      "Singles - you vs one opponent, hole by hole (Match play, Individual).",
      "Team Singles - Ryder Cup style: two teams, each player plays an opponent 1 v 1, every match won is a point for the team.",
      "Four-ball - two teams, best ball or shootout (aggregate).",
      "Trifecta - four-ball plus the two 1-v-1 singles (three contests).",
      "A player with two opponents (a Trifecta 2 v 1, or a second singles match) has a column for each on the card: one score, with the strokes and net for each match.",
      "Alternate Shot - partners alternate strokes with one ball per side and a shared team scorecard.",
      "Scramble - teammates choose the best shot each time and record one score per team per hole.",
      "Colosseum - everyone plays everyone: every pair of players is a match off the same scorecards; 1 point a win, half for a halve; the table decides.",
      "Lowdown - teams of 2 to 4 across the field, everyone playing their own ball; each hole a team counts its best net scores (\"Best 2 of 3\"). One leaderboard; with exactly two teams, team v team if you like.",
      "Scramble and Lowdown are team games: find them under Match play, then Team.",
    ],
  },
  {
    q: "How does the Lowdown work?",
    keywords: "lowdown team names rename nickname missing score pairs best ball best two of three teams own ball field rotation sit out uneven teams 2 of 3 best 2",
    steps: [
      "Open Games, start a game, choose Match play, Team, then Lowdown. Pick the team size and how many scores count on each hole. It's one leaderboard; with exactly two teams you can choose team v team instead.",
      "Teams of 2 with best 1 counting is best ball across the whole field: every pair against every other pair. Pairs share a foursome on the course, a stronger pair with a weaker one.",
      "A team is named after its players - Sud/Srinivasan/Sarin/Rathore (Sud +3 where space is short). Tap the name on the Teams step to give it a nickname; clear the nickname to go back to the players' names.",
      "A missing score is flagged on the card (Hole 5: no score for Raj). If enough teammates scored the hole, the team counts its best scores from them.",
      "Everyone plays their own ball and keeps their own card (one marker per group can score the foursome). Each hole a team adds its best net scores - Best 2 of 3 counts the two lowest of the three.",
      "Strokes are each player's own: course handicap times the game's allowance, the same dots as on the card. The allowance starts at USGA's figure (85% for best 2 of 4, 75% for best 1 of 4); for teams of three BNN uses 80% / 90% / 100%. The organizer can change it.",
      "Uneven teams: a team bigger than the smallest sits one player out on each hole, in turn, so every team counts from the same number of scores. The line-up shows who sits out which holes, and their cell on the card says so.",
      "The leaderboard ranks the teams by net to par; team v team wins holes. Tap a team for its card: the scores that counted are highlighted green, and the recap shows who counted on how many holes (the star goes to the player who carried the team).",
      "It also works as a Ryder Cup session: each match is one team from each side. At 3 v 3 or 4 v 4 each team plays as its own group; 2 v 2 shares a foursome.",
    ],
  },
  {
    q: "How does the Colosseum work?",
    keywords: "colosseum champion crown everyone plays everyone round robin all play all matches table standings three ball 3 ball",
    steps: [
      "Open Games, start a game, choose Match play, Individual, then Colosseum. Add the players and tee groups - there are no pairings to set.",
      "Everyone keeps their own card as usual (one marker per group can score the foursome). Every pair of players is a match: 8 players is 28 matches.",
      "A hole goes to the lower net score. Strokes are each player's own - full course handicap times the game's allowance, the same dots as on the card - not strokes off the lower handicap.",
      "1 point a win, half for a halve. The top of the table is Champion of the Colosseum (a tie on top shares the crown). Ties on points: the matches between the tied players, then holes up. Tap a name in the table for that player's matches, and a match for the hole-by-hole card.",
      "Under the scorecard, the leaderboard shows everyone's card net to par with your match against each of them; tap a player to see their card beside yours - gross and net, who won each hole, the running state, what you need from here and the strokes to come.",
      "Rounds post to each player's history like any own-ball game, and every match goes into head-to-head records.",
    ],
  },
  {
    q: "How do we play a Scramble?",
    keywords: "scramble team best shot shared scorecard team handicap usga custom",
    steps: [
      "Open Games, start a game, choose Match play, Team, then Scramble.",
      "Pick the team size (2, 3 or 4) and the team-handicap method; the Teams step balances the teams by handicap or lets you pick your own. Each team is named after its players; tap the name for a nickname.",
      "It's one leaderboard; with exactly two teams you can choose team v team instead.",
      "Team v team: who plays whom and who goes out together are set separately. Two teams of 2 share a group; bigger teams each go out in their own group, keep their own score and see the other team's as it comes in. The match counts the holes both teams have played.",
      "Strokes: on a leaderboard every team plays off its full team handicap. Team v team, the lower team plays off 0 and the other gets the difference on the hardest holes. In a Ryder Cup each match is worked out on its own. The card shows the working.",
      "The team chooses its best shot each time and plays from there. Record one score per team per hole.",
      "Completed shared-ball rounds appear in Rounds as team rounds, separately from individual handicap and stats.",
    ],
  },
  {
    q: "Can we organise a Ryder Cup?",
    keywords: "ryder cup competition event sessions schedule teams standings points final winner report replace substitute",
    steps: [
      "Open Games and select Ryder Cup to create a team event.",
      "Create the teams and schedule sessions, choosing their formats and match points.",
      "Create the linked session games and follow their match results and the overall team standings.",
      "You enter the points for each match; the app works out how many matches a session has from the two teams, then from the matchups. Remove takes a matchup away, and the session's matches and points follow.",
      "It becomes Final by itself when the schedule is locked and the last session's game has ended. The Cup's page then leads with the winner, the list says Final with the score, and every player is told once with their own record.",
      "The Ryder Cup report on the Cup's page has each player's record and points (tap a name for their matches) and the best pairs. While captains pick matchups, the list says who has already partnered or played whom.",
      "Someone can't make it? In the game, Manage Game, Players, Replace: pick a teammate and they take the same place - team, matchup, group and tee time - with their own handicap. It works until the first score.",
    ],
  },
  {
    q: "How do I finish or end the round?",
    keywords: "finish end close round complete post done over stop",
    steps: [
      "The organizer can end the game from the Setup tab.",
      "If your group has its own marker, use 'Finish my group' to lock and post that group's scores.",
      "Finishing posts each player's round to their Rounds tab and handicap.",
      "Missing scores are listed first. In match play, a score missing on a hole your group played loses that hole for the side without one (halved if neither side has a score).",
      "Ended early? A match with at least 9 holes played counts as it stands: 2 up after 14 is a 2 up win. With fewer than 9 holes there's no result, and in a Ryder Cup its points come out of the total. The end-game screen lists how each unfinished match will count.",
    ],
  },
  {
    q: "How do I see the results or leaderboard?",
    keywords: "results leaderboard standings winner score who winning rank position",
    steps: [
      "Open the game's Scorecard screen.",
      "The leaderboard or standings show at the top and update live as scores come in.",
    ],
  },
  {
    q: "How do I add a guest who isn't in the club?",
    keywords: "guest non member visitor add outsider friend stranger",
    steps: [
      "When creating the game, add a guest with their name and handicap index.",
      "Add guests before creating so teams and scoring start with the full field.",
    ],
  },
  {
    q: "How do I record putts and fairways?",
    keywords: "stats putts fairways gir greens penalties track detail record extra",
    steps: [
      "On the hole entry, expand the stats fields.",
      "Add putts, fairway hit, and penalties as you go.",
      "Stats are optional and don't affect the core score.",
    ],
  },
  {
    q: "How do I fix a score I entered wrong?",
    keywords: "fix wrong mistake edit correct change score re-enter undo wrong",
    steps: [
      "Open the same hole on the Scorecard.",
      "Re-enter the correct strokes; it overwrites the old value.",
      "If a marker is keeping score, ask them to fix it, or take over scoring.",
      "The game is over? The organizer or a club admin can still correct it: open the game, then tap 'Need to fix a score?'.",
    ],
  },
  {
    q: "What is the maximum score on a hole?",
    keywords: "max maximum net double bogey cap blow up triple highest limit",
    steps: [
      "For handicap, each hole is capped at net double bogey (par + 2 + your strokes on that hole).",
      "In stroke play you record every stroke with no cap, but your handicap still uses the net-double cap behind the scenes.",
    ],
  },
  {
    q: "How do I switch between my clubs?",
    keywords: "switch change club group society multiple active another which",
    steps: [
      "Use the club selector to pick the active club.",
      "Your dashboard and rounds always cover all of your groups together.",
    ],
  },
  {
    q: "What's the difference between split and carryover skins?",
    keywords: "skins split carryover carry over tie share pot difference half",
    steps: [
      "Carry over - a tied hole pushes its skin to the next, building the pot (works for any size field).",
      "Split - each hole is its own prize and a tie shares it evenly (best for up to 4 players).",
    ],
  },
  {
    q: "How do my games count toward my handicap?",
    keywords: "handicap post count round games index differential record toward affect",
    steps: [
      "When a round is finished or ended, it posts to your Rounds tab.",
      "The app uses your posted rounds (best 8 of the last 20) to compute your index.",
      "Each hole is capped at net double bogey for that calculation.",
    ],
  },
  {
    q: "How do I get a copy of my data?",
    keywords: "download export data csv excel spreadsheet my rounds email copy backup",
    steps: [
      "Open Profile and find Your data.",
      "Tap Email me my data — your rounds, holes and games arrive as three CSV files at the email on your account.",
      "They open in Excel or Google Sheets. Only your own data is included; nothing from Money. Once a day.",
    ],
  },
  {
    q: "Where can I see the games behind my head-to-head record?",
    keywords: "head to head record opponent partner match history won lost halved games",
    steps: [
      "Open Profile and find Head-to-head & partners.",
      "Tap an opponent or partner to list the matches behind the record — the result, date and course of each.",
      "Tap a match to open that game.",
    ],
  },
];

const STOP = new Set(
  "how do i to the a an and or my me you your is are it of get got can want need help with on for what where when which".split(" "),
);
function norm(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}
function scoreFaq(query: string, e: Faq): number {
  const q = norm(query);
  if (!q) return 0;
  const toks = q.split(" ").filter((t) => t.length > 1 && !STOP.has(t));
  const hay = norm(e.q + " " + e.keywords);
  const hayWords = hay.split(" ");
  let s = 0;
  for (const t of toks) {
    if (hay.includes(t)) s += 2;
    else if (hayWords.some((w) => w.length > 3 && (w.startsWith(t) || t.startsWith(w)))) s += 1;
  }
  if (norm(e.q).includes(q)) s += 3; // whole query is a substring of the question
  return s;
}

type Msg =
  | { role: "user"; text: string }
  | { role: "bot"; faq?: Faq; text?: string; related?: string[]; unanswered?: string };

export function HelpSearch({ onSendQuestion }: { onSendQuestion?: (q: string) => void }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [msgs]);

  const ask = (text: string) => {
    const query = text.trim();
    if (!query) return;
    const ranked = FAQ.map((e, i) => ({ i, score: scoreFaq(query, e) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score);
    const userMsg: Msg = { role: "user", text: query };
    let botMsg: Msg;
    if (ranked.length && ranked[0].score >= 2) {
      const best = FAQ[ranked[0].i];
      const related = ranked.slice(1, 4).filter((x) => x.score >= 2).map((x) => FAQ[x.i].q);
      botMsg = { role: "bot", faq: best, related };
    } else {
      botMsg = {
        role: "bot",
        text: "I couldn't find a clear answer to that. Try rephrasing, pick one of these, or send it to the team as a question:",
        related: FAQ.slice(0, 6).map((e) => e.q),
        unanswered: query,
      };
    }
    setMsgs((m) => [...m, userMsg, botMsg]);
    setInput("");
  };

  const starters = [
    "How do I create a game?",
    "How do I enter my scores?",
    "How does one person keep score for the group?",
    "How do I set my handicap?",
  ];

  const chip = (q: string, faded?: boolean) => (
    <button
      key={q}
      onClick={() => ask(q)}
      style={{
        background: faded ? "transparent" : C.green,
        color: faded ? C.cream : C.sage,
        border: `1px solid ${C.borderCard}`,
        borderRadius: 999,
        fontSize: 11.5,
        padding: "6px 11px",
        cursor: "pointer",
        textAlign: "left",
      }}
    >
      {q}
    </button>
  );

  return (
    <div style={{ background: C.greenLight, borderRadius: 14, padding: 16, marginTop: 12 }}>
      <div style={{ color: C.cream, fontFamily: "Georgia, serif", fontSize: 18, fontWeight: 700 }}>
        Ask &ldquo;how do I&hellip;&rdquo;
      </div>
      <div style={{ color: C.sage, fontSize: 12, marginTop: 4 }}>
        Type a question about using the app. Answers are built in &mdash; no internet needed.
      </div>

      <div
        ref={scrollRef}
        style={{ maxHeight: 380, overflowY: "auto", marginTop: 12, display: "flex", flexDirection: "column", gap: 10 }}
      >
        {msgs.length === 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "flex-start" }}>
            {starters.map((q) => chip(q))}
          </div>
        )}
        {msgs.map((m, i) =>
          m.role === "user" ? (
            <div
              key={i}
              style={{
                alignSelf: "flex-end",
                maxWidth: "85%",
                background: C.gold,
                color: C.green,
                borderRadius: "14px 14px 4px 14px",
                padding: "9px 13px",
                fontSize: 13,
                fontWeight: 500,
              }}
            >
              {m.text}
            </div>
          ) : (
            <div
              key={i}
              style={{
                alignSelf: "flex-start",
                maxWidth: "92%",
                background: C.greenLight,
                borderRadius: "14px 14px 14px 4px",
                padding: "11px 14px",
              }}
            >
              {m.faq ? (
                <>
                  <div style={{ color: C.cream, fontWeight: 800, fontSize: 13.5, marginBottom: 6 }}>{m.faq.q}</div>
                  <ol style={{ margin: 0, paddingLeft: 18, color: C.cream, fontSize: 12.8, lineHeight: 1.5 }}>
                    {m.faq.steps.map((s, j) => (
                      <li key={j} style={{ marginBottom: 3 }}>
                        {s}
                      </li>
                    ))}
                  </ol>
                </>
              ) : (
                <div style={{ color: C.cream, fontSize: 12.8, lineHeight: 1.5 }}>{m.text}</div>
              )}
              {m.unanswered && onSendQuestion && (
                <button
                  onClick={() => onSendQuestion(m.unanswered!)}
                  style={{ marginTop: 10, background: C.gold, color: C.green, border: "none", borderRadius: 999, fontSize: 12, fontWeight: 800, padding: "7px 13px", cursor: "pointer" }}
                >
                  Send &ldquo;{m.unanswered.length > 32 ? m.unanswered.slice(0, 32) + "\u2026" : m.unanswered}&rdquo; as a question &rarr;
                </button>
              )}
              {m.related && m.related.length > 0 && (
                <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 6, alignItems: "flex-start" }}>
                  <div style={{ color: C.sage, fontSize: 11, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase" }}>
                    Related
                  </div>
                  {m.related.map((q) => chip(q, true))}
                </div>
              )}
            </div>
          ),
        )}
      </div>

      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <input
          style={{ ...inputStyle, flex: 1 }}
          placeholder="e.g. how do I keep score for everyone?"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") ask(input);
          }}
        />
        <button onClick={() => ask(input)} style={{ ...btn(true), padding: "7px 16px" }}>
          Ask
        </button>
      </div>
    </div>
  );
}
