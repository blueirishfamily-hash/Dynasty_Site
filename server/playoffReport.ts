/**
 * Builds the playoff edition of the weekly report (see shared/playoffReport.ts for the shapes).
 *
 * The bracket comes from Sleeper's winners bracket (or is projected from the seeds when Sleeper has not
 * published one). Game odds use the same projection model as the regular report; title odds simulate
 * the rest of the bracket with each team's projected lineup score and variance.
 */
import type { SleeperMatchup } from "./sleeper";
import type { TeamRef } from "../shared/weeklyReport";
import {
  type BracketGame,
  type ParsedBracket,
  type PlayoffGameCard,
  type PlayoffGameSide,
  type PlayoffOddsRow,
  type PlayoffRecap,
  type PlayoffResultRow,
  type ChampionshipSection, RoadSide, PlayoffSection,
  type PlayoffStageKind,
  type PlayoffStageTrack,
  type PlayoffTeam,
  type RawBracketGame,
  type SimStrength,
  gameWinProb,
  oddsText,
  parseBracket,
  playoffStage,
  projectBracket,
  simulateBracket,
  stageLabel,
  titleOddsIfWins,
} from "../shared/playoffReport";

export interface PlayoffInput {
  playoffWeekStart: number;
  playoffTeams: number;
  /** Sleeper's winners bracket, or null/empty when it is not published yet. */
  bracket: RawBracketGame[] | null;
  /** Roster ids ordered by seed (seed 1 first). */
  seedOrder: number[];
}

export interface ResolvedPlayoff {
  parsed: ParsedBracket;
  seedByRoster: Map<number, number>;
  kind: PlayoffStageKind;
  roundNo: number;
  /** This week's title-bracket games with both teams known, higher seed first. */
  current: Array<{ game: BracketGame; a: number; b: number }>;
  /** This week's third place game when both teams are known. */
  thirdPlace: { game: BracketGame; a: number; b: number } | null;
}

/** Seed order is the standings order, so a lower number is the higher seed. */
function orderPair(seedByRoster: Map<number, number>, x: number, y: number): [number, number] {
  return (seedByRoster.get(x) ?? 99) <= (seedByRoster.get(y) ?? 99) ? [x, y] : [y, x];
}

/** Reads the bracket and works out which round this report week previews. Null when it is not a playoff week. */
export function resolvePlayoff(input: PlayoffInput, week: number): ResolvedPlayoff | null {
  const seedByRoster = new Map(input.seedOrder.map((rid, i) => [rid, i + 1] as const));
  let parsed = input.bracket && input.bracket.length ? parseBracket(input.bracket, seedByRoster) : null;
  if (!parsed || parsed.main.length === 0) parsed = projectBracket(input.seedOrder, input.playoffTeams);
  const stage = playoffStage(week, input.playoffWeekStart, parsed.rounds);
  if (!stage) return null;

  const byId = new Map(parsed.main.map(g => [g.id, g]));
  const sideOf = (g: BracketGame, side: "a" | "b"): number | null => {
    const fixed = side === "a" ? g.a : g.b;
    if (fixed != null) return fixed;
    const from = side === "a" ? g.aFrom : g.bFrom;
    return from != null ? (byId.get(from)?.winner ?? null) : null;
  };
  const both = (g: BracketGame) => {
    const a = sideOf(g, "a");
    const b = sideOf(g, "b");
    if (a == null || b == null) return null;
    const [hi, lo] = orderPair(seedByRoster, a, b);
    return { game: g, a: hi, b: lo };
  };

  const current = parsed.main
    .filter(g => g.round === stage.roundNo)
    .map(both)
    .filter((x): x is NonNullable<typeof x> => x !== null);
  let thirdPlace: ResolvedPlayoff["thirdPlace"] = null;
  if (parsed.thirdPlace && parsed.thirdPlace.round === stage.roundNo) {
    // Third place is fed by the semifinal losers.
    const semis = parsed.main.filter(g => g.round === parsed!.rounds - 1);
    const losers = semis.map(g => g.loser).filter((x): x is number => x != null);
    const tp = parsed.thirdPlace;
    const a = tp.a ?? losers[0] ?? null;
    const b = tp.b ?? losers[1] ?? null;
    if (a != null && b != null) {
      const [hi, lo] = orderPair(seedByRoster, a, b);
      thirdPlace = { game: tp, a: hi, b: lo };
    }
  }
  return { parsed, seedByRoster, kind: stage.kind, roundNo: stage.roundNo, current, thirdPlace };
}

