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
// The playoff edition is drawn in Barlow and Barlow Condensed with square corners throughout. Sizes follow the
// design mockup at three quarters scale (the mockup page is 816 px wide, this page is 612 pt).

const CARD2: RGB = [17, 25, 36];
const LIGHT: RGB = [207, 216, 227];
const GREEN_TINT: RGB = [10, 38, 32];
const AMBER_TINT: RGB = [40, 32, 14];

const dot = (s: string) => s.replace(/ \| /g, " \u00B7 ");

function vline(c: Canvas, x: number, y1: number, y2: number, color: RGB = COLORS.line, weight = 0.6) {
  c.doc.setDrawColor(...color);
  c.doc.setLineWidth(weight);
  c.doc.line(x, y1, x, y2);
}

/** Section label in any accent color, with the hairline to the right edge of the column. */
function sectionIn(c: Canvas, label: string, x: number, y: number, w: number, color: RGB = COLORS.green) {
  const text = label.toUpperCase();
  c.text(text, x, y, { size: 9.5, color, bold: true, spacing: 1.8, font: "display" });
  const tw = c.width(text, 9.5, true, "display") + text.length * 1.8 + 8;
  c.rule(x + tw, x + w, y - 3.2, COLORS.line, 0.6);
}

/** A small square label. Filled, or outlined with colored text. Returns its width. */
function tag(c: Canvas, label: string, x: number, y: number, color: RGB, opts: { filled?: boolean; size?: number; textColor?: RGB } = {}): number {
  const size = opts.size ?? 6.5;
  const sp = 0.9;
  const w = c.width(label, size, true, "display") + label.length * sp + 10;
  const h = size + 5.5;
  if (opts.filled) c.fillRect(x, y, w, h, color);
  else c.box(x, y, w, h, color);
  c.text(label, x + 5, y + h - 3.2, { size, bold: true, font: "display", color: opts.filled ? opts.textColor ?? COLORS.dark : color, spacing: sp });
  return w;
}

/** The seed number in a small square chip. */
function seedChip(c: Canvas, x: number, y: number, size: number, seed: number | string, hi = false) {
  c.fillRect(x, y, size, size, hi ? COLORS.green : COLORS.line);
  c.text(String(seed), x + size / 2, y + size * 0.74, { size: size * 0.66, bold: true, font: "display", color: hi ? COLORS.dark : COLORS.mid, align: "center" });
}

/** A bar in four segments with a hairline gap between them; the fill runs through the segments in order. */
function segBar(c: Canvas, x: number, y: number, w: number, h: number, value: number, color: RGB, track: RGB = COLORS.line) {
  const segs = 4;
  const gap = 1.5;
  const sw = (w - gap * (segs - 1)) / segs;
  const v = Math.max(0, Math.min(100, value)) / 100;
  for (let i = 0; i < segs; i++) {
    const sx = x + i * (sw + gap);
    c.fillRect(sx, y, sw, h, track);
    const part = Math.max(0, Math.min(1, v * segs - i));
    if (part > 0) c.fillRect(sx, y, sw * part, h, color);
  }
}

function frame(c: Canvas, report: ReportData, p: PlayoffSection, first: boolean): number {
  c.page(first);
  const top = MARGIN + 9;
  const name = report.leagueName.toUpperCase();
  c.text(name, MARGIN, top, { size: 11, color: COLORS.green, bold: true, spacing: 2.6, font: "display" });
  const nw = c.width(name, 11, true, "display") + name.length * 2.6 + 10;
  const right = `${report.season} | WEEK ${report.week}`;
  const rw = c.width(right, 8, true) + 6;
  const label = p.kind === "final" ? "CHAMPIONSHIP EDITION" : "PLAYOFF EDITION";
  const pillW = c.width(label, 8, true, "display") + label.length * 1 + 12;
  const pillX = PAGE_W - MARGIN - rw - 12 - pillW;
  c.rule(MARGIN + nw, pillX - 10, top - 3.5, COLORS.line, 0.6);
  tag(c, label, pillX, top - 10.5, accentFor(p.kind), { filled: true, size: 8, textColor: COLORS.white });
  c.text(right, PAGE_W - MARGIN, top, { size: 8, color: COLORS.mid, bold: true, align: "right", spacing: 0.6 });
  return top + 16;
}

function footer(c: Canvas, report: ReportData, no: number, total: number) {
  c.text(`${report.leagueName}  |  ${report.season} Season  |  Playoff Edition  |  Week ${report.week} Report`, MARGIN, PAGE_H - 18, {
    size: 7,
    color: COLORS.muted,
  });
  c.text(`${no} / ${total}`, PAGE_W - MARGIN, PAGE_H - 18, { size: 7, color: COLORS.muted, align: "right" });
}

