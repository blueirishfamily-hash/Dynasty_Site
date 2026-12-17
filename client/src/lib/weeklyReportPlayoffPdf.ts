/**
 * Playoff edition pages for the weekly report PDF.
 *
 * Round 1: 2 pages (the games, then the path to the title). Semifinals: 3 pages (the games, a round 1 recap,
 * the path to the title). Championship: 2 pages (the title game, then a semifinal recap).
 *
 * This file imports the drawing toolkit from weeklyReportPdf.ts, which imports this file back. Nothing here
 * touches those imports while the modules load, only when a page is drawn, so the cycle is safe.
 */
import type { PreviewMatchup, ReportData } from "@shared/weeklyReport";
import { oddsText, type PlayoffGameCard, type PlayoffResultRow, type PlayoffSection, type PlayoffStageKind } from "@shared/playoffReport";
import { Canvas, COLORS, CONTENT_W, MARGIN, PAGE_H, PAGE_W, fmt, h2hSeries, type RGB } from "./weeklyReportPdf";

const CARD: RGB = [10, 15, 24];
const DIM_GREEN: RGB = [15, 107, 77];
const DIM_BLUE: RGB = [27, 90, 117];
const SLATE: RGB = [71, 85, 105];

const accentFor = (k: PlayoffStageKind): RGB => (k === "round1" ? COLORS.hot : k === "semis" ? COLORS.cold : COLORS.amber);

const pct = (p100: number) => oddsText(p100 / 100);

/** Right-aligned text with letter spacing. jsPDF leaves the spacing out of the width, so the text would run past the edge. */
function rtext(c: Canvas, str: string, xRight: number, y: number, opts: { size: number; color?: RGB; bold?: boolean; spacing: number }) {
  const w = c.width(str, opts.size, !!opts.bold) + str.length * opts.spacing;
  c.text(str, xRight - w, y, { ...opts, align: "left" });
}

// ─── Building blocks ────────────────────────────────────────────────────────

function frame(c: Canvas, report: ReportData, p: PlayoffSection, first: boolean): number {
  c.page(first);
  const top = MARGIN + 9;
  const name = report.leagueName.toUpperCase();
  c.text(name, MARGIN, top, { size: 8, color: COLORS.green, bold: true, spacing: 2.5 });
  const nw = c.width(name, 8, true) + name.length * 2.5 + 10;
  const right = `${report.season} | WEEK ${report.week}`;
  const rw = c.width(right, 8, true) + 6;
  const label = p.kind === "final" ? "CHAMPIONSHIP EDITION" : "PLAYOFF EDITION";
  const pillW = c.width(label, 6, true) + 10;
  const pillX = PAGE_W - MARGIN - rw - 10 - pillW;
  c.rule(MARGIN + nw, pillX - 8, top - 3, COLORS.line, 0.6);
  c.pill(label, pillX, top - 9, accentFor(p.kind), COLORS.dark, 6);
  c.text(right, PAGE_W - MARGIN, top, { size: 8, color: COLORS.muted, bold: true, align: "right" });
  return top + 20;
}

function footer(c: Canvas, report: ReportData, no: number, total: number) {
  c.text(`${report.leagueName}  |  ${report.season} Season  |  Playoff Edition  |  Week ${report.week} Report`, MARGIN, PAGE_H - 18, {
    size: 6.5,
    color: COLORS.muted,
  });
  c.text(`${no} / ${total}`, PAGE_W - MARGIN, PAGE_H - 18, { size: 6.5, color: COLORS.muted, align: "right" });
}

function tracker(c: Canvas, p: PlayoffSection, y: number): number {
  const n = p.stages.length;
  const gap = 6;
  const w = (CONTENT_W - gap * (n - 1)) / n;
  p.stages.forEach((s, i) => {
    const x = MARGIN + i * (w + gap);
    const col = s.state === "done" ? COLORS.green : s.state === "current" ? accentFor(p.kind) : COLORS.line;
    c.fillRect(x, y, w, 3.5, col);
    c.text(s.label, x, y + 12, { size: 6, bold: true, spacing: 1, color: s.state === "future" ? COLORS.mid : col });
  });
  return y + 24;
}

function hero(c: Canvas, y: number, accent: RGB, kicker: string, title: string, body: string): number {
  const innerX = MARGIN + 18;
  const innerW = CONTENT_W - 36;
  let size = 40;
  while (size > 20 && c.width(title, size, true, "display") > innerW) size -= 2;
  const lines = c.wrap(body, innerW, 8.5);
  const h = 12 + 8 + size * 0.92 + 14 + lines.length * 11.5 + 8;
  c.box(MARGIN, y, CONTENT_W, h, COLORS.line, COLORS.heroBg);
  c.fillRect(MARGIN, y, 3.5, h, accent);
  c.text(kicker, innerX, y + 17, { size: 6.5, color: accent, bold: true, spacing: 1.8 });
  c.text(title, innerX, y + 17 + size * 0.95 + 4, { size, bold: true, font: "display" });
  const by = y + 17 + size * 0.95 + 20;
  lines.forEach((ln, i) => c.text(ln, innerX, by + i * 11.5, { size: 8.5, color: COLORS.mid }));
  return y + h + 12;
}