// ─── Context from the report builder ──────────────────────────────────────────

export interface ProjectionDetail extends SimStrength {
  total: number;
  slots: Array<{ slot: string; id: string; points: number }>;
}

export interface PlayoffContext {
  week: number;
  input: PlayoffInput;
  resolved: ResolvedPlayoff;
  teamRef: (rosterId: number) => TeamRef;
  record: (rosterId: number) => { w: number; l: number; t: number; pf: number };
  projection: (rosterId: number) => ProjectionDetail;
  matchupsByWeek: Record<number, SleeperMatchup[]>;
  players: Record<string, { name: string; position: string; team: string; injuryStatus: string | null }>;
  /** Best possible lineup score from a matchup's actual player points. */
  bestLineup: (m: SleeperMatchup) => number;
  /** Number of the team's starters tagged out or doubtful in the latest completed week. */
  injuredStarters: (rosterId: number) => number;
  /** Projection of the best lineup with one player unavailable. Title game only. */
  projectionWithout?: (rosterId: number, playerId: string) => ProjectionDetail;
  /** Projected players outside the best lineup, best first. Title game only. */
  reserves?: (rosterId: number) => Array<{ id: string; points: number }>;
}

const SIMS = 10000;
const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

function recText(r: { w: number; l: number; t: number }): string {
  return `${r.w}-${r.l}${r.t ? `-${r.t}` : ""}`;
}