function tracker(c: Canvas, p: PlayoffSection, y: number): number {
  const n = p.stages.length;
  const gap = 8;
  const w = (CONTENT_W - gap * (n - 1)) / n;
  p.stages.forEach((s, i) => {
    const x = MARGIN + i * (w + gap);
    const col = s.state === "done" ? COLORS.green : s.state === "current" ? accentFor(p.kind) : COLORS.line;
    c.fillRect(x, y, w, 3, col);
    c.text(s.label, x, y + 13, { size: 8, bold: true, font: "display", spacing: 1.1, color: s.state === "future" ? COLORS.mid : s.state === "current" && p.kind !== "round1" ? col : s.state === "current" ? COLORS.green : col });
  });
  return y + 26;
}

/** The hero card: stage tag, a big title, the intro, and a two by two block of numbers on the right. */
function hero(c: Canvas, y: number, accent: RGB, kicker: string, title: string, body: string, stats: Array<{ value: string; label: string; color: RGB }> = []): number {
  const pad = 16;
  const statsW = stats.length ? 150 : 0;
  const leftW = CONTENT_W - pad * 2 - statsW;
  let size = 46;
  while (size > 22 && c.width(title, size, true, "display") > leftW) size -= 2;
  const lines = c.wrap(body, leftW, 8.5);
  const h = pad + 14 + 12 + size * 0.78 + 15 + lines.length * 11.5 + pad - 2;
  c.box(MARGIN, y, CONTENT_W, h, COLORS.line, CARD);
  tag(c, kicker, MARGIN + pad, y + pad, accent, { size: 7 });
  const ty = y + pad + 14 + 12 + size * 0.78;
  c.text(title, MARGIN + pad, ty, { size, bold: true, font: "display" });
  lines.forEach((ln, i) => c.text(ln, MARGIN + pad, ty + 17 + i * 11.5, { size: 8.5, color: COLORS.mid }));
  if (stats.length) {
    const sx = MARGIN + CONTENT_W - statsW;
    vline(c, sx - 6, y + pad, y + h - pad, COLORS.line);
    const cw = (statsW - 6) / 2;
    const rowH = (h - pad * 2) / 2;
    stats.slice(0, 4).forEach((t, i) => {
      const cx = sx + 6 + (i % 2) * cw;
      const cy = y + pad + Math.floor(i / 2) * rowH;
      c.text(t.value, cx, cy + rowH * 0.5, { size: 25, bold: true, font: "display", color: t.color });
      c.text(t.label, cx, cy + rowH * 0.5 + 10, { size: 5.8, bold: true, color: COLORS.mid, spacing: 0.9 });
    });
  }
  return y + h + 12;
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
  const h = 90 + (noteLines.length ? noteLines.length * 10 : 0);
  c.box(x, y, w, h, COLORS.line, CARD);

  // Tag row. The rivalry pill sits right after the tag, on the same baseline.
  const tagText = dot(g.tag);
  c.text(tagText, x + 14, y + 17, { size: 8.5, color: COLORS.mid, bold: true, font: "display", spacing: 1.4 });
  if (isRivalry(m)) {
    const tx = x + 14 + c.width(tagText, 8.5, true, "display") + tagText.length * 1.4 + 12;
    tag(c, "CLOSE RIVALRY", tx, y + 8, COLORS.amber, { size: 7 });
  }
  const stakeW = c.width(stake, 8.5, true, "display") + stake.length * 1.4;
  c.text(stake, x + w - 14 - stakeW, y + 17, { size: 8.5, color: accent, bold: true, font: "display", spacing: 1.4 });

  const favA = g.probA >= 0.5;
  const colA = favA ? COLORS.green : LIGHT;
  const colB = favA ? LIGHT : COLORS.green;
  const nameW = w / 2 - 92;
  c.text(`#${g.a.seed} SEED \u00B7 ${g.a.record}`, x + 14, y + 32, { size: 6.8, bold: true, color: COLORS.mid, spacing: 0.5 });
  c.text(c.fit(g.a.name, nameW, 21, true, "display"), x + 14, y + 52, { size: 21, bold: true, font: "display", color: colA });
  c.text(`#${g.b.seed} SEED \u00B7 ${g.b.record}`, x + w - 14, y + 32, { size: 6.8, bold: true, color: COLORS.mid, align: "right", spacing: 0.5 });
  c.text(c.fit(g.b.name, nameW, 21, true, "display"), x + w - 14, y + 52, { size: 21, bold: true, font: "display", color: colB, align: "right" });

  const cx = x + w / 2;
  c.text(fmt(g.a.projected), cx - 17, y + 51, { size: 25, bold: true, font: "display", color: colA, align: "right" });
  c.text("PROJ", cx, y + 49, { size: 6.5, color: COLORS.mid, bold: true, align: "center", spacing: 0.8 });
  c.text(fmt(g.b.projected), cx + 17, y + 51, { size: 25, bold: true, font: "display", color: colB });

  // Win probability: one bar split at the favorite's share, in four segments, with a tick at 50%.
  const by = y + 62;
  const labelW = 52;
  const barX = x + 14 + labelW;
  const barW = w - 28 - labelW * 2;
  const pa = Math.max(0, Math.min(1, g.probA));
  c.text(`${oddsText(g.probA)} win`, x + 14, by + 7.5, { size: 11, bold: true, font: "display", color: colA });
  c.text(`${oddsText(1 - g.probA)} win`, x + w - 14, by + 7.5, { size: 11, bold: true, font: "display", color: colB, align: "right" });
  c.fillRect(barX, by, barW * pa, 7, favA ? COLORS.green : SLATE);
  c.fillRect(barX + barW * pa, by, barW * (1 - pa), 7, favA ? SLATE : COLORS.green);
  for (const f of [0.25, 0.5, 0.75]) c.fillRect(barX + barW * f - 0.75, by, 1.5, 7, CARD);
  vline(c, barX + barW / 2, by - 2.5, by + 9.5, COLORS.mid, 0.7);

  noteLines.forEach((ln, i) => c.text(ln, x + 14, y + 84 + i * 10, { size: 7.5, color: COLORS.mid }));
  return h + 8;
}