function statsRow(c: Canvas, y: number, tiles: Array<{ value: string; label: string; color: RGB }>): number {
  c.rule(MARGIN, MARGIN + CONTENT_W, y, COLORS.line, 1);
  const w = CONTENT_W / tiles.length;
  tiles.forEach((t, i) => {
    c.text(t.value, MARGIN + i * w, y + 24, { size: 22, bold: true, font: "display", color: t.color });
    c.text(t.label, MARGIN + i * w, y + 34, { size: 5.5, bold: true, color: COLORS.mid, spacing: 0.8 });
  });
  return y + 48;
}

function outlinePill(c: Canvas, label: string, x: number, y: number, color: RGB, size = 5.5): number {
  const w = c.width(label, size, true) + 10;
  c.box(x, y, w, size + 6, color);
  c.text(label, x + w / 2, y + size + 2, { size, bold: true, color, align: "center", spacing: 0.4 });
  return w;
}

function previewFor(report: ReportData, g: PlayoffGameCard): PreviewMatchup | undefined {
  return report.preview.matchups.find(
    m => (m.a.rosterId === g.a.rosterId && m.b.rosterId === g.b.rosterId) || (m.a.rosterId === g.b.rosterId && m.b.rosterId === g.a.rosterId),
  );
}

/** A close rivalry: at least six all-time meetings with the series within one game. */
function isRivalry(m: PreviewMatchup | undefined): boolean {
  const h = m?.history;
  return !!h && h.meetings >= 6 && Math.abs(h.aWins - h.bWins) <= 1;
}

/** The sentence under a game card: the all-time series (or this season's), then injuries. */
function gameNote(g: PlayoffGameCard, m: PreviewMatchup | undefined): string {
  const parts: string[] = [];
  if (m) {
    const flipped = m.a.rosterId !== g.a.rosterId;
    const h = m.history;
    if (h && h.meetings > 0) {
      const aWins = flipped ? h.bWins : h.aWins;
      const bWins = flipped ? h.aWins : h.bWins;
      const tie = h.ties ? `-${h.ties}` : "";
      parts.push(
        aWins === bWins
          ? `The all-time series is tied ${aWins}-${bWins}${tie}.`
          : `${aWins > bWins ? g.a.name : g.b.name} lead the all-time series ${Math.max(aWins, bWins)}-${Math.min(aWins, bWins)}${tie}.`,
      );
    } else if (m.meeting.series && !/^No meeting/.test(m.meeting.series)) {
      parts.push(`${m.meeting.series}.`);
    } else {
      parts.push("First meeting of the season.");
    }
  }
  parts.push(...g.facts);
  return parts.join(" ");
}

function gameCard(c: Canvas, report: ReportData, g: PlayoffGameCard, x: number, y: number, w: number, stake: string, accent: RGB): number {
  const m = previewFor(report, g);
  const note = gameNote(g, m);
  const noteLines = note ? c.wrap(note, w - 24, 7.5) : [];
  const h = 80 + (noteLines.length ? noteLines.length * 10 + 4 : 0);
  c.box(x, y, w, h, COLORS.line, CARD);

  c.text(g.tag, x + 12, y + 14, { size: 6.5, color: COLORS.mid, bold: true, spacing: 1 });
  if (isRivalry(m)) {
    const tx = x + 12 + c.width(g.tag, 6.5, true) + g.tag.length * 1 + 10;
    outlinePill(c, "CLOSE RIVALRY", tx, y + 6.5, COLORS.amber, 5.5);
  }
  rtext(c, stake, x + w - 12, y + 14, { size: 6.5, color: accent, bold: true, spacing: 1 });

  const favA = g.probA >= 0.5;
  const colA = favA ? COLORS.green : COLORS.mid;
  const colB = favA ? COLORS.mid : COLORS.green;
  const nameW = w / 2 - 74;
  c.text(`#${g.a.seed} SEED | ${g.a.record}`, x + 12, y + 29, { size: 6.5, bold: true, color: COLORS.mid });
  c.text(c.fit(g.a.name.toUpperCase(), nameW, 15, true, "display"), x + 12, y + 45, { size: 15, bold: true, font: "display", color: colA });
  c.text(`#${g.b.seed} SEED | ${g.b.record}`, x + w - 12, y + 29, { size: 6.5, bold: true, color: COLORS.mid, align: "right" });
  c.text(c.fit(g.b.name.toUpperCase(), nameW, 15, true, "display"), x + w - 12, y + 45, { size: 15, bold: true, font: "display", color: colB, align: "right" });

  const cx = x + w / 2;
  c.text(fmt(g.a.projected), cx - 18, y + 44, { size: 20, bold: true, font: "display", color: colA, align: "right" });
  c.text("PROJ", cx, y + 43, { size: 6, color: COLORS.mid, bold: true, align: "center" });
  c.text(fmt(g.b.projected), cx + 18, y + 44, { size: 20, bold: true, font: "display", color: colB });

  const by = y + 56;
  const pa = oddsText(g.probA);
  const pb = oddsText(1 - g.probA);
  c.text(pa, x + 12, by + 9, { size: 11, bold: true, font: "display", color: colA });
  c.text(pb, x + w - 12, by + 9, { size: 11, bold: true, font: "display", color: colB, align: "right" });
  const barX = x + 12 + 34;
  const barW = w - 24 - 68;
  c.fillRect(barX, by + 3, barW, 5, COLORS.line);
  const aw = barW * Math.max(0, Math.min(1, g.probA));
  c.fillRect(barX, by + 3, aw, 5, favA ? COLORS.green : SLATE);
  c.fillRect(barX + aw, by + 3, barW - aw, 5, favA ? SLATE : COLORS.green);

  noteLines.forEach((ln, i) => c.text(ln, x + 12, y + 80 + i * 10, { size: 7.5, color: COLORS.mid }));
  return h + 8;
}

