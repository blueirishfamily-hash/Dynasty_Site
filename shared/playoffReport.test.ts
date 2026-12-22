import { describe, expect, it } from "vitest";
import {
  oddsText,
  fillBracketResults, parseBracket,
  playoffStage,
  projectBracket,
  simulateBracket,
  titleOddsIfWins,
  type RawBracketGame,
  type SimStrength,
} from "./playoffReport";

// Six teams, roster id = seed * 10. Seeds 1 and 2 have byes.
const sleeper6: RawBracketGame[] = [
  { r: 1, m: 1, t1: 30, t2: 60, w: null, l: null },
  { r: 1, m: 2, t1: 40, t2: 50, w: null, l: null },
  { r: 2, m: 3, t1: 10, t2: null, t2_from: { w: 2 }, w: null, l: null },
  { r: 2, m: 4, t1: 20, t2: null, t2_from: { w: 1 }, w: null, l: null },
  { r: 3, m: 5, t1: null, t2: null, t1_from: { w: 3 }, t2_from: { w: 4 }, w: null, l: null, p: 1 },
  { r: 3, m: 6, t1: null, t2: null, t1_from: { l: 3 }, t2_from: { l: 4 }, w: null, l: null, p: 3 },
  { r: 3, m: 7, t1: null, t2: null, t1_from: { l: 1 }, t2_from: { l: 2 }, w: null, l: null, p: 5 },
];
const seeds6 = new Map([10, 20, 30, 40, 50, 60].map((rid, i) => [rid, i + 1] as const));

