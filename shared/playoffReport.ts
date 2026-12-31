/**
 * Playoff edition of the weekly report: shapes, bracket reading and title odds.
 * Pure code, shared by the server (which builds the data) and the client (which draws the PDF).
 */
import type { TeamRef } from "./weeklyReport";

// ─── Report shapes ────────────────────────────────────────────────────────────

export type PlayoffStageKind = "round1" | "semis" | "final";

export interface PlayoffStageTrack {
  label: string;
  state: "done" | "current" | "future";
}

export interface PlayoffTeam extends TeamRef {
  seed: number;
  record: string;
  pointsFor: number;
}

export interface PlayoffGameSide extends PlayoffTeam {
  projected: number;
}

export interface PlayoffGameCard {
  /** e.g. "WILD CARD | 3 v 6", "SEMIFINAL A | 1 v 5", "TITLE GAME | 1 v 2". */
  tag: string;
  a: PlayoffGameSide;
  b: PlayoffGameSide;
  /** Chance that team A wins, 0-1. */
  probA: number;
  /** Extra facts for the note under the card (injuries, season series). */
  facts: string[];
  /** Projected points by position for the best lineup, used on the title game page. */
  positions?: Array<{ pos: string; a: number; b: number }>;
  /** The four best projected starters across both teams (two per team), for "players who decide it". */
  keyPlayers: Array<{ pos: string; name: string; team: string; points: number; side: "a" | "b" }>;
}

export interface PlayoffResultRow {
  tag: string;
  winner: PlayoffTeam & { points: number };
  loser: PlayoffTeam & { points: number };
  margin: number;
  /** True when the loss ended the loser's season (a main bracket game before the last round). */
  eliminated: boolean;
  /** Points the loser left on its bench (best possible lineup minus actual). */
  loserBench: number;
}

export interface PlayoffOddsRow {
  team: PlayoffTeam;
  bye: boolean;
  /** Percent chance to play in the semifinals, the final and to win the title (0-100). */
  semis: number;
  final: number;
  title: number;
  /** Title odds before the most recent round was played, or null for the first round. */
  prevTitle: number | null;
}

export interface PlayoffSwing {
  team: PlayoffTeam;
  now: number;
  ifWin: number;
}

export interface PlayoffByeRoot {
  team: PlayoffTeam;
  /** "4 v 5": the game whose winner the bye team will face. */
  game: string;
  options: Array<{ team: PlayoffTeam; titleOdds: number }>;
}

export interface PlayoffPlayerLine {
  pos: string;
  name: string;
  team: string;
  points: number;
}

export interface PlayoffRecap {
  results: PlayoffResultRow[];
  top: Array<PlayoffPlayerLine & { rosterId: number }>;
  awards: Array<{ title: string; team: PlayoffTeam; detail: string }>;
  efficiency: Array<PlayoffTeam & { actual: number; optimal: number; pct: number }>;
  highScore: number;
  avgMargin: number;
}

/** One finalist's regular season, for the "season side by side" table. */
export interface RoadSide {
  name: string;
  /** Regular season only. */
  record: string;
  pointsFor: number;
  average: number;
  best: { points: number; week: number } | null;
  /** Biggest losing margin; null when the team never lost. */
  worstLoss: { margin: number; week: number } | null;
  semifinal: number | null;
}

/** An add (with any drop made with it) that left a finalist better off. */
export interface JourneyMove {
  week: number;
  added: string;
  dropped: string | null;
  /** Starting lineup points from the new player, minus the dropped player's points in those weeks. */
  gain: number;
  starts: number;
}

/** One finalist's regular season week by week. Every list has one entry per week. */
export interface JourneySide {
  name: string;
  average: number;
  scores: number[];
  /** Running total of points above the league average. */
  vsAverage: number[];
  results: Array<"W" | "L" | "T" | "-">;
  ranks: number[];
  /** Percent chance, as of each week, to make the playoffs and to win the title. */
  playoffs: number[];
  title: number[];
  moves: JourneyMove[];
}

export interface ChampionshipJourney {
  weeks: number[];
  teamCount: number;
  sides: [JourneySide, JourneySide];
  turningPoints: Array<{ week: number; title: string; detail: string }>;
}

