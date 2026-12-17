# Architecture

- **UI (`app/`)** — expo-router screens. `(app)/_layout` guards sessions/family membership and shows the bottom bar (Home, Family, +, Alerts, More) on main screens.
- **Features (`features/*`)** — each has `api.ts` (Supabase calls), `hooks.ts` (React Query), `schemas.ts` (Zod) and tests. Components never call Supabase directly.
- **Shared (`shared/`)** — theme tokens, i18n (en/ar/fr, RTL handled in `shared/i18n/direction.ts`), UI kit (`Card`, `Button`, `Pill`, `IconTile`, `BottomNav`, `ErrorBoundary`, `OfflineBanner`), utilities.
- **Services (`services/`)** — Supabase client, generated types, `monitoring.ts` (vendor-neutral error reporting with PII scrubbing), `connectivity.ts` (offline banner), `legal.ts` (policy links).
- **Backend (`supabase/`)** — Postgres schema with RLS, RPCs for sensitive operations (create family, invitations, reactions, account lifecycle), private Storage buckets, two Edge Functions.

Principles: server-enforced authorization (RLS first, UI second), deny by default, small surface area, strings in three languages.