export function buildPlayoffSection(ctx: PlayoffContext): PlayoffSection {
  const { week, input, resolved } = ctx;
  const { parsed, seedByRoster, kind, roundNo } = resolved;
  const rounds = parsed.rounds;
  const main = parsed.main;
  const byId = new Map(main.map(g => [g.id, g]));

  const team = (rid: number): PlayoffTeam => {
    const r = ctx.record(rid);
    return { ...ctx.teamRef(rid), seed: seedByRoster.get(rid) ?? 0, record: recText(r), pointsFor: round1(r.pf) };
  };

  // Strengths for every team in the bracket.
  const strengths = new Map<number, SimStrength>();
  const rosterIds = new Set<number>();
  main.forEach(g => [g.a, g.b].forEach(x => x != null && rosterIds.add(x)));
  if (parsed.thirdPlace) [parsed.thirdPlace.a, parsed.thirdPlace.b].forEach(x => x != null && rosterIds.add(x));
  input.seedOrder.slice(0, input.playoffTeams).forEach(x => rosterIds.add(x));
  for (const rid of rosterIds) {
    const p = ctx.projection(rid);
    strengths.set(rid, { mean: p.mean, variance: p.variance });
  }

  // Byes: a team that is slotted straight into a later round. Round 1 winners fill those rounds too, so leave them out.
  const playedRound1 = new Set(main.filter(g => g.round === 1).flatMap(g => [g.a, g.b]));
  const byeIds = [...new Set(main.filter(g => g.round > 1).flatMap(g => [g.a, g.b]).filter((x): x is number => x != null && !playedRound1.has(x)))];
  const byes = byeIds.filter(rid => rosterIds.has(rid)).map(team).sort((x, y) => x.seed - y.seed);

  // ─── Title odds ────────────────────────────────────────────────────────────
  const base = simulateBracket(main, strengths, { sims: SIMS });
  // For "before last round", empty the slots that round's winners already fill, or they would stay decided.
  const unplayed = (from: number | null) => from != null && (byId.get(from)?.round ?? 0) > roundNo - 2;
  const before = main.map(g => ({ ...g, a: unplayed(g.aFrom) ? null : g.a, b: unplayed(g.bFrom) ? null : g.b }));
  const prev = roundNo > 1 ? simulateBracket(before, strengths, { sims: SIMS, knownThroughRound: roundNo - 2 }) : null;
  const reachAt = (rid: number, round: number) => {
    const arr = base.reach.get(rid);
    if (!arr) return 0;
    return round < 1 ? 1 : (arr[Math.min(round, rounds) - 1] ?? 0);
  };
  // Teams still in the hunt: slotted into this round or any later one (byes only appear in later rounds).
  const alive = [...rosterIds].filter(rid => (base.reach.get(rid) ?? []).slice(roundNo - 1).some(x => x > 0));
  const odds: PlayoffOddsRow[] = alive
    .map(rid => ({
      team: team(rid),
      bye: byes.some(b => b.rosterId === rid) && roundNo === 1,
      semis: reachAt(rid, rounds - 1) * 100,
      final: reachAt(rid, rounds) * 100,
      title: (base.title.get(rid) ?? 0) * 100,
      prevTitle: prev ? (prev.title.get(rid) ?? 0) * 100 : null,
    }))
    .sort((x, y) => y.title - x.title || x.team.seed - y.team.seed);

  // ─── This week's games ─────────────────────────────────────────────────────
  const names = ["A", "B", "C", "D", "E", "F"];
  const cardFor = (a: number, b: number, tag: string, withPositions: boolean): PlayoffGameCard => {
    const pa = ctx.projection(a);
    const pb = ctx.projection(b);
    const side = (rid: number, p: ProjectionDetail): PlayoffGameSide => ({ ...team(rid), projected: round1(p.total) });
    const facts: string[] = [];
    for (const rid of [a, b]) {
      const n = ctx.injuredStarters(rid);
      if (n >= 2) facts.push(`${ctx.teamRef(rid).name} has ${n} starters tagged out or doubtful.`);
    }
    const keyOf = (rid: number, p: ProjectionDetail, which: "a" | "b") =>
      [...p.slots]
        .sort((x, y) => y.points - x.points)
        .slice(0, 2)
        .map(sl => ({
          pos: ctx.players[sl.id]?.position ?? "",
          name: ctx.players[sl.id]?.name ?? sl.id,
          team: ctx.teamRef(rid).name,
          points: round1(sl.points),
          side: which,
        }));
    const card: PlayoffGameCard = {
      tag,
      a: side(a, pa),
      b: side(b, pb),
      probA: gameWinProb(strengths.get(a), strengths.get(b)),
      facts,
      keyPlayers: [...keyOf(a, pa, "a"), ...keyOf(b, pb, "b")].sort((x, y) => y.points - x.points),
    };
    if (withPositions) {
      const order = ["QB", "RB", "WR", "TE", "FLEX", "WRRBTE", "WRRB", "SUPER_FLEX", "K", "DEF"];
      const sum = (p: ProjectionDetail, slot: string) => p.slots.filter(s => s.slot === slot).reduce((t, s) => t + s.points, 0);
      card.positions = order
        .filter(slot => pa.slots.some(s => s.slot === slot) || pb.slots.some(s => s.slot === slot))
        .map(slot => ({ pos: slot === "SUPER_FLEX" ? "SFLEX" : slot, a: round1(sum(pa, slot)), b: round1(sum(pb, slot)) }));
    }
    return card;
  };

  const games = resolved.current.map((g, i) => {
    const ts = `${seedByRoster.get(g.a)} v ${seedByRoster.get(g.b)}`;
    const tag =
      kind === "final"
        ? `TITLE GAME | ${ts}`
        : kind === "semis"
          ? `SEMIFINAL ${names[i] ?? i + 1} | ${ts}`
          : `WILD CARD | ${ts}`;
    return cardFor(g.a, g.b, tag, kind === "final");
  });
  const thirdPlace = resolved.thirdPlace
    ? cardFor(resolved.thirdPlace.a, resolved.thirdPlace.b, `THIRD PLACE GAME | ${seedByRoster.get(resolved.thirdPlace.a)} v ${seedByRoster.get(resolved.thirdPlace.b)}`, false)
    : null;

  // "What a win is worth" for each team in this week's games.
  const swings = resolved.current
    .flatMap(g => [g.a, g.b].map(rid => ({ g, rid })))
    .map(({ g, rid }) => {
      const now = (base.title.get(rid) ?? 0) * 100;
      const win = titleOddsIfWins(main, strengths, g.game.id, rid, { sims: SIMS });
      return { team: team(rid), now, ifWin: (win.title.get(rid) ?? 0) * 100 };
    })
    .sort((x, y) => y.now - x.now);

  // Who the byes root for (round 1 only).
  const byeRoots: PlayoffSection["byeRoots"] = [];
  if (roundNo === 1) {
    for (const bye of byes) {
      const next = main.find(g => g.round === 2 && (g.a === bye.rosterId || g.b === bye.rosterId));
      if (!next) continue;
      const feederId = next.a === bye.rosterId ? next.bFrom : next.aFrom;
      const feeder = feederId != null ? byId.get(feederId) : undefined;
      const entry = feeder ? resolved.current.find(c => c.game.id === feeder.id) : undefined;
      if (!feeder || !entry) continue;
      const options = [entry.a, entry.b].map(rid => {
        const r = titleOddsIfWins(main, strengths, feeder.id, rid, { sims: SIMS });
        return { team: team(rid), titleOdds: (r.title.get(bye.rosterId) ?? 0) * 100 };
      });
      byeRoots.push({ team: bye, game: `${seedByRoster.get(entry.a)} v ${seedByRoster.get(entry.b)}`, options });
    }
  }

  // ─── Recap of the previous round ───────────────────────────────────────────
  let recap: PlayoffRecap | null = null;
  const eliminated: PlayoffSection["eliminated"] = [];
  if (roundNo > 1) {
    const lastWeek = week - 1;
    const lastMatchups = ctx.matchupsByWeek[lastWeek] || [];
    const pointsOf = (rid: number) => lastMatchups.find(m => m.roster_id === rid);
    const prevGames = main.filter(g => g.round === roundNo - 1 && g.winner != null && g.loser != null);
    const results: PlayoffResultRow[] = prevGames.map((g, i) => {
      const w = g.winner as number;
      const l = g.loser as number;
      const wp = pointsOf(w);
      const lp = pointsOf(l);
      const lBest = lp ? ctx.bestLineup(lp) : 0;
      const [hi, lo] = orderPair(seedByRoster, w, l);
      const prevRound = roundNo - 1;
      const seeds = `${seedByRoster.get(hi)} v ${seedByRoster.get(lo)}`;
      const label =
        prevRound === rounds - 1 ? `SEMIFINAL ${names[i] ?? i + 1} | ${seeds}` : prevRound === 1 ? `WILD CARD | ${seeds}` : `ROUND ${prevRound} | ${seeds}`;
      const isOut = g.round < rounds - 1 || (g.round === rounds - 1 && !parsed.thirdPlace);
      return {
        tag: label,
        winner: { ...team(w), points: round2(wp?.points ?? 0) },
        loser: { ...team(l), points: round2(lp?.points ?? 0) },
        margin: round2(Math.abs((wp?.points ?? 0) - (lp?.points ?? 0))),
        eliminated: isOut,
        loserBench: lp ? round1(Math.max(0, lBest - (lp.points ?? 0))) : 0,
      };
    });
    const ids = new Set(prevGames.flatMap(g => [g.winner as number, g.loser as number]));
    const roundMatchups = lastMatchups.filter(m => ids.has(m.roster_id));
    const starterRows = roundMatchups.flatMap(m =>
      (m.starters || [])
        .filter(pid => pid && pid !== "0")
        .map(pid => ({ pid, rosterId: m.roster_id, points: m.players_points?.[pid] ?? 0 })),
    );
    const top = starterRows
      .sort((x, y) => y.points - x.points)
      .slice(0, 5)
      .map(r => ({
        rosterId: r.rosterId,
        pos: ctx.players[r.pid]?.position ?? "",
        name: ctx.players[r.pid]?.name ?? r.pid,
        team: ctx.teamRef(r.rosterId).name,
        points: round1(r.points),
      }));
    const efficiency = roundMatchups
      .map(m => {
        const optimal = ctx.bestLineup(m);
        return {
          ...team(m.roster_id),
          actual: round1(m.points || 0),
          optimal: round1(optimal),
          pct: optimal > 0 ? Math.round(((m.points || 0) / optimal) * 100) : 0,
        };
      })
      .sort((x, y) => y.pct - x.pct);
    const awards: PlayoffRecap["awards"] = [];
    const best = [...roundMatchups].sort((x, y) => (y.points || 0) - (x.points || 0))[0];
    if (best) awards.push({ title: "GAME BALL", team: team(best.roster_id), detail: `Highest score of the round, ${round1(best.points).toFixed(1)}` });
    const regret = [...results].sort((x, y) => y.loserBench - x.loserBench)[0];
    if (regret && regret.loserBench > 0) {
      awards.push({
        title: "BENCH REGRET",
        team: regret.loser,
        detail: `${regret.loserBench.toFixed(1)} points on the bench in a ${regret.margin.toFixed(1)} point loss`,
      });
    }
    const close = [...results].sort((x, y) => x.margin - y.margin)[0];
    if (close) awards.push({ title: "CLOSEST CALL", team: close.winner, detail: `Won by ${close.margin.toFixed(1)}` });
    const scores = roundMatchups.map(m => m.points || 0);
    recap = {
      results,
      top,
      awards,
      efficiency,
      highScore: scores.length ? round1(Math.max(...scores)) : 0,
      avgMargin: results.length ? round1(results.reduce((t, r) => t + r.margin, 0) / results.length) : 0,
    };
    results
      .filter(r => r.eliminated)
      .forEach(r => eliminated.push({ team: r.loser, line: `Lost ${r.winner.points.toFixed(1)} to ${r.loser.points.toFixed(1)} against ${r.winner.name}.` }));
  }

  const championship = kind === "final" && games[0] ? championshipFor(ctx, games[0], strengths, recap) : null;

  // ─── Bracket picture ───────────────────────────────────────────────────────
  const possibleSeeds = (g: BracketGame): number[] => {
    const side = (fixed: number | null, from: number | null): number[] => {
      if (fixed != null) return [seedByRoster.get(fixed) ?? 0];
      const f = from != null ? byId.get(from) : undefined;
      if (!f) return [];
      if (f.winner != null) return [seedByRoster.get(f.winner) ?? 0];
      return [...side(f.a, f.aFrom), ...side(f.b, f.bFrom)];
    };
    return [...side(g.a, g.aFrom), ...side(g.b, g.bFrom)];
  };
  const slotLabel = (fixed: number | null, from: number | null): string => {
    if (fixed != null) return `${seedByRoster.get(fixed) ?? ""} ${ctx.teamRef(fixed).name}`.trim();
    const f = from != null ? byId.get(from) : undefined;
    if (f?.winner != null) return `${seedByRoster.get(f.winner) ?? ""} ${ctx.teamRef(f.winner).name}`.trim();
    return f ? `Winner ${[...new Set(possibleSeeds(f))].sort((x, y) => x - y).join("/")}` : "TBD";
  };
  const bracket: PlayoffSection["bracket"] = [];
  for (let r = 1; r <= rounds; r++) {
    bracket.push({
      round: r,
      games: main.filter(g => g.round === r).map(g => ({ a: slotLabel(g.a, g.aFrom), b: slotLabel(g.b, g.bFrom), played: g.winner != null })),
    });
  }
  const stages: PlayoffStageTrack[] = [];
  for (let r = 1; r <= rounds; r++) {
    const fromEnd = rounds - r;
    const name = fromEnd === 0 ? "CHAMPIONSHIP" : fromEnd === 1 ? "SEMIFINALS" : r === 1 ? "ROUND 1" : `ROUND ${r}`;
    stages.push({ label: `${name} | WK ${input.playoffWeekStart + r - 1}`, state: r < roundNo ? "done" : r === roundNo ? "current" : "future" });
  }

  const teamsLeft = new Set<number>([...resolved.current.flatMap(g => [g.a, g.b]), ...(roundNo === 1 ? byes.map(b => b.rosterId) : [])]).size;

  // ─── Words ─────────────────────────────────────────────────────────────────
  const intro = introText(kind, ctx, { byes, recap, teamsLeft, gamesCount: resolved.current.length, team });
  const storylines = storylinesFor(kind, { odds, byes, games, byeRoots, recap });

  return {
    kind,
    roundNo,
    rounds,
    stageLabel: stageLabel(kind),
    stages,
    teamsLeft,
    byes,
    games,
    thirdPlace,
    recap,
    eliminated,
    odds,
    swings,
    byeRoots,
    storylines,
    intro,
    pastChampions: [],
    championship,
    simulations: SIMS,
    bracket,
  };
}

