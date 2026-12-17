# Security and privacy

## Principles
- Private by default: all data belongs to a family and is visible only to its members; platform administrators (when any exist) see nothing about family content.
- Authorization is enforced in the database (RLS + RPCs), not only in the app.
- Minimal data: no advertising or analytics SDKs; no medical data is collected; error reports are scrubbed of emails, ids and tokens.
- Not a medical device, not an emergency service, and no HIPAA claim.

## What is stored
Account (email, name, language), family membership and roles, check-ins, help requests, posts, comments, reactions, photos (private Storage), in-app notifications and preferences, redacted audit entries.

## Controls
- Passwords handled by Supabase Auth; sessions in platform secure storage.
- Invitation tokens stored only as hashes; acceptance requires the invited email.
- Private Storage buckets with membership-based policies; media is served through short-lived signed URLs.
- Account export (structured data and file paths) and deletion (owner must transfer or delete the family first) via Edge Functions.
- Offline and crash handling never include family content.

## Open items before a public release
Leaked-password protection and SMTP in the Supabase dashboard, deploying the Edge Functions with their secrets, privacy policy and terms (`docs/legal/`), push notifications design (what is shown on lock screens), and a lawyer's review for the target jurisdictions, including children's data.