function bracketPicture(c: Canvas, p: PlayoffSection, x: number, y: number, w: number, h: number) {
  const cols = p.bracket.length + 1;
  const gap = 10;
  const colW = (w - gap * (cols - 1)) / cols;
  const accent = accentFor(p.kind);
  const boxH = 26;
  p.bracket.forEach((rnd, ri) => {
    const cx = x + ri * (colW + gap);
    const fromEnd = p.bracket.length - 1 - ri;
    const label = fromEnd === 0 ? "FINAL" : fromEnd === 1 ? "SEMIS" : `ROUND ${rnd.round}`;
    c.text(label, cx, y + 7, { size: 5.5, bold: true, color: COLORS.mid, spacing: 1.2 });
    const n = rnd.games.length;
    rnd.games.forEach((g, gi) => {
      const centerY = y + 12 + ((gi + 0.5) * (h - 12)) / n;
      const by = centerY - boxH / 2;
      c.box(cx, by, colW, boxH, rnd.round === p.roundNo ? accent : COLORS.line);
      c.rule(cx, cx + colW, by + boxH / 2, COLORS.line, 0.5);
      const known = (s: string) => !s.startsWith("Winner");
      c.text(c.fit(g.a, colW - 8, 6.5), cx + 4, by + 9, { size: 6.5, color: known(g.a) ? COLORS.text : COLORS.mid });
      c.text(c.fit(g.b, colW - 8, 6.5), cx + 4, by + 22, { size: 6.5, color: known(g.b) ? COLORS.text : COLORS.mid });
    });
  });
  const fx = x + p.bracket.length * (colW + gap);
  c.text("CHAMPION", fx, y + 7, { size: 5.5, bold: true, color: COLORS.mid, spacing: 1.2 });
  const cy = y + 12 + (h - 12) / 2;
  c.box(fx, cy - 14, colW, 28, COLORS.amber);
  c.text("CHAMPION", fx + colW / 2, cy + 3, { size: 7, bold: true, color: COLORS.amber, align: "center", spacing: 0.6 });
}

function titleOddsList(c: Canvas, p: PlayoffSection, x: number, y: number, w: number, maxRows: number): number {
  const rows = p.odds.slice(0, maxRows);
  const top = Math.max(1, ...rows.map(r => r.title));
  rows.forEach((o, i) => {
    const ry = y + i * 14;
    const strong = i < 3;
    c.text(c.fit(o.team.name, 96, 7.5), x, ry + 8, { size: 7.5, color: strong ? COLORS.text : COLORS.mid });
    c.fillRect(x + 100, ry + 3.5, w - 100 - 36, 4.5, COLORS.line);
    c.fillRect(x + 100, ry + 3.5, ((w - 100 - 36) * o.title) / top, 4.5, strong ? COLORS.green : SLATE);
    c.text(pct(o.title), x + w, ry + 8, { size: 7.5, bold: true, color: strong ? COLORS.text : COLORS.mid, align: "right" });
  });
  return rows.length * 14;
}

function pageTitle(c: Canvas, y: number, title: string, sub: string): number {
  c.text(title, MARGIN, y + 28, { size: 32, bold: true, font: "display" });
  c.text(sub, MARGIN, y + 42, { size: 7, color: COLORS.mid, bold: true, spacing: 1.2 });
  return y + 68;
}

function storylines(c: Canvas, p: PlayoffSection, y: number, accent: RGB): number {
  if (!p.storylines.length) return y;
  c.section("Storylines", MARGIN, y, CONTENT_W);
  y += 12;
  for (const s of p.storylines) {
    const lead = s.lead;
    const lw = c.width(lead, 8, true) + 4;
    const lines = c.wrap(s.text, CONTENT_W - lw - 4, 8);
    c.text(lead, MARGIN, y, { size: 8, bold: true, color: accent });
    lines.forEach((ln, i) => c.text(ln, MARGIN + lw, y + i * 11, { size: 8, color: COLORS.mid }));
    y += Math.max(1, lines.length) * 11 + 5;
  }
  return y;
}

// ─── Round 1 ────────────────────────────────────────────────────────────────

