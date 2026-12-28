# Contributing to VoltDown

Thanks for helping improve EV charger accountability in India! Before opening a pull request, please read [`SPEC.md`](./SPEC.md) (product & technical source of truth) and [`AGENTS.md`](./AGENTS.md) (engineering guardrails).

## Workflow

1. **Fork & clone** the repository (`https://github.com/daksh-dev11/volt_down`).
2. **Create a branch** from `main`:
   ```bash
   git checkout -b fix/short-description
   ```
3. **Install dependencies & configure env:**
   ```bash
   npm install
   cp .env.example .env
   ```
4. **Make focused changes** that stay within VoltDown v1 scope (no login/accounts, no paid map SDKs, no SSR frameworks, no unrequested features).
5. **Run verification checks** before committing:
   ```bash
   npx tsc --noEmit
   npm run build
   npx vitest run
   npx playwright test
   ```
6. **Commit cleanly and open a PR** against `main` describing what changed, why, and which checks you ran.

## Testing Rules

- **Unit tests:** `npx vitest run` (`tests/unit/`).
- **End-to-end tests:** `npx playwright test` (`tests/e2e/`).
- Existing tests under `tests/` are locked to the specification. When a test fails, fix the application code — do not delete, skip, or weaken assertions to make it pass. Changes to `tests/` should accompany an approved update to `SPEC.md`.

## Security & Secrets

- **Never commit `.env`, `.env.local`, `.env.*.local`, or any secret keys** (including `service_role` keys, database passwords, or access tokens).
- Only `.env.example` with placeholder values belongs in version control.
- Client code may read **only** `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
- Never add public `UPDATE` or `DELETE` Supabase RLS policies on `reports`, `working_confirmations`, or `storage.objects` (`charger-photos`).
- Check `git status` and `git diff` before pushing to confirm no local config or secrets are staged.

## Reporting Bugs & Suggesting Features

Use the GitHub issue templates:
- [Bug Report](./.github/ISSUE_TEMPLATE/bug_report.md)
- [Feature Request](./.github/ISSUE_TEMPLATE/feature_request.md)
