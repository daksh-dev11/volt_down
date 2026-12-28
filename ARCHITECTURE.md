# VoltDown Architecture

VoltDown is a client-side, offline-first Progressive Web App (PWA) for reporting broken EV chargers in India. There is **no custom backend server, no SSR, and no authentication layer** — all runtime logic lives in the browser and talks directly to Supabase via its public Data API and Storage API.

## System Overview

```mermaid
flowchart LR
  subgraph Client["Browser / Installed PWA (390x844 mobile-first)"]
    UI["React + Vite + Tailwind UI"]
    Map["Leaflet + OpenStreetMap Tiles"]
    SW["Workbox Service Worker"]
    IDB["IndexedDB (idb-keyval)"]
    LS["localStorage (cooldown, vehicle, confirmed IDs)"]
    Canvas["HTML5 Canvas PNG Generator (1080x1350)"]
  end

  subgraph Edge["Vercel Static Hosting"]
    CDN["Global CDN + Security Headers (vercel.json)"]
  end

  subgraph Backend["Supabase (eu-west-1)"]
    PG["Postgres (reports, working_confirmations)"]
    Storage["Storage Bucket (charger-photos)"]
    RT["Realtime (not yet enabled in v1)"]
  end

  OSM["OpenStreetMap Tile Servers"]

  CDN -->|"Static app shell + sw.js + manifest"| UI
  UI --> Map
  Map -->|"CacheFirst (osm-tiles)"| SW
  SW -->|"HTTPS"| OSM
  UI -->|"Optimistic enqueue + read cache"| IDB
  UI -->|"30s cooldown, last vehicle, confirmed set"| LS
  UI -->|"Instant offline PNG + Web Share / download"| Canvas
  IDB -->|"Auto-drain on mount / online / submit"| PG
  IDB -->|"Upload compressed WebP/JPEG (< 250KB)"| Storage
  PG -->|"PostgREST SELECT (latest 150)"| UI
  Storage -->|"CacheFirst (charger-photos)"| SW
  PG -.->|"Planned"| RT
```

## Components & Data Flow

### 1. Hosting & Delivery (Vercel)
- Built with Vite (`npm run build` → `tsc --noEmit && vite build`) into static assets under `dist/`.
- Hosted on Vercel (`vercel.json`) with SPA fallback rewrites preserving `assets/`, `manifest.webmanifest`, `sw.js`, `workbox-*.js`, and `pwa-*.png`.
- Cache headers keep `/sw.js` and `/manifest.webmanifest` revalidated (`max-age=0, must-revalidate`) so PWA updates roll out immediately.
- Global static security headers are applied to `/(.*)`:
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(self), geolocation=(self), microphone=()`

### 2. Frontend, Map & Service Worker (React + Vite + Leaflet + Workbox)
- **Three-screen client flow** (`src/App.tsx`):
  1. `HomeScreen` — Leaflet map (`src/components/ChargerMap.tsx`) with India overview default (`20.5937° N, 78.9629° E`, zoom `5`) plus pull-up live feed drawer.
  2. `ReportSheet` — Single-screen report form with GPS capture, manual lat/lng fallback, locked Indian CPO/reason/EV selectors, client-side photo compression (`src/lib/imageCompression.ts`), and inline validation.
  3. `ShareCardScreen` — Immediate confirmation screen rendering the local PNG share card, sync badge, X intent link, Web Share / PNG download action, and one-tap copy buttons for X and WhatsApp.
- **Workbox PWA caching** (`vite.config.ts`, `registerType: 'autoUpdate'`):
  - App shell precached for instant offline startup.
  - OpenStreetMap tiles cached with `CacheFirst` (`osm-tiles`, max 500 entries, 30 days). `ChargerMap` also checks the `osm-tiles` Cache API directly when `navigator.onLine === false` and falls back to a tiny transparent tile so missing tiles do not throw console errors.
  - Supabase public photos cached with `CacheFirst` (`charger-photos`, max 150 entries, 14 days).
  - Supabase REST API requests are **not** cached by Workbox; offline reads hydrate from IndexedDB instead.

### 3. Offline-First Queue & Sync (`idb-keyval` + `src/lib/outbox.ts`)
- IndexedDB keys:
  - `voltdown:pending_reports` — Queued reports including client-generated UUID `id`, payload fields, and optional compressed `photoBlob`.
  - `voltdown:pending_confirmations` — Queued append-only `"It's Working Now"` confirmations referencing `reportId`.
  - `voltdown:cached_reports` — Last synced remote snapshot for instant offline hydration of Screen 1.
- `localStorage` keys:
  - `voltdown:last_submit_ts` — Enforces the 30-second client-side report cooldown.
  - `voltdown:last_vehicle` — Remembers the driver's last selected EV model (or custom `"Other"` text).
  - `voltdown:confirmed_reports` — Prevents duplicate `"It's Working Now"` taps from the same browser.
- **Optimistic write path:** On submit, the report is written to IndexedDB and merged immediately into React state so Screen 3 renders with zero blocking network wait.
- **Auto-drain triggers:** Runs on app mount, on the browser `online` event, and immediately after enqueue when `navigator.onLine === true`.
- **Idempotency & safety:** Protected by an in-memory mutex (`isDraining`). Photos upload first (`upsert: false`), then rows insert with the client-generated UUID. Postgres unique violation `23505` is treated as already synced. Transient failures remain in IndexedDB for retry.

### 4. Backend Data Layer (Supabase Postgres & Storage)
- **Tables** (`supabase/migrations/001_initial_schema.sql`):
  - `public.reports` — Append-only broken-charger reports with `reports_created_at_idx` on `(created_at desc)`.
  - `public.working_confirmations` — Append-only confirmations referencing `public.reports(id) on delete cascade`, indexed on `(report_id, created_at desc)`.
- **Data fetching** (`src/lib/supabase.ts`):
  - Fetches the latest 150 rows from `public.reports` via PostgREST (`order=created_at.desc&limit=150`), then fetches matching `working_confirmations` rows to compute confirmation counts and last-confirmed timestamps in memory.
  - **Note on Realtime:** Supabase Realtime subscriptions are **not wired yet** in v1. The client refreshes on mount, when coming back online, and after draining queued writes.
- **Photo storage:** Public read bucket `charger-photos` limited to `256000` bytes (`250KB`) and MIME types `image/webp` / `image/jpeg`.
- **Local/offline fallback:** Without `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, `supabase` initializes as `null` and the app operates cleanly using IndexedDB only.

