// The two finalists' seasons for the championship edition: standings, points, results, odds and roster moves.
// Pure functions (no network, no database) so they can be unit tested.
import type { ChampionshipJourney, JourneyMove, JourneySide } from "../shared/playoffReport";
import { projectBracket, simulateBracket, type SimStrength } from "../shared/playoffReport";
import { simulateOutlook, type OutlookSchedule } from "./playoffOutlook";

export interface JourneyMatchup {
  roster_id: number;
  matchup_id?: number | null;
  points?: number | null;
  custom_points?: number | null;
  starters?: string[] | null;
  players_points?: Record<string, number> | null;
}

export interface JourneyTransaction {
  type: string;
  status: string;
  created: number;
  leg?: number;
  adds: Record<string, number> | null;
  drops: Record<string, number> | null;
}

export interface JourneyInput {
  /** The report's week (the title game). Only earlier weeks are used. */
  week: number;
  playoffWeekStart: number;
  playoffTeams: number;
  /** True when the league also plays every team against the weekly median. */
  medianGame: boolean;
  rosterIds: number[];
  finalists: [{ rosterId: number; name: string }, { rosterId: number; name: string }];
  matchupsByWeek: Record<number, JourneyMatchup[]>;
  transactions: Array<{ week: number; transaction: JourneyTransaction }>;
  playerName: (id: string) => string;
  /** A player's league points in a week when no roster held him. */
  freeAgentPoints: (id: string, week: number) => number;
}

/** Adds and drops must be made before this week to count. */
export const MOVE_CUTOFF_WEEK = 15;
/** How many games of league-average scoring each team starts with, so early weeks do not swing the odds wildly. */
const PRIOR_GAMES = 3;

const pointsOf = (m: JourneyMatchup) => m.custom_points ?? m.points ?? 0;
const round1 = (n: number) => Math.round(n * 10) / 10;

interface Week {
  week: number;
  scores: Map<number, number>;
  pairs: Array<[number, number]>;
}

