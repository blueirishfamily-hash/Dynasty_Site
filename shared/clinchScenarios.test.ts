import { describe, it, expect } from "vitest";
import { clinchScenarios } from "./clinchScenarios";

// 8 teams, 4 playoff spots, two weeks left.
const wins = [10, 9, 8, 7, 7, 5, 4, 2];
const input = {
  week: 13,
  playoffTeams: 4,
  teams: wins.map((w, i) => ({ rosterId: i + 1, wins: w, gamesLeft: 2 })),
  games: [[3, 5], [2, 6], [1, 4], [7, 8]] as Array<[number, number]>,
};
const team = (id: number) => clinchScenarios(input)!.teams.find((t) => t.rosterId === id)!;

describe("clinchScenarios", () => {
  it("marks teams already in or out", () => {
    expect(team(1).status).toBe("clinched");
    expect(team(7).status).toBe("eliminated");
  });

  it("lists each way to clinch", () => {
    expect(team(3).clinch).toEqual([[{ winner: 3, loser: 5 }]]);
    expect(team(2).clinch).toHaveLength(3);
    expect(team(2).clinch).toContainEqual([{ winner: 2, loser: 6 }]);
    expect(team(4).canClinch).toBe(false);
  });

  it("lists each way to be eliminated", () => {
    expect(team(6).eliminate).toHaveLength(3);
    expect(team(6).eliminate).toContainEqual([{ winner: 2, loser: 6 }]);
  });

  it("returns null without games this week", () => {
    expect(clinchScenarios({ ...input, games: [] })).toBeNull();
  });
});
