# VoltDown — v1 Technical & Product Specification

**Status:** Locked v1  
**Application Type:** Client-side Progressive Web App (PWA), offline-first, mobile-first (`390×844` baseline)  
**Domain:** India-only EV broken-charger reporting and public accountability  

---

## 1. Product Scope & Boundaries (v1)

### 1.1 Geographic Scope
- Hard-scoped to **India**:
  - Default map center: `20.5937° N, 78.9629° E`, zoom `5` (India overview).
  - Hard-coded catalog of Indian Charge Point Operators (CPOs) and Indian EV models.
  - Accepted coordinates must fall within India's bounding box: `latitude ∈ [6.0, 38.0]`, `longitude ∈ [68.0, 98.0]`.

### 1.2 Functional In-Scope (v1)
- Reporting **broken/down EV chargers only**.
- Displaying reported broken chargers on an interactive map and a live feed.
- Logging `"It's Working Now"` confirmations against existing broken-charger reports.
- Generating an instant, offline-capable PNG Share Card immediately upon report submission.
- Sharing to X (Twitter) with pre-filled CPO mention, and sharing/downloading the PNG card for WhatsApp EV groups.
- Queueing reports (including compressed photo blobs) in IndexedDB when offline and auto-syncing when connectivity returns.

### 1.3 Strict Non-Goals (Out of Scope for v1)
- **No login / authentication / user accounts / profiles.**
- **No working-charger directory or green/healthy-station submission form.**
- **No route planner, trip estimator, or navigation.**
- **No comments, replies, upvotes/downvotes, ratings, or chat.**
- **No Next.js, no SSR, no custom backend server.**
- **No paid map/geocoding API keys.**

### 1.4 Resolution Model
- Every report card displays an **`"It's Working Now"`** button (`min-height: 48px`).
- Clicking `"It's Working Now"` logs an append-only confirmation row referencing the report (supports offline queueing with the same IndexedDB outbox mechanism).
- A report is never deleted or mutated by public clients (enforced by RLS).
- Card status text rules:
  - **If ≥ 1 confirmation exists:** display `"Marked working by {N} driver(s) · Last confirmed {relative_time}"` alongside the original `"Last reported {relative_time}"`.
  - **If 0 confirmations exist:** display **`"Last reported X mins/hrs/days ago"`** (computed strictly as elapsed time from `created_at`: `< 60m` → `"{m} mins ago"` / `"1 min ago"`, `< 24h` → `"{h} hrs ago"` / `"1 hr ago"`, `≥ 24h` → `"{d} days ago"` / `"1 day ago"`).

---

## 2. Core Wedge: Instant Public Accountability Share Card

### 2.1 Client-Side Rendering Specification
- Rendered immediately on Screen 3 using **HTML5 `<canvas>`** (zero network dependency, works **100% offline**).
- Canvas output: PNG data URL / `Blob` (`image/png`), fixed dimensions **`1080 × 1350` px** (4:5 portrait, fits WhatsApp and X mobile feeds without cropping critical text).
- High-contrast light/dark editorial card layout with a bold red accent frame.
- Required visual elements (all rendered onto the canvas):
  1. Red **`"CHARGER DOWN"`** stamp (angled badge, `#DC2626` border and text on high-contrast surface).
  2. **Station Name** (wrapped, truncated gracefully at 2 lines with ellipsis if overflowing).
  3. **CPO tag** (e.g., `Tata Power EZ Charge`, plus `@handle` when defined).
  4. **Selected failure reasons** (rendered as distinct pill chips).
  5. **Vehicle model** (exact selected EV model or custom `"Other"` text).
  6. **Timestamp** (formatted in IST, e.g., `27 Dec 2026, 7:05 PM IST`).
  7. **Optional photo** (included when attached; center-cropped with `object-fit: cover` math into a fixed frame).
  8. **`"Reported via VoltDown"`** watermark pinned to the card footer.
