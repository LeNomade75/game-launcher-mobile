# Game Launcher Activity Mobile

A mobile-first, read-only companion for the Activity experience in [Game Launcher](https://github.com/LeNomade75/game-launcher). It can be installed on an iPhone from Safari as a Progressive Web App (PWA).

## Features

- Dark mobile interface inspired by the desktop Activity UI.
- 12-month heatmap, playtime summaries, top games, and recent sessions.
- Device filter to view one PC or all synchronized PCs.
- Mono, Ocean, Sage, and Amber accent palettes.
- Per-device Steam / Playnite snapshots, kept separate by computer.
- Supabase email/password sign-in and sign-out.
- Each user can enter their own Supabase project URL and public anon/publishable key. These settings are remembered in a first-party cookie for one year.
- PWA manifest and static app-shell precaching. Supabase/API responses are not cached by the service worker.

## Run locally

```bash
npm ci
npm run dev
```

On first launch, enter the URL and public anon/publishable key of the Supabase project used by the desktop Game Launcher clients. The app remembers these settings in a first-party cookie for one year. They can be changed or erased from the Account tab or the login screen.

For local development, `.env` may optionally define `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as a fallback when no saved browser configuration exists. The user's cookie configuration takes precedence. **Never use a `service_role` key in a browser app.** The anon/publishable key is intended for public clients. The Supabase Auth session is persisted by the Supabase client in browser storage; the user's password is never stored by this app.

## Deploy automatically to GitHub Pages

The workflow in `.github/workflows/deploy.yml` builds the app and deploys `dist/` whenever a commit is pushed to `main`. It can also be started manually from the repository's **Actions** tab.

The Vite build uses the `/game-launcher-mobile/` base path on GitHub Actions, so assets and the PWA manifest resolve correctly on the repository's Pages URL.

After adding the workflow, open **Settings → Pages** in the GitHub repository and set **Build and deployment → Source** to **GitHub Actions**. The first successful workflow run publishes the site at:

https://lenomade75.github.io/game-launcher-mobile/

No shared Supabase environment variables are required: each user enters their own project settings in the app.

## Game artwork

The mobile companion reads the same artwork fields populated by desktop Game Launcher (`cover_url`, `icon_url`, `hero_url`, `logo_url`). Covers are preferred for portrait cards. If an image is unavailable or fails to load, the component tries Steam library cover variants for numeric Steam AppIDs, applies a small curated fallback set for known Riot/Battle.net games, then tries the synchronized icon, hero, and logo URLs. If none load, it renders a deterministic SVG cover derived from the game title and launcher, matching the desktop launcher's generated fallback style. The native desktop thumbnail cache uses local files and is not shared with the web/PWA client; mobile images therefore load from the URLs stored in Supabase.

## Supabase tables used

The app only issues `SELECT` queries against:

- `gl_profiles`
- `gl_devices`
- `gl_play_sessions`
- `gl_device_game_stats`

All queries use the signed-in user's Supabase session. Existing row-level security policies should restrict visible rows to the authenticated user.

### Activity semantics

- Only `gl_play_sessions` rows whose `session_id` starts with `gl_` are included in dated Activity metrics.
- `gl_device_game_stats` snapshots remain grouped by `device_id`; lifetime counters from different PCs are not added together.

## Read-only behavior and security boundary

The application code has no insert, update, delete, upsert, RPC, or storage-write calls for Game Launcher data. It reads the four tables above and uses Supabase Auth for sign-in, session refresh, and sign-out.

The desktop synchronizer may require broader table permissions. A browser app using the same project and user token cannot cryptographically prevent a modified client from attempting writes if the database grants those permissions. This UI is read-only by design; for a server-enforced read-only boundary, use a separate read-only API/role or project without breaking desktop synchronization.

## Install on iPhone

1. Open the deployed HTTPS URL in Safari.
2. Tap **Share → Add to Home Screen**.
3. Launch **GL Activity** from the Home Screen and sign in with the account used by your Game Launcher PCs.

## Notes

- The service worker precaches static app assets only; it does not cache Supabase responses or private activity rows.
- The first fetch paginates sessions and game snapshots in 500-row pages, up to 10,000 rows per table.
- The project intentionally omits desktop-only game launching, settings, and synchronization controls.