// ─── Bracket ────────────────────────────────────────────────────────────────

/** The seed numbers a bracket slot stands for: "3 Twill09" is [3], "Winner 2/7" is [2, 7]. */
function seedsOf(side: string): number[] {
  if (side.startsWith("Winner")) return side.replace("Winner", "").split("/").map(n => parseInt(n, 10)).filter(n => !Number.isNaN(n));
  const n = parseInt(side, 10);
  return Number.isNaN(n) ? [] : [n];
}

const splitSide = (side: string): { seed: number | null; name: string; known: boolean } => {
  if (side.startsWith("Winner")) return { seed: null, name: side, known: false };
  const m = /^(\d+)\s+(.*)$/.exec(side);
  return m ? { seed: parseInt(m[1], 10), name: m[2], known: true } : { seed: null, name: side, known: true };
};

function bracketCard(c: Canvas, p: PlayoffSection, x: number, y: number, w: number, h: number) {
  c.box(x, y, w, h, COLORS.line, CARD);
  const pad = 16;
  // Heading, with a note on the right when there is one bye team.
  const bye = p.byeRoots.length === 1 ? p.byeRoots[0] : null;
  const note = bye ? `${bye.team.name} wait on the ${bye.game} winner` : "";
  const noteW = note ? c.width(note, 7.5) + 6 : 0;
  sectionIn(c, "The bracket", x + pad, y + 20, w - pad * 2 - noteW);
  if (note) c.text(note, x + w - pad, y + 20, { size: 7.5, color: COLORS.mid, align: "right" });

  const rounds = p.bracket;
  const cols = rounds.length + 1;
  const gap = 26;
  const innerW = w - pad * 2;
  const colW = (innerW - gap * (cols - 1)) / cols;
  const headY = y + 40;
  const bodyTop = headY + 8;
  const bodyH = y + h - 14 - bodyTop;
  const boxH = 27;
  const accent = accentFor(p.kind);
  const byeSeeds = new Set(p.byes.map(b => b.seed));

  // Vertical center of each game: a game fed by earlier games sits at the middle of its feeders; others are spread evenly.
  const feeders = (ri: number, gi: number): number[] => {
    if (ri === 0) return [];
    const set = new Set(seedsOf(rounds[ri].games[gi].a).concat(seedsOf(rounds[ri].games[gi].b)));
    const out: number[] = [];
    rounds[ri - 1].games.forEach((g, i) => {
      const gs = seedsOf(g.a).concat(seedsOf(g.b));
      if (gs.length && gs.every(s => set.has(s)) && (rounds[ri].games[gi].a.startsWith("Winner") || rounds[ri].games[gi].b.startsWith("Winner"))) out.push(i);
    });
    return out;
  };
  const centers: number[][] = [];
  rounds.forEach((rnd, ri) => {
    const n = rnd.games.length;
    centers.push(
      rnd.games.map((_, gi) => {
        const f = ri > 0 ? feeders(ri, gi) : [];
        // Only trust the feeders when they are exactly the games that point here and no other game claims them.
        if (f.length) return f.reduce((t, i) => t + centers[ri - 1][i], 0) / f.length;
        return bodyTop + ((gi + 0.5) * bodyH) / n;
      }),
    );
  });

  rounds.forEach((rnd, ri) => {
    const cx = x + pad + ri * (colW + gap);
    const fromEnd = rounds.length - 1 - ri;
    const wk = /WK (\d+)/.exec(p.stages[ri]?.label ?? "")?.[1];
    const label = (fromEnd === 0 ? "FINAL" : fromEnd === 1 ? "SEMIS" : `ROUND ${rnd.round}`) + (wk ? ` \u00B7 WK ${wk}` : "");
    c.text(label, cx + colW / 2, headY, { size: 8, bold: true, font: "display", color: COLORS.mid, spacing: 1.2, align: "center" });

    rnd.games.forEach((g, gi) => {
      const cy = centers[ri][gi];
      const by = cy - boxH / 2;
      c.box(cx, by, colW, boxH, COLORS.line, CARD2);
      c.rule(cx, cx + colW, by + boxH / 2, COLORS.line, 0.5);
      [g.a, g.b].forEach((side, k) => {
        const s = splitSide(side);
        const ry = by + k * (boxH / 2);
        const isBye = ri > 0 && s.seed !== null && byeSeeds.has(s.seed);
        const textX = cx + 5 + (s.seed !== null ? 13 : 0);
        if (s.seed !== null) seedChip(c, cx + 3, ry + 2, 9.5, s.seed, isBye);
        const maxW = colW - (textX - cx) - (isBye ? 24 : 5);
        c.text(c.fit(s.name, maxW, 7.5, s.known), textX, ry + boxH / 2 - 3.6, { size: 7.5, bold: s.known, color: s.known ? COLORS.text : COLORS.muted });
        if (isBye) c.text("BYE", cx + colW - 4, ry + boxH / 2 - 3.8, { size: 6, bold: true, font: "display", color: COLORS.green, align: "right", spacing: 0.6 });
      });
      // Elbow connector to the game this one feeds.
      if (ri < rounds.length - 1) {
        const next = rounds[ri + 1].games;
        const mine = seedsOf(g.a).concat(seedsOf(g.b));
        let target = next.findIndex(t => {
          const ts = [t.a, t.b].filter(s => s.startsWith("Winner")).flatMap(seedsOf);
          return mine.length > 0 && ts.length === mine.length && mine.every(s => ts.includes(s));
        });
        if (target < 0) target = Math.min(next.length - 1, Math.floor((gi * next.length) / rnd.games.length));
        const x1 = cx + colW;
        const x2 = x1 + gap;
        const ty = centers[ri + 1][target];
        c.rule(x1, x1 + gap / 2, cy, COLORS.mid, 0.6);
        vline(c, x1 + gap / 2, Math.min(cy, ty), Math.max(cy, ty), COLORS.mid, 0.6);
        c.rule(x1 + gap / 2, x2, ty, COLORS.mid, 0.6);
      }
    });
  });

  // The champion slot: centered in its column and level with the final.
  const fx = x + pad + rounds.length * (colW + gap);
  const fy = centers[rounds.length - 1][0];
  c.text("CHAMPION", fx + colW / 2, headY, { size: 8, bold: true, font: "display", color: COLORS.mid, spacing: 1.2, align: "center" });
  c.rule(fx - gap, fx, fy, COLORS.mid, 0.6);
  c.fillRect(fx, fy - 17, colW, 34, AMBER_TINT);
  c.box(fx, fy - 17, colW, 34, COLORS.amber);
  c.text("CHAMPION", fx + colW / 2, fy + 4.2, { size: 11, bold: true, font: "display", color: COLORS.amber, align: "center", spacing: 1.4 });
  void accent;
}

