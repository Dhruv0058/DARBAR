# DARBAR

Multi-user catering ledger with private business workspaces. The public landing example is isolated from Supabase. Production business tables start empty.

## Deployment and connection

- Site: https://darbar-crew-event-ledger.focusedgrant256.chatgpt.site/
- Supabase: https://supabase.com/dashboard/project/xcqlmqhlbwwouzesbini
- Test the HTTPS connection and deployed database schema at `/#/connect`. The hosted build includes the project's public key. Keep service-role keys, OAuth client secrets, management tokens and SMTP credentials private.

## Auth provider setup

Use Google or verified email/password to sign in. No mobile verification or MFA is required by DARBAR. The profile is provisioned atomically after the first verified sign-in. Google users supply missing business details before opening Palaces. Previous Auth IDs, profile usernames and business records are preserved.

For the hosted DARBAR project:

- Set the Auth Site URL to `https://darbar-crew-event-ledger.focusedgrant256.chatgpt.site` (no trailing slash for these templates). Allowlist that origin's exact `/?auth=callback` and `/?auth=recovery` URLs. Keep email confirmations enabled and Phone Auth and Phone MFA disabled.
- Create a Google **Web application** OAuth client. Set its authorized JavaScript origin to the live Site origin and its authorized redirect URI to `https://xcqlmqhlbwwouzesbini.supabase.co/auth/v1/callback`. Add its client ID and secret only to the hosted Supabase Google provider configuration. Enable Google after setting the consent screen and authorized testers or publishing the consent screen.
- Configure an authorized sender and production SMTP in Supabase, check the auth email rate limit, and install `supabase/templates/confirmation.html` and `recovery.html` in hosted Auth. Their app links redeem a short-lived Supabase token after a deliberate Continue action. The default Supabase templates also work on the browser that holds the PKCE verifier when the redirect allowlist is correct.
- The local Supabase configuration does not apply to the hosted project automatically. `node scripts/configure-production-auth.mjs` applies and reads back the hosted settings if the private environment variables listed by the script are present. Use a scoped Management API token with auth configuration read/write access. Never paste provider secrets into a browser form on DARBAR, into chat, or into Git.

## Local development and checks

```powershell
npm ci
npm run dev
npm run lint
npm test
npm run build
npx playwright test
```

Use Node 22.18 or later and Microsoft Edge. The isolated Postgres tests cover owner separation, verified-email access without MFA, idempotent profile creation, account cascades, payment retries and money rounding. Browser tests cover public and protected routes, viewport sizes, signup and OAuth request construction, expired recovery links, and a generated PDF. Browser request interception tests do not prove external delivery or successful Google identity exchange.

## Data and devices

Business tables and private image storage enforce verified-email ownership policies. The browser separates its IndexedDB caches by Supabase project and account. Reconnect, focus and periodic refresh synchronize the same account across devices. Navigations try the network first, Auth callback URLs are never cached, and the precached shell is available offline. Global sign-out revokes refresh tokens. Account deletion requires a verified email session, password reauthentication and a typed confirmation. Google-only users can establish a password through the recovery link before deleting their account. Deletion removes owned images and the Auth identity, with database relationships cascading only for that owner.

## Design asset

`public/palace.avif`, `public/palace.webp`, and matching mobile variants were made with built-in ImageGen and locally optimized. The prompt specified an original wide Rajasthani palace with jharokhas, domes, stairs, gardens and fountain, rendered as a copperplate engraving in Silk, Velvet, Champagne, Marble and Pearl with clear space for the editorial headline.

`public/example-helper-*.webp` are fictional example portraits. The ImageGen prompt specified three different adult Indian catering workers in ivory collared shirts against neutral studio backgrounds. They appear only in the public example.
