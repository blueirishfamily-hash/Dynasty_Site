# Weekly report follow-ups (instructions for Claude Code)

Three changes to the weekly league report PDF. Read the whole file first, then do the tasks in order. Each task lists the files, the exact behavior wanted, edge cases, and how to check it.

## Rules for this repo (the owner's standing rules)

- Do NOT commit or push to git unless the owner explicitly asks.
- Schema or database changes need the owner's approval. None of these tasks should need one. If you think one does, stop and ask.
- Do not change real data tables. Do not call the real-mode GET `/api/league/:id/contracts` or `/api/leagues/:id/dead-cap` while testing.
- Leave security as it is.
- Source files here use CRLF line endings. Keep them.
- When done, run `npm run check` and `npm test` and report the results. Nothing from the previous session has been type-checked or run in a browser yet, so expect to fix small type errors in the files listed under "Current state".

## Current state (what the previous session already changed, uncommitted)

The PDF was redesigned to "option G" (dark broadcast style, 4 pages). Files touched:

- `client/src/lib/weeklyReportPdf.ts` (rewritten: 4 pages, drawing helpers in a `Canvas` class)
- `shared/weeklyReport.ts` (new types: `PowerRow`, `SeasonRecords`, `Storyline`; `PreviewMatchup.meeting`; `lastWeek.powerRankings`, `lastWeek.seasonRecords`, `preview.storylines`)
- `server/weeklyReport.ts` (`buildWeeklyReport` computes the new fields; head-to-head is this season only for now)
- `server/playoffOutlook.ts` + `server/playoffOutlook.test.ts` (new `gameSwings`)
- `server/routes/playoffs.ts` (returns `outlook.gameSwings`; also hosts `GET /api/sleeper/league/:leagueId/weekly-report`)

Do not revert any of this. Build on it.

The PDF is exported from `client/src/pages/Settings.tsx`, which calls `buildWeeklyReportPdf(report, playoff, avatars)`.

---

## Task 1: Use the real Oswald font in the PDF

### Why
The design uses Oswald (a condensed bold display face) for titles, big numbers and section labels. jsPDF only ships Helvetica, so the PDF currently uses Helvetica bold for those. Add Oswald so the PDF matches the mockup.

### What to do

1. Get static (not variable) TTF files. jsPDF cannot use variable fonts.
   - Source: the `google/fonts` repo, folder `ofl/oswald/static/`: `Oswald-Regular.ttf`, `Oswald-Medium.ttf`, `Oswald-Bold.ttf`. (Oswald is SIL Open Font License; also add the `OFL.txt` next to them.)
   - Put them in `client/public/fonts/`. Check how Vite serves `client/public` in this project (look at `vite.config.ts` and `server/vite.ts` / `server/static.ts`) so the URL `/fonts/Oswald-Bold.ttf` works in dev and in the production build. If the network is blocked, tell the owner which files to download and where to place them, and make the code degrade gracefully (see step 4).
2. Load fonts at export time, not at import time (keeps the main bundle small). Add to `weeklyReportPdf.ts`:
   ```ts
   export interface ReportFonts { regular: string; bold: string } // base64 TTF data
   export async function loadReportFonts(): Promise<ReportFonts | null>
   ```
   It fetches the TTFs, converts each to base64 (same `FileReader` approach `loadAvatars` already uses, or `arrayBuffer` to base64), and returns `null` if anything fails. Cache the result in a module variable so repeat exports do not refetch.
3. Register them on the document in the `Canvas` constructor:
   ```ts
   doc.addFileToVFS("Oswald-Bold.ttf", fonts.bold);
   doc.addFont("Oswald-Bold.ttf", "Oswald", "bold");
   doc.addFileToVFS("Oswald-Regular.ttf", fonts.regular);
   doc.addFont("Oswald-Regular.ttf", "Oswald", "normal");
   ```
   Change `buildWeeklyReportPdf(report, playoff, avatars, fonts?: ReportFonts | null)`. Update the call in `Settings.tsx` to `await loadReportFonts()` next to `loadAvatars` and pass it through.