describe("parseBracket", () => {
  it("keeps the title bracket, finds the third place game, drops 5th place", () => {
    const b = parseBracket(sleeper6, seeds6);
    expect(b.main.map(g => g.id)).toEqual([1, 2, 3, 4, 5]);
    expect(b.thirdPlace?.id).toBe(6);
    expect(b.rounds).toBe(3);
    expect(b.main.find(g => g.id === 3)?.bFrom).toBe(2);
  });

  it("drops an untagged 7th place game between the two worst round 1 losers", () => {
    const raw: RawBracketGame[] = [
      { r: 1, m: 1, t1: 20, t2: 70, w: 20, l: 70 },
      { r: 1, m: 2, t1: 30, t2: 60, w: 30, l: 60 },
      { r: 1, m: 3, t1: 40, t2: 50, w: 40, l: 50 },
      { r: 2, m: 4, t1: 10, t2: null, t2_from: { w: 3 }, w: null, l: null },
      { r: 2, m: 5, t1: null, t2: null, t1_from: { w: 1 }, t2_from: { w: 2 }, w: null, l: null },
      { r: 3, m: 6, t1: null, t2: null, t1_from: { w: 4 }, t2_from: { w: 5 }, w: null, l: null, p: 1 },
      { r: 2, m: 7, t1: 70, t2: 60, w: null, l: null },
    ];
    const seeds = new Map([10, 20, 30, 40, 50, 60, 70].map((rid, i) => [rid, i + 1] as const));
    const b = parseBracket(raw, seeds);
    expect(b.main.map(g => g.id)).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe("projectBracket", () => {
  it("gives the top two seeds a bye in a six team field", () => {
    const b = projectBracket([10, 20, 30, 40, 50, 60], 6);
    expect(b.rounds).toBe(3);
    const r1 = b.main.filter(g => g.round === 1);
    // Seed 1 meets the 4 v 5 winner, seed 2 the 3 v 6 winner.
    expect(r1.map(g => [g.a, g.b])).toEqual([
      [40, 50],
      [30, 60],
    ]);
    const r2 = b.main.filter(g => g.round === 2);
    expect(r2).toHaveLength(2);
    expect(r2.some(g => g.a === 10 || g.b === 10)).toBe(true);
  });

  it("gives only the top seed a bye in a seven team field", () => {
    const b = projectBracket([1, 2, 3, 4, 5, 6, 7], 7);
    expect(b.main.filter(g => g.round === 1)).toHaveLength(3);
    expect(b.main.filter(g => g.round === 2)).toHaveLength(2);
    expect(b.main.filter(g => g.round === 3)).toHaveLength(1);
    const withBye = b.main.filter(g => g.round === 2).flatMap(g => [g.a, g.b]).filter(x => x != null);
    expect(withBye).toEqual([1]);
  });

  it("handles a four team field", () => {
    const b = projectBracket([1, 2, 3, 4], 4);
    expect(b.rounds).toBe(2);
    expect(b.main.filter(g => g.round === 1).map(g => [g.a, g.b])).toEqual([
      [1, 4],
      [2, 3],
    ]);
  });
});

describe("playoffStage", () => {
  it("labels rounds from the end of the bracket", () => {
    expect(playoffStage(15, 15, 3)).toEqual({ kind: "round1", roundNo: 1 });
    expect(playoffStage(16, 15, 3)).toEqual({ kind: "semis", roundNo: 2 });
    expect(playoffStage(17, 15, 3)).toEqual({ kind: "final", roundNo: 3 });
  });
  it("is null outside the playoffs", () => {
    expect(playoffStage(14, 15, 3)).toBeNull();
    expect(playoffStage(18, 15, 3)).toBeNull();
    expect(playoffStage(15, 15, 0)).toBeNull();
  });
});

describe("simulateBracket", () => {
  const main = parseBracket(sleeper6, seeds6).main;
  const strong = (m: number): SimStrength => ({ mean: m, variance: 400 });
  const strengths = new Map<number, SimStrength>([
    [10, strong(130)],
    [20, strong(125)],
    [30, strong(120)],
    [40, strong(118)],
    [50, strong(118)],
    [60, strong(105)],
  ]);

  it("title odds add up to one and favor the stronger, rested teams", () => {
    const r = simulateBracket(main, strengths, { sims: 6000 });
    const total = [...r.title.values()].reduce((a, b) => a + b, 0);
    expect(total).toBeCloseTo(1, 6);
    expect(r.title.get(10)!).toBeGreaterThan(r.title.get(60)!);
    expect(r.reach.get(10)![0]).toBe(0); // bye: never plays round 1
    expect(r.reach.get(10)![1]).toBe(1); // but is always in round 2
    expect(r.reach.get(30)![0]).toBe(1);
  });

  it("is repeatable", () => {
    const a = simulateBracket(main, strengths, { sims: 2000 });
    const b = simulateBracket(main, strengths, { sims: 2000 });
    expect(a.title.get(10)).toBe(b.title.get(10));
  });

  it("respects finished games and what-if wins", () => {
    const decided = main.map(g => (g.id === 1 ? { ...g, winner: 60, loser: 30 } : g));
    const r = simulateBracket(decided, strengths, { sims: 3000 });
    expect(r.reach.get(30)![1]).toBe(0);
    expect(r.reach.get(60)![1]).toBeGreaterThan(0);
    const w = titleOddsIfWins(main, strengths, 2, 40, { sims: 3000 });
    expect(w.reach.get(40)![1]).toBe(1);
    expect(w.reach.get(50)![1]).toBe(0);
  });
});

describe("oddsText", () => {
  it("never rounds a live chance to 0 or 100", () => {
    expect(oddsText(0.004)).toBe("<1%");
    expect(oddsText(0.996)).toBe(">99%");
    expect(oddsText(0.31)).toBe("31%");
    expect(oddsText(1)).toBe("100%");
    expect(oddsText(0)).toBe("0%");
  });
});

describe("fillBracketResults", () => {
  const raw = [
    { r: 1, m: 1, t1: 3, t2: 4, w: null, l: null },
    { r: 2, m: 2, t1: 1, t2: null, w: null, l: null, t2_from: { w: 1 } },
  ];
  const seeds = new Map([[1, 1], [3, 2], [4, 3]]);
  const points = { 15: new Map([[3, 90], [4, 100]]), 16: new Map([[1, 0], [4, 0]]) };

  it("decides a scored round Sleeper has not posted, and moves the winner on", () => {
    const [first, second] = fillBracketResults(raw, points, 15, 15, seeds);
    expect([first.w, first.l]).toEqual([4, 3]);
    expect([second.t2, second.w]).toEqual([4, null]);
  });

  it("leaves a week that is not finished alone", () => {
    expect(fillBracketResults(raw, points, 15, 14, seeds)[0].w).toBeNull();
  });
});