// ─── Road to the title ──────────────────────────────────────────────────────

function pageTitle(c: Canvas, y: number, title: string, sub: string): number {
  c.text(title, MARGIN, y + 36, { size: 46, bold: true, font: "display" });
  c.text(sub.toUpperCase(), MARGIN, y + 55, { size: 8.5, color: COLORS.mid, bold: true, spacing: 1.7, font: "display" });
  return y + 72;
}

function storylines(c: Canvas, p: PlayoffSection, y: number, accent: RGB): number {
  if (!p.storylines.length) return y;
  sectionIn(c, "Storylines", MARGIN, y, CONTENT_W, accent);
  y += 17;
  for (const s of p.storylines) {
    const lead = s.lead;
    const lw = c.width(lead, 9.5, true, "display") + lead.length * 0.6 + 6;
    const lines = c.wrap(s.text, CONTENT_W - lw - 4, 8.5);
    c.text(lead, MARGIN, y, { size: 9.5, bold: true, font: "display", color: accent, spacing: 0.6 });
    lines.forEach((ln, i) => c.text(ln, MARGIN + lw, y + i * 11.5, { size: 8.5, color: LIGHT }));
    y += Math.max(1, lines.length) * 11.5 + 6;
  }
  return y;
}

function pathTable(c: Canvas, p: PlayoffSection, y: number, withBye: boolean): number {
  sectionIn(c, "Road to the championship", MARGIN, y, CONTENT_W);
  y += 8;
  const rowH = 28;
  const cols = [MARGIN + 212, MARGIN + 322, MARGIN + 432];
  const barW = 62;
  const headH = 26;
  const h = headH + p.odds.length * rowH + 22;
  c.box(MARGIN, y, CONTENT_W, h, COLORS.line, CARD);
  ["REACH SEMIFINALS", "REACH FINAL", "WIN TITLE"].forEach((t, i) => c.text(t, cols[i], y + 17, { size: 8, color: COLORS.mid, bold: true, font: "display", spacing: 1.2 }));
  c.text("TEAM", MARGIN + 16, y + 17, { size: 8, color: COLORS.mid, bold: true, font: "display", spacing: 1.2 });
  c.rule(MARGIN + 1, MARGIN + CONTENT_W - 1, y + headH - 3, COLORS.line, 0.6);
  // Listed by seed, like the bracket.
  [...p.odds].sort((a, z) => a.team.seed - z.team.seed).forEach((o, i) => {
    const ry = y + headH + i * rowH;
    if (i > 0) c.rule(MARGIN + 14, MARGIN + CONTENT_W - 14, ry, COLORS.rowLine, 0.5);
    seedChip(c, MARGIN + 16, ry + 7, 14, o.team.seed, o.team.seed === 1);
    const nameW = withBye && o.bye ? 118 : 150;
    const nm = c.fit(o.team.name, nameW, 10.5, true);
    c.text(nm, MARGIN + 38, ry + 13, { size: 10.5, bold: true });
    if (withBye && o.bye) tag(c, "BYE", MARGIN + 38 + c.width(nm, 10.5, true) + 6, ry + 4.5, COLORS.green, { size: 6.5 });
    c.text(o.team.record, MARGIN + 38, ry + 22.5, { size: 7, color: COLORS.mid });
    [o.semis, o.final, o.title].forEach((v, k) => {
      segBar(c, cols[k], ry + 9.5, barW, 7, v, k === 2 ? COLORS.amber : COLORS.cold);
      c.text(pct(v), cols[k] + barW + 8, ry + 17, { size: 9.5, bold: true, color: COLORS.text, font: "display" });
    });
  });
  c.text(`Odds from ${p.simulations.toLocaleString()} simulated brackets. Teams on a bye start with a guaranteed spot in the semifinals.`, MARGIN + 16, y + h - 8, {
    size: 7,
    color: COLORS.muted,
  });
  return y + h + 14;
}

