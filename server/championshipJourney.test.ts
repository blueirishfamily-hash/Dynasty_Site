import { describe, expect, it } from "vitest";
import { buildChampionshipJourney, type JourneyInput, type JourneyMatchup } from "./championshipJourney";

// Eight teams, 14 weeks: a lower roster id always scores more.
const ids = [1, 2, 3, 4, 5, 6, 7, 8];
const matchupsByWeek: Record<number, JourneyMatchup[]> = {};
for (let week = 1; week <= 16; week++) {
  matchupsByWeek[week] = ids.map((id, i) => ({
    roster_id: id,
    matchup_id: Math.floor(i / 2) + 1,
    points: 150 - id * 8 + (week % 3),
    starters: id === 1 && week >= 5 ? ["new"] : id === 2 ? ["kept"] : [],
    players_points: id === 1 ? { new: 12 } : id === 3 && week >= 5 ? { old: 5 } : {},
  }));
}
const tx = (leg: number, type: string, roster: number, add: string, drop: string | null) => ({
  week: leg,
  transaction: { type, status: "complete", created: leg, leg, adds: { [add]: roster }, drops: drop ? { [drop]: roster } : null },
});
const input: JourneyInput = {
  week: 17,
  playoffWeekStart: 15,
  playoffTeams: 6,
  medianGame: false,
  rosterIds: ids,
  finalists: [{ rosterId: 1, name: "Ones" }, { rosterId: 2, name: "Twos" }],
  matchupsByWeek,
  transactions: [tx(5, "waiver", 1, "new", "old"), tx(3, "trade", 2, "kept", null)],
  playerName: id => id.toUpperCase(),
  freeAgentPoints: () => 0,
};

describe("championship journey", () => {
  const out = buildChampionshipJourney(input)!;
  const [a, b] = out.sides;

  it("has one entry per regular season week", () => {
    expect(out.weeks).toHaveLength(14);
    for (const s of out.sides) for (const list of [s.scores, s.ranks, s.results, s.playoffs, s.title, s.vsAverage]) expect(list).toHaveLength(14);
  });

  it("ranks teams and follows their odds", () => {
    expect(a.ranks[13]).toBe(1);
    expect(a.results.every(r => r === "W")).toBe(true);
    expect(a.playoffs[13]).toBe(100);
    expect(a.title[13]).toBeGreaterThan(b.title[13]);
  });

  it("scores a pickup against the player dropped for him, and leaves trades out", () => {
    // Starts in weeks 5 to 16: 12 points each, less the 5 the dropped player scored for someone else.
    expect(a.moves).toEqual([{ week: 5, added: "NEW", dropped: "OLD", gain: 84, starts: 12 }]);
    expect(b.moves).toEqual([]);
  });

  it("is left out before there are two weeks of scores", () => {
    expect(buildChampionshipJourney({ ...input, week: 2 })).toBeNull();
  });
});
