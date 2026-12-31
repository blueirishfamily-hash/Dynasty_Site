/**
 * Championship edition: five pages (the title game, the road to it, the season race, odds and form, what decides it).
 * The two season journey pages are left out when their data could not be loaded.
 *
 * Layout values are in design mockup pixels (816 x 1056); the Canvas draws in points at three quarters of that.
 * This file and weeklyReportPdf.ts import each other; nothing here uses the imports until a page is drawn.
 */
import type { ReportData } from "@shared/weeklyReport";
import { oddsText, type ChampionshipJourney, type JourneySide, type PlayoffGameCard, type PlayoffSection, type RoadSide } from "@shared/playoffReport";
import { Canvas, COLORS, fmt, type RGB } from "./weeklyReportPdf";

const S = 0.75;
const LEFT = 44;
const RIGHT = 816 - 44;
const W = RIGHT - LEFT;
const CARD: RGB = [10, 15, 24];
const GOLD_BG: RGB = [26, 22, 8];
const GOLD_LINE: RGB = [58, 47, 16];
interface O {
  size: number;
  color?: RGB;
  bold?: boolean;
  /** Oswald. */
  head?: boolean;
  spacing?: number;
  align?: "left" | "center" | "right";
}

/** A drawing surface in mockup pixels. */
function pen(c: Canvas) {
  const font = (o: O) => (o.head ? "display" : "body") as "display" | "body";
  const width = (s: string, o: O) => c.width(s, o.size * S, o.bold ?? !!o.head, font(o)) / S + s.length * (o.spacing ?? 0);
  const text = (s: string, x: number, y: number, o: O) => {
    // jsPDF leaves letter spacing out of the text width, so alignment is worked out here.
    const w = o.align && o.align !== "left" ? width(s, o) : 0;
    const left = o.align === "right" ? x - w : o.align === "center" ? x - w / 2 : x;
    c.text(s, left * S, y * S, { size: o.size * S, color: o.color ?? COLORS.text, bold: o.bold ?? !!o.head, font: font(o), spacing: (o.spacing ?? 0) * S });
  };
  const fit = (s: string, max: number, o: O) => c.fit(s, (max - s.length * (o.spacing ?? 0)) * S, o.size * S, o.bold ?? !!o.head, font(o));
  const wrap = (s: string, max: number, o: O) => c.wrap(s, max * S, o.size * S, o.bold ?? !!o.head, font(o));
  const rect = (x: number, y: number, w: number, h: number, color: RGB) => c.fillRect(x * S, y * S, w * S, h * S, color);
  const box = (x: number, y: number, w: number, h: number, border: RGB, fill?: RGB) => c.box(x * S, y * S, w * S, h * S, border, fill);
  const rule = (x1: number, x2: number, y: number, color: RGB = COLORS.line) => c.rule(x1 * S, x2 * S, y * S, color, 0.6);
  const section = (label: string, x: number, y: number, w: number, color: RGB = COLORS.green) => {
    const o: O = { size: 14, head: true, bold: false, color, spacing: 2 };
    const s = fit(label, w, o);
    text(s, x, y + 12, o);
    const tw = width(s, o) + 10;
    if (tw < w) rule(x + tw, x + w, y + 7);
  };
  /** The largest size, up to o.size, at which every name fits whole. Names that sit side by side share it. */
  const fitAll = (names: string[], max: number, o: O) => {
    let size = o.size;
    while (size > 5 && names.some(n => width(n, { ...o, size }) > max)) size -= 0.5;
    return size;
  };
  /** The same for headings that may take two lines, breaking only between words. */
  const fitLines = (texts: string[], max: number, o: O) => {
    let size = o.size;
    const tooBig = (t: string) => {
      const at = { ...o, size };
      // Letter spacing is not part of the wrapping width, so room is taken off for it first.
      const room = max - (o.spacing ?? 0) * 20;
      return wrap(t, room, at).length > 2 || t.split(" ").some(word => width(word, at) > max);
    };
    while (size > 5 && texts.some(tooBig)) size -= 0.5;
    return { size, lines: texts.map(t => wrap(t, max - (o.spacing ?? 0) * 20, { ...o, size })) };
  };
  return { text, width, fit, fitAll, fitLines, wrap, rect, box, rule, section };
}
type Pen = ReturnType<typeof pen>;

/** Each finalist keeps one colour on every page: green for the favourite, blue for the other. */
function finalists(g: PlayoffGameCard) {
  const favA = g.probA >= 0.5;
  const a = favA ? COLORS.green : COLORS.cold;
  const b = favA ? COLORS.cold : COLORS.green;
  /** By team name; teams outside the title game stay green. */
  const of = (name: string) => (name === g.a.name ? a : name === g.b.name ? b : COLORS.green);
  return { a, b, of };
}

function frame(c: Canvas, report: ReportData, no: number, total: number): Pen {
  c.page(no === 1);
  const d = pen(c);
  const nameO: O = { size: 13, head: true, color: COLORS.green, spacing: 3 };
  const name = d.fit(report.leagueName.toUpperCase(), 320, nameO);
  d.text(name, LEFT, 44, nameO);
  const weekO: O = { size: 11, bold: true, color: COLORS.mid, spacing: 1, align: "right" };
  const week = `${report.season} | WEEK ${report.week}`;
  d.text(week, RIGHT, 44, weekO);
  const chipO: O = { size: 10, bold: true, color: COLORS.dark, spacing: 2 };
  const chip = "CHAMPIONSHIP EDITION";
  const chipW = d.width(chip, chipO) + 20;
  const chipX = RIGHT - d.width(week, weekO) - 12 - chipW;
  d.rect(chipX, 31, chipW, 19, COLORS.amber);
  d.text(chip, chipX + 10, 44, chipO);
  d.rule(LEFT + d.width(name, nameO) + 12, chipX - 12, 40);
  d.rule(LEFT, RIGHT, 1012);
  d.text(`${report.leagueName}  |  ${report.season} Season  |  Championship Edition`, LEFT, 1030, { size: 9.5, color: COLORS.mid });
  d.text(`${no} / ${total}`, RIGHT, 1030, { size: 9.5, color: COLORS.mid, align: "right" });
  return d;
}

