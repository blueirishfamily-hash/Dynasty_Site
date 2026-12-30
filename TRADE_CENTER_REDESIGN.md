# Trade Center redesign: "Option 2, trade table in the middle" (instructions for Claude Code)

Redesign the Trade Center tab on the Trades page. This is a **layout and presentation change**. Every calculation the current Trade Center does must keep working the same way. Read this whole file first, then read the existing code before writing anything.

A visual mockup exists (Design canvas "Trade Center Options", board `Trade2` for desktop and `Trade2Phone` for phone). The owner picked option 2. This file describes it in words. The mockup uses made-up sample teams and players, so do not copy any names or numbers from it.

## Rules for this repo (the owner's standing rules)

- Do NOT commit or push to git unless the owner explicitly asks.
- Schema or database changes need the owner's approval. This task should need none. If you think one does, stop and ask.
- Do not change real data tables. Do not call the real-mode GET `/api/league/:id/contracts` or `/api/leagues/:id/dead-cap` while testing.
- Leave security as it is.
- Source files use CRLF line endings. Keep them.
- Keep the existing dark theme, shadcn components and Tailwind tokens (green primary). Do not add a new UI library.
- When done, run `npm run check` and `npm test` and report the results. Nothing here has been type-checked or run in a browser yet.

## Files to read first

- `client/src/pages/Trades.tsx`: the page. Tabs "Trade Center" and "History". Queries trades, standings, roster, draft-picks and all-rosters.
- `client/src/components/TradeCenter.tsx` (about 44 KB): all current behavior. This is the file you will mostly restructure.
- `client/src/components/TradeHistory.tsx` and `client/src/components/contracts-hub/TradesHubTab.tsx`: do not change them, but check whether they import anything from `TradeCenter.tsx` before you move code.

Before changing anything, write down (in your own notes) every piece of state, every query and every calculation in `TradeCenter.tsx`: partner selection, selected players and picks on each side, position filter, search text, trade value and grade, value balance label, team needs, salary cap impact by year (including dead cap and the $250M cap), reset, propose. The redesign must keep all of them.

## Goal

Replace the current layout with a three-column desktop layout where the trade being built sits in the middle:

```
| Your assets (left) | The trade (center) | Their assets (right) |
```

Choosing a player or pick in either side panel adds it to the trade in the middle. The center column is the single place to read the whole deal: what each side gives, how balanced it is, what it does to the salary cap, and the buttons to reset or propose.

## Desktop layout (about 1280 px and wider)

Use a CSS grid with three columns, roughly `minmax(0,1fr) minmax(0,1.1fr) minmax(0,1fr)` and a gap of 16 to 20 px. Every column needs `min-width: 0` so long names truncate and nothing overflows.

### Page header (above the grid)
- Title "Trade Center", subtitle "Build, check and propose trades with other teams".
- On the right, a small status pill, for example "Week 10 · Trades open", only if the app already knows the week and whether trades are open. If it does not, leave the pill out. Do not invent data.
- Tabs underneath: Trade Center, History. Keep whatever tab component `Trades.tsx` uses now. Do NOT add a "Finder" tab. That belongs to a different option.

### Left column: "Your assets"
- A card with the team avatar and name ("Rough Start" is the owner's team, but use the signed-in user's team), the title "Your assets", and the team-needs indicator (position letters with four-dot strength, same data as today) in the header.
- A position filter row (All, QB, RB, WR, TE, Picks) as pill buttons and a search box.
- A scrolling list (give it a max height, about 560 px, with its own scroll). Each player row: a checkbox, a colored position badge, name (truncate) with the injury tag if any, a muted second line `NFL team · position rank · age`, then the average points and the trade value on the right. Selected rows get a green tint and a green border.
- Picks show as rows in the same list when the filter is All or Picks: checkbox, "PK" badge, label ("2027 R1"), muted source ("Own pick" or "from <team>"), the grade chip (A, B+, ...) and the approximate value (`~80`).
- Reuse the existing row data and helpers. Do not recompute values in a new way.

### Right column: "Their assets"
- Identical structure to the left, for the chosen partner. Until a partner is chosen, show an empty state ("Choose a trade partner") and keep the layout from jumping around.
- The right-side rows show the same fields. If the existing component shows contract data (salary and years) in the roster rows, keep it.

