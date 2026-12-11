# Game Launcher Activity Mobile

A mobile-first, read-only companion for the Activity experience in [Game Launcher](https://github.com/LeNomade75/game-launcher). It is designed to be installed on an iPhone from Safari as a Progressive Web App (PWA).

## What it includes

- A dark, glass-like visual language inspired by the desktop Activity UI.
- 12-month heatmap, 7/30-day totals, session count, average session length, 7-day rhythm, top games, and recent sessions.
- A device filter for viewing one PC or all synchronized PCs.
- The desktop Activity accent palettes: Mono, Ocean, Sage, and Amber.
- Per-device Steam / Playnite game-time snapshots, deliberately grouped by computer rather than added together across machines.
- A computers view with sync status and recent activity.
- Supabase email/password authentication and sign-out.
- Per-user Supabase project configuration, remembered in first-party cookies for one year and editable/removable from the Account tab.
- PWA manifest and static app-shell precaching. Supabase/API responses are not cached by the service worker.

## Run locally

```bash
npm install
npm run dev
```

On first launch, enter the URL and public anon/publishable key of the Supabase project used by the desktop Game Launcher clients. The app stores both values together in a first-party cookie for one year, scoped to the website and marked `SameSite=Lax` (and `Secure` on HTTPS). On iPhone, the values remain available when reopening the installed PWA from the Home Screen. They can be changed or erased from Supabase settings, accessible in the Account tab or on the login screen.

For developer convenience, `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` may still be set in `.env`; they are only used as a fallback when no saved browser configuration exists. A user's saved cookie configuration takes precedence. **Never use a `service_role` key in a browser app.** The anon/publishable key is intended for public clients and is not a secret. The Supabase Auth session is persisted separately by the Supabase client in browser storage; the user's password is never stored by this app.

## Supabase tables used

The app only issues `SELECT` queries against these tables:

- `gl_profiles`
- `gl_devices`
- `gl_play_sessions`
- `gl_device_game_stats`

All queries run with the signed-in user's Supabase session. Existing row-level security policies restrict visible rows to `auth.uid() = user_id`.

### Activity semantics preserved from desktop

- Only `gl_play_sessions` rows whose `session_id` starts with `gl_` are included in dated Activity metrics. This matches the desktop analytics logic and keeps non-Game-Launcher imports out of the dated heatmap.
- The session's local calendar date is derived from `started_at`; minutes use the same floor-to-whole-minute behavior as the desktop code.
- `gl_device_game_stats` contains Steam / Playnite snapshots. A snapshot belongs to a specific `device_id`, so the Games screen keeps snapshots separated by computer. It does not sum lifetime counters from different PCs into a misleading total.

## Read-only behavior and security boundary

The application code has no insert, update, delete, upsert, RPC, or storage-write calls for Game Launcher data. It reads the four tables above and only uses Supabase Auth for sign-in/session refresh/sign-out.

The existing desktop migrations grant authenticated users CRUD access to their own `gl_*` rows because the desktop synchronizer needs it. Therefore, a browser app using the same project and user token cannot cryptographically prevent a modified client from attempting writes. This UI is read-only by design, but if you require a server-enforced read-only security boundary, use a separate read-only API/role or separate Supabase project with SELECT-only grants and policies; do not change the shared desktop policies without accounting for PC synchronization.

## Deploy

```bash
npm run build
```

Deploy the generated `dist/` folder to any static HTTPS host (Vercel, Netlify, Cloudflare Pages, or GitHub Pages). No shared Supabase environment variables are required when each user enters their own project settings. Configure SPA fallback to `index.html` when required by the host.

## Install on iPhone

1. Open the deployed HTTPS URL in Safari.
2. Tap Share, then **Add to Home Screen**.
3. Launch **GL Activity** from the Home Screen and sign in with the account used by your Game Launcher PCs.

## Notes

- The service worker precaches only static app assets. It does not cache Supabase responses or private activity rows.
- The first fetch paginates sessions and game snapshots in 500-row pages, up to 10,000 rows per table. The UI displays a notice if this safety cap is reached.
- The project intentionally does not import Tauri desktop components directly. The Activity data model and visual patterns are adapted for the web runtime; all controls that can launch games, change settings, or write PC data are omitted.