function title(d: Pen, head: string, sub: string) {
  d.text(head, LEFT, 110, { size: 46, head: true });
  const o: O = { size: 11, bold: true, color: COLORS.mid, spacing: 1.5 };
  d.text(d.fit(sub.toUpperCase(), W, o), LEFT, 132, o);
}

// ─── Page 1: the title game ─────────────────────────────────────────────────

function pageOne(c: Canvas, report: ReportData, p: PlayoffSection, g: PlayoffGameCard, total: number) {
  const d = frame(c, report, 1, total);
  let y = 66;

  const stageW = (W - 6 * (p.stages.length - 1)) / p.stages.length;
  p.stages.forEach((s, i) => {
    const x = LEFT + i * (stageW + 6);
    const color = s.state === "done" ? COLORS.green : COLORS.amber;
    d.rect(x, y, stageW, 5, color);
    d.text(s.label, x, y + 21, { size: 10, bold: true, color, spacing: 1.5 });
  });
  y += 34;

  // Hero
  const introO: O = { size: 13, color: COLORS.mid };
  const intro = d.wrap(p.intro, W - 52, introO).slice(0, 4);
  const heroH = 102 + intro.length * 19;
  d.box(LEFT, y, W, heroH, GOLD_LINE, GOLD_BG);
  d.rect(LEFT, y, 5, heroH, COLORS.amber);
  d.text("THE CHAMPIONSHIP", LEFT + 26, y + 24, { size: 10, bold: true, color: COLORS.amber, spacing: 2.5 });
  let hs = 60;
  while (hs > 30 && d.width("FOR ALL THE MARBLES.", { size: hs, head: true, spacing: 1 }) > W - 52) hs -= 2;
  d.text("FOR ALL THE MARBLES.", LEFT + 26, y + 80, { size: hs, head: true, spacing: 1 });
  intro.forEach((l, i) => d.text(l, LEFT + 26, y + 106 + i * 19, introO));
  y += heroH + 12;

  // Title game card
  const m = report.preview.matchups.find(x => [x.a.rosterId, x.b.rosterId].includes(g.a.rosterId) && [x.a.rosterId, x.b.rosterId].includes(g.b.rosterId));
  const h = m?.history && m.history.meetings > 0 ? m.history : null;
  const flipped = !!m && m.a.rosterId !== g.a.rosterId;
  const rivalry = !!h && h.meetings >= 6 && Math.abs(h.aWins - h.bWins) <= 1;
  const cardH = 214;
  d.box(LEFT, y, W, cardH, GOLD_LINE, CARD);
  const x0 = LEFT + 22;
  const x1 = RIGHT - 22;
  d.text(g.tag, x0, y + 22, { size: 10, bold: true, color: COLORS.mid, spacing: 1.5 });
  if (rivalry) {
    const o: O = { size: 9, bold: true, color: COLORS.amber, spacing: 1.5 };
    const w = d.width("CLOSE RIVALRY", o) + 14;
    d.box(x1 - w, y + 10, w, 17, COLORS.amber);
    d.text("CLOSE RIVALRY", x1 - w + 7, y + 22, o);
  }
  const team = finalists(g);
  const colA = team.a;
  const colB = team.b;
  d.text(`#${g.a.seed} SEED | ${g.a.record}`, x0, y + 50, { size: 10, bold: true, color: COLORS.mid });
  d.text(`#${g.b.seed} SEED | ${g.b.record}`, x1, y + 50, { size: 10, bold: true, color: COLORS.mid, align: "right" });
  const nameO: O = { size: 30, head: true };
  const titleNames = [g.a.name.toUpperCase(), g.b.name.toUpperCase()];
  nameO.size = d.fitAll(titleNames, 215, nameO);
  d.text(titleNames[0], x0, y + 84, { ...nameO, color: colA });
  d.text(titleNames[1], x1, y + 84, { ...nameO, color: colB, align: "right" });
  const mid = LEFT + W / 2;
  d.text(fmt(g.a.projected), mid - 22, y + 86, { size: 40, head: true, color: colA, align: "right" });
  d.text("PROJ", mid, y + 84, { size: 10, color: COLORS.mid, align: "center" });
  d.text(fmt(g.b.projected), mid + 22, y + 86, { size: 40, head: true, color: colB });

  const by = y + 104;
  const barX = x0 + 62;
  const barW = x1 - x0 - 124;
  d.text(oddsText(g.probA), x0, by + 11, { size: 18, head: true, color: colA });
  d.text(oddsText(1 - g.probA), x1, by + 11, { size: 18, head: true, color: colB, align: "right" });
  d.rect(barX, by, barW * g.probA, 8, colA);
  d.rect(barX + barW * g.probA, by, barW * (1 - g.probA), 8, colB);
  d.rule(x0, x1, y + 128);

  // Series, streak and how they got here
  const champ = p.championship!;
  let series = "FIRST MEETING";
  let seriesSub = "No earlier games between them";
  let streak = "NONE";
  let streakSub = "";
  if (h) {
    const aw = flipped ? h.bWins : h.aWins;
    const bw = flipped ? h.aWins : h.bWins;
    const run = flipped ? -h.streak : h.streak;
    series = aw === bw ? `TIED ${aw}-${bw}` : `${(aw > bw ? g.a.name : g.b.name).toUpperCase()} LEAD ${Math.max(aw, bw)}-${Math.min(aw, bw)}`;
    seriesSub = "";
    if (run !== 0) streak = `${(run > 0 ? g.a.name : g.b.name).toUpperCase()} W${Math.abs(run)}`;
    if (h.last) streakSub = `Last: ${h.last.season} Wk ${h.last.week}, ${fmt(Math.max(h.last.aScore, h.last.bScore))} to ${fmt(Math.min(h.last.aScore, h.last.bScore))}`;
  }
  const semis = champ.road.map(r => (r.semifinal == null ? "-" : fmt(r.semifinal))).join(" | ");
  const beat = p.recap?.results ?? [];
  const cells = [
    { label: "ALL-TIME SERIES", value: series, sub: seriesSub },
    { label: "CURRENT STREAK", value: streak, sub: streakSub },
    { label: "SEMIFINAL SCORES", value: semis, sub: beat.length ? `Margins of ${beat.map(r => fmt(r.margin)).join(" and ")}` : "" },
  ];
  const cw = (x1 - x0 - 32) / 3;
  cells.forEach((cell, i) => {
    const x = x0 + i * (cw + 16);
    d.text(cell.label, x, y + 150, { size: 9.5, bold: true, color: COLORS.mid, spacing: 1.2 });
    let size = 22;
    size = d.fitAll([cell.value], cw, { size, head: true });
    d.text(cell.value, x, y + 178, { size, head: true });
    if (cell.sub) d.text(d.fit(cell.sub, cw, { size: 11 }), x, y + 198, { size: 11, color: COLORS.mid });
  });
  y += cardH + 14;

  // Position by position
  const rows = g.positions ?? [];
  if (rows.length) {
    d.section("POSITION BY POSITION | PROJECTED POINTS", LEFT, y, W);
    y += 26;
    const rowH = Math.min(21, 130 / rows.length);
    const max = Math.max(1, ...rows.flatMap(r => [r.a, r.b]));
    const half = (W - 46 - 40 * 2 - 40) / 2;
    const lx = LEFT + 50;
    const rx = mid + 33;
    rows.forEach(r => {
      const base = y + 12;
      d.text(fmt(r.a), LEFT + 40, base + 1, { size: 15, head: true, color: colA, align: "right" });
      d.rect(lx, y + 3, half, 7, COLORS.line);
      d.rect(lx + half * (1 - r.a / max), y + 3, (half * r.a) / max, 7, colA);
      d.text(r.pos, mid, base - 1, { size: 11, bold: true, align: "center" });
      d.rect(rx, y + 3, half, 7, COLORS.line);
      d.rect(rx, y + 3, (half * r.b) / max, 7, colB);
      d.text(fmt(r.b), RIGHT - 40, base + 1, { size: 15, head: true, color: colB });
      y += rowH;
    });
    d.text(g.a.name.toUpperCase(), LEFT, y + 12, { size: 10, color: colA });
    d.text(g.b.name.toUpperCase(), RIGHT, y + 12, { size: 10, color: colB, align: "right" });
    y += 26;
  }

  // Players to watch
  if (g.keyPlayers.length) {
    d.section("PLAYERS TO WATCH", LEFT, y, W);
    y += 24;
    const pw = (W - 30) / 4;
    const tagO: O = { size: 9.5, bold: true, spacing: 0.6 };
    const tags = d.fitLines(g.keyPlayers.slice(0, 4).map(k => `${k.pos} | ${k.team.toUpperCase()}`), pw - 20, tagO);
    // A long team name takes a second line, and every card grows with it.
    const extra = Math.max(...tags.lines.map(l => l.length)) > 1 ? 12 : 0;
    g.keyPlayers.slice(0, 4).forEach((k, i) => {
      const x = LEFT + i * (pw + 10);
      d.box(x, y, pw, 58 + extra, COLORS.line, CARD);
      tags.lines[i].forEach((l, j) => d.text(l, x + 10, y + 16 + j * 12, { ...tagO, size: tags.size, color: COLORS.mid }));
      const no: O = { size: 16, head: true };
      d.text(d.fit(k.name.toUpperCase(), pw - 20, no), x + 10, y + 36 + extra, { ...no, color: k.side === "a" ? colA : colB });
      d.text(`${fmt(k.points)} projected`, x + 10, y + 51 + extra, { size: 11, color: COLORS.mid });
    });
    y += 72 + extra;
  }

  // Third place game and past champions
  const colW = (W - 22) / 2;
  const t = p.thirdPlace;
  if (t) {
    d.section("THIRD PLACE GAME", LEFT, y, colW);
    d.box(LEFT, y + 22, colW, 78, COLORS.line);
    const thirdSize = d.fitAll([t.a.name.toUpperCase(), t.b.name.toUpperCase()], colW - 90, { size: 16, head: true });
    [t.a, t.b].forEach((s, i) => {
      const color = (i === 0) === t.probA >= 0.5 ? COLORS.green : COLORS.mid;
      d.text(s.name.toUpperCase(), LEFT + 14, y + 44 + i * 22, { size: thirdSize, head: true, color });
      d.text(fmt(s.projected), LEFT + colW - 14, y + 45 + i * 22, { size: 18, head: true, color, align: "right" });
    });
    const fav = t.probA >= 0.5 ? t.a : t.b;
    d.text(d.fit(`${fav.name} are a ${oddsText(Math.max(t.probA, 1 - t.probA))} favorite.`, colW - 28, { size: 11 }), LEFT + 14, y + 91, { size: 11, color: COLORS.mid });
  }
  if (p.pastChampions.length) {
    const x = LEFT + colW + 22;
    d.section("PAST CHAMPIONS", x, y, colW);
    const champSize = d.fitAll(p.pastChampions.slice(0, 3).map(ch => ch.name), colW - 60, { size: 12, bold: true });
    p.pastChampions.slice(0, 3).forEach((ch, i) => {
      const ry = y + 24 + i * 25;
      d.rule(x, x + colW, ry, COLORS.rowLine);
      d.text(ch.season, x, ry + 18, { size: 16, head: true, color: COLORS.amber });
      d.text(ch.name, x + 60, ry + 17, { size: champSize, bold: true });
    });
  }
}