/** Extra content for the championship edition. Teams "a" and "b" are the title game's two sides. */
export interface ChampionshipSection {
  road: [RoadSide, RoadSide];
  /** The questionable, doubtful or out starter whose absence moves the odds most. */
  injury: {
    name: string;
    pos: string;
    team: string;
    status: string;
    backupPoints: number;
    /** That team's chance to win now and without him, 0-1. */
    now: number;
    without: number;
  } | null;
  /** The position where the underdog out-projects the favorite by the most. */
  edge: { team: string; pos: string; theirs: number; others: number; otherTeam: string } | null;
  /** The underdog's best projected healthy reserve. */
  bench: { name: string; pos: string; team: string; points: number } | null;
  margin: number;
  /** What a win would mean for each side. Empty when league history could not be loaded. */
  stakes: Array<{ team: string; headline: string; detail: string }>;
  records: Array<{ label: string; title: string; detail: string; value: string }>;
  /** The season journey pages. Missing when the data could not be loaded. */
  journey?: ChampionshipJourney | null;
}

export interface PlayoffSection {
  /** Present for the title game only. */
  championship?: ChampionshipSection | null;
  kind: PlayoffStageKind;
  /** 1-based bracket round being previewed, and how many rounds the bracket has. */
  roundNo: number;
  rounds: number;
  /** Bracket round label for the hero ("ROUND 1 | WILD CARD WEEKEND"). */
  stageLabel: string;
  stages: PlayoffStageTrack[];
  teamsLeft: number;
  /** Seeded teams that skip the first round. */
  byes: PlayoffTeam[];
  games: PlayoffGameCard[];
  thirdPlace: PlayoffGameCard | null;
  /** Results of the previous round (none in round 1). */
  recap: PlayoffRecap | null;
  /** Teams whose season ended in the previous round. */
  eliminated: Array<{ team: PlayoffTeam; line: string }>;
  odds: PlayoffOddsRow[];
  swings: PlayoffSwing[];
  byeRoots: PlayoffByeRoot[];
  storylines: Array<{ lead: string; text: string }>;
  /** Hero paragraph under the big headline. */
  intro: string;
  /** Last few champions, newest first (filled in by the route when league history loads). */
  pastChampions: Array<{ season: string; name: string }>;
  simulations: number;
  /** Bracket as drawn on the page. */
  bracket: Array<{ round: number; games: Array<{ a: string; b: string; played: boolean }> }>;
}

// ─── Bracket reading ──────────────────────────────────────────────────────────

/** One entry of Sleeper's winners_bracket. */
export interface RawBracketGame {
  r: number;
  m: number;
  t1: number | null;
  t2: number | null;
  w: number | null;
  l: number | null;
  t1_from?: { w?: number; l?: number };
  t2_from?: { w?: number; l?: number };
  p?: number;
}

export interface BracketGame {
  id: number;
  round: number;
  /** Fixed roster for each side, or null when it is the winner of `aFrom` / `bFrom`. */
  a: number | null;
  b: number | null;
  aFrom: number | null;
  bFrom: number | null;
  winner: number | null;
  loser: number | null;
  placement: number | null;
}

export interface ParsedBracket {
  /** Games that decide the title: first round to the championship. */
  main: BracketGame[];
  /** The third place game (loser of each semifinal), if the league has one. */
  thirdPlace: BracketGame | null;
  rounds: number;
}

/**
 * Fills in winners Sleeper has not posted yet. Its bracket can still show a finished round as unplayed for a
 * while after the scores are final, which would leave the next round with no matchups. Only rounds played by
 * `lastScoredWeek` are decided, from that week's scores (one week per round). A tie goes to the higher seed.
 */
export function fillBracketResults(
  raw: RawBracketGame[],
  pointsByWeek: Record<number, Map<number, number>>,
  playoffWeekStart: number,
  lastScoredWeek: number,
  seedByRoster: Map<number, number>,
): RawBracketGame[] {
  const games = raw.map(g => ({ ...g })).sort((x, y) => x.r - y.r || x.m - y.m);
  const byId = new Map(games.map(g => [g.m, g]));
  const sideOf = (fixed: number | null, from?: { w?: number; l?: number }): number | null => {
    if (fixed != null) return fixed;
    if (from?.w !== undefined) return byId.get(from.w)?.w ?? null;
    if (from?.l !== undefined) return byId.get(from.l)?.l ?? null;
    return null;
  };
  for (const g of games) {
    g.t1 = sideOf(g.t1, g.t1_from);
    g.t2 = sideOf(g.t2, g.t2_from);
    const week = playoffWeekStart + g.r - 1;
    if (g.w != null || g.t1 == null || g.t2 == null || week > lastScoredWeek) continue;
    const p1 = pointsByWeek[week]?.get(g.t1);
    const p2 = pointsByWeek[week]?.get(g.t2);
    if (p1 === undefined || p2 === undefined || (p1 === 0 && p2 === 0)) continue;
    const firstWins = p1 !== p2 ? p1 > p2 : (seedByRoster.get(g.t1) ?? 99) < (seedByRoster.get(g.t2) ?? 99);
    g.w = firstWins ? g.t1 : g.t2;
    g.l = firstWins ? g.t2 : g.t1;
  }
  return games;
}

