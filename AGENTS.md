# AGENTS.md — VoltDown Agent Governance & Engineering Rules

Read [`SPEC.md`](./SPEC.md) before making any code, schema, test, or deployment change. `SPEC.md` is the single source of truth for product behavior, copy, constants, schemas, and acceptance criteria. Where this file sets stricter guardrails, follow both.

---

## 1. Stack Lock (Non-Negotiable)

Allowed core stack:
- **Build & UI:** Vite + React + TypeScript (`"strict": true`, no `any` escapes) + Tailwind CSS.
- **PWA / Service Worker:** `vite-plugin-pwa` with Workbox (`registerType: "autoUpdate"`).
- **Offline Storage:** `idb-keyval` (IndexedDB outbox queue and report cache).
- **Maps:** Leaflet + OpenStreetMap tiles (`https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`, zero API keys).
- **Backend Client:** `@supabase/supabase-js` v2 (Postgres + Storage bucket `charger-photos`).
- **Testing:** Vitest (`tests/unit/`) and Playwright (`tests/e2e/`).

**Strictly Forbidden:**
- Next.js, Remix, Astro, or any SSR framework.
- Firebase or any alternate BaaS.
- Paid map/geocoding SDKs (Google Maps, Mapbox, Here, TomTom, MapTiler).
- Auth/login libraries or user-account flows (VoltDown v1 has zero accounts).
- Unnecessary state-management bloat (Redux, Zustand, MobX, Jotai, React Query) — use clean React state, context only if needed, and custom hooks.
- Adding scope excluded by `SPEC.md` (route planner, comments/chat, working-charger submission form, ratings/votes).

---

## 2. Locked Test Harness Rule (CRITICAL)

- Unit tests live in `tests/unit/` (Vitest).
- End-to-end tests live in `tests/e2e/` (Playwright).
- Once a test file under `tests/` is written, **you are strictly forbidden from**:
  - modifying it,
  - deleting or renaming it,
  - commenting out assertions or test cases,
  - adding `.skip`, `.only`, `test.fixme`, or conditional early returns, or
  - weakening assertions, tolerances, or viewports
  just to make a failing test pass.
- **When a test fails, fix the application code (`src/` or config), never the test.**
- A file under `tests/` may only be modified if the user explicitly updates `SPEC.md` first and requests the matching test update.
- Never alter Vitest/Playwright configuration to exclude, ignore, or lower thresholds for failing tests under `tests/`.

---

## 3. Security & Offline Rules

### 3.1 Supabase RLS & Credentials
- **Never** add public `UPDATE` or `DELETE` RLS policies on:
  - `public.reports`
  - `public.working_confirmations`
  - `storage.objects` for bucket `charger-photos`
