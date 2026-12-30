# League Stats: one page for all league history (replaces Historical)

Instruction file for Claude Code. Read the whole file before changing anything.

## Goal

Replace the Historical page with a single **League Stats** page where any owner can look up past league statistics: standings, teams, head-to-head, players, drafts, transactions and records. The approved design is "Option 1": a season filter above a tab bar. The season you pick scopes every tab.

Mockups (sample data, layout only): https://claude.ai/artifact/Ny8w6kUttgAfQYCx8DheC9 (8 desktop boards, 8 phone boards). If you cannot open it, use the layout notes below.

## Standing rules (do not break these)

1. Do NOT commit or push. Leave all changes uncommitted unless the user explicitly asks.
2. Schema or database changes need the user's approval first. Stop and ask before adding any table or column.
3. Do not change real data tables. Use test mode / read-only access for checking.
4. Do NOT call the real-mode `GET /api/league/:id/contracts` or `/api/leagues/:id/dead-cap`.
5. Leave security as it is. Do not loosen any auth or role check without the user's explicit OK (see Decision 1).
6. Match the existing look: dark theme, green primary, shadcn components, Tailwind. Reuse existing components before writing new ones.
7. Work in small steps and run the type check and tests after each phase.

## Decisions to confirm with the user before you start

**Decision 1: access.** League History (all-time standings, records book, head-to-head, franchise totals) is commissioner-only today. League Stats is meant for every owner. Ask the user whether to (a) open the read-only League History endpoints to all league members, or (b) keep them commissioner-only for now. Do not change access until they answer. If (b), the page should still load for owners and show only the tabs backed by Historical-page data, with a clear "commissioner only" note on the rest.

**Decision 2: all-time player leaders.** The all-time Players view needs each player's points added up across every season. Today the data is per season. Options: (a) compute on request from per-season data (no schema change; check the cost first), (b) a cached aggregate table (schema change, needs approval). Start with (a) and measure. Only propose (b) if (a) is too slow. Show the user the proposed table before creating it.

**Decision 3: old address.** Confirm that `/historical` should redirect to `/stats`.

## What exists today (verify in the code, do not trust this list blindly)

- League History: `shared/leagueHistory.ts`, `server/leagueHistory.ts`, `server/routes/history.ts`, stored snapshots built from the Sleeper season chain. Provides all-time standings, `computeRecordsBook`, `computeHeadToHead` (matrix), franchise totals, game lists. Client: `client/src/pages/LeagueHistory.tsx`, `client/src/components/history/*`.
- Historical page: `client/src/pages/Historical.tsx` plus its server endpoints. Provides per-season and per-week standings, player stats, team stats, drafts, matchups, transactions, year recap, metrics.

First task: read both pages and their endpoints, list which endpoint feeds which tab below, and show the user that mapping before building.

## Page structure

Route: `/stats`, with deep-linkable sub-routes:

| Tab | Route | Data source |
|---|---|---|
| Overview | `/stats` | League History |
| Standings | `/stats/standings` | Historical (per season) or League History (all time) |
| Teams | `/stats/teams/:team` | League History |
| Matchups | `/stats/matchups/:a/:b` | League History head-to-head |
| Players | `/stats/players` (+ `/:player`) | Historical player stats |
| Drafts | `/stats/drafts` | Historical drafts |
| Transactions | `/stats/transactions` | Historical transactions |
| Records | `/stats/records` | League History records book |

Query string `?season=2025` (or `all`) holds the season filter so links can be shared and the back button works. Default season is "All time".

Header: title "League Stats", subtitle, a badge showing the seasons covered (for example "2023 to 2026 · 4 seasons").

Season filter: chips, "All time" plus each season, directly under the header. Tab bar below it (segmented control on desktop, horizontally scrollable on phone).

### Overview (All time)
- Champions strip: one tile per season (champion, or "In progress" with week).
- Two columns: all-time standings table (rank, team, W-L, win %, points, titles; your team highlighted) and a Record book card (top entry in six categories).

### Standings (shown on a single season)
- Left: season standings with a "Playoff line" divider after the playoff spot cutoff. Right: playoffs bracket results card and a Top scores card.
- With "All time" selected, show the all-time table instead.

### Teams
- Team pills row (all 12). Header: avatar, name, "Member since", title and playoff-trip chips. Four tiles: Record, Points scored, Titles, Best finish.
- Season-by-season table and a Wins-by-season bar chart. Head-to-head list below (opponent, W-L, last meeting).
- A franchise that changed owners must appear as separate owner histories, not merged silently (see Open points).

### Matchups
- Two team selectors with a swap button, plus popular rivalry chips.
- Result: big series record, four tiles (points scored, average margin, streak, biggest win), recent meetings list with Won/Lost.

### Players
Master-detail layout (mockup boards "Players" and "Phone: Players" were updated; follow them).