// ─── Page 2: road to the title ──────────────────────────────────────────────

function pageTwo(c: Canvas, report: ReportData, p: PlayoffSection, g: PlayoffGameCard, total: number) {
  const d = frame(c, report, 2, total);
  const [a, b] = p.championship!.road;
  title(d, "ROAD TO THE TITLE", `How ${a.name} and ${b.name} got here`);
  let y = 152;

  d.section("SEASON SIDE BY SIDE", LEFT, y, W);
  y += 24;
  const team = finalists(g);
  const headNames = [a.name.toUpperCase(), b.name.toUpperCase()];
  const headSize = d.fitAll(headNames, 340, { size: 18, head: true });
  d.text(headNames[0], LEFT, y + 18, { size: headSize, head: true, color: team.a });
  d.text(headNames[1], RIGHT, y + 18, { size: headSize, head: true, color: team.b, align: "right" });
  y += 28;
  const num = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const lines: Array<[string, (r: RoadSide) => string]> = [
    ["REGULAR SEASON", r => r.record],
    ["POINTS FOR", r => num(r.pointsFor)],
    ["AVERAGE SCORE", r => num(r.average)],
    ["BEST WEEK", r => (r.best ? `${fmt(r.best.points)} (Wk ${r.best.week})` : "-")],
    ["WORST LOSS", r => (r.worstLoss ? `BY ${fmt(r.worstLoss.margin)} (Wk ${r.worstLoss.week})` : "NONE")],
    ["SEMIFINAL SCORE", r => (r.semifinal == null ? "-" : fmt(r.semifinal))],
  ];
  for (const [label, value] of lines) {
    d.rule(LEFT, RIGHT, y, COLORS.rowLine);
    d.text(value(a), LEFT, y + 19, { size: 16, head: true });
    d.text(label, LEFT + W / 2, y + 17, { size: 10, bold: true, color: COLORS.mid, spacing: 1.2, align: "center" });
    d.text(value(b), RIGHT, y + 19, { size: 16, head: true, align: "right" });
    y += 26;
  }
  y += 14;

  const recap = p.recap;
  if (!recap) return;
  d.section("SEMIFINAL RECAP", LEFT, y, W);
  y += 24;
  for (const r of recap.results.slice(0, 2)) {
    d.box(LEFT, y, W, 82, COLORS.line, CARD);
    d.text(r.tag, LEFT + 16, y + 19, { size: 10, bold: true, color: COLORS.mid, spacing: 1.5 });
    const no: O = { size: 20, head: true };
    no.size = d.fitAll([r.winner.name.toUpperCase(), r.loser.name.toUpperCase()], 220, no);
    d.text(r.winner.name.toUpperCase(), LEFT + 16, y + 51, { ...no, color: team.of(r.winner.name) });
    d.text(r.loser.name.toUpperCase(), RIGHT - 16, y + 51, { ...no, color: COLORS.mid, align: "right" });
    const mid = LEFT + W / 2;
    d.text(fmt(r.winner.points), mid - 8, y + 53, { size: 30, head: true, color: team.of(r.winner.name), align: "right" });
    d.text(fmt(r.loser.points), mid + 8, y + 53, { size: 30, head: true, color: COLORS.mid });
    const bench = r.loserBench >= 3 ? ` ${r.loser.name} left ${fmt(r.loserBench)} points on the bench.` : "";
    d.text(d.fit(`A ${fmt(r.margin)} point win.${bench}`, W - 32, { size: 11 }), LEFT + 16, y + 72, { size: 11, color: COLORS.mid });
    y += 90;
  }
  y += 10;

  const colW = (W - 22) / 2;
  const rx = LEFT + colW + 22;
  d.section("TOP PERFORMANCES", LEFT, y, colW);
  d.section("AWARDS OF THE ROUND", rx, y, colW, COLORS.hot);
  y += 22;
  const topSize = d.fitAll(recap.top.slice(0, 3).map(t => t.team), colW - 70, { size: 11 });
  const awardSize = d.fitAll(recap.awards.slice(0, 3).map(a => a.team.name), colW, { size: 13, bold: true });
  for (let i = 0; i < 3; i++) {
    const ry = y + i * 54;
    const t = recap.top[i];
    if (t) {
      d.rule(LEFT, LEFT + colW, ry, COLORS.rowLine);
      d.text(t.pos, LEFT, ry + 16, { size: 9.5, bold: true, color: team.of(t.team), spacing: 1.5 });
      d.text(d.fit(t.name, colW - 70, { size: 13, bold: true }), LEFT, ry + 32, { size: 13, bold: true });
      d.text(t.team, LEFT, ry + 47, { size: topSize, color: COLORS.mid });
      d.text(fmt(t.points), LEFT + colW, ry + 36, { size: 22, head: true, color: team.of(t.team), align: "right" });
    }
    const aw = recap.awards[i];
    if (aw) {
      d.rule(rx, rx + colW, ry, COLORS.rowLine);
      d.text(aw.title, rx, ry + 16, { size: 9.5, bold: true, color: COLORS.hot, spacing: 1.5 });
      d.text(aw.team.name, rx, ry + 32, { size: awardSize, bold: true });
      d.text(d.fit(aw.detail, colW, { size: 11 }), rx, ry + 47, { size: 11, color: COLORS.mid });
    }
  }
  y += 3 * 54 + 14;

  d.section("LINEUP EFFICIENCY | POINTS VS BEST POSSIBLE LINEUP", LEFT, y, W);
  y += 24;
  // The name column widens for long names before any of them has to shrink.
  const effNames = recap.efficiency.slice(0, 4).map(e => e.name);
  const nameW = Math.min(270, Math.max(150, ...effNames.map(n => d.width(n, { size: 11, bold: true }))));
  const effSize = d.fitAll(effNames, nameW, { size: 11, bold: true });
  for (const e of recap.efficiency.slice(0, 4)) {
    const value = Math.min(100, e.pct);
    d.text(e.name, LEFT, y + 11, { size: effSize, bold: true });
    // The same scale as the other editions: it rates the lineup, so it does not use the team colours.
    const rating = e.pct >= 90 ? COLORS.green : e.pct >= 75 ? COLORS.amber : COLORS.hot;
    const bx = LEFT + nameW + 12;
    const bw = W - nameW - 12 - 140;
    d.rect(bx, y + 4, bw, 7, COLORS.line);
    d.rect(bx, y + 4, (bw * value) / 100, 7, rating);
    d.text(`${value}%`, bx + bw + 10, y + 12, { size: 14, head: true, color: rating });
    d.text(`${fmt(e.actual)} / ${fmt(e.optimal)}`, RIGHT, y + 11, { size: 11, color: COLORS.mid, align: "right" });
    y += 19;
  }
}

