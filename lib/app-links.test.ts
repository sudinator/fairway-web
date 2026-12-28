function eq(a: unknown, b: unknown, m: string) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); }
import { parseAppLink } from "./app-links";
// 210.10 — the links the app understands.
const club = "3f6c1a2e-8a4b-4c1d-9e2f-0a1b2c3d4e5f";
eq(parseAppLink(`/?tab=groups&club=${club}`), { cup: null, cupClub: null, tab: "groups", club, game: null, teeTime: null, wrapped: null, clubStory: null }, "an approved club: open Clubs WITH that club");
eq(parseAppLink(`/?club=${club}`).tab, "groups", "club= alone also opens Clubs");
eq(parseAppLink("/?tab=manage&manage=groups"), { cup: null, cupClub: null, tab: null, club: null, game: null, teeTime: null, wrapped: null, clubStory: null }, "the old link (0195 / 0199) is NOT understood — the reported bug");
eq(parseAppLink("/?tab=groups&club=not-an-id").club, null, "a malformed club id is ignored");
eq(parseAppLink("/?game=123456").game, "123456", "a game link still works");
eq(parseAppLink("/?tt=abc").teeTime, "abc", "a tee-time link still works");
eq(parseAppLink("/?wrapped=2026").wrapped, 2026, "a Season Wrapped link still works");
eq(parseAppLink(null).tab, null, "no link: nothing");
console.log("app-links tests passed");
// 212.168 — the club story link needs both the year and the club.
eq(parseAppLink(`/?clubstory=2026&club=${club}`).clubStory, 2026, "a club story link carries its year");
eq(parseAppLink(`/?clubstory=2026&club=${club}`).club, club, "and its club");
eq(parseAppLink("/?clubstory=1999").clubStory, null, "an out-of-range year is ignored");
// 212.199 — a Ryder Cup link opens Games on that Cup, in its club — not the Clubs tab.
const cupLink = parseAppLink(`/?cup=${club}&club=${club}`);
eq([cupLink.tab, cupLink.cup, cupLink.cupClub, cupLink.club], ["games", club, club, null], "a Cup link");
eq(parseAppLink("/?cup=nope").cup, null, "a malformed Cup id is ignored");
