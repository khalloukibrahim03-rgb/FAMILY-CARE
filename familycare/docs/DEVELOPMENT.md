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
`eas init` once (creates the EAS project and links `extra.eas.projectId`), then `eas build -p android --profile preview` / `production`. `node scripts/check-release-config.mjs --strict` also requires the legal URLs and support email in the environment.

## Brand assets
`assets/` icons were generated from a low-resolution board image; replace them with the original logo files before a store release (see `docs/BRAND.md`).