Controls bar (one card): search box, position segmented control (All, QB, RB, WR, TE), team-scope switch ("Any team" / your team), and a sort menu (default Total points; also PPG, Games, Best season).

Leaders table (left, about 60% width on desktop):
- Columns: rank, Player (name with NFL team and current fantasy team beneath), Pos badge, Seasons, Games, PPG, Total points (number plus a thin bar scaled to the leader), Best (points and year).
- Sorted by the chosen sort, descending. The selected row has a green outline and background. Default selection is the top row. Clicking a row updates the profile and the URL (`/stats/players/:player`).
- Label under the title: scope ("All time · all teams", or the selected season).

Profile card (right, about 40% width):
- Header: position badge, player name, NFL team, "now on" current fantasy team with avatar.
- Four tiles in a 2 by 2 grid: Total points (green), Points per game (with games played), Best season (points and year), Seasons (range).
- "Points by season" bar chart, best season highlighted green.
- Season log table: Year, Team (avatar and name, since a player can change teams), GP, PPG, Pts.

Phone layout:
- Search box and sort menu on one row, position pills on a scrolling row below.
- Leaders become a card list: rank, name, position badge, NFL team, seasons, total points on the right with PPG beneath. No table columns. Selected row outlined.
- The profile appears below the list styled as a bottom sheet (drag handle at top). Log drops the PPG column so team names do not truncate. Tapping a row opens or updates the sheet; consider scrolling it into view.

Data notes:
- "Total points" and PPG mean the player's fantasy points while on any roster in the chosen scope. Confirm against the Historical player-stats endpoint which of "points scored for a team" or "points while started" it actually provides, label accordingly, and tell the user which one it is.
- If a player was on more than one team, show every team in the season log and use the current team in the header.

### Drafts
- Toggle: Rookie drafts / Startup draft. Round chips. Pick board (pick number, team, player, position; "via X" tag for traded picks; your picks highlighted).
- Side cards: draft class by position (bars), traded picks count, your picks.

### Transactions
- Search box and filter chips: All, Trades, Waivers, Free agents, Drops.
- Feed, newest first. Trades show both sides. Side cards: trade and waiver counts, most active teams.

### Records
- Full records book, two columns of cards: highest and lowest score, biggest blowout, closest win, most and fewest points in a season, longest win and losing streaks. Top 3 per category, first entry large. Records are all-time, so the season filter is shown as "All time" here.

### Phone layout (390px)
- Everything single column. Season chips and tab bar scroll horizontally. Tables drop secondary columns (for example Points, Best season, Last meeting). Matchup selectors stack. Sticky nothing; keep it simple.

## Search

Add a search box to the header area (all tabs) that works from a client-side index built on page load:
- Teams and owners, seasons, record categories, player names.
- Results grouped by Teams, Seasons, Players, Records.
- Choosing a team goes to its Teams page; "Team A vs Team B" goes to Matchups with both filled in; a season sets the filter; a record jumps to that card in Records; a player opens the Players profile.
- Open point: the player-name index may be heavy across all seasons. Measure it. If large, load player names lazily or on first focus of the search box.

## Retiring the Historical page

Do this last, after League Stats covers everything Historical showed.
1. Check that every Historical view has a League Stats equivalent (standings, per-week data, player stats, team stats, drafts, matchups, transactions, year recap, metrics). List anything without a home and ask the user before dropping it.
2. Remove the Historical nav link and add League Stats in its place. Also decide the fate of the separate League History page: if League Stats fully replaces it, remove it too; otherwise ask the user.
3. Redirect `/historical` (and `/league-history` if removed) to `/stats`.
4. Keep the server endpoints that League Stats still uses. Only delete endpoints and client code that nothing else imports. Search for usages before deleting.
5. Remove dead components and imports; make sure the type check passes.

## Open points to report back to the user

- Player-name search index weight (measured result).
- Whether all-time player leaders needed a cached table (Decision 2).
- How teams that changed owners are shown.
- Anything in Historical that had no equivalent.

## Phases

1. Read the code. Produce the endpoint-to-tab mapping. Ask Decisions 1 to 3. Stop for answers.
2. Page shell: route, header, season filter, tab bar, URL state, empty states, loading skeletons, phone layout.
3. Overview, Standings, Records (League History data).
4. Teams and Matchups.
5. Players, Drafts, Transactions.
6. Search.
7. Retire Historical (and League History if approved). Redirects, nav, cleanup.
8. Checks: type check, existing tests, new tests for season filter and URL state and search index, manual pass on desktop and phone widths, test mode only for data.

## Accessibility and states

- Real buttons and links, visible focus, tab bar keyboard-navigable, text contrast at least 4.5:1.
- Every tab needs a loading state, an empty state ("No data for this season yet"), and an error state with retry.
- The current season is in progress: label it "In progress" and do not show it as a completed champion or final standing.

## When done

Summarize what changed, list files touched and removed, and list any items the user still has to decide. Leave everything uncommitted.
