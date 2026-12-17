# FamilyCare

*Together · Healthier · Happier.* A private space where a family looks out for each other: a daily check-in, simple help requests, and a family group to share moments, comment and react.

## What the app does
- **Daily check-in** — a parent taps "I'm OK"; the family sees who checked in today.
- **Help requests** — "I need something"; a family member claims it and resolves it.
- **Family group** — text and photo posts, comments and reactions, visible only to the family.
- **Family, invitations and roles** — create or join a family, invite by email link, owner/admin/parent/member roles.
- Notifications inbox, settings, account export and deletion, Arabic (RTL) / English / French.

Everything else from earlier prototypes (tasks, medications, appointments, calendar, memory vault, feedback, admin) was removed on purpose to keep the product small and reliable.

## Stack
Expo (React Native, expo-router, TypeScript) · Supabase (Postgres with RLS, Auth, Storage, Edge Functions) · React Query · Zustand · Zod · Jest · pgTAP.

## Quick start
```bash
cp .env.example .env          # already points at the FamilyCare Supabase project
npm install
npm run typecheck && npm test
npm start                     # Expo dev server
```
See `docs/DEVELOPMENT.md` for the first-time cleanup steps, `docs/DATABASE.md` for the schema, `docs/SECURITY-PRIVACY.md` for the security model, `docs/BRAND.md` for the identity, and `docs/legal/` for the legal drafts (lawyer review required).

## Layout
```
app/            screens (expo-router): (auth), onboarding, (app) = dashboard, parent, council, notifications, settings
features/       auth, family, care (check-ins + requests), council (posts), notifications
shared/         theme, i18n (en/ar/fr), UI components, utilities
services/       Supabase client + generated types, monitoring, connectivity, config
supabase/       migrations (baseline), pgTAP tests, Edge Functions (delete-account, export-account)
```

## Before a public release
Supabase Auth dashboard settings (leaked-password protection, redirect URLs, custom SMTP), deploy and configure the two Edge Functions, push notifications, privacy policy and terms, real-device testing with two families, store assets. Details in `docs/DEVELOPMENT.md`.