// ─── Page 3: what decides it ────────────────────────────────────────────────

function row(d: Pen, y: number, r: { label: string; color: RGB; title: string; detail: string; value: string }): number {
  d.rule(LEFT, RIGHT, y, COLORS.rowLine);
  const valueO: O = { size: 22, head: true, color: r.color, align: "right" };
  d.text(r.value, RIGHT, y + 40, valueO);
  const room = W - d.width(r.value, valueO) - 16;
  d.text(r.label, LEFT, y + 18, { size: 9.5, bold: true, color: r.color, spacing: 1.5 });
  d.text(d.fit(r.title, room, { size: 13, bold: true }), LEFT, y + 37, { size: 13, bold: true });
  const lines = d.wrap(r.detail, room, { size: 11 }).slice(0, 2);
  lines.forEach((l, i) => d.text(l, LEFT, y + 55 + i * 15, { size: 11, color: COLORS.mid }));
  return y + 50 + lines.length * 15;
}

function pageLast(c: Canvas, report: ReportData, p: PlayoffSection, total: number) {
  const d = frame(c, report, total, total);
  const x = p.championship!;
  const team = finalists(p.games[0]);
  title(d, "WHAT DECIDES IT", "Swing factors and what is on the line");
  let y = 152;

  d.section("WHAT COULD SWING IT", LEFT, y, W);
  y += 24;
  const inj = x.injury;
  y = row(
    d,
    y,
    inj
      ? {
          label: "INJURY WATCH",
          color: COLORS.hot,
          title: `${inj.name}, ${inj.pos}, ${inj.team}: ${inj.status.toLowerCase()}`,
          detail:
            `If he sits${inj.backupPoints > 0 ? ` and a ${fmt(inj.backupPoints)} point backup starts` : ""}, ` +
            `${inj.team} go from a ${oddsText(inj.now)} chance to win to about ${oddsText(inj.without)}.`,
          value: inj.status.toUpperCase(),
        }
      : { label: "INJURY WATCH", color: COLORS.green, title: "No injury tags in either lineup", detail: "Neither projected lineup has a starter listed as questionable, doubtful or out.", value: "CLEAR" },
  );
  const e = x.edge;
  if (e) {
    y = row(d, y, {
      label: "UNDERDOG'S EDGE",
      color: team.of(e.team),
      title: `${e.team} at ${e.pos}`,
      detail: `${e.team} project ${fmt(e.theirs)} to ${fmt(e.others)} for ${e.otherTeam}, their largest position advantage.`,
      value: `+${fmt(e.theirs - e.others)}`,
    });
  }
  if (x.bench) {
    y = row(d, y, {
      label: "BENCH PLAYER TO KNOW",
      color: team.of(x.bench.team),
      title: `${x.bench.name}, ${x.bench.pos}, ${x.bench.team}`,
      detail: `The underdog's top projected reserve if a starter is ruled out late.`,
      value: fmt(x.bench.points),
    });
  }
  y = row(d, y, {
    label: "THE MARGIN",
    color: COLORS.green,
    title: `${fmt(x.margin)} projected points separate them`,
    detail: x.margin < 7 ? "One long touchdown is enough to flip the result." : x.margin < 15 ? "A couple of big plays could close that." : "The underdog needs a big day to close that.",
    value: fmt(x.margin),
  });
  y += 16;

  if (x.stakes.length) {
    d.section("WHAT A WIN MEANS", LEFT, y, W, COLORS.amber);
    y += 24;
    const colW = (W - 22) / 2;
    const body = x.stakes.map(s => d.wrap(s.detail, colW - 36, { size: 12 }));
    const h = 92 + Math.max(...body.map(b => b.length)) * 18;
    const stakeSize = d.fitAll(x.stakes.slice(0, 2).map(s => s.team.toUpperCase()), colW - 36, { size: 20, head: true });
    x.stakes.slice(0, 2).forEach((s, i) => {
      const bx = LEFT + i * (colW + 22);
      d.box(bx, y, colW, h, GOLD_LINE, GOLD_BG);
      d.text(s.team.toUpperCase(), bx + 18, y + 33, { size: stakeSize, head: true, color: i === 0 ? team.a : team.b });
      d.text(s.headline, bx + 18, y + 70, { size: 28, head: true, color: COLORS.amber });
      body[i].forEach((l, j) => d.text(l, bx + 18, y + 94 + j * 18, { size: 12, color: COLORS.mid }));
    });
    y += h + 16;
  }

  if (x.records.length) {
    d.section("RECORDS WITHIN REACH", LEFT, y, W, COLORS.amber);
    y += 24;
    for (const r of x.records) y = row(d, y, { ...r, color: COLORS.amber });
  }
}