function round1PageOne(c: Canvas, report: ReportData, p: PlayoffSection, no: number, total: number) {
  const accent = accentFor(p.kind);
  let y = frame(c, report, p, no === 1);
  y = tracker(c, p, y);
  y = hero(c, y, accent, p.stageLabel, "WIN OR GO HOME.", p.intro);
  const avgProj = p.games.length ? p.games.reduce((t, g) => t + g.a.projected + g.b.projected, 0) / (p.games.length * 2) : 0;
  y = statsRow(c, y, [
    { value: String(p.games.length), label: "GAMES THIS WEEK", color: COLORS.text },
    { value: String(p.games.length), label: "SEASONS END", color: COLORS.hot },
    { value: String(p.byes.length), label: "TEAMS ON BYE", color: COLORS.green },
    { value: fmt(avgProj), label: "AVG PROJECTED SCORE", color: COLORS.text },
  ]);
  c.section("This week's games", MARGIN, y, CONTENT_W);
  y += 10;
  for (const g of p.games) y += gameCard(c, report, g, MARGIN, y, CONTENT_W, "LOSER IS OUT", accent);

  const colW = (CONTENT_W - 22) / 2;
  const bottom = PAGE_H - 34;
  const h = Math.max(70, bottom - y - 14);
  c.section("Bracket", MARGIN, y + 8, colW);
  bracketPicture(c, p, MARGIN, y + 16, colW, Math.min(h - 8, 130));
  c.section("Title odds", MARGIN + colW + 22, y + 8, colW);
  const rowsFit = Math.max(3, Math.floor((h - 26) / 14));
  titleOddsList(c, p, MARGIN + colW + 22, y + 18, colW, Math.min(8, rowsFit));
  footer(c, report, no, total);
}

function barCell(c: Canvas, x: number, y: number, w: number, value: number, color: RGB, dim = false) {
  c.fillRect(x, y, w, 4.5, COLORS.line);
  c.fillRect(x, y, (w * Math.max(0, Math.min(100, value))) / 100, 4.5, dim ? DIM_BLUE : color);
}

function pathTable(c: Canvas, p: PlayoffSection, y: number, withBye: boolean): number {
  c.section("Road to the championship", MARGIN, y, CONTENT_W);
  y += 8;
  const rowH = 25;
  const cols = [MARGIN + 188, MARGIN + 296, MARGIN + 404];
  const barW = 76;
  const h = 16 + p.odds.length * rowH + 4;
  c.box(MARGIN, y, CONTENT_W, h);
  const hdr = { size: 5.5, color: COLORS.muted, bold: true, spacing: 0.8 } as const;
  c.text("TEAM", MARGIN + 10, y + 11, hdr);
  ["REACH SEMIFINALS", "REACH FINAL", "WIN TITLE"].forEach((t, i) => c.text(t, cols[i], y + 11, hdr));
  c.rule(MARGIN, MARGIN + CONTENT_W, y + 15, COLORS.line, 0.6);
  p.odds.forEach((o, i) => {
    const ry = y + 16 + i * rowH;
    if (i > 0) c.rule(MARGIN, MARGIN + CONTENT_W, ry, COLORS.rowLine, 0.5);
    c.text(c.fit(o.team.name, 168, 8.5, true), MARGIN + 10, ry + 11, { size: 8.5, bold: true });
    c.text(`#${o.team.seed} SEED | ${o.team.record}${withBye && o.bye ? ", BYE" : ""}`, MARGIN + 10, ry + 20, { size: 6, color: COLORS.mid });
    [o.semis, o.final, o.title].forEach((v, k) => {
      barCell(c, cols[k], ry + 8, barW, v, k === 2 ? COLORS.amber : COLORS.cold);
      c.text(pct(v), cols[k] + barW + 5, ry + 13, { size: 7.5, bold: true, color: k === 2 ? COLORS.amber : COLORS.text });
    });
  });
  c.text(`Odds from ${p.simulations.toLocaleString()} simulated brackets. Teams on a bye start with a guaranteed spot in the semifinals.`, MARGIN, y + h + 9, {
    size: 6.5,
    color: COLORS.muted,
  });
  return y + h + 22;
}

