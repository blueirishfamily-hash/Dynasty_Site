/**
 * Championship edition: three pages (the title game, the road to it, what decides it).
 *
 * Layout values are in design mockup pixels (816 x 1056); the Canvas draws in points at three quarters of that.
 * This file and weeklyReportPdf.ts import each other; nothing here uses the imports until a page is drawn.
 */
import type { ReportData } from "@shared/weeklyReport";
import { oddsText, type PlayoffGameCard, type PlayoffSection, type RoadSide } from "@shared/playoffReport";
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
  return { text, width, fit, wrap, rect, box, rule, section };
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

function frame(c: Canvas, report: ReportData, no: number): Pen {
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
  d.text(`${no} / 3`, RIGHT, 1030, { size: 9.5, color: COLORS.mid, align: "right" });
  return d;
}

function title(d: Pen, head: string, sub: string) {
  d.text(head, LEFT, 110, { size: 46, head: true });
  const o: O = { size: 11, bold: true, color: COLORS.mid, spacing: 1.5 };
  d.text(d.fit(sub.toUpperCase(), W, o), LEFT, 132, o);
}

// ─── Page 1: the title game ─────────────────────────────────────────────────

function pageOne(c: Canvas, report: ReportData, p: PlayoffSection, g: PlayoffGameCard) {
  const d = frame(c, report, 1);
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
  d.text(d.fit(g.a.name.toUpperCase(), 215, nameO), x0, y + 84, { ...nameO, color: colA });
  d.text(d.fit(g.b.name.toUpperCase(), 215, nameO), x1, y + 84, { ...nameO, color: colB, align: "right" });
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
    seriesSub = `${h.meetings} ${h.meetings === 1 ? "meeting" : "meetings"}${rivalry ? ", a close rivalry" : ""}`;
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
    while (size > 13 && d.width(cell.value, { size, head: true }) > cw) size -= 1;
    d.text(d.fit(cell.value, cw, { size, head: true }), x, y + 178, { size, head: true });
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
    g.keyPlayers.slice(0, 4).forEach((k, i) => {
      const x = LEFT + i * (pw + 10);
      d.box(x, y, pw, 58, COLORS.line, CARD);
      d.text(d.fit(`${k.pos} | ${k.team.toUpperCase()}`, pw - 20, { size: 9.5, bold: true, spacing: 0.6 }), x + 10, y + 16, { size: 9.5, bold: true, color: COLORS.mid, spacing: 0.6 });
      const no: O = { size: 16, head: true };
      d.text(d.fit(k.name.toUpperCase(), pw - 20, no), x + 10, y + 36, { ...no, color: k.side === "a" ? colA : colB });
      d.text(`${fmt(k.points)} projected`, x + 10, y + 51, { size: 11, color: COLORS.mid });
    });
    y += 72;
  }

  // Third place game and past champions
  const colW = (W - 22) / 2;
  const t = p.thirdPlace;
  if (t) {
    d.section("THIRD PLACE GAME", LEFT, y, colW);
    d.box(LEFT, y + 22, colW, 78, COLORS.line);
    [t.a, t.b].forEach((s, i) => {
      const color = (i === 0) === t.probA >= 0.5 ? COLORS.green : COLORS.mid;
      d.text(d.fit(s.name.toUpperCase(), colW - 90, { size: 16, head: true }), LEFT + 14, y + 44 + i * 22, { size: 16, head: true, color });
      d.text(fmt(s.projected), LEFT + colW - 14, y + 45 + i * 22, { size: 18, head: true, color, align: "right" });
    });
    const fav = t.probA >= 0.5 ? t.a : t.b;
    d.text(d.fit(`${fav.name} are a ${oddsText(Math.max(t.probA, 1 - t.probA))} favorite.`, colW - 28, { size: 11 }), LEFT + 14, y + 91, { size: 11, color: COLORS.mid });
  }
  if (p.pastChampions.length) {
    const x = LEFT + colW + 22;
    d.section("PAST CHAMPIONS", x, y, colW);
    p.pastChampions.slice(0, 3).forEach((ch, i) => {
      const ry = y + 24 + i * 25;
      d.rule(x, x + colW, ry, COLORS.rowLine);
      d.text(ch.season, x, ry + 18, { size: 16, head: true, color: COLORS.amber });
      d.text(d.fit(ch.name, colW - 60, { size: 12, bold: true }), x + 60, ry + 17, { size: 12, bold: true });
    });
  }
}