export function buildChampionshipJourney(input: JourneyInput): ChampionshipJourney | null {
  const { rosterIds, playoffTeams } = input;
  const lastRegular = input.playoffWeekStart - 1;
  const schedule: OutlookSchedule = {};
  const weeks: Week[] = [];
  for (let w = 1; w <= lastRegular; w++) {
    const list = input.matchupsByWeek[w] ?? [];
    const groups = new Map<number, number[]>();
    for (const m of list) {
      if (m.matchup_id == null) continue;
      groups.set(m.matchup_id, [...(groups.get(m.matchup_id) ?? []), m.roster_id]);
    }
    schedule[w] = Array.from(groups.values()).filter(g => g.length === 2) as Array<[number, number]>;
    const scores = new Map(list.map(m => [m.roster_id, pointsOf(m)] as const));
    if (w < input.week && Array.from(scores.values()).some(v => v > 0)) weeks.push({ week: w, scores, pairs: schedule[w] });
  }
  if (weeks.length < 2) return null;

  const wins = new Map(rosterIds.map(id => [id, 0]));
  const pf = new Map(rosterIds.map(id => [id, 0]));
  const scored = new Map(rosterIds.map(id => [id, [] as number[]]));
  const beaten = new Map<string, number>();
  const add = (map: Map<number, number>, id: number, v: number) => map.set(id, (map.get(id) ?? 0) + v);
  const sides = input.finalists.map(
    f => ({ name: f.name, average: 0, scores: [], vsAverage: [], results: [], ranks: [], playoffs: [], title: [], moves: [] }) as JourneySide,
  ) as [JourneySide, JourneySide];

  weeks.forEach((wk, k) => {
    for (const id of rosterIds) {
      const v = wk.scores.get(id) ?? 0;
      add(pf, id, v);
      scored.get(id)!.push(v);
    }
    const results = new Map<number, "W" | "L" | "T">();
    for (const [a, b] of wk.pairs) {
      const x = wk.scores.get(a) ?? 0;
      const y = wk.scores.get(b) ?? 0;
      results.set(a, x > y ? "W" : x < y ? "L" : "T");
      results.set(b, y > x ? "W" : y < x ? "L" : "T");
      if (x === y) {
        add(wins, a, 0.5);
        add(wins, b, 0.5);
      } else {
        const [w, l] = x > y ? [a, b] : [b, a];
        add(wins, w, 1);
        beaten.set(`${w}-${l}`, (beaten.get(`${w}-${l}`) ?? 0) + 1);
      }
    }
    if (input.medianGame) {
      const sorted = rosterIds.map(id => wk.scores.get(id) ?? 0).sort((x, y) => x - y);
      const mid = sorted.length / 2;
      const median = (sorted[Math.floor(mid - 0.5)] + sorted[Math.ceil(mid - 0.5)]) / 2;
      for (const id of rosterIds) if ((wk.scores.get(id) ?? 0) > median) add(wins, id, 1);
    }

    const order = [...rosterIds].sort((a, b) => wins.get(b)! - wins.get(a)! || pf.get(b)! - pf.get(a)!);
    const average = rosterIds.reduce((s, id) => s + (wk.scores.get(id) ?? 0), 0) / rosterIds.length;

    // Odds as they stood after this week, from each team's scoring up to then.
    const all = rosterIds.flatMap(id => scored.get(id)!);
    const leagueMean = all.reduce((s, v) => s + v, 0) / all.length;
    const leagueStd = Math.sqrt(all.reduce((s, v) => s + (v - leagueMean) ** 2, 0) / all.length) || 20;
    const strengths = new Map<number, SimStrength>(
      rosterIds.map(id => {
        const own = scored.get(id)!;
        const mean = (own.reduce((s, v) => s + v, 0) + PRIOR_GAMES * leagueMean) / (own.length + PRIOR_GAMES);
        return [id, { mean, variance: leagueStd ** 2 }];
      }),
    );
    const outlook = simulateOutlook({
      teams: rosterIds.map(id => ({
        rosterId: id,
        wins: wins.get(id)!,
        losses: 0,
        pointsFor: pf.get(id)!,
        mean: strengths.get(id)!.mean,
        std: leagueStd,
      })),
      playoffTeams,
      regularSeasonWeeks: lastRegular,
      firstRemainingWeek: wk.week + 1,
      schedule,
      h2h: (a, b) => beaten.get(`${a}-${b}`) ?? 0,
      sims: 2000,
    });
    const titles = new Map<number, number>();
    outlook.seedSamples.forEach((seeds, i) => {
      const run = simulateBracket(projectBracket(seeds, playoffTeams).main, strengths, { sims: 4, seed: 1000 * wk.week + i, knownThroughRound: 0 });
      run.title.forEach((p, id) => add(titles, id, p));
    });

    input.finalists.forEach((f, i) => {
      const s = sides[i];
      const score = wk.scores.get(f.rosterId) ?? 0;
      s.scores.push(round1(score));
      s.vsAverage.push(round1((k ? s.vsAverage[k - 1] : 0) + score - average));
      s.results.push(results.get(f.rosterId) ?? "-");
      s.ranks.push(order.indexOf(f.rosterId) + 1);
      s.playoffs.push(outlook.teams.find(t => t.rosterId === f.rosterId)!.makePlayoffsPct);
      s.title.push(round1((100 * (titles.get(f.rosterId) ?? 0)) / Math.max(1, outlook.seedSamples.length)));
    });
  });

  input.finalists.forEach((f, i) => {
    sides[i].average = round1(sides[i].scores.reduce((s, v) => s + v, 0) / weeks.length);
    sides[i].moves = rosterMoves(input, f.rosterId);
  });

  const numbers = weeks.map(w => w.week);
  return { weeks: numbers, teamCount: rosterIds.length, sides, turningPoints: turningPoints(numbers, sides) };
}