// ─── Pages 3 and 4: the season journey ──────────────────────────────────────

export const championshipPageCount = (p: PlayoffSection): number => (p.championship?.journey ? 5 : 3);

interface ChartOptions {
  y: number;
  h: number;
  lo: number;
  hi: number;
  ticks: number[];
  label: (v: number) => string;
  weeks: number[];
  /** Standings: 1 at the top, with the rank written in a marker every week and no shading or end labels. */
  ranks?: boolean;
  notes?: Array<{ week: number; value: number; color: RGB; text: string; dy: number }>;
}

const CHART_L = LEFT + 40;
const CHART_R = RIGHT - 56;

type Point = [number, number];

/** Bezier segments through the points that never overshoot them, as [c1x, c1y, c2x, c2y, x, y] in mockup pixels. */
function curve(pts: Point[]): number[][] {
  const n = pts.length;
  const slope = pts.slice(1).map((q, i) => (q[1] - pts[i][1]) / (q[0] - pts[i][0]));
  const m = pts.map((_, i) => {
    if (i === 0) return slope[0];
    if (i === n - 1) return slope[n - 2];
    const [x, y] = [slope[i - 1], slope[i]];
    return x * y <= 0 ? 0 : (2 * x * y) / (x + y);
  });
  return pts.slice(1).map((q, i) => {
    const h = (q[0] - pts[i][0]) / 3;
    return [pts[i][0] + h, pts[i][1] + m[i] * h, q[0] - h, q[1] - m[i + 1] * h, q[0], q[1]];
  });
}