function round1PageTwo(c: Canvas, report: ReportData, p: PlayoffSection, no: number, total: number) {
  const accent = accentFor(p.kind);
  let y = frame(c, report, p, false);
  y = pageTitle(c, y, "PATH TO THE TITLE", `${p.odds.length} teams, one trophy | chance to advance at each stage`);
  y = pathTable(c, p, y, true);

  const colW = (CONTENT_W - 16) / 2;
  const top = y;
  c.section("What a win is worth", MARGIN, top, colW);
  let ly = top + 8;
  c.box(MARGIN, ly, colW, 16 + p.swings.length * 15 + 4);
  c.text("TEAM", MARGIN + 8, ly + 11, { size: 5.5, color: COLORS.muted, bold: true, spacing: 0.8 });
  rtext(c, "NOW", MARGIN + colW - 70, ly + 11, { size: 5.5, color: COLORS.muted, bold: true, spacing: 0.8 });
  rtext(c, "IF WIN", MARGIN + colW - 10, ly + 11, { size: 5.5, color: COLORS.muted, bold: true, spacing: 0.8 });
  p.swings.forEach((s, i) => {
    const ry = ly + 16 + i * 15;
    c.rule(MARGIN, MARGIN + colW, ry, COLORS.rowLine, 0.5);
    c.text(c.fit(s.team.name, colW - 110, 7.5), MARGIN + 8, ry + 10, { size: 7.5 });
    c.text(pct(s.now), MARGIN + colW - 70, ry + 10, { size: 7.5, color: COLORS.mid, align: "right" });
    c.text(pct(s.ifWin), MARGIN + colW - 10, ry + 10, { size: 7.5, bold: true, color: COLORS.green, align: "right" });
  });
  const leftEnd = ly + 16 + p.swings.length * 15 + 4;

  const rx = MARGIN + colW + 16;
  if (p.byeRoots.length) {
    c.section("Who the byes root for", rx, top, colW);
    let ry = top + 8;
    for (const b of p.byeRoots) {
      c.box(rx, ry, colW, 50);
      c.text(c.fit(b.team.name, colW - 20, 8.5, true), rx + 8, ry + 13, { size: 8.5, bold: true });
      c.text(`face the winner of ${b.game}`, rx + 8, ry + 22, { size: 6.5, color: COLORS.mid });
      b.options.forEach((o, i) => {
        c.text(c.fit(`Title odds if ${o.team.name} advances`, colW - 60, 7), rx + 8, ry + 33 + i * 10, { size: 7, color: COLORS.mid });
        c.text(pct(o.titleOdds), rx + colW - 8, ry + 33 + i * 10, { size: 7, bold: true, color: COLORS.text, align: "right" });
      });
      ry += 58;
    }
    y = Math.max(leftEnd, ry) + 12;
  } else {
    y = leftEnd + 12;
  }
  y = storylines(c, p, y, accent);
  footer(c, report, no, total);
}

// ─── Semifinals ─────────────────────────────────────────────────────────────

function resultRow(c: Canvas, r: PlayoffResultRow, y: number, w = CONTENT_W, x = MARGIN): number {
  c.box(x, y, w, 24, COLORS.line, CARD);
  c.text(c.fit(r.winner.name.toUpperCase(), 150, 9, true, "display"), x + 10, y + 16, { size: 9, bold: true, font: "display", color: COLORS.green });
  c.text(fmt(r.winner.points), x + 215, y + 17, { size: 13, bold: true, font: "display", align: "right" });
  c.text("F", x + 229, y + 16, { size: 7, bold: true, color: COLORS.muted, align: "center" });
  c.text(fmt(r.loser.points), x + 243, y + 17, { size: 13, bold: true, font: "display", color: COLORS.mid });
  c.text(c.fit(r.loser.name.toUpperCase(), 130, 9, true, "display"), x + 285, y + 16, { size: 9, bold: true, font: "display", color: COLORS.mid });
  if (r.eliminated) c.pill("SEASON OVER", x + w - 62, y + 7, COLORS.hot, COLORS.dark, 5.5);
  return 30;
}

function semisPageOne(c: Canvas, report: ReportData, p: PlayoffSection, no: number, total: number) {
  const accent = accentFor(p.kind);
  let y = frame(c, report, p, no === 1);
  y = tracker(c, p, y);
  y = hero(c, y, accent, p.stageLabel, "THE FINAL FOUR.", p.intro);
  y = statsRow(c, y, [
    { value: String(p.teamsLeft), label: "TEAMS LEFT", color: COLORS.text },
    { value: p.recap ? fmt(p.recap.highScore) : "-", label: "ROUND 1 HIGH SCORE", color: COLORS.green },
    { value: p.recap ? fmt(p.recap.avgMargin) : "-", label: "ROUND 1 AVG MARGIN", color: COLORS.text },
    { value: String(p.games.length), label: "SPOTS IN THE FINAL", color: COLORS.cold },
  ]);
  if (p.recap?.results.length) {
    c.section("Round 1 results", MARGIN, y, CONTENT_W);
    y += 8;
    for (const r of p.recap.results) y += resultRow(c, r, y);
    y += 4;
  }
  c.section("This week's semifinals", MARGIN, y, CONTENT_W);
  y += 10;
  for (const g of p.games) y += gameCard(c, report, g, MARGIN, y, CONTENT_W, "WINNER PLAYS FOR THE TITLE", accent);

  c.section("Title odds | movement since round 1", MARGIN, y + 6, CONTENT_W);
  y += 16;
  const bottom = PAGE_H - 34;
  p.odds.slice(0, Math.max(2, Math.floor((bottom - y) / 15))).forEach((o, i) => {
    const ry = y + i * 15;
    c.text(c.fit(o.team.name, 130, 8, true), MARGIN, ry + 9, { size: 8, bold: true });
    const bw = CONTENT_W - 130 - 90;
    c.fillRect(MARGIN + 130, ry + 4, bw, 5, COLORS.line);
    c.fillRect(MARGIN + 130, ry + 4, (bw * o.title) / Math.max(1, p.odds[0].title), 5, i < 2 ? COLORS.green : COLORS.cold);
    c.text(pct(o.title), MARGIN + CONTENT_W - 36, ry + 10, { size: 9, bold: true, font: "display", align: "right" });
    if (o.prevTitle !== null) {
      const d = Math.round(o.title) - Math.round(o.prevTitle);
      c.text(`${d > 0 ? "+" : ""}${d}`, MARGIN + CONTENT_W, ry + 10, { size: 8, bold: true, color: d >= 0 ? COLORS.green : COLORS.hot, align: "right" });
    }
  });
  footer(c, report, no, total);
}

