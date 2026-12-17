import { describe, expect, it, vi } from "vitest";
import { projectionPoints, scoreStatLine } from "./sleeperProjections";

// The scoring helpers are pure; keep the Sleeper network client out of the test.
vi.mock("./sleeper", () => ({ getPlayerProjections: vi.fn() }));

const scoring = { pass_yd: 0.04, pass_td: 4, pass_int: -1, rec: 0.5, rec_yd: 0.1, bonus_rec_te: 0.5, rush_att: 0.2 };

describe("scoreStatLine", () => {
  it("scores a stat line with the league's scoring settings", () => {
    const pts = scoreStatLine({ pass_yd: 285, pass_td: 2, pass_int: 1, rush_att: 3 }, scoring);
    expect(pts).toBeCloseTo(285 * 0.04 + 8 - 1 + 0.6, 6);
  });

  it("ignores stats the league does not score and zero-point settings", () => {
    expect(scoreStatLine({ gp: 1, adp_dd_ppr: 40, rec: 4 }, { ...scoring, fum: 0 })).toBeCloseTo(2, 6);
  });

  it("is 0 for a missing stat line", () => {
    expect(scoreStatLine(null, scoring)).toBe(0);
  });
});

describe("projectionPoints", () => {
  it("maps each player to league points, and players with no stats to 0", () => {
    const m = projectionPoints({ a: { rec: 6, rec_yd: 70, bonus_rec_te: 0.5 }, b: { adp_dd_ppr: 1000 } }, scoring);
    expect(m.get("a")).toBeCloseTo(3 + 7 + 0.25, 2);
    expect(m.get("b")).toBe(0);
    expect(m.has("c")).toBe(false);
  });
});
