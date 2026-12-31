/** "What a win means" and "records within reach" for the championship edition, from league history. */
import type { HistoryGame, LeagueHistory } from "./leagueHistory";
import type { ChampionshipSection } from "./playoffReport";

export interface Finalist {
  franchiseId: string;
  name: string;
  seed: number;
  projected: number;
}

export interface TitleGameContext {
  season: string;
  /** The title game's week. Games from this week on are ignored, so a report made afterwards reads the same. */
  week: number;
  a: Finalist;
  b: Finalist;
}

export function championshipHistory(history: LeagueHistory, ctx: TitleGameContext): Pick<ChampionshipSection, "stakes" | "records"> {
  const games = history.games.filter(
    g => g.kind !== "consolation" && !(g.season === ctx.season && g.week >= ctx.week) && (g.scoreA > 0 || g.scoreB > 0),
  );
  const past = history.seasons.filter(s => s.season !== ctx.season && s.complete && s.championId);
  const nameIn = (season: string, id: string) =>
    history.seasons.find(s => s.season === season)?.teams.find(t => t.franchiseId === id)?.name ??
    history.franchises.find(f => f.id === id)?.name ??
    "Unknown";

  // Wins (regular season and playoffs) and losses per franchise per season.
  const tally = new Map<string, { season: string; id: string; w: number; l: number }>();
  const row = (season: string, id: string) => {
    const key = `${season}|${id}`;
    let r = tally.get(key);
    if (!r) tally.set(key, (r = { season, id, w: 0, l: 0 }));
    return r;
  };
  for (const g of games) {
    if (g.scoreA === g.scoreB) continue;
    const aWon = g.scoreA > g.scoreB;
    row(g.season, aWon ? g.a : g.b).w++;
    row(g.season, aWon ? g.b : g.a).l++;
  }

  const finalists = [ctx.a, ctx.b];
  const stakes = finalists.map(f => {
    const years = past.filter(s => s.championId === f.franchiseId).map(s => s.season).sort((x, y) => Number(y) - Number(x));
    const now = row(ctx.season, f.franchiseId);
    const after = `${now.w + 1}-${now.l}`;
    if (!years.length) {
      const span = past.length === 1 ? "the last completed season" : `the last ${past.length} completed seasons`;
      return {
        team: f.name,
        headline: "A FIRST RING",
        detail: `${past.length ? `No title in ${span}. ` : "The first title this league has on record. "}A win would finish the year ${after} from the No. ${f.seed} seed.`,
      };
    }
    return {
      team: f.name,
      headline: `TITLE NO. ${years.length + 1}`,
      detail: `Champions in ${years.join(", ")}. A win would finish the year ${after} from the No. ${f.seed} seed.`,
    };
  });

  const records: ChampionshipSection["records"] = [];
  const sides = (list: HistoryGame[]) =>
    list.flatMap(g => [
      { id: g.a, season: g.season, week: g.week, score: g.scoreA },
      { id: g.b, season: g.season, week: g.week, score: g.scoreB },
    ]);
  const top = (list: HistoryGame[]) => sides(list).sort((x, y) => y.score - x.score)[0];

  const high = top(games);
  if (high) {
    const best = ctx.a.projected >= ctx.b.projected ? ctx.a : ctx.b;
    const gap = high.score - best.projected;
    records.push({
      label: "SINGLE WEEK HIGH SCORE",
      title: `Record: ${high.score.toFixed(1)}, ${nameIn(high.season, high.id)}, ${high.season} Week ${high.week}`,
      detail: gap > 0 ? `Needs a score ${gap.toFixed(1)} above the ${best.name} projection.` : `${best.name} are projected high enough to break it.`,
      value: high.score.toFixed(1),
    });
  }

  const final = top(games.filter(g => g.label === "Championship"));
  if (final) {
    const need = (f: Finalist) =>
      final.score > f.projected ? `${f.name} need ${(final.score - f.projected).toFixed(1)} more than projected` : `${f.name} are projected to pass it`;
    records.push({
      label: "TITLE GAME HIGH SCORE",
      title: `Record: ${final.score.toFixed(1)}, ${nameIn(final.season, final.id)}, ${final.season}`,
      detail: final.score <= Math.min(ctx.a.projected, ctx.b.projected) ? "Both sides are projected to pass it." : `${need(ctx.a)}; ${need(ctx.b)}.`,
      value: final.score.toFixed(1),
    });
  }

  const leader = finalists
    .map(f => ({ f, w: row(ctx.season, f.franchiseId).w }))
    .sort((x, y) => y.w - x.w)[0];
  const record = Array.from(tally.values())
    .filter(r => !(r.season === ctx.season && r.id === leader.f.franchiseId))
    .sort((x, y) => y.w - x.w || Number(y.season) - Number(x.season))[0];
  const next = leader.w + 1;
  const holder = record ? `${nameIn(record.season, record.id)} in ${record.season}` : "";
  // Left out when one more win cannot reach the record.
  if (!record || next >= record.w) {
    records.push({
      label: "MOST WINS IN A SEASON",
      title: `${leader.f.name} have ${leader.w}, playoffs included`,
      detail: !record || next > record.w
        ? `A win makes it ${next}, the most in league history.`
        : `A win makes it ${next} and ties ${holder}.`,
      value: String(next),
    });
  }

  return { stakes, records };
}