/** Recap of the previous round: scoreboard, top performances, awards and lineup efficiency. */
function recapPage(c: Canvas, report: ReportData, p: PlayoffSection, title: string, no: number, total: number) {
  const recap = p.recap;
  let y = frame(c, report, p, false);
  y = pageTitle(c, y, title, "How the field was decided");
  if (!recap) {
    footer(c, report, no, total);
    return;
  }
  c.section("Scoreboard", MARGIN, y, CONTENT_W);
  y += 8;
  for (const r of recap.results) {
    const note: string[] = [`A ${fmt(r.margin)} point win.`];
    if (r.loserBench >= 3) note.push(`${r.loser.name} left ${fmt(r.loserBench)} points on the bench.`);
    c.box(MARGIN, y, CONTENT_W, 56, COLORS.line, CARD);
    c.text(r.tag, MARGIN + 12, y + 13, { size: 6.5, bold: true, color: COLORS.mid, spacing: 1 });
    if (r.eliminated) rtext(c, `${r.loser.name.toUpperCase()} ELIMINATED`, MARGIN + CONTENT_W - 12, y + 13, { size: 6.5, bold: true, color: COLORS.hot, spacing: 1 });
    c.text(c.fit(r.winner.name.toUpperCase(), 190, 14, true, "display"), MARGIN + 12, y + 33, { size: 14, bold: true, font: "display", color: COLORS.green });
    c.text(fmt(r.winner.points), MARGIN + 292, y + 34, { size: 18, bold: true, font: "display", align: "right" });
    c.text("F", MARGIN + 305, y + 33, { size: 7, bold: true, color: COLORS.muted, align: "center" });
    c.text(fmt(r.loser.points), MARGIN + 318, y + 34, { size: 18, bold: true, font: "display", color: COLORS.mid });
    c.text(c.fit(r.loser.name.toUpperCase(), 190, 14, true, "display"), MARGIN + CONTENT_W - 12, y + 33, { size: 14, bold: true, font: "display", color: COLORS.mid, align: "right" });
    c.text(c.fit(note.join(" "), CONTENT_W - 24, 7.5), MARGIN + 12, y + 49, { size: 7.5, color: COLORS.mid });
    y += 64;
  }

  const colW = (CONTENT_W - 18) / 2;
  const top = y + 12;
  c.section("Top performances", MARGIN, top, colW);
  recap.top.forEach((t, i) => {
    const ry = top + 8 + i * 24;
    c.rule(MARGIN, MARGIN + colW, ry, COLORS.rowLine, 0.5);
    c.text(String(i + 1), MARGIN + 4, ry + 16, { size: 10, bold: true, font: "display", color: i < 3 ? COLORS.amber : COLORS.mid });
    c.text(c.fit(t.name, colW - 70, 8.5, true), MARGIN + 22, ry + 11, { size: 8.5, bold: true });
    c.text(c.fit(`${t.pos} | ${t.team}`, colW - 70, 6.5), MARGIN + 22, ry + 20, { size: 6.5, color: COLORS.mid });
    c.text(fmt(t.points), MARGIN + colW, ry + 16, { size: 12, bold: true, font: "display", align: "right" });
  });
  const rx = MARGIN + colW + 18;
  c.section("Awards of the round", rx, top, colW);
  recap.awards.forEach((a, i) => {
    const ry = top + 8 + i * 36;
    c.box(rx, ry, colW, 31, COLORS.line, CARD);
    c.text(a.title, rx + 8, ry + 11, { size: 6, bold: true, color: COLORS.amber, spacing: 1.2 });
    c.text(c.fit(a.team.name, colW - 16, 8.5, true), rx + 8, ry + 21, { size: 8.5, bold: true });
    c.text(c.fit(a.detail, colW - 16, 6.5), rx + 8, ry + 28.5, { size: 6.5, color: COLORS.mid });
  });
  y = top + 8 + Math.max(recap.top.length * 24, recap.awards.length * 36) + 16;

  c.section("Lineup efficiency | points vs best possible lineup", MARGIN, y, CONTENT_W);
  y += 8;
  recap.efficiency.slice(0, Math.max(2, Math.floor((PAGE_H - 40 - y) / 16))).forEach((e, i) => {
    const ry = y + i * 16;
    c.text(c.fit(e.name, 120, 8), MARGIN, ry + 9, { size: 8 });
    c.fillRect(MARGIN + 126, ry + 4, 250, 5, COLORS.line);
    c.fillRect(MARGIN + 126, ry + 4, (250 * Math.min(100, e.pct)) / 100, 5, e.pct >= 90 ? COLORS.green : COLORS.amber);
    c.text(`${Math.min(100, e.pct)}%`, MARGIN + 424, ry + 10, { size: 8, bold: true, align: "right" });
    c.text(`${fmt(e.actual)} / ${fmt(e.optimal)}`, MARGIN + CONTENT_W, ry + 10, { size: 7, color: COLORS.mid, align: "right" });
  });
  footer(c, report, no, total);
}