/** "What a win is worth": title odds now (dark) and if the team wins this week (bright), on a labeled 0 to N% scale. */
function winWorthCard(c: Canvas, p: PlayoffSection, x: number, y: number, w: number, h: number) {
  c.box(x, y, w, h, COLORS.line, CARD);
  const pad = 14;
  c.text("WHAT A WIN IS WORTH", x + pad, y + 22, { size: 10.5, bold: true, font: "display", color: COLORS.green, spacing: 1.6 });
  c.text("Chance to win the title: now, and if they win this week.", x + pad, y + 34, { size: 7.5, color: COLORS.mid });

  const top = Math.max(10, ...p.swings.map(s => s.ifWin));
  const axisMax = Math.ceil(top / 5) * 5;
  const nameCol = 92;
  const barX = x + pad + nameCol;
  const chipW = 44;
  const barW = w - pad - nameCol - pad - chipW - 8;
  const scale = barW / axisMax;
  const axisY = y + 50;
  const labelStep = axisMax > 25 ? 10 : 5;
  for (let v = 0; v <= axisMax; v += labelStep) {
    c.text(`${v}%`, barX + v * scale, axisY, { size: 6, color: COLORS.muted, bold: true, align: "center" });
  }
  const rowH = Math.min(26, (h - 56 - 30) / Math.max(1, p.swings.length));
  p.swings.forEach((s, i) => {
    const ry = y + 58 + i * rowH;
    const cy = ry + rowH / 2;
    seedChip(c, x + pad, cy - 6, 12, s.team.seed);
    c.text(c.fit(s.team.name, nameCol - 22, 8.5, true), x + pad + 18, cy + 3, { size: 8.5, bold: true });
    c.fillRect(barX, cy - 5.5, barW, 11, COLORS.line);
    for (let v = 5; v < axisMax; v += 5) vline(c, barX + v * scale, cy - 7.5, cy + 7.5, COLORS.muted, 0.4);
    c.fillRect(barX, cy - 5.5, s.now * scale, 11, DIM_GREEN);
    c.fillRect(barX + s.now * scale, cy - 5.5, Math.max(0, s.ifWin - s.now) * scale, 11, COLORS.green);
    for (let v = 5; v < axisMax; v += 5) vline(c, barX + v * scale, cy - 7.5, cy - 5.5, COLORS.muted, 0.4);
    const bx = x + w - pad - chipW;
    c.fillRect(bx, cy - 7.5, chipW, 15, GREEN_TINT);
    c.text(`+${(s.ifWin - s.now).toFixed(1)} pts`, bx + chipW / 2, cy + 3.2, { size: 8.5, bold: true, font: "display", color: COLORS.green, align: "center" });
  });
  const ly = y + h - 12;
  c.fillRect(x + pad, ly - 6, 7, 7, DIM_GREEN);
  c.text("Now", x + pad + 11, ly, { size: 7, color: COLORS.mid, bold: true });
  c.fillRect(x + pad + 40, ly - 6, 7, 7, COLORS.green);
  c.text("With a win", x + pad + 51, ly, { size: 7, color: COLORS.mid, bold: true });
  c.text("Gain in percentage points", x + w - pad, ly, { size: 7, color: COLORS.mid, bold: true, align: "right" });
}