/** jsPDF wants each segment relative to the end of the one before. */
function relative(start: Point, segs: number[][]): number[][] {
  let [px, py] = start;
  return segs.map(sg => {
    const out = sg.map((v, i) => (v - (i % 2 ? py : px)) * S);
    px = sg[4];
    py = sg[5];
    return out;
  });
}

function lineChart(c: Canvas, d: Pen, series: Array<{ values: number[]; color: RGB }>, o: ChartOptions) {
  const doc = c.doc;
  const n = o.weeks.length;
  const top = o.y + (o.ranks ? 10 : 8);
  const bottom = o.y + o.h - 20;
  const xAt = (i: number) => CHART_L + (i * (CHART_R - CHART_L)) / Math.max(1, n - 1);
  const yAt = (v: number) => top + ((o.ranks ? v - o.lo : o.hi - v) / (o.hi - o.lo || 1)) * (bottom - top);
  const step = (CHART_R - CHART_L) / Math.max(1, n - 1);
  const alpha = (opacity: number, draw: () => void) => {
    doc.saveGraphicsState();
    doc.setGState(doc.GState({ opacity, "stroke-opacity": opacity }));
    draw();
    doc.restoreGraphicsState();
  };
  const dot = (x: number, y: number, r: number, color: RGB, fill?: RGB) => {
    doc.setDrawColor(...color);
    doc.setFillColor(...(fill ?? color));
    doc.setLineWidth(1.5);
    doc.circle(x * S, y * S, r * S, "FD");
  };

  alpha(0.025, () => {
    for (let i = 0; i < n; i += 2) d.rect(xAt(i) - step / 2, top - 6, step, bottom - top + 12, [255, 255, 255]);
  });
  for (const v of o.ticks) {
    doc.setLineDashPattern([1.5, 3], 0);
    d.rule(CHART_L, CHART_R, yAt(v));
    doc.setLineDashPattern([], 0);
    d.text(o.label(v), CHART_L - 10, yAt(v) + 3, { size: 10, color: COLORS.mid, align: "right" });
  }
  o.weeks.forEach((w, i) => d.text(String(w), xAt(i), o.y + o.h - 2, { size: 10, color: COLORS.mid, align: "center" }));

  const drawn = series.map(s => {
    const pts = s.values.map((v, i) => [xAt(i), yAt(v)] as Point);
    return { ...s, pts, segs: curve(pts) };
  });
  // The second team is drawn first, so the favourite's line stays on top.
  const order = [...drawn].reverse();
  if (!o.ranks) {
    for (const s of order) {
      const start = s.pts[0];
      const end = s.pts[s.pts.length - 1];
      const base = yAt(o.lo);
      const area = [
        ...relative(start, s.segs),
        [0, (base - end[1]) * S],
        [(start[0] - end[0]) * S, 0],
      ];
      const highest = Math.min(...s.pts.map(q => q[1]));
      const band = (base - highest) / 14;
      doc.saveGraphicsState();
      doc.lines(area, start[0] * S, start[1] * S, [1, 1], null, true);
      doc.clip();
      doc.discardPath();
      // Stacked bands fading downwards stand in for a gradient.
      for (let k = 0; k < 14; k++) {
        alpha(0.26 * (1 - k / 14), () => d.rect(CHART_L, highest + k * band, CHART_R - CHART_L, band, s.color));
      }
      doc.restoreGraphicsState();
    }
  }
  doc.setLineCap("round");
  for (const s of order) {
    const stroke = (width: number) => {
      doc.setDrawColor(...s.color);
      doc.setLineWidth(width * S);
      doc.lines(relative(s.pts[0], s.segs), s.pts[0][0] * S, s.pts[0][1] * S, [1, 1], "S");
    };
    alpha(0.14, () => stroke(10));
    stroke(o.ranks ? 4 : 3);
    if (o.ranks) {
      s.pts.forEach(([x, y], i) => {
        dot(x, y, 8.5, s.color, COLORS.dark);
        d.text(String(s.values[i]), x, y + 3.5, { size: 10, bold: true, align: "center" });
      });
    }
  }
  doc.setLineCap("butt");

  for (const note of o.notes ?? []) {
    const i = o.weeks.indexOf(note.week);
    if (i < 0) continue;
    const x = xAt(i);
    const y = yAt(note.value);
    dot(x, y, 5, note.color, COLORS.dark);
    const style: O = { size: 10.5, bold: true };
    const half = d.width(note.text, style) / 2;
    d.text(note.text, Math.min(Math.max(x, CHART_L + half), CHART_R - half), Math.min(Math.max(y + note.dy, top + 8), bottom - 4), { ...style, align: "center" });
  }

  if (o.ranks) return;
  const last = drawn.map(s => ({ color: s.color, value: s.values[n - 1], x: xAt(n - 1), y: yAt(s.values[n - 1]), at: yAt(s.values[n - 1]) }));
  const same = last[0].value === last[1].value;
  if (!same && Math.abs(last[0].at - last[1].at) < 22) {
    const mid = (last[0].at + last[1].at) / 2;
    const up = last[0].at <= last[1].at ? 0 : 1;
    last[up].at = mid - 11;
    last[1 - up].at = mid + 11;
  }
  // Teams that finish level share one label.
  for (const e of same ? [{ ...last[0], color: COLORS.text }] : last) {
    dot(e.x, e.y, 4.5, e.color);
    doc.setFillColor(...e.color);
    doc.roundedRect((CHART_R + 9) * S, (e.at - 10) * S, 46 * S, 20 * S, 10 * S, 10 * S, "F");
    d.text(o.label(e.value), CHART_R + 32, e.at + 4.5, { size: 12.5, head: true, color: COLORS.dark, align: "center" });
  }
}

