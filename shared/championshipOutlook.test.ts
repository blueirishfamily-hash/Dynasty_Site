import { describe, expect, it } from "vitest";
import { summarizeChampionshipOutlook } from "./championshipOutlook";
import type { PlayoffSection } from "./playoffReport";

const team = (rosterId: number, seed: number, name: string) => ({ rosterId, name, initials: name[0], avatar: null, seed, record: "8-6", pointsFor: 1500 });
const odds = (rosterId: number, seed: number, name: string, bye: boolean, final: number, title: number) => ({
  team: team(rosterId, seed, name), bye, semis: bye ? 100 : 50, final, title, prevTitle: null,
});

describe("summarizeChampionshipOutlook", () => {
  it("is inactive with no playoff data", () => {
    expect(summarizeChampionshipOutlook(null, 6)).toEqual({ active: false, teams: [] });
  });

  it("lists the teams still alive by title odds, with reach-final and title chances", () => {
    const section = {
      kind: "round1",
      stageLabel: "ROUND 1 | WILD CARD WEEKEND",
      odds: [odds(3, 3, "Three", false, 20, 11), odds(1, 1, "One", true, 68, 48), odds(2, 2, "Two", false, 39, 14)],
    } as unknown as PlayoffSection;
    const out = summarizeChampionshipOutlook(section, 7);
    expect(out.active).toBe(true);
    expect(out.teams.map(t => t.name)).toEqual(["One", "Two", "Three"]);
    expect(out.teams[0]).toMatchObject({ rosterId: 1, bye: true, reachFinal: 68, title: 48 });
    expect(out.champion).toBeNull();
    expect(out.playoffTeams).toBe(7);
  });

  it("names the champion once one team has all the title odds", () => {
    const section = { kind: "final", stageLabel: "CHAMPIONSHIP", odds: [odds(1, 1, "One", false, 100, 100)] } as unknown as PlayoffSection;
    expect(summarizeChampionshipOutlook(section, 6).champion).toEqual({ rosterId: 1, name: "One" });
  });
});
