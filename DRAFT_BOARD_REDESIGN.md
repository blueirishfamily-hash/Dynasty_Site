# Draft Board redesign + prospect rankings sync (instructions for Claude Code)

Redesign the Draft Board page and add a weekly rankings sync for the Prospects tab. Read this whole file first, then read the existing code, then do the phases in order. Stop and ask the owner where this file says to.

A visual mockup exists (Design canvas "Draft Board Options"). The owner picked a MIX:
- **Option 2 ("Draft room")** for the page shell, **Future Picks** and **Historical** tabs.
- **Option 1 ("Refined")** for the **Draft Odds** tab (heat-map table).
- **Option 3 ("Order first")** for the **Prospects** tab (list on the left, detail panel on the right).
The mockup uses made-up teams and players. Do not copy any names or numbers from it.

## Rules for this repo (the owner's standing rules)

- Do NOT commit or push to git unless the owner explicitly asks.
- Schema or database changes need the owner's approval. The owner approved the *plan* for a synced-rankings table (Phase 3), but you must show the exact migration (table, columns, indexes) and wait for a yes before creating or running anything.
- Do not change real data tables. Do not call the real-mode GET `/api/league/:id/contracts` or `/api/leagues/:id/dead-cap` while testing.
- Leave security as it is.
- Source files use CRLF line endings. Keep them.
- Keep the dark theme, shadcn components and Tailwind tokens (green primary). No new UI library.
- When done run `npm run check` and `npm test` and report the results. Nothing here has been type-checked or run in a browser yet.

## Files to read first

- `client/src/pages/Draft.tsx` (about 74 KB): the page. Four tabs (`future`, `historical`, `odds`, `prospects`) inside one Card, `renderDraftGrid`, `renderDraftByRound`, the Draft Odds table (Monte Carlo odds, `draftOddsTeams`, `draftOrderRosterIds`), historical drafts (2023 startup, 2024+ rookie drafts, snapshots), the "Show NFL Rookies Only" switch for the 2023 draft.
- `client/src/pages/DraftProspects.tsx` (about 47 KB): the prospect list. Commissioner tools (bulk add, match Sleeper IDs, refresh combine and awards, import combine CSV, import RAS, refresh advanced stats), "Your picks and ideal prospects" strip, the prospects table (RK, name, POS, ADP, age, school, NFL team, 40, RAS, speed), the detail dialog, edit and delete.
- `client/src/components/DraftBoard.tsx`: a smaller Draft Board component used elsewhere (it has current/historical tabs). Check where it is used. Do not break it.
- `server/routes.ts` or `server/routes/*.ts`: `GET /api/league/:leagueId/draft-prospects` and the commissioner routes under it (bulk add, match Sleeper IDs, refresh, combine CSV, RAS CSV, advanced stats via the College Football Data API).
- `shared/schema.ts`: the `draftProspects` table (it already has an `adp` real column) and the storage methods `getDraftProspects`, `updateDraftProspectsRas`, etc.

Before changing anything, list (for yourself) every query, every piece of state and every commissioner action on both pages. All of them must still work after the redesign. This is a layout change for phases 1 and 2. Do not change the odds simulation, the draft order logic, or any pick or value calculation.

## Phase 1: Page shell, Future Picks and Historical (option 2)

### Page shell (desktop 1280 px and wider)
1. Title "Draft Board", subtitle "Draft capital, past drafts, projected order and prospects", and a small badge with the draft year.
2. A **hero strip**: left "<year> rookie draft" with the line "Order projected from playoff odds. <rounds> rounds, <teams> teams." (use the real round and team counts). Right: green pills for each of the signed-in user's picks that year (for example 1.08, 2.05). Use the real picks, with the real "via" owner where traded.
3. **Underline tabs**: Future Picks, Historical, Draft Odds, Prospects. Keep the existing tab state and `data-testid` values (`tab-future-draft`, `tab-historical-draft`, `tab-draft-odds`, `tab-draft-prospects`).
4. Under the tabs: a two-column grid, left sidebar 270 px, right content `minmax(0,1fr)`. Every column needs `min-width: 0`.

### Left sidebar
- On Future Picks, Historical and Draft Odds: **"Your draft capital"** card.
  - List of the user's picks this year: slot ("1.08"), "Own pick" or "via <team>", the pick grade chip (A, B+ ...) and the approximate value (`~80`). Reuse the grade and value helpers the Trade Center and trade calculator already use. Do not invent a second valuation.
  - "Traded away": the user's own picks that belong to someone else now.
  - "Later years": the user's picks for the next seasons, one line each.
  - Total pick value and the league rank of that total ("4th of 12 teams"), only if the app can already compute it. If not, leave that line out.
- On Prospects: **"Ideal prospect per pick"** card (see Phase 4).