- All user-supplied strings are drawn via `fillText()` only (never interpolated into HTML/SVG) to avoid XSS and tainted-canvas errors.

### 2.2 CPO Registry & X Handles (Locked)

| CPO Display Name | Slug | X Handle |
| --- | --- | --- |
| Tata Power EZ Charge | `tata-power-ez-charge` | `@TataPowerEZ` |
| Statiq | `statiq` | `@StatiqIndia` |
| Jio-bp pulse | `jio-bp-pulse` | `@jiobppulse` |
| ChargeZone | `chargezone` | `@ChargeZoneIN` |
| Zeon Charging | `zeon-charging` | `@ZeonCharging` |
| Ather Grid | `ather-grid` | `@atherenergy` |
| Ola Hypercharger | `ola-hypercharger` | `@OlaElectric` |
| Other | `other` | *(none — omit handle)* |

### 2.3 Primary Share Actions (Screen 3)
1. **`"Post to X"`**
   - Opens `https://twitter.com/intent/tweet?text=<URL_ENCODED_TEXT>` (`target="_blank"`, `rel="noopener noreferrer"`).
   - Pre-filled text template:
     - With handle: `CHARGER DOWN at {station_name} ({cpo_name} {x_handle}). Issue: {reasons_comma_list}. Vehicle: {vehicle_model}. Reported at {timestamp_ist}. #VoltDown #EVIndia`
     - Without handle (`Other`): `CHARGER DOWN at {station_name} ({cpo_name}). Issue: {reasons_comma_list}. Vehicle: {vehicle_model}. Reported at {timestamp_ist}. #VoltDown #EVIndia`
   - Truncate `station_name` inside the tweet text if total encoded composition exceeds X's 280-character limit.
2. **`"Share / Download Card"`**
   - Convert canvas to a `File` named `voltdown-{slugified_station}-{yyyymmdd-hhmm}.png` (`type: "image/png"`).
   - If `navigator.canShare && navigator.canShare({ files: [file] })`: invoke `navigator.share({ files: [file], title: "VoltDown: Charger Down", text: ... })` (works natively for WhatsApp EV groups on mobile browsers). Ignore `AbortError` when the user cancels the share sheet.
   - Fallback (desktop or unsupported browsers): trigger an immediate PNG download via a temporary `<a download="...">` object URL and revoke the URL after click.

---

## 3. Three-Screen User Flow

### 3.1 Global UI & Ergonomics Constraints
- **Design target:** `390 × 844` px mobile-first viewport (scales cleanly to tablet/desktop with centered sheet/panel layout).
- **Zero horizontal overflow:** `html, body, #root` enforce `overflow-x: clip`; no element may exceed viewport width at `390px`.
- **Thumb-only ergonomics:** Primary actions live in the bottom half of the screen.
- **Tap targets:** Minimum **`48px × 48px`** (`min-h-12 min-w-12`) for every interactive button, chip, toggle, and input trigger.
- **Sunlight readability:** High-contrast palette meeting WCAG AA minimum (≥ 4.5:1 body text, ≥ 7:1 on critical labels and CTAs). Use bold dark `#0A0A0A` ink on `#FFFFFF` / `#F8FAFC` surfaces, signal red `#DC2626` for down states/stamps, emerald `#059669` for `"It's Working Now"` confirmations, and high-contrast amber `#D97706` for offline-sync badges.

### 3.2 Screen 1 — Home (Map + Live Feed)
- **Interactive Map:** Leaflet + OpenStreetMap tiles (zero API keys) filling the primary viewport.
  - Broken-charger pins rendered as high-contrast red markers with distinct tap targets.
  - Tapping a pin opens a compact bottom preview card showing Station Name, CPO tag, failure chips, timestamp / confirmation status, optional photo thumbnail, and `"It's Working Now"` button.
  - Auto-centers on user GPS position when permission is granted (non-blocking fallback to India overview or last known bounds when denied).