/**
 * Splits Sleeper's winners bracket into the title bracket and the third place game. Placement games
 * (5th, 7th) and games fed by losers are left out. A 7th place game that Sleeper does not tag is spotted
 * the same way the bracket page does: both teams are the two worst round 1 losers.
 */
export function parseBracket(raw: RawBracketGame[], seedByRoster: Map<number, number>): ParsedBracket {
  const toGame = (g: RawBracketGame): BracketGame => ({
    id: g.m,
    round: g.r,
    a: g.t1 ?? null,
    b: g.t2 ?? null,
    aFrom: g.t1_from?.w ?? null,
    bFrom: g.t2_from?.w ?? null,
    winner: g.w ?? null,
    loser: g.l ?? null,
    placement: g.p ?? null,
  });
  const fedByLoser = (g: RawBracketGame) => g.t1_from?.l !== undefined || g.t2_from?.l !== undefined;

  const round1Losers = raw
    .filter(g => g.r === 1 && g.l != null)
    .map(g => g.l as number)
    .sort((x, y) => (seedByRoster.get(x) ?? 99) - (seedByRoster.get(y) ?? 99));
  const worstTwo = round1Losers.length >= 2 ? new Set(round1Losers.slice(-2)) : new Set<number>();
  const seventh = (g: RawBracketGame) => worstTwo.size === 2 && g.t1 != null && g.t2 != null && worstTwo.has(g.t1) && worstTwo.has(g.t2);

  const main: BracketGame[] = [];
  let thirdPlace: BracketGame | null = null;
  for (const g of raw) {
    if (g.p === 3 || (g.p == null && fedByLoser(g))) {
      if (!thirdPlace) thirdPlace = toGame(g);
      continue;
    }
    if (g.p != null && g.p !== 1) continue;
    if (fedByLoser(g) || seventh(g)) continue;
    main.push(toGame(g));
  }
  main.sort((x, y) => x.round - y.round || x.id - y.id);
  const rounds = main.reduce((mx, g) => Math.max(mx, g.round), 0);
  return { main, thirdPlace, rounds };
}

/** Standard seeding order for a bracket of `size` slots (a power of two): [1, 8, 4, 5, 2, 7, 3, 6] for 8. */
function seedingOrder(size: number): number[] {
  let order = [1];
  while (order.length < size) {
    const n = order.length * 2;
    order = order.flatMap(s => [s, n + 1 - s]);
  }
  return order;
}

/**
 * A bracket built from the seed order alone, for when Sleeper has not published one yet.
 * Top seeds take the byes; later rounds pair the winners of neighbouring games (no reseeding).
 */
export function projectBracket(seedOrder: number[], playoffTeams: number): ParsedBracket {
  const n = Math.min(playoffTeams, seedOrder.length);
  if (n < 2) return { main: [], thirdPlace: null, rounds: 0 };
  let size = 1;
  while (size < n) size *= 2;
  const slots = seedingOrder(size).map(seed => (seed <= n ? { roster: seedOrder[seed - 1], from: null as number | null } : null));
  let id = 1;
  const main: BracketGame[] = [];
  let level = slots;
  let round = 1;
  while (level.length > 1) {
    const next: typeof level = [];
    for (let i = 0; i < level.length; i += 2) {
      const x = level[i];
      const y = level[i + 1];
      if (x && y) {
        const gid = id++;
        main.push({
          id: gid,
          round,
          a: x.from == null ? x.roster : null,
          b: y.from == null ? y.roster : null,
          aFrom: x.from,
          bFrom: y.from,
          winner: null,
          loser: null,
          placement: round === Math.log2(size) ? 1 : null,
        });
        next.push({ roster: -1, from: gid });
      } else {
        // A bye: the team goes straight to the next round.
        next.push(x ?? y);
      }
    }
    level = next;
    round++;
  }
  return { main, thirdPlace: null, rounds: round - 1 };
}

/** Which edition a report week falls in, or null when it is not a playoff week of this bracket. */
export function playoffStage(
  week: number,
  playoffWeekStart: number,
  rounds: number,
): { kind: PlayoffStageKind; roundNo: number } | null {
  const roundNo = week - playoffWeekStart + 1;
  if (rounds < 1 || roundNo < 1 || roundNo > rounds) return null;
  const fromEnd = rounds - roundNo;
  return { kind: fromEnd === 0 ? "final" : fromEnd === 1 ? "semis" : "round1", roundNo };
}