### Future Picks tab: tile board
- One block per round, each with a small uppercase label "Round N" and a row of 12 tiles (one per draft slot, in draft order). Use `repeat(teamCount, minmax(0,1fr))`. If the league has other than 12 teams, keep the grid working.
- Tile: slot label (`1.08`), the current owner's avatar (initials fallback) and a small "via XX" line when the pick was traded. The user's own tiles get a green tint and a green border.
- Row order comes from the same `draftOrderRosterIds` the Draft Odds tab uses, so the board and the odds table agree.
- Legend above the board: "Your picks" swatch and "via XX = traded pick".
- Skeletons while loading, and the existing empty message when there is no data.

### Historical tab: past drafts
- Keep the draft chips (season and type) and the existing selection logic and the 2023 "Show NFL Rookies Only" switch.
- Same tile board, but each tile shows a position-colored top bar, the slot, the player's last name (truncate), and `POS · NFL team`. The user's picks get the green tint.
- Keep the position legend. For the 2023 startup draft keep the existing round-by-round rendering if the tile board does not fit its larger round count. Check `renderDraftByRound` and decide, then say what you chose.
- Tiles must be keyboard-focusable only if they do something. If they stay static, they are not buttons.

### Phone (under 768 px)
- Hero strip wraps. The sidebar moves ABOVE the content as a card (or collapses into a "Your draft capital" disclosure to save height).
- Tabs scroll horizontally (`overflow-x: auto`, no wrapping).
- The tile board shows 4 columns per row at phone width (3 rows per round) and only Round 1 and 2 expanded by default, with Rounds 3+ in a "Show later rounds" control. At 360 px wide there must be no horizontal page scroll.
- Tablet (768 to 1279 px): sidebar becomes a horizontal card above the content.

## Phase 2: Draft Odds tab (option 1, heat map)

Keep the existing table and the existing simulation data exactly. Restyle only:
- Intro line ("Based on 10,000 simulations ...") and a legend with three chips: Eliminated (picks 1-5), Bubble (any pick), Clinched (picks 6-12). Take the wording from the existing description text. Do not state numbers the code does not use.
- A header row: Team, Rec, Status, then pick numbers 1 to 12.
- One row per team: avatar and name (truncate), record, status chip (Eliminated, `NN% bubble`, Clinched, using the existing `status` and `makePlayoffsPct`), then 12 percent cells.
- Cell shading: a green background whose opacity scales with the percentage (about 8 percent at 0 up to about 55 percent at 60+), `–` for zero. Show one decimal. The cell with the team's highest chance gets an inset green ring. The user's row gets a green tint. Keep the existing `Lock` badge for locked teams.
- Row order is the existing sort by `draftOrderRosterIds` when available.
- Wide tables stay in a horizontal `ScrollArea`. On phone replace the table with a card per team: avatar, name, record, status chip, and the team's three most likely picks as small pills (for example `1.03 31%`). No horizontal scroll.
- Colors: do not rely on color alone. Status is always also text.

## Phase 3: Prospect rankings sync (needs the owner's approval before schema work)

### Goal
Refresh the draft prospect list's ADP and ranking weekly from a published dynasty ranking, instead of the commissioner typing ADP by hand.

### Source order (try in this order, stop at the first that works)
1. **FantasyFootballCalculator rookie ADP**: official, free to use per their site. JSON `https://fantasyfootballcalculator.com/api/v1/adp/rookie?teams=12&year=<year>&position=all` and CSV `https://fantasyfootballcalculator.com/adp/csv/rookie.csv?teams=12&position=all`. The previous session could not reach these (blocked from its sandbox), so first test them from the server or a script and print the real response shape (fields, year behavior). Read their terms. It is 12-team data. Confirm whether the year parameter returns the upcoming class.
2. **The Big Board** (`https://www.thebigboard.gg/dynasty/rookie-rankings-2027`): publishes superflex and 1QB rankings (12-team PPR, no half-PPR) with a pick value per slot, updated weekly. It has NO documented API and the previous session could not read its robots.txt or terms. Do NOT scrape it until the owner confirms permission. Instead: tell the owner to contact the site for permission or an export, and build the importer so a manual paste or CSV import of that board also works (Phase 3 step 6).
3. If neither is usable, keep the manual flow and just add the CSV/paste import.

### Facts about the data (from the previous session; verify them)
- The Big Board format today: rank, player, position, school, pick value (for example `1.04 · 4,193`), optionally a "drafters usually take" figure. Superflex and 1QB lists differ a lot (quarterbacks drop in 1QB).
- RosterAudit (`https://rosteraudit.com/wp-json/ra/v1/picks`) returned a `pick_curve_sf` table with a value for each overall pick 1 to 60 and `exact_picks: false`. It could back the pick values in the Draft Capital card if the app has no pick valuation of its own, but only if you check it is appropriate. It requires a visible "Values by RosterAudit.com" credit. It has no prospect or draft-year field. Rankings pagination and filters did not work from the previous sandbox, so test from the server.
- The league format is 1QB, half PPR. No source found offers half PPR. Label the data's format honestly in the UI ("1QB, full PPR") and do not pretend it is half PPR.