// ─── Championship ───────────────────────────────────────────────────────────

const WATCH_STATUSES = ["Questionable", "Doubtful", "Out"];
const UNAVAILABLE = ["Out", "IR", "PUP", "Sus", "NFI", "COV", "Injured Reserve"];

function roadSide(ctx: PlayoffContext, rid: number, semifinal: number | null): RoadSide {
  let w = 0, l = 0, t = 0, pf = 0;
  let best: RoadSide["best"] = null;
  let worstLoss: RoadSide["worstLoss"] = null;
  for (let week = 1; week < ctx.input.playoffWeekStart; week++) {
    const list = ctx.matchupsByWeek[week] || [];
    const mine = list.find(m => m.roster_id === rid);
    if (!mine || mine.matchup_id == null) continue;
    const opp = list.find(m => m.matchup_id === mine.matchup_id && m.roster_id !== rid);
    if (!opp) continue;
    const a = mine.points || 0;
    const b = opp.points || 0;
    if (a === 0 && b === 0) continue;
    pf += a;
    if (a > b) w++;
    else if (a < b) {
      l++;
      if (!worstLoss || b - a > worstLoss.margin) worstLoss = { margin: round2(b - a), week };
    } else t++;
    if (!best || a > best.points) best = { points: round2(a), week };
  }
  const games = w + l + t;
  return {
    name: ctx.teamRef(rid).name,
    record: recText({ w, l, t }),
    pointsFor: round1(pf),
    average: games ? round1(pf / games) : 0,
    best,
    worstLoss,
    semifinal,
  };
}