### Center column: "The trade"
Top to bottom, as a single card (or a stack of tight cards):
1. **Partner picker.** "Trading with" and the team avatar and name as the existing partner `Select`. This is where the partner is chosen. Keep the existing component and data. The partner pill must be easy to see because the right column depends on it.
2. **You give.** A header with "You give" and the total value of what the user gives. Under it, one compact line per asset: position badge, name, a muted line (position rank, average, salary and years left), the value, and an "x" button that removes it. Show a muted "Pick players or picks on the left" placeholder when nothing is selected.
3. A small divider with a swap icon between the two blocks.
4. **You get.** Same structure for what the user receives, with its own "x" buttons and the placeholder "Pick players or picks on the right".
5. **Value balance bar.** Left label "You give <n>" in blue, right label "You get <n>" in green. A horizontal bar: the left part is blue (give) and the right part is green (get), with a white tick at the 50 percent mark. Under it, the existing balance label ("Fair trade" and whatever other labels the app already produces) in a bigger font. Keep using the existing balance function and thresholds. Do not change them. Colors: give = blue, get = green. Do not use red and green for give and get, because that reads as bad and good.
6. **Salary cap by year.** A compact table for the next four seasons. For each season: the change to the user's cap (+26M, 1M, 0M), and the room left under the cap ("28M room"). Use the existing cap calculation exactly, including dead cap and the $250M cap. If a season goes over the cap, show that cell in red with "over" text so it is not color-only. Keep a way to see the partner's cap too if the current UI shows it (a small toggle "Your cap / Their cap" is fine).
7. **Buttons.** "Reset" (secondary) and "Propose trade" (primary green). Same handlers and same disabled and validation rules as today. If today's UI asks for confirmation or a message, keep that.

On desktop the center column should stay in view while the side lists scroll. Use `position: sticky; top: <header height + gap>` on the center card, and make sure it does not break on short screens (if the card is taller than the viewport, let it scroll with the page).

## Tablet (about 768 to 1279 px)

Two columns. Put the center column ("The trade") first and full width above, then "Your assets" and "Their assets" side by side below it. The center card is not sticky at this width.

## Phone (under 768 px) — important

A single column, in this order:
1. Header and tabs.
2. A compact **trade summary strip** near the top: partner picker, the value balance bar with its label, and counts ("2 out, 1 in" style, or the totals).
3. A **segmented control** with two segments: "Your assets" and "Their assets". It shows one roster list at a time (not both).
4. The selected roster list (position filter, search, rows). Rows are tappable across their whole width, at least 44 px tall. Use two-line rows: name, then the muted details; value on the right.
5. **The trade** card (give list, get list, cap table) below the list.
6. A **sticky bottom bar** with Reset and Propose trade, with safe-area padding (`pb-[env(safe-area-inset-bottom)]`). Keep the page content padded at the bottom so the bar does not cover the last row.

No horizontal scroll at 360 px wide. Test at 360, 390, 768, 1024 and 1440.

## Behavior to preserve exactly

- Choosing a new partner clears the selection on the partner's side (as today). Check what the current code does with the user's own selection and keep it.
- Selecting a pick or player toggles it. The "x" button in the center removes it and unchecks the row in the list.
- The position filter and search apply per list and do not remove selected items from the center.
- Value, grade, balance label and cap numbers all come from the existing functions and queries. Do not duplicate them. If you need to share them between the new subcomponents, move them into a small hook or helper file next to `TradeCenter.tsx` rather than copying.
- The existing propose flow (API call, success and error messages, query invalidation) stays as is.
- Loading and empty states: skeletons while rosters load, and a clear empty state when there is no partner yet or the partner has no assets. Never show "NaN" or "undefined".

## Suggested file structure

Split the 44 KB component so the layout is easy to maintain. For example:

```
client/src/components/trade-center/
  TradeCenter.tsx            // data, state, calculations; composes the pieces
  AssetPanel.tsx             // one roster list (used for both sides)
  AssetRow.tsx               // player row and pick row
  TradeSummary.tsx           // center column: give, get, balance, cap, buttons
  ValueBalanceBar.tsx
  CapByYearTable.tsx
  useTradeBuilder.ts         // state and calculations (optional)
```

Keep the old import path `@/components/TradeCenter` working (re-export from the old path) so `Trades.tsx` and any other importer does not break. Keep the diff understandable: move code first, then restyle. If a move makes the diff too large to review, keep the logic in `TradeCenter.tsx` and only split the presentation pieces.

## Accessibility

- Rows are real `<button>` or `<label>` elements with a checkbox, not clickable `<div>`s.
- Icon-only buttons (the "x") have an `aria-label` such as "Remove Sam Delgado from trade".
- The balance bar has a text label and numbers, so it is not color-only. Use `role="img"` with an `aria-label` that says the same thing as the visible text.
- Text contrast of at least 4.5:1 on the dark background, including the small gray labels.
- Keyboard: Tab reaches the filters, search, rows, remove buttons and the two action buttons in a sensible order.

## Tests

- If the repo has component tests for the Trade Center, update them. If the balance, grade or cap logic is currently inside the component and has no tests, and you move it into a helper, add a small unit test for it (a fair trade, a lopsided trade, a trade that pushes a season over the cap).
- Run `npm run check` and `npm test`.

## How to check it

1. Start the dev server. Open Trades, Trade Center, with a real partner (read-only: do not press Propose against real data unless the owner says so).
2. Select a player and a pick on the left and two players on the right. Confirm the center column shows them, the totals add up, and the balance label matches what the old layout showed for the same selection. Compare against `git stash` or the old build if needed.
3. Remove items with the "x" and confirm the checkbox in the list clears.
4. Change partner and confirm the right column and cap numbers update.
5. Look at 360, 390, 768, 1024 and 1440 widths. No horizontal scroll, no overlap, sticky bar works on the phone.
6. Summarize what changed and anything you could not verify. Do not commit or push. Wait for the owner to ask.