// ─── Title odds ───────────────────────────────────────────────────────────────

export interface SimStrength {
  mean: number;
  variance: number;
}

export interface SimOptions {
  sims?: number;
  seed?: number;
  /** Treat results of rounds up to and including this one as known; later ones are simulated. Default: all. */
  knownThroughRound?: number;
  /** Games whose winner is fixed for what-if runs (game id to roster id). */
  forced?: Map<number, number>;
}

export interface SimResult {
  /** Per roster, chance (0-1) to appear in each round, indexed by round number minus one. */
  reach: Map<number, number[]>;
  /** Per roster, chance (0-1) to win the last round's game. */
  title: Map<number, number>;
  sims: number;
}

/** Standard normal CDF (Abramowitz & Stegun 7.1.26). */
export function normalCdf(z: number): number {
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const poly = (((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592;
  return 0.5 * (1 + sign * (1 - poly * t * Math.exp(-x * x)));
}

export function gameWinProb(a: SimStrength | undefined, b: SimStrength | undefined): number {
  if (!a || !b) return 0.5;
  const sd = Math.sqrt(a.variance + b.variance);
  if (sd < 1e-9) return a.mean > b.mean ? 1 : a.mean < b.mean ? 0 : 0.5;
  return normalCdf((a.mean - b.mean) / sd);
}

/** Small deterministic generator so the same bracket always gives the same odds. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function simulateBracket(
  games: BracketGame[],
  strengths: Map<number, SimStrength>,
  opts: SimOptions = {},
): SimResult {
  const sims = opts.sims ?? 10000;
  const rand = mulberry32(opts.seed ?? 20260101);
  const ordered = [...games].sort((x, y) => x.round - y.round || x.id - y.id);
  const rounds = ordered.reduce((mx, g) => Math.max(mx, g.round), 0);
  const known = opts.knownThroughRound ?? rounds;
  const reachCount = new Map<number, number[]>();
  const titleCount = new Map<number, number>();
  const bump = (rid: number, round: number) => {
    let arr = reachCount.get(rid);
    if (!arr) {
      arr = new Array(rounds).fill(0);
      reachCount.set(rid, arr);
    }
    arr[round - 1]++;
  };

  for (let s = 0; s < sims; s++) {
    const winners = new Map<number, number>();
    for (const g of ordered) {
      const a = g.a ?? (g.aFrom != null ? winners.get(g.aFrom) : undefined);
      const b = g.b ?? (g.bFrom != null ? winners.get(g.bFrom) : undefined);
      if (a == null || b == null) continue;
      bump(a, g.round);
      bump(b, g.round);
      // One draw per game whatever happens, so a what-if run differs from the base run only where it forces a result.
      const draw = rand();
      let w: number;
      const forced = opts.forced?.get(g.id);
      if (forced === a || forced === b) w = forced;
      else if (g.winner != null && g.round <= known && (g.winner === a || g.winner === b)) w = g.winner;
      else w = draw < gameWinProb(strengths.get(a), strengths.get(b)) ? a : b;
      winners.set(g.id, w);
      if (g.round === rounds) titleCount.set(w, (titleCount.get(w) ?? 0) + 1);
    }
  }

  // Teams on a bye never appear in round 1 games, so they would read 0%: they are in every later round they are slotted into.
  const reach = new Map<number, number[]>();
  for (const [rid, arr] of reachCount) reach.set(rid, arr.map(c => c / sims));
  const title = new Map<number, number>();
  for (const [rid, c] of titleCount) title.set(rid, c / sims);
  return { reach, title, sims };
}

/** Title odds if `team` wins game `gameId`, against the base run. */
export function titleOddsIfWins(
  games: BracketGame[],
  strengths: Map<number, SimStrength>,
  gameId: number,
  team: number,
  opts: SimOptions = {},
): SimResult {
  const forced = new Map(opts.forced ?? []);
  forced.set(gameId, team);
  return simulateBracket(games, strengths, { ...opts, forced });
}

// ─── Display helpers ──────────────────────────────────────────────────────────

/** Whole-percent text that never rounds a live chance to 0 or 100. */
export function oddsText(p01: number): string {
  const p = p01 * 100;
  if (p >= 99.5 && p < 100) return ">99%";
  if (p > 0 && p < 0.5) return "<1%";
  return `${Math.round(p)}%`;
}

export function stageLabel(kind: PlayoffStageKind): string {
  return kind === "round1" ? "ROUND 1 | WILD CARD WEEKEND" : kind === "semis" ? "ROUND 2 | SEMIFINALS" : "THE CHAMPIONSHIP";
}