- **Live Feed Drawer / Sheet:** Pull-up / toggleable bottom sheet listing reports ordered newest-first (`created_at DESC`), merging synced Supabase rows with locally queued IndexedDB reports (pending items labeled with `"Saved offline — will sync automatically"`).
  - Each feed card shows: Station Name, CPO tag, failure reason chips, vehicle model, optional photo thumbnail, short note (if present), status line (`"Last reported X mins/hrs/days ago"` or working confirmation summary), and `"It's Working Now"` button (`min-h-12`).
- **Primary Action:** Fixed high-contrast FAB **`"+ Report Dead Charger"`** (`min-height: 52px`, bottom-right / thumb-reachable) navigating directly to Screen 2.

### 3.3 Screen 2 — 1-Screen Report Sheet
Single vertical scrollable sheet. **No multi-step wizard, no page tabs, no blocking modals.**

1. **Location & CPO**
   - Automatically requests GPS via `navigator.geolocation.getCurrentPosition` on sheet open (`enableHighAccuracy: true`, `timeout: 10000`, `maximumAge: 60000`). Displays captured coordinates / accuracy badge; allows manual retry or dragging/tapping a mini pin override if GPS fails or is denied.
   - **Station Name** text input (required, `maxLength={120}`, trimmed on submit).
   - **CPO Selector:** Quick horizontal/wrapping tap-chip row (`min-height: 48px` per chip) containing all 8 locked CPOs (`Tata Power EZ Charge`, `Statiq`, `Jio-bp pulse`, `ChargeZone`, `Zeon Charging`, `Ather Grid`, `Ola Hypercharger`, `Other`). Exactly 1 required; defaults to none selected (explicit tap required).

2. **Failure Reasons** (multi-select tap chips, `min-height: 48px`, **at least 1 required**)
   - `Gun Won't Lock`
   - `Screen Dead`
   - `Broken Charging Port`
   - `App / Payment Failed`
   - `Power Outage`
   - `Slow Speed`
   - `Closed`

3. **Vehicle Selector** (required)
   - Searchable dropdown/picker containing the **exact 18 locked Indian EVs**:
     1. `Tata Nexon EV`
     2. `Tata Punch EV`
     3. `Tata Tiago EV`
     4. `Tata Tigor EV`
     5. `Tata Curvv EV`
     6. `MG ZS EV`
     7. `MG Windsor EV`
     8. `MG Comet EV`
     9. `Mahindra XUV400`
     10. `Mahindra BE 6`
     11. `Mahindra XEV 9e`
     12. `Hyundai Ioniq 5`
     13. `Hyundai Creta EV`
     14. `Kia EV6`
     15. `BYD Atto 3`
     16. `BYD Seal`
     17. `BYD eMAX 7`
     18. `Citroen eC3`
   - Plus **`"Other"`** option revealing a free-text input (required when `"Other"` is selected, `maxLength={80}`).
   - Persist last selected vehicle (including custom `"Other"` text) in `localStorage` under key `voltdown:last_vehicle` and pre-select it on subsequent visits.

4. **Photo (Optional)**
   - Side-by-side buttons (`min-height: 48px` each):
     - **`"Take Photo"`** — visually primary (filled high-contrast style), `<input type="file" accept="image/*" capture="environment" />`.
     - **`"Upload"`** — secondary (outlined style), `<input type="file" accept="image/*" />`.
   - **Mandatory Client-Side Compression Pipeline** (runs synchronously before IndexedDB storage or Supabase upload):
     - Decode image via `createImageBitmap` / `HTMLImageElement` + `<canvas>`.
     - Resize proportionally so `width <= 1200` px (never upscale smaller images).
     - Encode as `image/webp` (fallback to `image/jpeg` if WebP encoding is unsupported in the browser).
     - Iteratively lower quality (`0.82 → 0.72 → 0.62 → 0.52 → 0.42`, and downscale width to `960px` / `720px` if still oversized) until **`blob.size < 256000` bytes (`< 250KB`)**.
     - Reject with clear inline error if compression still cannot produce a valid image `< 250KB`.
   - Render compressed thumbnail preview with a `48px` remove (`×`) button.

