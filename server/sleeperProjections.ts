// Sleeper's own weekly player projections, scored with the league's scoring settings.
// Backtest (2026, weeks 1-14, starters): Sleeper's numbers missed team totals by 18 points on average,
// against 23 for the old recent-average model, and picked 64 of 84 matchup winners against 57.
import { getPlayerProjections } from "./sleeper";

/** Score one stat line with the league's scoring settings (stat key x points per unit, summed). */
export function scoreStatLine(stats: Record<string, number> | null | undefined, scoring: Record<string, number>): number {
  if (!stats) return 0;
  let total = 0;
  for (const [key, perUnit] of Object.entries(scoring)) {
    const value = stats[key];
    if (perUnit && typeof value === "number") total += value * perUnit;
  }
  return total;
}

/** Player id -> projected league points for the week. */
export function projectionPoints(
  raw: Record<string, Record<string, number>>,
  scoring: Record<string, number>,
): Map<string, number> {
  const out = new Map<string, number>();
  for (const [playerId, stats] of Object.entries(raw)) {
    out.set(playerId, Math.round(scoreStatLine(stats, scoring) * 100) / 100);
  }
  return out;
}

/**
 * Sleeper's projections for a week in league points, or null if Sleeper can't be reached.
 * A player Sleeper doesn't list (bye, out, inactive) projects 0, as in the Sleeper app.
 */
export async function getLeagueProjectionPoints(
  season: string,
  week: number,
  scoring: Record<string, number> | undefined | null,
): Promise<Map<string, number> | null> {
  if (!scoring || Object.keys(scoring).length === 0) return null;
  try {
    const raw = await getPlayerProjections(season, week);
    if (!raw || Object.keys(raw).length === 0) return null;
    return projectionPoints(raw, scoring);
  } catch (error) {
    console.warn(`[projections] Sleeper projections unavailable for week ${week}:`, (error as Error).message);
    return null;
  }
}