- Allowed public (`anon`, `authenticated`) policies are strictly **`SELECT` and `INSERT` only**. `"It's Working Now"` must always insert an append-only row into `public.working_confirmations`; never mutate `public.reports`.
- **Never** commit `.env`, `.env.local`, `.env.*.local`, or any `service_role` key, DB password, or access token. Keep `.env*` (except `.env.example`) in `.gitignore`.
- Client code may read **only** `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.

### 3.2 Input Validation, Cooldown & Bounds
- Enforce exact parity between UI validation and Postgres `CHECK` constraints defined in `SPEC.md`:
  - `station_name`: trimmed, `1 <= length <= 120`
  - `description`: optional, `length <= 280`
  - `vehicle_model`: trimmed, `1 <= length <= 80`
  - `reasons`: non-empty subset of the 7 locked reason strings
  - `cpo`: exact match to one of the 8 locked CPO display names
  - `latitude ∈ [6.0, 38.0]`, `longitude ∈ [68.0, 98.0]`
- Enforce the 30-second client-side submission cooldown via `localStorage` key `voltdown:last_submit_ts` (`30_000` ms).
- Persist the last selected vehicle (including `"Other"` text) in `localStorage` key `voltdown:last_vehicle`.

### 3.3 Image Compression & Canvas Safety
- Every photo (whether from `"Take Photo"` or `"Upload"`) **must** pass through client-side compression producing:
  - `width <= 1200px` (never upscale),
  - MIME type `image/webp` (fallback `image/jpeg`),
  - file size **`< 256000` bytes (`< 250KB`)**
  **BEFORE** writing to IndexedDB or uploading to Supabase Storage. Reject with an inline error if compression cannot meet `< 250KB`.
- All user-supplied strings rendered onto the HTML5 Share Card `<canvas>` (`1080×1350` PNG) **must** be drawn using `fillText()` only. Never interpolate user text into HTML strings, `innerHTML`, `dangerouslySetInnerHTML`, or SVG `<foreignObject>`.

### 3.4 Offline-First Outbox Integrity
- Store queued writes and cached reads in IndexedDB via `idb-keyval` using the locked keys:
  - `voltdown:pending_reports`
  - `voltdown:pending_confirmations`
  - `voltdown:cached_reports`
- On submit: save optimistically to local state + IndexedDB, render the Screen 3 Share Card immediately with zero blocking spinner, and show `"Saved offline — will sync automatically"` until confirmed synced.
- Auto-drain the outbox on:
  1. `window` `online` event,
  2. app mount, and
  3. immediately after enqueue when `navigator.onLine === true`.
- Guard queue drains with an in-memory mutex and treat Postgres `23505` (duplicate UUID `id`) as already synced (idempotent). Never drop a failed transient item from the queue.
- Cache OpenStreetMap tiles with Workbox `CacheFirst` so visited areas render offline.

---

## 4. UX, Accessibility & API Verification

- **Viewport baseline:** `390×844` px mobile-first. Every screen and interactive state (live feed sheet open, vehicle picker open, photo preview attached, Share Card rendered) must maintain **zero horizontal overflow** (`document.documentElement.scrollWidth <= window.innerWidth`).
- **Tap targets:** Every interactive control (buttons, chips, FAB, toggles, remove buttons, `"It's Working Now"`, share actions) must be at least **`48px × 48px`** (`min-h-12 min-w-12`).
- **Contrast:** Maintain WCAG AA minimum (`>= 4.5:1` body text, `>= 7:1` critical labels and primary CTAs) for bright sunlight legibility.
- **Documentation lookup:** Before writing code against **`vite-plugin-pwa`**, **Leaflet**, or **`@supabase/supabase-js` v2**, use **Context7** to verify current APIs, configuration options, and TypeScript types rather than guessing from stale memory.
- **Runtime cleanliness:** Use **Chrome DevTools** / Playwright to confirm **zero console errors** and zero uncaught page errors across Screen 1, Screen 2, and Screen 3 before declaring any milestone complete.

---

## 5. Autonomy & Workflow (Strict TDD Order)

Execute work in this exact order — do not skip ahead:

1. **Scaffold & Docs Check:** Verify latest APIs via Context7 (`vite-plugin-pwa`, Leaflet, Supabase JS v2). Set up Vite + React + TS strict + Tailwind + `vite-plugin-pwa` + `idb-keyval` + Leaflet + Supabase JS v2.
2. **Write Failing Tests First (Lock Harness):** Author `tests/unit/` (Vitest) and `tests/e2e/` (Playwright) covering `SPEC.md` requirements (exact constants/handles/models, compression `< 250KB` & `<= 1200px`, cooldown, relative timestamps, tweet intent formatting, offline outbox drain/idempotency, Flow A submit + feed + Share Card, Flow B `390×844` zero overflow + `>= 48px` tap targets, Flow C PWA manifest/SW/offline shell). Confirm they fail before implementation.
3. **Implement `src/` & SQL Migration:** Build application code and Supabase SQL schema/RLS migrations matching `SPEC.md` until all tests pass. **Do not touch `tests/`.**
4. **Verification Gate (All Must Pass Cleanly):**
   - `npx tsc --noEmit`
   - `npm run build`
   - `npx vitest run`
   - `npx playwright test` (Flows A, B, and C, asserting zero console errors)
   - Lighthouse PWA installability check against production build (`vite preview` or deployed HTTPS URL)
5. **Deploy & Push:**
   - Ensure no secrets/env files are staged (`git status` / `git diff`).
   - Deploy preview/production to Vercel with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` configured.
   - Commit and push to GitHub only after Step 4 passes with fresh output.
