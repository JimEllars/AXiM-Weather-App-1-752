# AXiM Weather

A weather-ops PWA: a map-first radar and spotter view with a livestream page, crowd submissions, forums and push alerts. React + Vite on Cloudflare Pages, with Pages Functions under `/api/*`.

## Pages

| Route | What it is |
| --- | --- |
| `/map` (default) | MapLibre map (Carto dark-matter basemap) with a radar overlay, scrubber, legend, spotter markers, media pins and a local forecast panel |
| `/stream` | Livestream and VOD page: HLS playback (`hls.js`), live chat, stream status |
| `/submit` | Crowd submissions: client-side image compression, upload to R2, an "Onyx pipeline" review animation |
| `/forums` | Forum categories, threads and replies (auth required inside a category) |
| `/profile`, `/settings` | Profile, push subscription, privacy/connection settings |

## What is real and what is mock

Worth knowing before touching the map:

- **Mock:** `functions/api/weather.js` returns a fixed list of radar frame URLs (`/radar-frame-*.png`, files that are not in the repo). `src/components/Weather/LocalForecastPanel.jsx` renders a hard-coded five-day forecast array. No upstream weather provider is wired yet.
- **Real:** auth and data through Supabase (the AXiM Core project, `pvbcdndqjguzqeafhwhw`): `global_alerts`, `telemetry_events`, `telemetry_media`, `forum_*`, `push_subscriptions`, `app_settings`, `video_archives`, `active_spotters`.
- **Real:** the Pages Functions — `/api/upload` (R2), `/api/send-push` (web-push, VAPID), `/api/stream-status` (Streamlabs webhook), `/api/fleet-webhook` (fleet alerts into `global_alerts`), `/cdn-cgi/telemetry` (batched client telemetry).

## Architecture

- **Client:** React 18, React Router 7, Tailwind, MapLibre GL, `@supabase/supabase-js`, `vite-plugin-pwa` (`public/sw.js`, injectManifest).
- **Server:** Cloudflare Pages Functions in `functions/` (`api/*`, `cdn-cgi/telemetry.js`). No standalone worker; there is no `wrangler.toml` in the repo.
- **Data:** the Core Supabase project, read/written from the client with the publishable key and from Functions with `SUPABASE_SERVICE_ROLE_KEY`.
- **Database objects in the repo:** `supabase/migrations/9999_push_trigger.sql` (trigger that pushes critical `global_alerts`) and `supabase/functions/onyx-pipeline/index.ts`.

## Environment

Client (build-time, `import.meta.env`):

```
VITE_SUPABASE_URL           https://pvbcdndqjguzqeafhwhw.supabase.co
VITE_SUPABASE_ANON_KEY      publishable key
VITE_VAPID_PUBLIC_KEY       web-push public key
```

Pages Functions:

```
SUPABASE_SERVICE_ROLE_KEY
AXIM_R2_BUCKET  PUBLIC_R2_URL
PUSH_SECRET_TOKEN  VAPID_PRIVATE_KEY
FLEET_SECRET_TOKEN
STREAMLABS_WEBHOOK_SECRET
```

Secrets live in the Cloudflare dashboard — never in the repo. `.env` is committed here and holds only the public values above; keep it that way.

## Local development

```bash
npm install
npm run dev      # Vite dev server
npm run build    # vite build
npm run preview
```

There is no lint script (an ESLint config is present), no test suite and no GitHub workflow in this repo; `wrangler pages dev dist` is the way to exercise `functions/` locally.

## Known gaps

- No upstream weather/radar provider; forecast and radar frames are placeholder data (see above).
- Telemetry writes to Core's `telemetry_events` table through the publishable key rather than Core's telemetry ingest endpoint.
- The push trigger migration ships a literal fallback token (`FALLBACK_TOKEN_REPLACE_ME`) when `app.settings.push_secret_token` is unset.
