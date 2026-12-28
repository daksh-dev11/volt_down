# VoltDown

Offline-first PWA for India's EV drivers to report broken chargers, confirm restored stations, and share instant accountability cards.

**Live app:** https://volt-down.vercel.app

## Features

- **Map & Live Feed:** Interactive OpenStreetMap view and newest-first feed scoped to India, with append-only `"It's Working Now"` confirmations.
- **1-Screen Reporting:** Capture GPS (or manual pin override), station name, Indian CPO, failure reasons, EV model, optional compressed photo (`< 250KB`, `<= 1200px`), and short note.
- **Instant Share Card:** Generates a `1080×1350` PNG card 100% client-side on HTML5 `<canvas>` with one-tap sharing to X (with CPO handle mention) or WhatsApp / download.
- **Offline-First Outbox:** Queues reports, compressed photos, and confirmations in IndexedDB (`idb-keyval`) and auto-syncs when connectivity returns.

## Tech Stack

- **Frontend:** `Vite`, `React`, `TypeScript` (strict), `Tailwind CSS`
- **PWA & Offline:** `vite-plugin-pwa` (Workbox), `idb-keyval` (IndexedDB)
- **Maps:** `Leaflet/OSM` (zero API keys)
- **Backend:** `Supabase` (Postgres + Storage bucket `charger-photos`)
- **Testing:** `Vitest`, `Playwright`

## Quickstart (under 2 mins)

```bash
npm install
cp .env.example .env   # PowerShell: Copy-Item .env.example .env
npm run dev
```

Fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env` using your Supabase project values (schema and RLS policies live in [`supabase/migrations/001_initial_schema.sql`](./supabase/migrations/001_initial_schema.sql)). Without Supabase credentials, the app still runs cleanly in local/offline mode via IndexedDB.

## Architecture

See [ARCHITECTURE.md](./ARCHITECTURE.md) for hosting topology, offline sync flow, security boundaries, and known limitations.

## Open Roadmap & Contribution Areas

1. **`source` badge + Reddit cron ingester:** Tag reports by origin (direct driver submission vs. curated community feeds) and add a scheduled ingester for EV outage posts.
2. **GPS fallback quick-picker:** Add a fast city/hub selector or draggable pin fallback when browser geolocation is denied or times out.
3. **Query pagination:** Replace the current 150-report fetch cap with cursor/keyset pagination for the live feed and map history.
4. **Indian EV models & CPO handles:** Keep the EV catalog and CPO X-handle registry current (coordinated with the matching Postgres `CHECK` constraints).

## Privacy & Security

- **Zero login / zero accounts:** No sign-up, authentication, cookies, or user profiles.
- **No PII collected:** Reports contain only station metadata, charger coordinates (bounded to India), EV model, failure reasons, optional note, and optional compressed photo.
- **Strict insert-only RLS:** Public Supabase policies allow **`SELECT` and `INSERT` only** on `reports`, `working_confirmations`, and the `charger-photos` storage bucket. There are no public `UPDATE` or `DELETE` policies.
- **Client-side safety:** User text rendered onto the Share Card `<canvas>` uses `fillText()` only, and client code reads only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for development workflow, test commands, and security guidelines. Product behavior and constraints are documented in [SPEC.md](./SPEC.md).

## License

[MIT](./LICENSE) — © 2026 VoltDown Contributors
