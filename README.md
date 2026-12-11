# Game Launcher Activity Mobile

[![Deploy to GitHub Pages](https://github.com/LeNomade75/game-launcher-mobile/actions/workflows/deploy.yml/badge.svg)](https://github.com/LeNomade75/game-launcher-mobile/actions/workflows/deploy.yml)

A mobile-first, read-only companion for the Activity experience in [Game Launcher](https://github.com/LeNomade75/game-launcher). It reads the activity and per-device game statistics synchronized by your desktop clients and presents them in a responsive web app that can be installed as a Progressive Web App (PWA).

**Live app:** https://lenomade75.github.io/game-launcher-mobile/

## Features

### Activity dashboard

- 12-month activity heatmap and summaries for the last 7 and 30 days.
- Session count, average session duration, weekly activity bars, top games, and recent sessions.
- Interactive **Playtime by game** chart with Day, Week, Month, Year, and Total filters.
  - Up to eight game bars with artwork, a selectable highlighted game, and its share of the displayed total.
  - Ranked list of up to 15 games with proportional progress bars.
- **Weekly activity index** scored out of 100, split into consistency and play volume.
- **Monthly recap** for the current or previous calendar month, including the monthly leader, top-three podium, active days, longest active streak, favorite day/time block, and comparison with the previous month.

### Library and multi-PC views

- Filter activity and game charts by one PC or all synchronized PCs.
- Dedicated Games view with Steam / Playnite library snapshots grouped by computer.
- Dedicated Devices view with synchronization status, session counts, tracked games, and most recent game.
- Lifetime playtime snapshots remain associated with their source PC; counters from different computers are not added together.

### Appearance and mobile experience

- Dark, glass-inspired interface with Mono, Ocean, Sage, and Amber accent palettes.
- Responsive layout for desktop-sized screens and mobile phones.
- iPhone safe-area handling for the notch, side insets, and Home indicator.
- Fixed bottom navigation on mobile, with the content scrolling independently.
- Subtle entrance, chart, selection, and tap animations. The app respects the system `prefers-reduced-motion` accessibility setting.
- Installable PWA with an app icon and standalone display mode.

### Account and authentication

- Supabase email/password sign-in and sign-out.
- Each user can configure their own Supabase project URL and public anon/publishable key in the app.
- Project settings are remembered in a first-party cookie for one year and can be changed or cleared from the login screen or Account tab.
- The Supabase client manages the authentication session in browser storage. The app does not store the user's password.

## Analytics and calculation rules

The app deliberately distinguishes dated Game Launcher activity from lifetime library counters.

### Dated sessions

A row in `gl_play_sessions` contributes to Activity only when:

- `session_id` starts with `gl_`; and
- `duration_seconds` is greater than zero.

Session-based totals use the session's `started_at` timestamp and duration. Calendar dates and time blocks are interpreted in the browser's local time zone. A session's full duration is attributed to the date on which that session started; sessions crossing midnight are not split between days.

### Playtime by game chart

The chart uses the following periods:

| Filter | Calculation source |
| --- | --- |
| Day | Game Launcher sessions started today |
| Week | Game Launcher sessions started in the last 7 calendar days, including today |
| Month | Game Launcher sessions started in the last 30 calendar days, including today |
| Year | Game Launcher sessions started since January 1 of the current local calendar year |
| Total | Per-device lifetime values from `gl_device_game_stats.playtime_minutes` |

For non-Total filters, a session's full duration is attributed to its start date. Total is based on the latest available per-device game-stat snapshots. When **All PCs** is selected, the chart uses the strongest available lifetime snapshot for each game rather than summing snapshots for the same game across computers. The Games view keeps the snapshots grouped by PC so each machine's own counter remains visible.

### Weekly activity index

The weekly index uses the last seven local calendar days, including today:

- **Consistency (0–50):** active days divided by seven, multiplied by 50.
- **Volume (0–50):** recorded minutes divided by 840 minutes (14 hours), multiplied by 50 and capped at 50.
- **Total score (0–100):** consistency plus volume.
- The displayed change compares the score with the immediately preceding seven-day window.

The index is based on Game Launcher sessions only. Steam / Playnite lifetime values do not contribute to this score.

### Monthly recap

The recap is based on the selected calendar month (current month or previous month):

- Total playtime and game podium are calculated from sessions whose `started_at` falls within that month.
- Active days are local calendar dates with recorded session time.
- The longest streak is the maximum sequence of consecutive active calendar days.
- The favorite day/time block is selected from a weekday and broad time-of-day matrix: 00:00–08:00, 08:00–12:00, 12:00–18:00, and 18:00–00:00.
- The longest session is the session with the greatest `duration_seconds` among sessions started in that month.
- The month-over-month percentage compares the selected month's recorded minutes with the previous calendar month's recorded minutes. It is not shown when the previous month has no recorded minutes.

The current data schema provides session start times and durations, not pre-aggregated hourly allocations. For the favorite time block, the session's full duration is assigned to the block and weekday in which it started. This is an approximation for sessions that cross a time-block or weekday boundary.

## Game artwork

The mobile companion reads the artwork fields synchronized by desktop Game Launcher:

- `cover_url`
- `icon_url`
- `hero_url`
- `logo_url`

Portrait covers are preferred where available. If an image is unavailable or fails to load, the component tries Steam library cover variants for numeric Steam AppIDs, a small curated fallback set for known Riot / Battle.net games, then the synchronized icon, hero, and logo URLs. If none load, it renders a deterministic SVG cover derived from the game title and launcher.

The desktop thumbnail cache uses local files and is not shared with the web/PWA client. Mobile artwork therefore loads from URLs stored in Supabase or from the documented web fallbacks. The PWA does not read local Steam artwork from a computer.

## Run locally

**Requirements:** Node.js 22 and npm.

```bash
git clone https://github.com/LeNomade75/game-launcher-mobile.git
cd game-launcher-mobile
npm ci
npm run dev
```

Open the local URL printed by Vite.

On first launch, enter the URL and public anon/publishable key of the Supabase project used by your desktop Game Launcher clients. These settings are saved in a first-party cookie for one year. They can be changed or erased from the Account tab or the login screen.

For local development, `.env` may optionally define:

```dotenv
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-public-anon-or-publishable-key
```

The saved cookie configuration takes precedence over environment variables. **Never use a `service_role` key in a browser app.** The anon/publishable key is intended for public clients; database access must still be protected by appropriate Supabase Row Level Security (RLS) policies.

## Supabase tables and data access

The app reads these four tables:

- `gl_profiles`
- `gl_devices`
- `gl_play_sessions`
- `gl_device_game_stats`

All table queries use the signed-in user's Supabase session. Existing row-level security policies should restrict visible rows to the authenticated user.

Session and game-stat queries are paginated in 500-row pages, up to 20 pages (10,000 rows) per table. The app indicates when this limit has been reached.

### Read-only behavior and security boundary

The application code issues `SELECT` queries for Game Launcher data. It does not call insert, update, delete, upsert, RPC, or storage-write operations for those data tables. Supabase Auth is used for sign-in, session refresh, and sign-out.

This is a read-only client by design, not a database-enforced security boundary. A modified browser client cannot be prevented from attempting writes if the database grants its user permissions to do so. For server-enforced read-only access, use a separate read-only API/role or project without breaking desktop synchronization.

The service worker precaches static app-shell assets only. It does not cache Supabase responses or private activity rows, so live data requires a network connection and an accessible Supabase project.

## Install on iPhone

1. Open the deployed HTTPS URL in **Safari**: https://lenomade75.github.io/game-launcher-mobile/
2. Tap **Share → Add to Home Screen**.
3. Launch **GL Activity** from the Home Screen.
4. Configure the Supabase project if this is the first launch, then sign in with the account used by your Game Launcher PCs.

The app uses the iOS viewport safe-area insets for the top bar and bottom navigation. The fixed mobile navigation sits above the Home indicator, while the page content scrolls independently so the last cards remain reachable. For the latest installed PWA assets, close and reopen the Home Screen app after a deployment.

## Deploy to GitHub Pages

The workflow in `.github/workflows/deploy.yml`:

1. Runs on pushes to `main` and can also be started manually from the repository's **Actions** tab.
2. Installs dependencies with `npm ci`.
3. Builds the app with `npm run build` (`tsc -b && vite build`).
4. Publishes the `dist/` directory to GitHub Pages.

The Vite build uses `/game-launcher-mobile/` as its base path on GitHub Actions so assets and the PWA manifest resolve correctly on the repository's Pages URL.

In the repository, configure **Settings → Pages → Build and deployment → Source → GitHub Actions**. The published site is:

https://lenomade75.github.io/game-launcher-mobile/

No shared Supabase environment variables or credentials are required by the deployment workflow: each user supplies their own project settings in the app.

## Project scope

This repository is the mobile Activity companion, not a replacement for the desktop launcher. It intentionally does not include desktop-only game launching, local file access, local Steam artwork cache access, or synchronization controls.
