import { describe, expect, it } from "vitest";
import { buildWeeklyReport, type ReportInput, type ReportPlayer, type ReportTeam } from "./weeklyReport";
import type { SleeperMatchup } from "./sleeper";
import type { RawBracketGame } from "../shared/playoffReport";

// Six playoff teams (roster id = seed) plus two that missed. Each roster has one QB and one RB.
const ids = [1, 2, 3, 4, 5, 6, 7, 8];
const teams: ReportTeam[] = ids.map(id => ({
  rosterId: id,
  name: `Team ${id}`,
  initials: `T${id}`,
  avatar: null,
  playerIds: [`q${id}`, `r${id}`],
}));
const players: Record<string, ReportPlayer> = {};
ids.forEach(id => {
  players[`q${id}`] = { id: `q${id}`, name: `QB ${id}`, position: "QB", team: "AAA", injuryStatus: null };
  players[`r${id}`] = { id: `r${id}`, name: `RB ${id}`, position: "RB", team: "BBB", injuryStatus: null };
});

const entry = (rid: number, matchupId: number, pts: number): SleeperMatchup => ({
  roster_id: rid,
  matchup_id: matchupId,
  points: pts,
  starters: [`q${rid}`, `r${rid}`],
  starters_points: [pts * 0.6, pts * 0.4],
  players: [`q${rid}`, `r${rid}`],
  players_points: { [`q${rid}`]: pts * 0.6, [`r${rid}`]: pts * 0.4 },
});

// Stronger teams have lower ids so the seeds match the strength.
const score = (rid: number) => 140 - rid * 4;
const week = (pairs: Array<[number, number]>, extra: Array<[number, number]> = []): SleeperMatchup[] =>
  [...pairs, ...extra].flatMap(([a, b], i) => [entry(a, i + 1, score(a)), entry(b, i + 1, score(b))]);

const matchupsByWeek: Record<number, SleeperMatchup[]> = {};
// Scores wobble from week to week so every team has some variance.
for (let w = 1; w <= 14; w++) {
  const wobble = (w % 3) * 6;
  matchupsByWeek[w] = [[1, 2], [3, 4], [5, 6], [7, 8]].flatMap(([a, b], i) => [entry(a, i + 1, score(a) + wobble), entry(b, i + 1, score(b) + wobble)]);
}
// Round 1 (week 15): 3v6 and 4v5, with the byes and the two eliminated teams playing on the side.
matchupsByWeek[15] = [
  entry(3, 1, 0), entry(6, 1, 0), entry(4, 2, 0), entry(5, 2, 0), entry(1, 3, 0), entry(2, 4, 0), entry(7, 5, 0), entry(8, 5, 0),
].map(m => m);

const bracket: RawBracketGame[] = [
  { r: 1, m: 1, t1: 3, t2: 6, w: null, l: null },
  { r: 1, m: 2, t1: 4, t2: 5, w: null, l: null },
  { r: 2, m: 3, t1: 1, t2: null, t2_from: { w: 2 }, w: null, l: null },
  { r: 2, m: 4, t1: 2, t2: null, t2_from: { w: 1 }, w: null, l: null },
  { r: 3, m: 5, t1: null, t2: null, t1_from: { w: 3 }, t2_from: { w: 4 }, w: null, l: null, p: 1 },
  { r: 3, m: 6, t1: null, t2: null, t1_from: { l: 3 }, t2_from: { l: 4 }, w: null, l: null, p: 3 },
];

const base = (reportWeek: number, br: RawBracketGame[]): ReportInput => ({
  week: reportWeek,
  season: "2026",
  leagueName: "Test League",
  rosterPositions: ["QB", "RB", "BN"],
  teams,
  matchupsByWeek,
  players,
  byeTeams: [],
  playoff: { playoffWeekStart: 15, playoffTeams: 6, bracket: br, seedOrder: [1, 2, 3, 4, 5, 6, 7, 8] },
});

