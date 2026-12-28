# Niché

Private members' app for alumni of 44 boarding schools and 56 universities. iPhone first, Android later.

- **Founder:** start with [`docs/FOUNDER-GUIDE.md`](docs/FOUNDER-GUIDE.md).
- Product brief: [`docs/build-brief.md`](docs/build-brief.md). Final visual design: [`docs/design-update.md`](docs/design-update.md). Plan and decisions: [`docs/V1-plan.md`](docs/V1-plan.md), [`docs/DECISIONS.md`](docs/DECISIONS.md).

## Stack
Expo (React Native, Expo Router, TypeScript) · Supabase (Postgres with row level security, Auth email codes, Storage, Edge Functions, pg_cron, Vault) · Expo Push · EAS Build.

Every privacy rule is enforced in the database (`supabase/migrations`). The app only reads through row level security and writes through checked functions. The rules are proven by pgTAP tests in `supabase/tests/database`.

## One config file
Names, limits, points, level thresholds, timings: [`niche.config.ts`](niche.config.ts). After changing a server value run `npm run config:sync` (it regenerates `supabase/seed.sql`).

## Run it locally
```bash
npm install
cp .env.example .env.local        # then fill in the two values printed by the next command
npx supabase start                # local database, auth, storage (Docker, or --runtime native)
npm run seed:local                # a founder and five test members with sample content
npm run web                       # or: npm run ios (needs a development build)
```
Test-account passwords are written to `.local-accounts.json` (ignored by git). Sign-in emails go to the local Mailpit inbox shown by `npx supabase status`.

## Tests
```bash
npm run test:db            # privacy and rules tests (pgTAP), rolled back after each file
npm run test:integration   # storage and account deletion against the local stack
npm run typecheck && npm run lint
```
GitHub runs all four on every push (`.github/workflows/test.yml`).

## Deploying
- Backend: GitHub → Actions → **Deploy backend**. It runs migrations, config values, functions and Vault secrets.
- Accounts: GitHub → Actions → **Accounts**. It creates the founder or (re)creates the App Review account.
- iPhone: `npx eas-cli@latest build --platform ios --profile production --auto-submit`.

Secrets live only in GitHub, Supabase and Expo settings. See `.env.example` for the variable names. Never commit keys.