/** "Who the byes root for": for each bye team, which wild card winner it wants to face. */
function byeRootCard(c: Canvas, p: PlayoffSection, x: number, y: number, w: number, h: number) {
  c.box(x, y, w, h, COLORS.line, CARD);
  const pad = 14;
  c.text("WHO THE BYES ROOT FOR", x + pad, y + 22, { size: 10.5, bold: true, font: "display", color: COLORS.green, spacing: 1.6 });
  const one = p.byeRoots.length === 1;
  c.text(one ? `The bye team plays whoever wins the ${p.byeRoots[0].game} game.` : "Each bye team plays the winner of one wild card game.", x + pad, y + 34, { size: 7.5, color: COLORS.mid });
  const innerW = w - pad * 2;
  let ry = y + 46;
  for (const b of p.byeRoots) {
    const sorted = [...b.options].sort((a, z) => z.titleOdds - a.titleOdds);
    const best = sorted[0];
    const other = sorted[1];
    const upper = b.team.name.toUpperCase();
    seedChip(c, x + pad, ry, 14, b.team.seed, true);
    c.text(c.fit(b.team.name, innerW - 80, 14, true, "display"), x + pad + 21, ry + 11.5, { size: 14, bold: true, font: "display" });
    c.text(`${b.team.record} \u00B7 BYE`, x + pad + 21 + c.width(c.fit(b.team.name, innerW - 80, 14, true, "display"), 14, true, "display") + 7, ry + 11, { size: 7.5, color: COLORS.mid, bold: true, spacing: 0.6 });
    ry += 22;
    const tile = (o: { team: { seed: number; name: string }; titleOdds: number }, root: boolean, tx: number, tw: number, th: number, big: boolean) => {
      c.fillRect(tx, ry, tw, th, root ? GREEN_TINT : CARD2);
      c.box(tx, ry, tw, th, root ? COLORS.green : COLORS.line);
      tag(c, root ? "ROOT FOR" : "OTHER SIDE", tx + 8, ry + 7, root ? COLORS.green : COLORS.mid, { filled: root, size: 6.2, textColor: COLORS.dark });
      seedChip(c, tx + 8, ry + 24, 11, o.team.seed, false);
      const nm = c.fit(o.team.name, big ? tw - 150 : tw - 38, big ? 12.5 : 10, true, "display");
      c.text(nm, tx + 23, ry + 33, { size: big ? 12.5 : 10, bold: true, font: "display" });
      if (big) {
        c.text("if they advance", tx + 8, ry + 45, { size: 6.5, color: COLORS.mid });
        c.text(`${o.titleOdds.toFixed(1)}%`, tx + tw - 8, ry + 30, { size: 26, bold: true, font: "display", color: root ? COLORS.green : LIGHT, align: "right" });
        c.text(`${upper} TITLE ODDS`, tx + tw - 8, ry + 41, { size: 5.8, bold: true, color: COLORS.mid, align: "right", spacing: 0.8 });
      } else {
        c.text(`${o.titleOdds.toFixed(1)}%`, tx + 8, ry + th - 8, { size: 18, bold: true, font: "display", color: root ? COLORS.green : LIGHT });
      }
    };
    if (one) {
      tile(best, true, x + pad, innerW, 54, true);
      ry += 60;
      if (other) tile(other, false, x + pad, innerW, 54, true);
      if (other) ry += 60;
    } else {
      const tw = (innerW - 6) / 2;
      tile(best, true, x + pad, tw, 58, false);
      if (other) tile(other, false, x + pad + tw + 6, tw, 58, false);
      ry += 64;
    }
    if (other) {
      const gain = best.titleOdds - other.titleOdds;
      const line = `A ${best.team.name} win is worth `;
      const strong = `+${gain.toFixed(1)} points`;
      const rest = ` of title odds to ${b.team.name}.`;
      // c.text trims spaces at the ends of a string, so the gaps between the three pieces are added by hand.
      const sp = c.width("x x", 7.5) - c.width("xx", 7.5);
      const w1 = c.width(line.trim(), 7.5) + sp;
      const w2 = c.width(strong, 7.5, true) + sp;
      c.text(line, x + pad, ry + 4, { size: 7.5, color: COLORS.mid });
      c.text(strong, x + pad + w1, ry + 4, { size: 7.5, bold: true, color: COLORS.green });
      c.text(c.fit(rest.trim(), innerW - w1 - w2, 7.5), x + pad + w1 + w2, ry + 4, { size: 7.5, color: COLORS.mid });
      ry += 18;
    }
  }
}

