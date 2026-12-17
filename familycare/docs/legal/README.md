# Legal drafts — NOT legal advice

These files are engineering drafts that describe what the app actually does (taken from `docs/SECURITY-PRIVACY.md` and the schema). They exist so a lawyer can review and finalise them quickly. **Do not publish them as-is.**

Before release:
1. Fill every `[PLACEHOLDER]`.
2. Have a qualified lawyer review them for the jurisdictions you serve (the app has Arabic, French and English users; consider GDPR/UK GDPR, the laws of the countries where families live, and rules for processing health-related information and children's data).
3. Publish them on public HTTPS pages, then set `EXPO_PUBLIC_PRIVACY_URL`, `EXPO_PUBLIC_TERMS_URL` and `EXPO_PUBLIC_SUPPORT_EMAIL` in the build environment. `node scripts/check-release-config.mjs --strict` enforces this for store builds.
4. Use `account-deletion-page.draft.md` as the public "delete your account" page that Google Play requires.
5. Keep the claims in these documents true: do not claim HIPAA compliance, end-to-end encryption, or push/email delivery that does not exist.
