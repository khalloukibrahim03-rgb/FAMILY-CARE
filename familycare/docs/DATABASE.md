# Database

## Tables (public)
`profiles`, `families`, `family_members` (role + `permissions` jsonb: `viewCheckins`, `viewRequests`), `family_invitations`, `family_posts`, `post_media` (images), `post_comments`, `post_reactions`, `daily_checkins`, `care_requests`, `notifications`, `notification_preferences`, `audit_logs` (server-side, redacted field names only).

## Security model
- RLS on every table; helpers live in the private `app` schema (`is_family_member`, `is_family_admin`, `family_role`, `member_has_permission`, `can_view_post`, `is_platform_admin`).
- Sensitive operations are RPCs: `create_family`, `create_invitation`, `accept_invitation` (the signed-in email must match the invitation), `revoke_invitation`, `toggle_post_reaction`; account deletion helpers are service-role only.
- Guard triggers keep membership, ownership, request status, check-in timestamps, and notification fields consistent.
- Storage: private buckets `family-media` (images up to 10 MB, path `{family_id}/{post_id}/…`) and `avatars`, with policies tied to post and family membership.
- Account lifecycle: `prepare_account_deletion` / `finalize_account_deletion` (ownership must be transferred first).

## Migrations
`0001`–`0004` squash the prototype history minus removed features; `0005` pins a function `search_path`. Add changes as new numbered files; never edit applied ones.

## Tests
`supabase/tests/*.test.sql` (pgTAP). The cross-family isolation test is the most important; keep it green. Run with `npm run test:db`.
