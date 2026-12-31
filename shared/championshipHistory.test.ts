import { describe, expect, it } from "vitest";
import { championshipHistory } from "./championshipHistory";
import type { HistoryGame, LeagueHistory } from "./leagueHistory";

const game = (season: string, week: number, a: string, b: string, scoreA: number, scoreB: number, label?: string): HistoryGame => ({
  season, week, kind: label ? "playoff" : "regular", label, a, b, scoreA, scoreB,
});
const history = {
  franchises: [{ id: "x", name: "Xs" }, { id: "y", name: "Ys" }],
  seasons: [
    { season: "2026", complete: false, championId: null, teams: [] },
    { season: "2025", complete: true, championId: "y", teams: [{ franchiseId: "y", name: "Old Ys" }] },
  ],
  games: [
    game("2025", 17, "y", "x", 150, 90, "Championship"),
    game("2026", 1, "x", "y", 120, 100),
    // The title game itself: ignored, so a report made afterwards reads the same.
    game("2026", 17, "x", "y", 200, 100, "Championship"),
  ],
} as unknown as LeagueHistory;

const side = (franchiseId: string, name: string, projected: number) => ({ franchiseId, name, seed: 1, projected });

describe("championship history", () => {
  const out = championshipHistory(history, { season: "2026", week: 17, a: side("x", "Xs", 130), b: side("y", "Ys", 110) });

  it("says what a win would mean for each side", () => {
    expect(out.stakes.map(s => s.headline)).toEqual(["A FIRST RING", "TITLE NO. 2"]);
    expect(out.stakes[0].detail).toContain("2-0");
    expect(out.stakes[1].detail).toContain("Champions in 2025");
  });

  it("reports records from before the title game", () => {
    expect(out.records.map(r => r.value)).toEqual(["150.0", "150.0", "2"]);
    expect(out.records[0].title).toContain("Old Ys");
    expect(out.records[2].detail).toContain("the most in league history");
  });

  it("leaves out the season wins record when one more win cannot reach it", () => {
    const long = { ...history, games: [...history.games, ...[1, 2, 3, 4].map(w => game("2025", w, "y", "x", 100, 90))] } as LeagueHistory;
    const res = championshipHistory(long, { season: "2026", week: 17, a: side("x", "Xs", 130), b: side("y", "Ys", 110) });
    expect(res.records.map(r => r.label)).not.toContain("MOST WINS IN A SEASON");
  });
});