function championshipFor(
  ctx: PlayoffContext,
  game: PlayoffGameCard,
  strengths: Map<number, SimStrength>,
  recap: PlayoffRecap | null,
): ChampionshipSection {
  const sides = [game.a, game.b];
  const semi = (rid: number) => recap?.results.find(r => r.winner.rosterId === rid)?.winner.points ?? null;
  const favA = game.probA >= 0.5;
  const fav = favA ? game.a : game.b;
  const dog = favA ? game.b : game.a;

  // Injury watch: rerun the win odds without each tagged starter and keep the biggest drop.
  let injury: ChampionshipSection["injury"] = null;
  if (ctx.projectionWithout) {
    sides.forEach((s, i) => {
      const full = ctx.projection(s.rosterId);
      const other = strengths.get(sides[1 - i].rosterId);
      const starting = new Set(full.slots.map(x => x.id));
      for (const sl of full.slots) {
        const p = ctx.players[sl.id];
        if (!p?.injuryStatus || !WATCH_STATUSES.includes(p.injuryStatus) || sl.points <= 0) continue;
        const out = ctx.projectionWithout!(s.rosterId, sl.id);
        const backup = out.slots.filter(x => !starting.has(x.id)).reduce((t, x) => t + x.points, 0);
        const now = gameWinProb(strengths.get(s.rosterId), other);
        const without = gameWinProb({ mean: out.mean, variance: out.variance }, other);
        if (!injury || now - without > injury.now - injury.without) {
          injury = { name: p.name, pos: p.position, team: s.name, status: p.injuryStatus, backupPoints: round1(backup), now, without };
        }
      }
    });
  }

  let edge: ChampionshipSection["edge"] = null;
  for (const row of game.positions ?? []) {
    const theirs = favA ? row.b : row.a;
    const others = favA ? row.a : row.b;
    if (theirs > others && (!edge || theirs - others > edge.theirs - edge.others)) {
      edge = { team: dog.name, pos: row.pos, theirs, others, otherTeam: fav.name };
    }
  }

  const reserve = (ctx.reserves?.(dog.rosterId) ?? []).find(r => {
    const status = ctx.players[r.id]?.injuryStatus;
    return r.points > 0 && !(status && (UNAVAILABLE.includes(status) || status === "Doubtful"));
  });

  return {
    road: [roadSide(ctx, game.a.rosterId, semi(game.a.rosterId)), roadSide(ctx, game.b.rosterId, semi(game.b.rosterId))],
    injury,
    edge,
    bench: reserve
      ? { name: ctx.players[reserve.id]?.name ?? reserve.id, pos: ctx.players[reserve.id]?.position ?? "", team: dog.name, points: round1(reserve.points) }
      : null,
    margin: round1(Math.abs(game.a.projected - game.b.projected)),
    stakes: [],
    records: [],
  };
}