// ─── Page 2: road to the title ──────────────────────────────────────────────

function pageTwo(c: Canvas, report: ReportData, p: PlayoffSection, g: PlayoffGameCard) {
  const d = frame(c, report, 2);
  const [a, b] = p.championship!.road;
  title(d, "ROAD TO THE TITLE", `How ${a.name} and ${b.name} got here`);
  let y = 152;

  d.section("SEASON SIDE BY SIDE", LEFT, y, W);
  y += 24;
  const team = finalists(g);
  d.text(d.fit(a.name.toUpperCase(), 340, { size: 18, head: true }), LEFT, y + 18, { size: 18, head: true, color: team.a });
  d.text(d.fit(b.name.toUpperCase(), 340, { size: 18, head: true }), RIGHT, y + 18, { size: 18, head: true, color: team.b, align: "right" });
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
    d.text(d.fit(r.winner.name.toUpperCase(), 220, no), LEFT + 16, y + 51, { ...no, color: team.of(r.winner.name) });
    d.text(d.fit(r.loser.name.toUpperCase(), 220, no), RIGHT - 16, y + 51, { ...no, color: COLORS.mid, align: "right" });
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
  for (let i = 0; i < 3; i++) {
    const ry = y + i * 54;
    const t = recap.top[i];
    if (t) {
      d.rule(LEFT, LEFT + colW, ry, COLORS.rowLine);
      d.text(t.pos, LEFT, ry + 16, { size: 9.5, bold: true, color: team.of(t.team), spacing: 1.5 });
      d.text(d.fit(t.name, colW - 70, { size: 13, bold: true }), LEFT, ry + 32, { size: 13, bold: true });
      d.text(d.fit(t.team, colW - 70, { size: 11 }), LEFT, ry + 47, { size: 11, color: COLORS.mid });
      d.text(fmt(t.points), LEFT + colW, ry + 36, { size: 22, head: true, color: team.of(t.team), align: "right" });
    }
    const aw = recap.awards[i];
    if (aw) {
      d.rule(rx, rx + colW, ry, COLORS.rowLine);
      d.text(aw.title, rx, ry + 16, { size: 9.5, bold: true, color: COLORS.hot, spacing: 1.5 });
      d.text(d.fit(aw.team.name, colW, { size: 13, bold: true }), rx, ry + 32, { size: 13, bold: true });
      d.text(d.fit(aw.detail, colW, { size: 11 }), rx, ry + 47, { size: 11, color: COLORS.mid });
    }
  }
  y += 3 * 54 + 14;

  d.section("LINEUP EFFICIENCY | POINTS VS BEST POSSIBLE LINEUP", LEFT, y, W);
  y += 24;
  for (const e of recap.efficiency.slice(0, 4)) {
    const value = Math.min(100, e.pct);
    d.text(d.fit(e.name, 150, { size: 11, bold: true }), LEFT, y + 11, { size: 11, bold: true });
    const bx = LEFT + 162;
    const bw = W - 162 - 140;
    d.rect(bx, y + 4, bw, 7, COLORS.line);
    d.rect(bx, y + 4, (bw * value) / 100, 7, team.of(e.name));
    d.text(`${value}%`, bx + bw + 10, y + 12, { size: 14, head: true, color: team.of(e.name) });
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

function pageThree(c: Canvas, report: ReportData, p: PlayoffSection) {
  const d = frame(c, report, 3);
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
    x.stakes.slice(0, 2).forEach((s, i) => {
      const bx = LEFT + i * (colW + 22);
      d.box(bx, y, colW, h, GOLD_LINE, GOLD_BG);
      d.text(d.fit(s.team.toUpperCase(), colW - 36, { size: 20, head: true }), bx + 18, y + 33, { size: 20, head: true, color: i === 0 ? team.a : team.b });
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

export function drawChampionshipEdition(c: Canvas, report: ReportData, p: PlayoffSection) {
  const g = p.games[0];
  c.useBarlow = false;
  pageOne(c, report, p, g);
  pageTwo(c, report, p, g);
  pageThree(c, report, p);
}
