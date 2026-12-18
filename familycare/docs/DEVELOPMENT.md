# Development

## First-time setup
1. `npm install`
2. Remove the two packages no longer used (video and voice notes were dropped): `npm uninstall expo-audio expo-video`, then `npm install` to refresh the lockfile.
3. `cp .env.example .env` (the public Supabase URL and publishable key are already filled in).
4. `npm run typecheck && npm test`.

## Commands
`npm start` · `npm run typecheck` · `npm test` · `npm run test:db` (pgTAP, needs the Supabase CLI and Docker) · `npm run export:web`.

## Backend
- Hosted project: the FamilyCare Supabase project (URL in `.env.example`).
- Apply migrations in order from `supabase/migrations/`. The files `0001`–`0004` are a squashed baseline derived from the proven prototype schema; later changes are new numbered files.
- Edge Functions: `delete-account` and `export-account` (`supabase functions deploy <name>`); both need the project's service role available to the function runtime and `verify_jwt` on.
- Auth settings to configure in the dashboard: leaked-password protection, Site URL and Redirect URLs (`familycare://auth/callback`, `familycare://reset-password`), and a custom SMTP server (email confirmation is required).

## Builds
`eas init` once to create the EAS project, then configure `EAS_PROJECT_ID` in the build environment and `eas build -p android --profile preview` / `production`. The Android `production` profile creates an AAB; public Play submission is configured on the `production` track.

The root `.github/workflows/` directory is the only active workflow location because the repository root is not the Expo app root. All app commands run from `familycare/`; do not add duplicate workflows under `familycare/.github/`.

The manually dispatched **Production release gate** requires `confirm_production_deploy=true` before it can change hosted Supabase configuration, apply database migrations, or deploy Edge Functions. Before those changes it runs type checks, tests, and strict release validation. Configure these GitHub Actions secrets first: `SUPABASE_PROJECT_REF`, `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `EAS_PROJECT_ID`, `EXPO_PUBLIC_PRIVACY_URL`, `EXPO_PUBLIC_TERMS_URL`, and `EXPO_PUBLIC_SUPPORT_EMAIL`. Do not put secret values in `.env.example` or commit them.

That workflow only updates the hosted backend; it does not build or submit an app-store release. Store builds and submission still require a separately approved EAS build/release process and real-device validation.

## Brand assets
`assets/` icons were generated from a low-resolution board image; replace them with the original logo files before a store release (see `docs/BRAND.md`).