### Design
1. **Proposed table (show to the owner before creating):** `draft_prospect_rankings` with: id, league id (or global if the same list serves every league; ask), season, source (text), format (for example `1qb_ppr`), rank, player name, position, school, source value (nullable text or number), raw payload (jsonb, optional), fetched at. Unique on (season, source, format, rank) or (season, source, format, normalized name). Plus a small `sync_status` store (or columns) holding last run time, result, and error. The prospects table keeps its own rows. Do not add columns to `draftProspects` without approval.
2. **Server job:** a function `syncProspectRankings(season)` that fetches, parses, validates and upserts. Validate before writing: row count in a sane range (for example 20 to 300), required fields present, ranks unique and contiguous. If validation fails, keep the previous data, record the error, and do not overwrite anything.
3. **Schedule:** run once a week (rankings update weekly) using whatever scheduler the app already has. Check for one first. If there is none, propose one to the owner. Also a commissioner-only "Refresh rankings now" button with a cooldown (no more than once every few minutes) that calls the same function.
4. **Matching to league prospects:** match synced players to existing `draftProspects` by normalized name (case, punctuation, suffixes like Jr. and III) and school. Update only `adp` and a new rank field if approved. Never delete or rename a commissioner-entered prospect. Unmatched synced players are listed in a commissioner-only "Not in your list" panel with an "Add" button. Prospects with no match stay as they are. Where two sources disagree on a school (for example a transfer), keep the commissioner's value.
5. **UI:** on the Prospects tab show "Rankings: <source>, <format>, last synced <date>" and a visible credit link to the source ("Rankings by ..."). Show a clear banner when the last sync failed, with the last good date.
6. **Manual import (always build this):** commissioner "Import rankings" accepts pasted text or CSV (rank, name, pos, school, value). It runs through the same validate, store and match path. This is the fallback if a source blocks automation.
7. **Be polite:** one request per run, a descriptive `User-Agent`, respect robots.txt and rate limits, cache the last response, never retry in a tight loop.
8. **Tests:** unit tests for the parser (using saved sample responses as fixtures), the validator (bad row count, duplicate ranks, missing fields), name normalization and matching (Jr., III, apostrophes, school mismatch).

Stop after step 1 and show the owner the migration and the real FantasyFootballCalculator response before going further.

## Phase 4: Prospects tab (option 3, list plus detail)

Keep every existing capability: the season input, the commissioner tools, the detail dialog contents (combine, RAS, advanced stats, notes), edit, delete, bulk add and imports. Change the layout:

1. Keep the "Your picks and ideal prospects" logic (`idealPerPick`). Show it as a card of the user's picks: slot, grade chip, "Own pick" or "via <team>", and the best-fit prospect for that pick (position badge, name, ADP, school). If there is no prospect in range show "No prospect in range". On the Draft Board page this is the sidebar card "Ideal prospect per pick".
2. **Master-detail.** Left card "Prospects": a scrolling list, one row per prospect: rank, position badge, name (truncate), ADP. Rows inside the user's pick range and need get the green tint (use the existing highlight rule exactly). The selected row gets a stronger green background and ring. Clicking a row selects it. Search and a position filter above the list.
3. Right card: the selected prospect's detail. Name, position badge, school, age, ADP, a green "In your range" chip when it applies, then the existing detail content: combine (40, vertical, broad jump, RAS), advanced stats, notes, and the commissioner's Edit and Delete. The mockup also shows "Compare" and "Add to my board" buttons. Those do NOT exist in the app. Leave them out unless the owner asks.
4. The full table stays available. Add a "Table view" toggle that shows the existing table (RK, name, POS, ADP, age, school, NFL team, 40, RAS, speed) for people who prefer it. Remember the choice in `localStorage` with a try/catch.
5. Desktop: two columns `minmax(0,1fr) minmax(0,1.1fr)`, the detail card sticky. Phone: the ideal-picks strip first, then the list; tapping a row opens the detail as the existing dialog (or an inline expansion) instead of a second column.
6. The "synced" status line from Phase 3 goes in the card header.

## Accessibility (all phases)

- Anything clickable is a real `<button>` (or link). Tiles that are only informational are not buttons.
- Icon-only buttons have an `aria-label`.
- Text is at least 4.5:1 contrast on the dark background, including small gray labels. Status is never color-only.
- The tab bar and the prospect list are keyboard-navigable in a sensible order.

## Tests and checks

1. `npm run check` and `npm test`. Add tests for the pure pieces you create (the sync parser, validator and matcher, and any helper that builds the tile board's data).
2. Open the Draft page in the dev server. Check all four tabs against real league data (read only). Compare the Future Picks board against the Draft Odds table order, and a Historical draft against what the old grid showed for the same draft.
3. Check 360, 390, 768, 1024 and 1440 px widths. No horizontal page scroll anywhere. Only the odds table and wide lists may scroll inside their own box.
4. Sync: run it against a saved fixture first, then once against the real source (only after the owner approves the source). Confirm that a failed run leaves the old data in place.
5. Summarize what changed and anything you could not verify. Do not commit or push. Wait for the owner to ask.