5. **Short Note (Optional)**
   - 2-line `<textarea>` (`rows={2}`, `maxLength={280}`) with live character counter (`{len}/280`).

6. **Sticky Bottom Submit Bar**
   - **`"Submit Report"`** button (`min-height: 52px`, sticky bottom with safe-area padding).
   - **Optimistic Save:** Immediately validate inputs, enforce the 30-second client cooldown, write the report (+ compressed photo blob) to local state / IndexedDB, generate the Share Card, and navigate to **Screen 3** with **zero blocking spinners**.
   - Inline validation errors appear directly beside invalid fields if submitted incomplete.

### 3.4 Screen 3 — Share Card & Confirmation
- Renders the generated HTML5 Canvas Share Card PNG immediately (100% client-side, 0ms network wait).
- Shows sync state pill:
  - When queued offline or awaiting upload: amber high-contrast badge **`"Saved offline — will sync automatically"`**.
  - When synced to Supabase: emerald badge `"Synced to live map"`.
- Primary action stack (`min-height: 48px` each):
  1. **`"Post to X"`**
  2. **`"Share / Download Card"`**
- Secondary action: `"Back to Map & Feed"` navigating to Screen 1 with the newly created report already visible at the top of the feed and on the map.

---

## 4. Tech Stack & Offline-First Architecture

### 4.1 Stack (Locked)
- **Build & UI:** Vite + React + TypeScript + Tailwind CSS. (**No Next.js, no SSR.**)
- **PWA:** `vite-plugin-pwa` with Workbox (`registerType: "autoUpdate"`).
- **Offline Storage:** IndexedDB via `idb-keyval`.
- **Maps:** Leaflet + OpenStreetMap (`https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`, zero API keys).
- **Backend:** Supabase (Postgres database + Storage bucket `charger-photos`).

### 4.2 Service Worker & Workbox Caching
- **Precache:** App shell (`index.html`, JS/CSS bundles, web manifest, icons, local static assets).
- **Runtime Cache — OpenStreetMap Tiles:** `CacheFirst` strategy on `https://*.tile.openstreetmap.org/*` (cache name: `osm-tiles`, max entries: `500`, max age: `30 days`) so visited map tiles render offline.
- **Runtime Cache — Supabase Report Photos:** `CacheFirst` / `StaleWhileRevalidate` on public `charger-photos` object URLs (max entries: `150`, max age: `14 days`).
- **API Requests:** Supabase REST inserts/reads are never blindly cached with `CacheFirst`; offline reads fall back to the last cached reports snapshot in IndexedDB (`voltdown:cached_reports`), and offline writes go into the IndexedDB outbox queue.

### 4.3 IndexedDB Outbox & Auto-Drain Protocol (`idb-keyval`)
- Keys:
  - `voltdown:pending_reports`: `PendingReport[]` (client-generated UUID `id`, payload fields, optional compressed `photoBlob: Blob`, `photoMimeType: "image/webp" | "image/jpeg"`, `createdAtIso`, `syncAttempts`).
  - `voltdown:pending_confirmations`: `PendingConfirmation[]` (client-generated UUID `id`, `reportId`, `createdAtIso`).
  - `voltdown:cached_reports`: latest fetched `Report[]` + confirmation aggregates for instant offline Screen 1 hydration.
- **Submit flow:**
  1. Generate UUID `id` on client (`crypto.randomUUID()`).
  2. Immediately add optimistic record to React state and persist to `voltdown:pending_reports`.
  3. Navigate to Screen 3 immediately (displaying `"Saved offline — will sync automatically"` until sync finishes).
  4. Attempt background sync immediately if `navigator.onLine` is `true`.
