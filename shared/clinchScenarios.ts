/**
 * Plain-word clinching scenarios for the current week.
 *
 * Tries every win/loss combination of this week's games and keeps the smallest sets of results that
 * clinch (or eliminate) each team. Same rule as the playoff outlook: wins only, tiebreakers not
 * counted, so a clinch or elimination that depends on a tiebreaker is not listed.
 */

export interface GameResult {
  winner: number;
  loser: number;
}

export interface TeamScenario {
  rosterId: number;
  status: "clinched" | "eliminated" | "open";
  /** Some result this week clinches a spot */
  canClinch: boolean;
  /** Any one of these sets of results clinches */
  clinch: GameResult[][];
  canBeEliminated: boolean;
  /** Any one of these sets of results eliminates */
  eliminate: GameResult[][];
}

export interface ClinchScenarios {
  week: number;
  teams: TeamScenario[];
}

export interface ScenarioInput {
  week: number;
  playoffTeams: number;
  /** gamesLeft includes this week's game */
  teams: Array<{ rosterId: number; wins: number; gamesLeft: number }>;
  /** This week's games */
  games: Array<[number, number]>;
}

/** Longest combination listed. Longer ones are too much to read. */
const MAX_RESULTS = 4;
/** 2^12 outcomes, enough for a 24 team league */
const MAX_GAMES = 12;

export function clinchScenarios(input: ScenarioInput): ClinchScenarios | null {
  const { week, playoffTeams, teams } = input;
  const ids = new Set(teams.map((t) => t.rosterId));
  const games = input.games.filter(([a, b]) => ids.has(a) && ids.has(b));
  const G = games.length;
  if (G === 0 || G > MAX_GAMES || playoffTeams < 1 || playoffTeams >= teams.length) return null;

  const playing = new Set(games.flat());
  const index = new Map(teams.map((t, i) => [t.rosterId, i]));
  const nth = (values: number[]) => values.sort((a, b) => b - a)[playoffTeams - 1];

  /** Clinched / eliminated flags per team, given current wins and games left */
  const judge = (wins: number[], left: number[]) =>
    wins.map((w, i) => {
      const clinched = w > nth(wins.map((v, j) => v + left[j]).filter((_, j) => j !== i));
      const eliminated = !clinched && nth(wins.filter((_, j) => j !== i)) > w + left[i];
      return { clinched, eliminated };
    });

  const now = judge(teams.map((t) => t.wins), teams.map((t) => t.gamesLeft));
  const leftAfter = teams.map((t) => t.gamesLeft - (playing.has(t.rosterId) ? 1 : 0));

  // Bit g of an outcome is set when the second team of game g wins.
  const outcomes = Array.from({ length: 1 << G }, (_, mask) => {
    const wins = teams.map((t) => t.wins);
    games.forEach(([a, b], g) => (wins[index.get((mask >> g) & 1 ? b : a)!] += 1));
    return judge(wins, leftAfter);
  });

  /** Smallest sets of results (as fixed bits) under which `hit` is true for every outcome */
  const minimalSets = (hit: boolean[]): GameResult[][] => {
    const found: Array<{ fixed: number; value: number }> = [];
    for (let size = 1; size <= Math.min(G, MAX_RESULTS); size++) {
      for (let fixed = 1; fixed < 1 << G; fixed++) {
        let bits = 0;
        for (let x = fixed; x; x &= x - 1) bits++;
        if (bits !== size) continue;
        // Walk every sub-mask of `fixed` as the required results
        for (let value = fixed; ; value = (value - 1) & fixed) {
          const covered = found.some((f) => (f.fixed & fixed) === f.fixed && (value & f.fixed) === f.value);
          if (!covered && hit.every((h, mask) => (mask & fixed) !== value || h)) found.push({ fixed, value });
          if (value === 0) break;
        }
      }
    }
    return found.map(({ fixed, value }) =>
      games.flatMap(([a, b], g) => {
        if (!((fixed >> g) & 1)) return [];
        return [(value >> g) & 1 ? { winner: b, loser: a } : { winner: a, loser: b }];
      }),
    );
  };

  return {
    week,
    teams: teams.map((t, i) => {
      const status = now[i].clinched ? "clinched" : now[i].eliminated ? "eliminated" : "open";
      const clinchHit = outcomes.map((o) => status === "open" && o[i].clinched);
      const outHit = outcomes.map((o) => status === "open" && o[i].eliminated);
      const canClinch = clinchHit.some(Boolean);
      const canBeEliminated = outHit.some(Boolean);
      // The team's own game first in each set, and sets with the own game first in the list
      const order = (sets: GameResult[][]) => {
        const own = (r: GameResult) => (r.winner === t.rosterId || r.loser === t.rosterId ? 0 : 1);
        sets.forEach((s) => s.sort((a, b) => own(a) - own(b)));
        return sets.sort((a, b) => a.length - b.length || own(a[0]) - own(b[0]));
      };
      return {
        rosterId: t.rosterId,
        status,
        canClinch,
        clinch: canClinch ? order(minimalSets(clinchHit)) : [],
        canBeEliminated,
        eliminate: canBeEliminated ? order(minimalSets(outHit)) : [],
      };
    }),
  };
}
