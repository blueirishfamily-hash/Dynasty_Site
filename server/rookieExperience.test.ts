import { describe, it, expect } from "vitest";
import { isRookieInSeason } from "./rookieExperience";

describe("isRookieInSeason", () => {
  it("treats years_exp 0 as the current-season rookie class", () => {
    expect(isRookieInSeason(0, 2026, 2026)).toBe(true);
    expect(isRookieInSeason(1, 2026, 2026)).toBe(false);
  });
  it("treats last season's rookies as years_exp 1 now", () => {
    expect(isRookieInSeason(1, 2025, 2026)).toBe(true);
    expect(isRookieInSeason(0, 2025, 2026)).toBe(false);
  });
  it("never counts a player as a rookie in two seasons", () => {
    const seasons = [2024, 2025, 2026];
    expect(seasons.filter((s) => isRookieInSeason("1", s, "2026"))).toEqual([2025]);
  });
  it("rejects missing data", () => {
    expect(isRookieInSeason(undefined, 2025, 2026)).toBe(false);
    expect(isRookieInSeason(null, 2025, 2026)).toBe(false);
  });
});