4. Add a `display` option to `Canvas.text()` (for example `font?: "body" | "display"`). When `display` is requested and Oswald registered, use `setFont("Oswald", bold ? "bold" : "normal")`; otherwise fall back to Helvetica bold. The report must still export if the fonts failed to load.
5. `Canvas.width()`, `fit()` and `wrap()` measure text with the current font. Give them the same `font` option so truncation and wrapping use the correct metrics. Oswald is much narrower than Helvetica, so text set in it fits more characters per line.
6. Use Oswald (display) for:
   - page titles (`header()`, the 38 pt title) and the section labels (`section()`)
   - the big stat numbers on page 1 and the "game ball" headline
   - scoreboard scores, power-rank numbers, preview projected scores, odds percentages in the large cards
   - uppercase team names in the matchup cards on page 3
   Keep body text, small captions, table cells and avatars initials in Helvetica. Keep the existing `clean()` ASCII filter.
7. Letter spacing: titles and labels use `setCharSpace`. Re-check the right-edge and rule-line positions in `header()` and `section()` because they add `text.length * spacing` to the measured width. Oswald's width changes this.

### Check
- Export the report from Settings and open the PDF. Titles, big numbers and labels should be a condensed face, body text Helvetica.
- Rename a font file temporarily and confirm the export still works with the Helvetica fallback.
- Look at every page for text running past a column edge. The last session verified layout only with Helvetica metrics.

---

## Task 2: Head to head should use the full league history

### Why
Page 3 has a "Head to head this season" block that only counts meetings in the current season (`PreviewMatchup.meeting`, built in `server/weeklyReport.ts`). The owner wants the all-time series.

### Existing pieces to reuse (do not rewrite them)
- `shared/leagueHistory.ts`: `HistoryGame`, `LeagueHistory`, `computeHeadToHead(games, aId, bId)` returning a `HeadToHead` (`aWins`, `bWins`, `ties`, `aPoints`, `bPoints`, `games` in date order, `biggestWinA/B`, `streak` where positive means team a), plus `filterGames` / `GameFilter`.
- `server/leagueHistory.ts`: `buildSeasonHistory(leagueId)` and `assembleLeagueHistory(leagueName, seasons)`.
- `server/routes/history.ts`: the handler for `GET /api/sleeper/league/:leagueId/history` (around line 31) builds the history from the league chain and uses stored snapshots through `storage.getLeagueHistorySnapshot`. Read it first.
- `server/leagueChain.ts`: `walkSeasonChain` follows `previous_league_id` back through the seasons.
- History franchise ids are the owner's Sleeper user id, falling back to `roster-<rosterId>` for an unowned roster (see `HistoryFranchise`).

### What to do
1. Extract the history loading from the `/history` route into a reusable server function, for example `loadLeagueHistory(leagueId): Promise<LeagueHistory>`. Keep the route's behavior and response identical. Reuse that function from the `weekly-report` route in `server/routes/playoffs.ts`. Reuse whatever caching or snapshot logic the route already has so the report does not trigger a full rebuild on every export.
2. In the `weekly-report` handler, after `buildWeeklyReport` runs (or by passing the history into `ReportInput`), map each current-season `rosterId` to its franchise id (`roster.owner_id`, or `roster-<id>` when there is no owner) and compute the series for each preview matchup with `computeHeadToHead`.
3. Which games count: use regular season and playoff games, exclude consolation games. Check `GameFilter` for how to do that. Say which games are counted in the small caption under the section title (for example "Regular season and playoffs, all seasons").
4. Types, in `shared/weeklyReport.ts`: replace `PreviewMatchup.meeting` with a richer field (keep `meeting` as a fallback if you prefer, but the PDF should use the new one):
   ```ts
   history: {
     aWins: number; bWins: number; ties: number;
     aPoints: number; bPoints: number;
     /** positive = team A on a winning streak, negative = team B, 0 = none */
     streak: number;
     meetings: number;
     seasonsCovered: number;
     last: { season: string; week: number; aScore: number; bScore: number; label?: string } | null;
   } | null;
   ```
   `null` means history could not be loaded. A failure to load history must NOT fail the report. Catch it, log it, and fall back to the existing this-season `meeting` text.