function semisPageThree(c: Canvas, report: ReportData, p: PlayoffSection, no: number, total: number) {
  const accent = accentFor(p.kind);
  let y = frame(c, report, p, false);
  y = pageTitle(c, y, "PATH TO THE TITLE", "Chance to reach the final, and to win it all");

  c.section("Four teams, two roads", MARGIN, y, CONTENT_W);
  y += 8;
  p.odds.forEach((o, i) => {
    const ry = y + i * 22;
    c.text(c.fit(o.team.name, 140, 8.5, true), MARGIN, ry + 11, { size: 8.5, bold: true });
    const bw = CONTENT_W - 140 - 120;
    c.fillRect(MARGIN + 144, ry + 3, bw, 6, COLORS.line);
    c.fillRect(MARGIN + 144, ry + 3, (bw * o.final) / 100, 6, i < 2 ? DIM_GREEN : DIM_BLUE);
    c.fillRect(MARGIN + 144, ry + 3, (bw * o.title) / 100, 6, i < 2 ? COLORS.green : COLORS.cold);
    c.text(`${pct(o.title)} title | ${pct(o.final)} final`, MARGIN + CONTENT_W, ry + 11, { size: 7.5, color: COLORS.mid, align: "right" });
  });
  y += p.odds.length * 22 + 2;
  c.text("Bright bar: win the title. Dim bar: reach the final.", MARGIN, y + 6, { size: 6.5, color: COLORS.muted });
  y += 22;

  c.section("Players who decide it", MARGIN, y, CONTENT_W);
  y += 8;
  const colW = (CONTENT_W - 14) / Math.max(1, p.games.length);
  let maxY = y;
  p.games.forEach((g, gi) => {
    const x = MARGIN + gi * (colW + 14);
    c.box(x, y, colW, 16 + g.keyPlayers.length * 24 + 4, COLORS.line, CARD);
    c.text(`${g.a.name} v ${g.b.name}`.toUpperCase().slice(0, 40), x + 8, y + 11, { size: 6.5, bold: true, color: COLORS.mid, spacing: 0.8 });
    g.keyPlayers.forEach((k, i) => {
      const ry = y + 16 + i * 24;
      c.rule(x, x + colW, ry, COLORS.rowLine, 0.5);
      c.text(k.pos, x + 8, ry + 15, { size: 7, bold: true, color: COLORS.cold });
      c.text(c.fit(k.name, colW - 70, 8, true), x + 32, ry + 10, { size: 8, bold: true });
      c.text(c.fit(k.team, colW - 70, 6), x + 32, ry + 19, { size: 6, color: COLORS.mid });
      c.text(fmt(k.points), x + colW - 8, ry + 15, { size: 11, bold: true, font: "display", align: "right" });
    });
    maxY = Math.max(maxY, y + 16 + g.keyPlayers.length * 24 + 4);
  });
  y = maxY + 14;

  y = storylines(c, p, y, accent);

  if (p.eliminated.length) {
    y += 4;
    c.section("Season over", MARGIN, y, CONTENT_W);
    y += 8;
    for (const e of p.eliminated) {
      c.rule(MARGIN, MARGIN + CONTENT_W, y, COLORS.rowLine, 0.5);
      c.text(c.fit(e.team.name, 150, 8.5, true), MARGIN, y + 12, { size: 8.5, bold: true });
      c.text(c.fit(e.line, CONTENT_W - 160, 7.5), MARGIN + 160, y + 12, { size: 7.5, color: COLORS.mid });
      y += 18;
    }
  }
  footer(c, report, no, total);
}

// ─── Championship ───────────────────────────────────────────────────────────