// ─── Round 1 ────────────────────────────────────────────────────────────────

function round1PageOne(c: Canvas, report: ReportData, p: PlayoffSection, no: number, total: number) {
  const accent = accentFor(p.kind);
  let y = frame(c, report, p, no === 1);
  y = tracker(c, p, y);
  const avgProj = p.games.length ? p.games.reduce((t, g) => t + g.a.projected + g.b.projected, 0) / (p.games.length * 2) : 0;
  y = hero(c, y, accent, p.stageLabel, "WIN OR GO HOME.", p.intro, [
    { value: String(p.games.length), label: "GAMES", color: COLORS.text },
    { value: String(p.games.length), label: "SEASONS END", color: COLORS.hot },
    { value: String(p.byes.length), label: p.byes.length === 1 ? "ON BYE" : "ON BYES", color: COLORS.green },
    { value: fmt(avgProj), label: "AVG PROJ.", color: COLORS.text },
  ]);
  sectionIn(c, "This week's games", MARGIN, y + 2, CONTENT_W);
  y += 10;
  for (const g of p.games) y += gameCard(c, report, g, MARGIN, y, CONTENT_W, "LOSER IS OUT", accent);
  const bottom = PAGE_H - 34;
  bracketCard(c, p, MARGIN, y + 2, CONTENT_W, Math.min(170, Math.max(120, bottom - y - 4)));
  footer(c, report, no, total);
}

function round1PageTwo(c: Canvas, report: ReportData, p: PlayoffSection, no: number, total: number) {
  const accent = accentFor(p.kind);
  let y = frame(c, report, p, false);
  y = pageTitle(c, y, "PATH TO THE TITLE", `${p.odds.length} TEAMS \u00B7 ONE TROPHY \u00B7 CHANCE TO ADVANCE AT EACH STAGE`);
  y = pathTable(c, p, y, true);

  const colW = (CONTENT_W - 14) / 2;
  // Room for two bye teams (each with a header, two tiles and a closing line) when the bracket has them.
  const cardH = Math.max(236, 54 + p.byeRoots.length * 104);
  winWorthCard(c, p, MARGIN, y, colW, cardH);
  if (p.byeRoots.length) byeRootCard(c, p, MARGIN + colW + 14, y, colW, cardH);
  y += cardH + 18;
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
  if (r.eliminated) tag(c, "SEASON OVER", x + w - 66, y + 6, COLORS.hot, { filled: true, size: 6, textColor: COLORS.white });
  return 30;
}