### 5. Local Share Card Generator (HTML5 `<canvas>`)
- `src/lib/shareCardCanvas.ts` renders a fixed `1080×1350` px portrait PNG entirely client-side (zero network calls, works offline).
- Includes the red `"CHARGER DOWN"` stamp, CPO pill + X handle (if defined), repeat-offender/first-report badge computed from loaded reports, wrapped station name, failure reason chips, optional center-cropped photo (or driver note / GPS fallback panel), vehicle model, IST timestamp, and `"Reported via VoltDown"` footer watermark.
- Exports via `canvas.toBlob('image/png')` (with data-URL fallback) for Web Share API (`navigator.share({ files: [...] })`) or direct `<a download>` fallback on desktop browsers.

## Security Boundaries

- **Zero accounts / zero PII:** No auth flows, session cookies (`persistSession: false`), or personal profile tables. Client code reads only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
- **Strict insert-only RLS & least-privilege grants:**
  - RLS is enabled on `public.reports` and `public.working_confirmations`.
  - Policies for `anon` and `authenticated` allow **`SELECT` and `INSERT` only** on `public.reports`, `public.working_confirmations`, and `storage.objects` (`bucket_id = 'charger-photos'`).
  - `UPDATE`, `DELETE`, and `TRUNCATE` are revoked from `anon` and `authenticated` on both tables; no public `UPDATE` or `DELETE` policies exist.
- **UI + Postgres validation parity:**
  - `station_name`: trimmed length `1..120`
  - `description`: optional, length `<= 280`
  - `vehicle_model`: trimmed length `1..80`
  - `cpo`: enum check against the 8 locked Indian CPO names
  - `reasons`: non-empty subset of the 7 locked failure reason strings
  - `latitude ∈ [6.0, 38.0]`, `longitude ∈ [68.0, 98.0]` (India bounding box)
  - `photo_url`: optional, length `<= 512`
- **Client-side media & rendering safety:**
  - Every photo is resized (`<= 1200px` wide, never upscaled) and compressed to `< 250KB` WebP/JPEG before IndexedDB storage or Storage upload.
  - All user-supplied text on the `<canvas>` share card is rendered strictly via `fillText()` (never interpolated into HTML, `innerHTML`, `dangerouslySetInnerHTML`, or SVG `<foreignObject>`).
- **Supabase Security Advisor note:** The live database reports warnings for Supabase's built-in `public.rls_auto_enable()` `SECURITY DEFINER` event trigger function being executable by `anon`/`authenticated`. Because it returns `event_trigger`, it cannot be called as a regular PostgREST RPC and is left intact as a platform-managed trigger helper.

## Known Limitations

- **No live push updates (Realtime):** Other drivers' new reports appear after reload, reconnect, or after the current client drains an outgoing write.
- **Unpaginated feed query:** `fetchRemoteReports()` currently requests `.limit(150)` newest reports; older reports are not fetched until query pagination is added.
- **Client-side-only abuse controls:** The 30-second submit cooldown and duplicate `"It's Working Now"` guard live in `localStorage` and can be bypassed across devices, incognito windows, or direct REST calls. There is currently no server-side rate limiting, IP throttling, or CAPTCHA.
- **Manual GPS fallback UX:** When geolocation is denied or times out, drivers must type raw latitude/longitude numbers rather than tapping a city quick-picker or dragging a map pin.
- **Static catalogs:** CPOs (8 entries) and EV models (18 entries) are locked in `src/lib/constants.ts` and mirrored in the Postgres `CHECK` constraints, so adding new entries requires both a code update and a schema migration.
- **Database region latency:** The Supabase project is hosted in `eu-west-1` while target users are in India, adding extra round-trip latency on remote sync/fetch compared to an `ap-south-1` (Mumbai) deployment.
- **No external CSP header yet:** Static headers in `vercel.json` harden MIME sniffing, framing, referrer leakage, and hardware permissions, while a strict `Content-Security-Policy` is deferred until carefully tuned for OpenStreetMap tiles, Supabase endpoints, and inline Workbox/Vite assets.
- **Browser Web Share differences:** Native file sharing (e.g., directly into WhatsApp) depends on OS/browser support; desktop browsers fall back to downloading the PNG file.
