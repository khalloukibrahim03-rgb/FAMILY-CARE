# Working rules for FamilyCare

- Scope is fixed: check-in, help requests, family/invitations, family group, notifications, settings. Do not re-add removed features without an explicit decision.
- Database changes go in a new numbered migration under `supabase/migrations/`; never edit an applied migration. Every table needs RLS and a pgTAP test in `supabase/tests/`.
- Cross-family isolation is the core security property; keep `supabase/tests/0001_two_family_isolation.test.sql` passing.
- User-facing strings live in `shared/i18n` (en, ar, fr) — add all three.
- No service-role or secret keys in the app. Never log or report personal data (see `services/monitoring.ts`).
- Verify with `npm run typecheck && npm test` and `npx supabase test db` before declaring work done.