function finalPageOne(c: Canvas, report: ReportData, p: PlayoffSection, no: number, total: number) {
  const accent = accentFor(p.kind);
  let y = frame(c, report, p, no === 1);
  y = tracker(c, p, y);
  y = hero(c, y, accent, p.stageLabel, "FOR ALL THE MARBLES.", p.intro);
  const g = p.games[0];
  if (g) {
    y += gameCard(c, report, g, MARGIN, y, CONTENT_W, "WINNER TAKES THE TITLE", accent);
    const m = previewFor(report, g);
    const h = m?.history;
    if (h && h.meetings > 0) {
      const flipped = !!m && m.a.rosterId !== g.a.rosterId;
      const aWins = flipped ? h.bWins : h.aWins;
      const bWins = flipped ? h.aWins : h.bWins;
      const streak = flipped ? -h.streak : h.streak;
      const tiles = [
        { label: "ALL-TIME SERIES", value: aWins === bWins ? `TIED ${aWins}-${bWins}` : `${(aWins > bWins ? g.a.name : g.b.name).toUpperCase()} LEAD ${Math.max(aWins, bWins)}-${Math.min(aWins, bWins)}`, sub: `${h.meetings} meetings` },
        {
          label: "CURRENT STREAK",
          value: streak === 0 ? "NONE" : `${(streak > 0 ? g.a.name : g.b.name).toUpperCase()} W${Math.abs(streak)}`,
          sub: h.last ? `Last: ${h.last.season} Wk ${h.last.week}` : "",
        },
      ];
      const tw = (CONTENT_W - 12) / tiles.length;
      tiles.forEach((t, i) => {
        const x = MARGIN + i * (tw + 12);
        c.box(x, y, tw, 38, COLORS.line, CARD);
        c.text(t.label, x + 10, y + 12, { size: 6, bold: true, color: COLORS.mid, spacing: 1 });
        c.text(c.fit(t.value, tw - 20, 12, true, "display"), x + 10, y + 26, { size: 12, bold: true, font: "display", color: COLORS.amber });
        c.text(c.fit(t.sub, tw - 20, 6.5), x + 10, y + 34, { size: 6.5, color: COLORS.mid });
      });
      y += 58;
    }
    void h2hSeries;

    if (g.positions?.length) {
      c.section("Position by position | projected points", MARGIN, y, CONTENT_W);
      y += 12;
      const mid = MARGIN + CONTENT_W / 2;
      const half = CONTENT_W / 2 - 60;
      const mx = Math.max(10, ...g.positions.flatMap(r => [r.a, r.b]));
      g.positions.forEach((r, i) => {
        const ry = y + i * 16;
        const aWin = r.a >= r.b;
        const aw = (half * r.a) / mx;
        const bw = (half * r.b) / mx;
        c.fillRect(mid - 24 - aw, ry + 3, aw, 6, aWin ? COLORS.green : SLATE);
        c.fillRect(mid + 24, ry + 3, bw, 6, aWin ? SLATE : COLORS.green);
        c.text(r.pos, mid, ry + 9, { size: 7, bold: true, color: COLORS.mid, align: "center" });
        c.text(fmt(r.a), mid - 28 - aw, ry + 9, { size: 7.5, bold: true, color: aWin ? COLORS.green : COLORS.mid, align: "right" });
        c.text(fmt(r.b), mid + 28 + bw, ry + 9, { size: 7.5, bold: true, color: aWin ? COLORS.mid : COLORS.green });
      });
      y += g.positions.length * 16 + 4;
      c.text(g.a.name.toUpperCase(), MARGIN, y + 8, { size: 6.5, bold: true, color: COLORS.mid, spacing: 1 });
      rtext(c, g.b.name.toUpperCase(), MARGIN + CONTENT_W, y + 8, { size: 6.5, bold: true, color: COLORS.mid, spacing: 1 });
      y += 32;
    }
  }

  const colW = (CONTENT_W - 18) / 2;
  const top = y;
  if (p.thirdPlace) {
    const t = p.thirdPlace;
    const fav = t.probA >= 0.5 ? t.a : t.b;
    c.section("Third place game", MARGIN, top, colW);
    c.box(MARGIN, top + 8, colW, 66, COLORS.line, CARD);
    c.text(c.fit(t.a.name.toUpperCase(), colW - 60, 9, true, "display"), MARGIN + 10, top + 24, { size: 9, bold: true, font: "display" });
    c.text(fmt(t.a.projected), MARGIN + colW - 10, top + 25, { size: 12, bold: true, font: "display", align: "right", color: t.probA >= 0.5 ? COLORS.green : COLORS.mid });
    c.text(c.fit(t.b.name.toUpperCase(), colW - 60, 9, true, "display"), MARGIN + 10, top + 42, { size: 9, bold: true, font: "display" });
    c.text(fmt(t.b.projected), MARGIN + colW - 10, top + 43, { size: 12, bold: true, font: "display", align: "right", color: t.probA >= 0.5 ? COLORS.mid : COLORS.green });
    c.text(`${fav.name} are a ${oddsText(Math.max(t.probA, 1 - t.probA))} favorite.`, MARGIN + 10, top + 62, { size: 7, color: COLORS.mid });
  }
  if (p.pastChampions.length) {
    const rx = MARGIN + colW + 18;
    c.section("Past champions", rx, top, colW);
    p.pastChampions.forEach((ch, i) => {
      const ry = top + 8 + i * 22;
      c.rule(rx, rx + colW, ry, COLORS.rowLine, 0.5);
      c.text(ch.season, rx, ry + 15, { size: 11, bold: true, font: "display", color: COLORS.amber });
      c.text(c.fit(ch.name, colW - 50, 8.5, true), rx + 44, ry + 14, { size: 8.5, bold: true });
    });
  }
  footer(c, report, no, total);
}

// ─── Entry point ────────────────────────────────────────────────────────────

/** Draws the playoff edition for the section's round. */
export function drawPlayoffEdition(c: Canvas, report: ReportData, p: PlayoffSection) {
  if (p.kind === "round1") {
    round1PageOne(c, report, p, 1, 2);
    round1PageTwo(c, report, p, 2, 2);
  } else if (p.kind === "semis") {
    semisPageOne(c, report, p, 1, 3);
    recapPage(c, report, p, "ROUND 1 RECAP", 2, 3);
    semisPageThree(c, report, p, 3, 3);
  } else {
    finalPageOne(c, report, p, 1, 2);
    recapPage(c, report, p, "SEMIFINAL RECAP", 2, 2);
  }
}

/** Total pages in the playoff edition for a section (for tests and callers). */
export function playoffPageCount(p: PlayoffSection): number {
  return p.kind === "semis" ? 3 : 2;
}