/** Title and the key to the two colours. */
function journeyHeader(d: Pen, head: string, sub: string, sides: ChampionshipJourney["sides"], colors: RGB[]) {
  title(d, head, sub);
  const o: O = { size: 11, bold: true };
  const names = sides.map(s => s.name.toUpperCase());
  o.size = d.fitAll(names, W / 2 - 40, o);
  let x = LEFT;
  names.forEach((name, i) => {
    d.rect(x, 144, 8, 8, colors[i]);
    d.text(name, x + 12, 152, { ...o, color: colors[i] });
    x += 12 + d.width(name, o) + 22;
  });
}

/** Evenly spaced axis values covering the data. */
function scale(values: number[], step: number, floor?: number) {
  const lo = floor ?? Math.floor(Math.min(0, ...values) / step) * step;
  const hi = Math.max(lo + step, Math.ceil(Math.max(...values) / step) * step);
  const ticks: number[] = [];
  for (let v = lo; v <= hi; v += step) ticks.push(v);
  return { lo, hi, ticks };
}

function seasonRacePage(c: Canvas, report: ReportData, g: PlayoffGameCard, j: ChampionshipJourney, total: number) {
  const d = frame(c, report, 3, total);
  const team = finalists(g);
  const colors = [team.a, team.b];
  journeyHeader(d, "THE SEASON RACE", "Standings, points and results, week by week", j.sides, colors);
  const series = (values: (s: JourneySide) => number[]) => j.sides.map((s, i) => ({ values: values(s), color: colors[i] }));
  let y = 160;

  d.section("STANDINGS RANK BY WEEK", LEFT, y, W);
  y += 24;
  // Ranks run from first place down to the lowest either finalist reached.
  const worst = Math.min(j.teamCount, Math.max(5, ...j.sides.flatMap(s => s.ranks)) + 1);
  const rankTicks = Array.from({ length: worst }, (_, i) => i + 1).filter(r => worst <= 6 || r % 2 === 1);
  lineChart(c, d, series(s => s.ranks), { y, h: 178, lo: 1, hi: worst, ticks: rankTicks, label: v => `#${v}`, weeks: j.weeks, ranks: true });
  y += 190;

  d.section("POINTS RACE | RUNNING TOTAL ABOVE LEAGUE AVERAGE", LEFT, y, W);
  y += 24;
  const all = j.sides.flatMap(s => s.vsAverage);
  const span = Math.max(...all, 0) - Math.min(...all, 0);
  const points = scale(all, span > 400 ? 200 : span > 200 ? 100 : 50);
  const signed = (v: number) => `${v >= 0 ? "+" : "-"}${Math.round(Math.abs(v))}`;
  lineChart(c, d, series(s => s.vsAverage), { y, h: 190, ...points, label: signed, weeks: j.weeks });
  y += 202;

  d.section(`EVERY RESULT | WEEKS ${j.weeks[0]} TO ${j.weeks[j.weeks.length - 1]}`, LEFT, y, W);
  y += 20;
  const gap = 3;
  const cell = (W - gap * (j.weeks.length - 1)) / j.weeks.length;
  const nameSize = d.fitAll(j.sides.map(s => s.name.toUpperCase()), W, { size: 11, bold: true });
  j.sides.forEach((s, i) => {
    d.text(s.name.toUpperCase(), LEFT, y + 10, { size: nameSize, bold: true, color: colors[i] });
    y += 15;
    s.results.forEach((r, k) => {
      const x = LEFT + k * (cell + gap);
      // Green and red for won and lost, whatever the team's colour.
      const mark = r === "W" ? COLORS.green : r === "L" ? COLORS.hot : COLORS.mid;
      d.box(x, y, cell, 39, COLORS.line);
      d.rect(x, y + 37, cell, 3, mark);
      d.text(r, x + cell / 2, y + 18, { size: 13, head: true, color: mark, align: "center" });
      d.text(String(Math.round(s.scores[k])), x + cell / 2, y + 31, { size: 9, color: COLORS.mid, align: "center" });
    });
    y += 46;
  });
  y += 10;

  d.section("MOST IMPACTFUL ADDS AND DROPS", LEFT, y, W);
  y += 22;
  const colW = (W - 24) / 2;
  j.sides.forEach((s, i) => {
    const x = LEFT + i * (colW + 24);
    d.text(s.name.toUpperCase(), x, y + 10, { size: nameSize, bold: true, color: colors[i] });
    let ry = y + 17;
    if (!s.moves.length) {
      d.rule(x, x + colW, ry);
      d.text("No pickup made a measurable difference.", x, ry + 22, { size: 10, color: COLORS.mid });
    }
    for (const m of s.moves) {
      d.rule(x, x + colW, ry);
      d.text(`WK ${m.week}`, x, ry + 23, { size: 10, bold: true, color: COLORS.amber });
      d.text(d.fit(`+ ${m.added}`, colW - 100, { size: 11.5, bold: true }), x + 42, ry + 17, { size: 11.5, bold: true });
      d.text(d.fit(m.dropped ? `- ${m.dropped}` : "No one dropped", colW - 100, { size: 10 }), x + 42, ry + 31, { size: 10, color: COLORS.mid });
      d.text(`+${m.gain}`, x + colW, ry + 21, { size: 16, head: true, color: colors[i], align: "right" });
      d.text(`${m.starts} ${m.starts === 1 ? "start" : "starts"}`, x + colW, ry + 33, { size: 9, color: COLORS.mid, align: "right" });
      ry += 39;
    }
  });
  y += 17 + 3 * 39 + 12;
  d.text("Pickups before week 15. Points the new player scored as a starter, minus what the dropped player scored in those weeks.", LEFT, y, {
    size: 9,
    color: COLORS.mid,
  });
}