5. Pure helper for the mapping. Write one pure function (for example `headToHeadForMatchups(history, matchups, rosterToFranchise)`) so it can be unit tested without the network.
6. PDF (`pageThree` in `weeklyReportPdf.ts`): turn the section into a small table titled "Head to head | all-time". Columns: matchup (`A v B`), series (`A lead 7-4`, add `-1` for ties, or `Tied 5-5`, or `First meeting`), average margin or total points if it fits, current streak (`A W3`), last meeting (`2025 Wk 12: A 118.2 to 121.5`). It must still fit on the page together with the matchup cards, storylines and "games that matter most". If space is short, reduce row height or drop the points column before dropping any section.
7. Edge cases:
   - Team swapped owners: the history is per franchise (owner), so a roster that changed hands has two histories. Note this in a code comment; do not try to merge them.
   - Two teams that have never met: "First meeting".
   - A league with only one season of history: the table still works (it just matches this-season numbers).

### Check
- Add a test (new file `server/weeklyReportHistory.test.ts` or similar) for the pure helper: several seasons, a tie, an unowned roster, no meetings, consolation games excluded.
- Export a report and compare one matchup's series with the existing head-to-head view on the League History page for the same two teams. They must match.

---

## Task 3: Next week's preview must show odds for the team more likely to win

### The bug
On page 3 each matchup card prints `"<probA>% WIN ODDS"` in the center, and the bar fills with `probA`. `probA` is the left team's chance, always. When the right team is the favorite the card shows a number below 50% under a heading that reads like the favorite's odds, and the green bar points at the underdog. Team A's score is also always drawn green and team B's always grey, whatever the odds.

Look at `pageThree` in `client/src/lib/weeklyReportPdf.ts` (the `pv.matchups.forEach` block). The data is correct: `PreviewMatchup.probA` is the probability that team A wins, 0 to 1.

### What to do
1. Add a small exported helper next to the drawing code:
   ```ts
   export function favorite(m: PreviewMatchup): { team: TeamRef; pct: number; isA: boolean }
   ```
   `isA = m.probA >= 0.5`, `pct = max(probA, 1 - probA) * 100`, `team = isA ? m.a : m.b`. A dead-even 50/50 returns team A with `pct` 50; show it as "EVEN" instead of naming a favorite.
2. Card layout:
   - Show both percentages, one at each end of the bar (team A's number on the left, team B's on the right). The favorite's number and projected score are drawn in neon green and bold. The underdog's are muted grey.
   - The bar is split at A's probability: the favorite's segment is neon green, the underdog's segment is slate. (Today only A's side is ever green.)
   - Replace the center label with the favorite's name and chance, for example `RAIDERS 62%`, fitted with `c.fit()` to the space between the two scores. For an even game show `EVEN`.
3. Check the other places that use `probA` so they agree:
   - `server/weeklyReport.ts` storylines (toss-up and mismatch lines). They already format both sides, but confirm the wording names the favorite correctly.
   - `report.preview.tossUp`, `biggestMismatch`, `shootout` are computed from `probA` with `Math.abs(probA - 0.5)`, which is fine, but make sure nothing prints raw `probA` as "the" win chance.
4. Do not change the model or `winProbability`. This is display only.

### Check
- Add a unit test for `favorite()`: A favored, B favored, exactly 0.5, and a probability of 0 or 1.
- Export a report for a week where at least one right-hand team is the favorite. Confirm that card shows the right-hand team's number highlighted and the bar mostly green on the right side.

---

## Order and wrap-up

1. Task 3 (smallest), then Task 2, then Task 1 (fonts change text widths everywhere, so do it last and re-check all four pages).
2. Run `npm run check` and `npm test`. Fix any type errors in the files listed above.
3. Export the report from Settings and look at all four pages.
4. Summarize what changed and anything you could not verify. Do not commit or push; wait for the owner to ask.