// ─── Text ───────────────────────────────────────────────────────────────────

function introText(
  kind: PlayoffStageKind,
  ctx: PlayoffContext,
  d: { byes: PlayoffTeam[]; recap: PlayoffRecap | null; teamsLeft: number; gamesCount: number; team: (rid: number) => PlayoffTeam },
): string {
  const { input } = ctx;
  if (kind === "round1") {
    const lastIn = input.seedOrder[input.playoffTeams - 1];
    const firstOut = input.seedOrder[input.playoffTeams];
    const parts: string[] = [`Week ${ctx.week - 1} settled the bracket.`];
    if (lastIn != null) parts.push(`${ctx.teamRef(lastIn).name} grabbed the last spot at ${recText(ctx.record(lastIn))}.`);
    if (firstOut != null) {
      const gap = ctx.record(lastIn).pf - ctx.record(firstOut).pf;
      const sameWins = ctx.record(firstOut).w === ctx.record(lastIn).w;
      parts.push(
        sameWins
          ? `${ctx.teamRef(firstOut).name} missed out on points alone, ${Math.abs(gap).toFixed(1)} behind.`
          : `${ctx.teamRef(firstOut).name} finished ${recText(ctx.record(firstOut))} and missed the cut.`,
      );
    }
    if (d.byes.length) parts.push(`${d.byes.map(b => b.name).join(" and ")} ${d.byes.length > 1 ? "rest" : "rests"} while ${d.gamesCount * 2} teams play for survival.`);
    parts.push("Lose and you are done.");
    return parts.join(" ");
  }
  const rs = d.recap?.results ?? [];
  const line = (r: PlayoffResultRow) => `${r.winner.name} beat ${r.loser.name}, ${r.winner.points.toFixed(1)} to ${r.loser.points.toFixed(1)}`;
  if (kind === "semis") {
    return `${rs.map(line).join(". ")}${rs.length ? "." : ""} Four teams are left and two tickets to the final. Win and you play for the trophy.`;
  }
  const closest = [...rs].sort((x, y) => x.margin - y.margin)[0];
  return `One game left. ${rs.map(line).join(", and ")}${rs.length ? "." : ""}${closest ? ` The closest finish of the round was ${closest.margin.toFixed(1)} points.` : ""} By Sunday night, one team gets to call itself champion.`;
}