describe("playoff edition of the weekly report", () => {
  it("round 1 previews only the wild card games and builds the bracket picture", () => {
    const report = buildWeeklyReport(base(15, bracket));
    const p = report.playoff!;
    expect(p.kind).toBe("round1");
    // Only 3v6 and 4v5: no bye teams, no consolation game.
    expect(report.preview.matchups).toHaveLength(2);
    expect(p.games.map(g => g.tag)).toEqual(["WILD CARD | 3 v 6", "WILD CARD | 4 v 5"]);
    expect(p.byes.map(b => b.seed)).toEqual([1, 2]);
    expect(p.teamsLeft).toBe(6);
    expect(p.recap).toBeNull();
    // Higher seed is on the left and favored.
    expect(p.games[0].a.seed).toBe(3);
    expect(p.games[0].probA).toBeGreaterThan(0.5);
    // Title odds cover the six teams and add up.
    expect(p.odds).toHaveLength(6);
    expect(p.odds.reduce((t, o) => t + o.title, 0)).toBeCloseTo(100, 4);
    expect(p.odds[0].team.seed).toBe(1);
    expect(p.odds.find(o => o.team.seed === 1)!.semis).toBeCloseTo(100, 4);
    expect(p.byeRoots).toHaveLength(2);
    expect(p.swings.length).toBe(4);
    for (const s of p.swings) expect(s.ifWin).toBeGreaterThanOrEqual(s.now);
    expect(p.stages.map(s => s.state)).toEqual(["current", "future", "future"]);
    expect(p.intro).toContain("Week 14 settled the bracket");
  });

  it("falls back to a projected bracket when Sleeper has not published one", () => {
    const report = buildWeeklyReport(base(15, []));
    expect(report.playoff!.games.map(g => g.tag)).toEqual(["WILD CARD | 4 v 5", "WILD CARD | 3 v 6"]);
  });

  it("semifinals recap round 1 and name the teams whose seasons ended", () => {
    const played = bracket.map(g => (g.m === 1 ? { ...g, w: 3, l: 6 } : g.m === 2 ? { ...g, w: 5, l: 4 } : g));
    matchupsByWeek[15] = [entry(3, 1, 131.2), entry(6, 1, 118.4), entry(5, 2, 127.8), entry(4, 2, 122.1)];
    const filled = { ...matchupsByWeek, 16: [entry(1, 1, 0), entry(5, 1, 0), entry(2, 2, 0), entry(3, 2, 0)] };
    const report = buildWeeklyReport({ ...base(16, played), matchupsByWeek: filled });
    const p = report.playoff!;
    expect(p.kind).toBe("semis");
    expect(p.games.map(g => g.tag)).toEqual(["SEMIFINAL A | 1 v 5", "SEMIFINAL B | 2 v 3"]);
    expect(p.teamsLeft).toBe(4);
    expect(p.recap!.results.map(r => [r.winner.seed, r.loser.seed])).toEqual([[3, 6], [5, 4]]);
    expect(p.recap!.results.every(r => r.eliminated)).toBe(true);
    expect(p.recap!.highScore).toBe(131.2);
    expect(p.eliminated.map(e => e.team.seed).sort()).toEqual([4, 6]);
    // Eliminated teams carry no title odds; the four left do, and movement is reported.
    expect(p.odds.map(o => o.team.seed).sort()).toEqual([1, 2, 3, 5]);
    expect(p.odds.every(o => o.prevTitle !== null)).toBe(true);
    expect(p.intro).toContain("Four teams are left");
  });

  it("the final previews the title game and the third place game", () => {
    const played = bracket.map(g =>
      g.m === 1 ? { ...g, w: 3, l: 6 } : g.m === 2 ? { ...g, w: 5, l: 4 } : g.m === 3 ? { ...g, w: 1, l: 5 } : g.m === 4 ? { ...g, w: 3, l: 2 } : g,
    );
    // Seed 3 won twice in this made-up bracket (game 4 pairs roster 2 with the round 1 winner of game 1).
    const withLosers = played.map(g =>
      g.m === 5 ? { ...g, t1_from: { w: 3 }, t2_from: { w: 4 } } : g,
    );
    const mw = {
      ...matchupsByWeek,
      16: [entry(1, 1, 140), entry(5, 1, 120), entry(2, 2, 100), entry(3, 2, 150)],
      17: [entry(1, 1, 0), entry(3, 1, 0), entry(5, 2, 0), entry(2, 2, 0)],
    };
    const report = buildWeeklyReport({ ...base(17, withLosers), matchupsByWeek: mw });
    const p = report.playoff!;
    expect(p.kind).toBe("final");
    expect(p.games.map(g => g.tag)).toEqual(["TITLE GAME | 1 v 3"]);
    expect(p.games[0].positions?.map(x => x.pos)).toEqual(["QB", "RB"]);
    expect(p.thirdPlace?.tag).toBe("THIRD PLACE GAME | 2 v 5");
    const c = p.championship!;
    expect(c.road.map(r => r.name)).toEqual(["Team 1", "Team 3"]);
    expect(c.road[0].record).toBe("14-0");
    expect(c.road.map(r => r.semifinal)).toEqual([140, 150]);
    expect(c.injury).toBeNull();
    expect(p.eliminated).toHaveLength(0); // semifinal losers play for third, so their seasons are not over
    expect(p.odds.map(o => o.team.seed).sort()).toEqual([1, 3]);
    expect(p.odds[0].title + p.odds[1].title).toBeCloseTo(100, 4);
  });

  it("is absent outside the playoff weeks", () => {
    const report = buildWeeklyReport(base(14, bracket));
    expect(report.playoff).toBeUndefined();
    // And a plain report without playoff input is unchanged in shape.
    const plain = buildWeeklyReport({ ...base(14, bracket), playoff: undefined });
    expect(plain.playoff).toBeUndefined();
  });
});