- **Auto-drain triggers:**
  - `window.addEventListener("online", drainQueue)`
  - App mount (`useEffect` on startup)
  - Immediately after enqueueing a new report or confirmation when `navigator.onLine === true`
- **Drain semantics:**
  - Guarded by an in-memory mutex flag to prevent duplicate concurrent drains.
  - For each pending report:
    1. If `photoBlob` is present and not yet uploaded, upload to Supabase Storage `charger-photos/{report.id}.{ext}` (`upsert: false`, `contentType: photoMimeType`), obtain public URL.
    2. `INSERT` into `public.reports` using the client-generated `id`. If Postgres returns `23505` (unique violation on `id`), treat as already synced (idempotent retry).
    3. Remove item from `voltdown:pending_reports` on success and update report state to synced.
  - For each pending confirmation:
    1. `INSERT` into `public.working_confirmations` with client-generated `id` and `report_id`. Treat `23505` as already synced.
    2. Remove item from `voltdown:pending_confirmations`.
  - Keep failed transient items in queue for next drain trigger without dropping data.

### 4.4 Supabase Schema (Locked)

```sql
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  station_name text not null check (char_length(trim(station_name)) between 1 and 120),
  cpo text not null check (cpo in (
    'Tata Power EZ Charge',
    'Statiq',
    'Jio-bp pulse',
    'ChargeZone',
    'Zeon Charging',
    'Ather Grid',
    'Ola Hypercharger',
    'Other'
  )),
  reasons text[] not null check (
    cardinality(reasons) >= 1
    and reasons <@ array[
      'Gun Won''t Lock',
      'Screen Dead',
      'Broken Charging Port',
      'App / Payment Failed',
      'Power Outage',
      'Slow Speed',
      'Closed'
    ]::text[]
  ),
  vehicle_model text not null check (char_length(trim(vehicle_model)) between 1 and 80),
  description text check (description is null or char_length(description) <= 280),
  latitude double precision not null check (latitude between 6.0 and 38.0),
  longitude double precision not null check (longitude between 68.0 and 98.0),
  photo_url text check (photo_url is null or char_length(photo_url) <= 512),
  created_at timestamptz not null default now()
);

create index reports_created_at_idx on public.reports (created_at desc);

create table public.working_confirmations (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index working_confirmations_report_id_idx
  on public.working_confirmations (report_id, created_at desc);
```

- **Storage Bucket:** `charger-photos`
  - Public read enabled.
  - Max file size: `256000` bytes (`250KB`).
  - Allowed MIME types: `image/webp`, `image/jpeg`.

---

## 5. Security & Abuse Guardrails

### 5.1 Client-Side Cooldown
- On successful report enqueue/submit, write `Date.now()` to `localStorage` key `voltdown:last_submit_ts`.
- Block another report submission until `Date.now() - lastSubmitTs >= 30_000` ms (**1 report submission per 30 seconds**).
- While cooling down, show remaining seconds on the submit button / inline message (e.g., `"Please wait 24s before submitting another report"`).

### 5.2 Supabase Row-Level Security (RLS)
- Enable RLS on both `public.reports` and `public.working_confirmations`.
- Public (`anon`) policies — **`SELECT` and `INSERT` only. No public `UPDATE` or `DELETE` policies exist.**

```sql
alter table public.reports enable row level security;
alter table public.working_confirmations enable row level security;

create policy "reports_public_select"
  on public.reports for select
  to anon, authenticated
  using (true);

create policy "reports_public_insert"
  on public.reports for insert
  to anon, authenticated
  with check (true);

create policy "confirmations_public_select"
  on public.working_confirmations for select
  to anon, authenticated
  using (true);

create policy "confirmations_public_insert"
  on public.working_confirmations for insert
  to anon, authenticated
  with check (true);
```