function oddsAndFormPage(c: Canvas, report: ReportData, g: PlayoffGameCard, j: ChampionshipJourney, total: number) {
  const d = frame(c, report, 4, total);
  const team = finalists(g);
  const colors = [team.a, team.b];
  journeyHeader(d, "ODDS AND FORM", "How their chances moved, and who is hot", j.sides, colors);
  const series = (values: (s: JourneySide) => number[]) => j.sides.map((s, i) => ({ values: values(s), color: colors[i] }));
  const percent = (v: number) => oddsText(v / 100);
  let y = 160;

  d.section("CHANCE TO MAKE THE PLAYOFFS", LEFT, y, W);
  y += 24;
  // Call out the lowest point, when there was a real low.
  let low = { side: 0, i: 0, v: 101 };
  j.sides.forEach((s, side) =>
    s.playoffs.forEach((v, i) => {
      if (v < low.v) low = { side, i, v };
    }),
  );
  const notes = low.v < 60 ? [{ week: j.weeks[low.i], value: low.v, color: colors[low.side], text: `Low point: ${percent(low.v)}`, dy: 18 }] : [];
  lineChart(c, d, series(s => s.playoffs), { y, h: 180, lo: 0, hi: 100, ticks: [0, 25, 50, 75, 100], label: percent, weeks: j.weeks, notes });
  y += 192;

  d.section("CHANCE TO WIN THE TITLE", LEFT, y, W);
  y += 24;
  const titles = j.sides.flatMap(s => s.title);
  const step = Math.max(...titles) > 50 ? 25 : 10;
  lineChart(c, d, series(s => s.title), { y, h: 158, ...scale(titles, step, 0), label: percent, weeks: j.weeks });
  y += 170;

  d.section("HOT OR COLD | EACH WEEK AGAINST THEIR OWN AVERAGE", LEFT, y, W);
  y += 24;
  const reach = Math.max(1, ...j.sides.flatMap(s => s.scores.map(v => Math.abs(v - s.average))));
  const slot = W / j.weeks.length;
  const nameSize = d.fitAll(j.sides.map(s => s.name.toUpperCase()), 360, { size: 11, bold: true });
  j.sides.forEach((s, i) => {
    const last = s.scores.slice(-3);
    const form = last.reduce((sum, v) => sum + v, 0) / last.length - s.average;
    const [tag, tagColor] = form >= 5 ? (["HOT", COLORS.hot] as const) : form <= -5 ? (["COLD", COLORS.mid] as const) : (["STEADY", COLORS.text] as const);
    const name = s.name.toUpperCase();
    d.text(name, LEFT, y + 10, { size: nameSize, bold: true, color: colors[i] });
    d.text(`| season average ${fmt(s.average)}`, LEFT + d.width(name, { size: nameSize, bold: true }) + 6, y + 10, { size: 11, color: COLORS.mid });
    const tail = `last ${last.length} weeks ${form >= 0 ? "+" : "-"}${fmt(Math.abs(form))} a game`;
    d.text(tail, RIGHT, y + 10, { size: 11, color: COLORS.mid, align: "right" });
    d.text(tag, RIGHT - d.width(tail, { size: 11 }) - 10, y + 11, { size: 14, head: true, color: tagColor, align: "right" });
    const zero = y + 51;
    s.scores.forEach((v, k) => {
      const h = (Math.abs(v - s.average) / reach) * 34;
      const up = v >= s.average;
      c.doc.saveGraphicsState();
      c.doc.setGState(c.doc.GState({ opacity: up ? 1 : 0.4 }));
      d.rect(LEFT + k * slot + 4, up ? zero - h : zero, slot - 8, h, colors[i]);
      c.doc.restoreGraphicsState();
    });
    d.rule(LEFT, RIGHT, zero);
    y += 94;
  });
  y += 4;

  if (!j.turningPoints.length) return;
  d.section("TURNING POINTS", LEFT, y, W);
  y += 22;
  const cw = (W - 20) / 3;
  const heads = d.fitLines(j.turningPoints.map(t => t.title), cw - 24, { size: 16, head: true });
  j.turningPoints.forEach((t, i) => {
    const x = LEFT + i * (cw + 10);
    d.box(x, y, cw, 100, COLORS.line, CARD);
    d.text(`WK ${t.week}`, x + 12, y + 18, { size: 10, bold: true, color: COLORS.amber });
    const head = heads.lines[i];
    head.forEach((l, k) => d.text(l, x + 12, y + 38 + k * 17, { size: heads.size, head: true }));
    const dy = y + 55 + (head.length - 1) * 17;
    d.wrap(t.detail, cw - 24, { size: 11 }).slice(0, 2).forEach((l, k) => d.text(l, x + 12, dy + k * 14, { size: 11, color: COLORS.mid }));
  });
}

export function drawChampionshipEdition(c: Canvas, report: ReportData, p: PlayoffSection) {
  const g = p.games[0];
  const journey = p.championship?.journey;
  const total = championshipPageCount(p);
  c.useBarlow = false;
  pageOne(c, report, p, g, total);
  pageTwo(c, report, p, g, total);
  if (journey) {
    seasonRacePage(c, report, g, journey, total);
    oddsAndFormPage(c, report, g, journey, total);
  }
  pageLast(c, report, p, total);
}