/**
 * The finalist's best pickups: the points a new player scored in the starting lineup, minus what the player dropped
 * for him scored in those same weeks. Trades are left out, and so are moves that did not come out ahead.
 */
export function rosterMoves(input: JourneyInput, rosterId: number): JourneyMove[] {
  const ordered = input.transactions
    .map(t => ({ week: t.transaction.leg ?? t.week, t: t.transaction }))
    .filter(x => x.week < MOVE_CUTOFF_WEEK && x.week < input.week && x.t.status === "complete" && x.t.type !== "trade")
    .sort((a, b) => a.t.created - b.t.created);
  const seen = new Set<string>();
  const moves: JourneyMove[] = [];
  for (const { week, t } of ordered) {
    const added = Object.entries(t.adds ?? {}).filter(([, r]) => Number(r) === rosterId).map(([id]) => id);
    const dropped = Object.entries(t.drops ?? {}).filter(([, r]) => Number(r) === rosterId).map(([id]) => id);
    added.forEach((id, n) => {
      if (seen.has(id)) return;
      seen.add(id);
      const out = dropped[n];
      let gain = 0;
      let starts = 0;
      for (let w = week; w < input.week; w++) {
        const list = input.matchupsByWeek[w] ?? [];
        const mine = list.find(m => m.roster_id === rosterId);
        if (!mine?.starters?.includes(id)) continue;
        starts++;
        gain += mine.players_points?.[id] ?? 0;
        if (out) {
          const holder = list.find(m => m.players_points && out in m.players_points);
          gain -= holder ? holder.players_points![out] : input.freeAgentPoints(out, w);
        }
      }
      if (starts > 0 && gain >= 0.5) {
        moves.push({ week, added: input.playerName(id), dropped: out ? input.playerName(out) : null, gain: Math.round(gain), starts });
      }
    });
  }
  return moves.sort((a, b) => b.gain - a.gain).slice(0, 3);
}

/** Up to three moments worth calling out, in week order. */
function turningPoints(weeks: number[], sides: [JourneySide, JourneySide]): ChampionshipJourney["turningPoints"] {
  const out: ChampionshipJourney["turningPoints"] = [];
  const [a, b] = sides;

  // The deepest hole either finalist was in after the opening week.
  let low: { side: JourneySide; i: number } | null = null;
  for (const side of sides) {
    side.ranks.forEach((r, i) => {
      if (i > 0 && (!low || r > low.side.ranks[low.i])) low = { side, i };
    });
  }
  const dip = low as { side: JourneySide; i: number } | null;
  if (dip && dip.side.ranks[dip.i] > 2) {
    out.push({
      week: weeks[dip.i],
      title: `${dip.side.name} fall to #${dip.side.ranks[dip.i]}`,
      detail: `Their lowest point in the standings. Playoff odds stood at ${Math.round(dip.side.playoffs[dip.i])}%.`,
    });
  }

  // The first time a finalist took first place and held it to the end.
  for (const side of sides) {
    let i = side.ranks.length;
    while (i > 0 && side.ranks[i - 1] === 1) i--;
    if (i < side.ranks.length) {
      out.push(
        i === 0
          ? { week: weeks[0], title: `${side.name} lead from the start`, detail: "First place after the opening week, and they never gave it up." }
          : { week: weeks[i], title: `${side.name} take first place`, detail: "They stayed on top for the rest of the regular season." },
      );
      break;
    }
  }

  const big = [a, b].flatMap(side => side.scores.map((v, i) => ({ side, v, i }))).sort((x, y) => y.v - x.v)[0];
  out.push({ week: weeks[big.i], title: `${big.side.name} score ${big.v.toFixed(1)}`, detail: "The biggest week either finalist had in the regular season." });

  return out.sort((x, y) => x.week - y.week).slice(0, 3);
}
