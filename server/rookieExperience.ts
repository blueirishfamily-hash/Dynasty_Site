// Sleeper's years_exp is a snapshot of "now": it counts NFL seasons completed as of the current season.
// A rookie of season S therefore has years_exp === currentSeason - S (0 for the current class,
// 1 for last season's class, and so on). Works for any league, with or without a rookie draft.

export function isRookieInSeason(
  yearsExp: unknown,
  scoredSeason: number | string,
  currentSeason: number | string,
): boolean {
  if (yearsExp === undefined || yearsExp === null || yearsExp === "") return false;
  const exp = typeof yearsExp === "string" ? parseInt(yearsExp, 10) : Number(yearsExp);
  const scored = Number(scoredSeason);
  const current = Number(currentSeason);
  if (![exp, scored, current].every(Number.isFinite)) return false;
  return exp === current - scored;
}