function storylinesFor(
  kind: PlayoffStageKind,
  d: {
    odds: PlayoffOddsRow[];
    byes: PlayoffTeam[];
    games: PlayoffGameCard[];
    byeRoots: PlayoffSection["byeRoots"];
    recap: PlayoffRecap | null;
  },
): Array<{ lead: string; text: string }> {
  const out: Array<{ lead: string; text: string }> = [];
  const pct = (p: number) => oddsText(p / 100);
  const toss = [...d.games].sort((x, y) => Math.abs(x.probA - 0.5) - Math.abs(y.probA - 0.5))[0];
  if (kind === "round1" && d.byes.length) {
    const share = d.odds.filter(o => d.byes.some(b => b.rosterId === o.team.rosterId)).reduce((t, o) => t + o.title, 0);
    out.push({ lead: "THE BYE EDGE.", text: `${d.byes.map(b => b.name).join(" and ")} skip a round and carry ${pct(share)} of the title odds.` });
    const longest = [...d.odds].filter(o => !o.bye).sort((x, y) => y.team.seed - x.team.seed)[0];
    if (longest) out.push({ lead: "THE LONG ROAD.", text: `A ${longest.team.name} title needs three straight wins, a ${pct(longest.title)} shot from the ${longest.team.seed} seed.` });
  } else if (kind === "semis") {
    const fav = d.odds[0];
    if (fav) out.push({ lead: "THE FAVORITE.", text: `${fav.team.name} lead the field at ${pct(fav.title)} to win it all.` });
    const low = [...d.odds].sort((x, y) => x.title - y.title)[0];
    if (low) out.push({ lead: "STILL ALIVE.", text: `Even ${low.team.name} keep a ${pct(low.title)} shot at the title.` });
  }
  if (toss) {
    const fav = toss.probA >= 0.5 ? toss.a : toss.b;
    const dog = toss.probA >= 0.5 ? toss.b : toss.a;
    const p = Math.max(toss.probA, 1 - toss.probA);
    out.push({
      lead: "THE TOSS-UP.",
      text: `${toss.a.name} vs ${toss.b.name} is the closest game on the slate, with ${fav.name} at ${pct(p * 100)} over ${dog.name}.`,
    });
  }
  return out.slice(0, 3);
}