function semisPageOne(c: Canvas, report: ReportData, p: PlayoffSection, no: number, total: number) {
  const accent = accentFor(p.kind);
  let y = frame(c, report, p, no === 1);
  y = tracker(c, p, y);
  y = hero(c, y, accent, p.stageLabel, "THE FINAL FOUR.", p.intro, [
    { value: String(p.teamsLeft), label: "TEAMS LEFT", color: COLORS.text },
    { value: p.recap ? fmt(p.recap.highScore) : "-", label: "ROUND 1 HIGH", color: COLORS.green },
    { value: p.recap ? fmt(p.recap.avgMargin) : "-", label: "AVG MARGIN", color: COLORS.text },
    { value: String(p.games.length), label: "SPOTS IN FINAL", color: COLORS.cold },
  ]);
  if (p.recap?.results.length) {
    sectionIn(c, "Round 1 results", MARGIN, y, CONTENT_W);
    y += 8;
    for (const r of p.recap.results) y += resultRow(c, r, y);
    y += 12;
  }
  sectionIn(c, "This week's semifinals", MARGIN, y, CONTENT_W);
  y += 10;
  for (const g of p.games) y += gameCard(c, report, g, MARGIN, y, CONTENT_W, "WINNER PLAYS FOR THE TITLE", accent);

  sectionIn(c, "Title odds | movement since round 1", MARGIN, y + 6, CONTENT_W);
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
  sectionIn(c, "Scoreboard", MARGIN, y, CONTENT_W);
  y += 8;
  for (const r of recap.results) {
    const note: string[] = [`A ${fmt(r.margin)} point win.`];
    if (r.loserBench >= 3) note.push(`${r.loser.name} left ${fmt(r.loserBench)} points on the bench.`);
    c.box(MARGIN, y, CONTENT_W, 56, COLORS.line, CARD);
    c.text(dot(r.tag), MARGIN + 12, y + 13, { size: 6.5, bold: true, color: COLORS.mid, spacing: 1 });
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
  sectionIn(c, "Top performances", MARGIN, top, colW);
  recap.top.forEach((t, i) => {
    const ry = top + 8 + i * 24;
    c.rule(MARGIN, MARGIN + colW, ry, COLORS.rowLine, 0.5);
    c.text(String(i + 1), MARGIN + 4, ry + 16, { size: 10, bold: true, font: "display", color: i < 3 ? COLORS.amber : COLORS.mid });
    c.text(c.fit(t.name, colW - 70, 8.5, true), MARGIN + 22, ry + 11, { size: 8.5, bold: true });
    c.text(c.fit(`${t.pos} | ${t.team}`, colW - 70, 6.5), MARGIN + 22, ry + 20, { size: 6.5, color: COLORS.mid });
    c.text(fmt(t.points), MARGIN + colW, ry + 16, { size: 12, bold: true, font: "display", align: "right" });
  });
  const rx = MARGIN + colW + 18;
  sectionIn(c, "Awards of the round", rx, top, colW);
  recap.awards.forEach((a, i) => {
    const ry = top + 8 + i * 36;
    c.box(rx, ry, colW, 31, COLORS.line, CARD);
    c.text(a.title, rx + 8, ry + 11, { size: 6, bold: true, color: COLORS.amber, spacing: 1.2 });
    c.text(c.fit(a.team.name, colW - 16, 8.5, true), rx + 8, ry + 21, { size: 8.5, bold: true });
    c.text(c.fit(a.detail, colW - 16, 6.5), rx + 8, ry + 28.5, { size: 6.5, color: COLORS.mid });
  });
  y = top + 8 + Math.max(recap.top.length * 24, recap.awards.length * 36) + 16;

  sectionIn(c, "Lineup efficiency | points vs best possible lineup", MARGIN, y, CONTENT_W);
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

  sectionIn(c, "Four teams, two roads", MARGIN, y, CONTENT_W);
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

  sectionIn(c, "Players who decide it", MARGIN, y, CONTENT_W);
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
    sectionIn(c, "Season over", MARGIN, y, CONTENT_W);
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
  const g = p.games[0];
  const fav = g ? (g.probA >= 0.5 ? g.probA : 1 - g.probA) : 0;
  y = hero(c, y, accent, p.stageLabel, "FOR ALL THE MARBLES.", p.intro, [
    { value: "2", label: "TEAMS LEFT", color: COLORS.text },
    { value: g ? oddsText(fav) : "-", label: "FAVORITE WINS", color: COLORS.green },
    { value: g ? fmt(Math.abs(g.a.projected - g.b.projected)) : "-", label: "PROJ. MARGIN", color: COLORS.text },
    { value: String(p.pastChampions.length), label: "PAST CHAMPIONS", color: COLORS.amber },
  ]);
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
      y += 10;
      sectionIn(c, "Position by position | projected points", MARGIN, y, CONTENT_W);
      y += 14;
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
    sectionIn(c, "Third place game", MARGIN, top, colW);
    c.box(MARGIN, top + 8, colW, 66, COLORS.line, CARD);
    c.text(c.fit(t.a.name.toUpperCase(), colW - 60, 9, true, "display"), MARGIN + 10, top + 24, { size: 9, bold: true, font: "display" });
    c.text(fmt(t.a.projected), MARGIN + colW - 10, top + 25, { size: 12, bold: true, font: "display", align: "right", color: t.probA >= 0.5 ? COLORS.green : COLORS.mid });
    c.text(c.fit(t.b.name.toUpperCase(), colW - 60, 9, true, "display"), MARGIN + 10, top + 42, { size: 9, bold: true, font: "display" });
    c.text(fmt(t.b.projected), MARGIN + colW - 10, top + 43, { size: 12, bold: true, font: "display", align: "right", color: t.probA >= 0.5 ? COLORS.mid : COLORS.green });
    c.text(`${fav.name} are a ${oddsText(Math.max(t.probA, 1 - t.probA))} favorite.`, MARGIN + 10, top + 62, { size: 7, color: COLORS.mid });
  }
  if (p.pastChampions.length) {
    const rx = MARGIN + colW + 18;
    sectionIn(c, "Past champions", rx, top, colW);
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