- Storage bucket `charger-photos` policies:
  - Public `SELECT` on `storage.objects` where `bucket_id = 'charger-photos'`.
  - Public `INSERT` on `storage.objects` where `bucket_id = 'charger-photos'`.
  - **No public `UPDATE` or `DELETE` policies.**

### 5.3 Input & Length Validation (UI + Database Parity)
- `station_name`: required, trimmed, `1 <= length <= 120` (enforced via `maxLength={120}`, client validation, and DB `CHECK`).
- `description`: optional, `length <= 280` (enforced via `maxLength={280}`, client validation, and DB `CHECK`).
- `reasons`: non-empty array containing only the 7 locked reason strings (enforced in UI and DB `CHECK`).
- `cpo`: must match one of the 8 locked CPO display names (enforced in UI and DB `CHECK`).
- `vehicle_model`: required, trimmed, `1 <= length <= 80` (enforced in UI and DB `CHECK`).
- `latitude` / `longitude`: finite numbers inside India bounds `[6.0, 38.0]` / `[68.0, 98.0]` (enforced in UI and DB `CHECK`).
- `photo`: compressed client-side to `width <= 1200px`, WebP/JPEG, `< 250KB` (`256000` bytes) prior to IndexedDB write or Storage upload.

---

## 6. Definition of "Shipped" (E2E Acceptance Criteria)

All three flows must pass without console errors before v1 is considered shipped:

1. **Flow A — Submit, Live Feed & Share Card**
   - Open app → tap `"+ Report Dead Charger"` → enter Station Name, select a CPO (e.g., `Tata Power EZ Charge`), select ≥ 1 failure reason, pick an EV model (e.g., `Tata Nexon EV`), attach a test image via `"Upload"`, optionally enter a short note → tap `"Submit Report"`.
   - **Pass criteria:**
     - Uploaded image is compressed to `<= 1200px` wide and `< 250KB` before persistence/upload.
     - Navigates immediately to Screen 3 with zero blocking spinner.
     - HTML5 Canvas PNG Share Card renders with red `"CHARGER DOWN"` stamp, Station Name, CPO tag, selected failure reasons, vehicle model, IST timestamp, attached photo, and `"Reported via VoltDown"` watermark.
     - `"Post to X"` href uses `https://twitter.com/intent/tweet?text=...` containing `@TataPowerEZ` (or omits handle for `Other`).
     - `"Share / Download Card"` triggers Web Share API with file when supported, or downloads a valid `.png` file.
     - Navigating back to Screen 1 shows the submitted report at the top of the live feed (with `"Last reported ... ago"` and an `"It's Working Now"` button) and as a marker on the Leaflet map.
     - Repeating submission within 30 seconds is blocked by the `localStorage` cooldown.

2. **Flow B — Mobile Viewport & Layout Integrity (`390×844`)**
   - Load and interact across Screen 1, Screen 2, and Screen 3 at viewport **`390 × 844`**.
   - **Pass criteria:**
     - `document.documentElement.scrollWidth <= window.innerWidth` (zero horizontal overflow) on all 3 screens, including with the live feed open, vehicle picker open, photo preview attached, and Share Card rendered.
     - Every primary interactive control (buttons, chips, FAB, `"It's Working Now"`, share CTAs) meets `>= 48px` tap target height.

3. **Flow C — Lighthouse PWA Installability**
   - Run Lighthouse against the production build (`vite build` + `vite preview` / deployed HTTPS origin).
   - **Pass criteria:**
     - Valid Web App Manifest (`name`, `short_name`, `start_url`, `display: "standalone"`, `theme_color`, `background_color`).
     - Valid `192×192` and `512×512` icons (including maskable icon).
     - Active Workbox service worker registered and controlling the page.
     - App shell renders and allows submitting a queued report (with `"Saved offline — will sync automatically"` badge and rendered Share Card) while network is offline.
