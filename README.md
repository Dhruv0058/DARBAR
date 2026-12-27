# DARBAR

Multi-user catering ledger with private business workspaces. The public landing example is isolated from Supabase. Production business tables start empty.

## Deployment and connection

- Site: https://darbar-crew-event-ledger.focusedgrant256.chatgpt.site/
- Supabase: https://supabase.com/dashboard/project/xcqlmqhlbwwouzesbini
- Test the HTTPS connection and deployed database schema at `/#/connect`. The hosted build includes the project's public key. A publishable key is intended for the browser. Keep privileged keys, passwords, SMS provider secrets and verification codes private.

## Auth provider setup

The database migrations and the `username-sign-in` and `delete-account` Edge Functions are deployed. Confirm email remains required. Configure the Auth Site URL and allowlist the hosted origin, then configure production SMTP and SMS. Enable Phone Auth with **phone confirmations**, and enable phone MFA enrollment and verification. Register an authorized SMS sender and verify delivery to a real +91 number with that provider. The app verifies distinct mobile and MFA challenges. No business records are provisioned until authentication succeeds and the account claims a unique username.

Start with an email and password, open the email confirmation, verify the registered mobile and enroll the SMS factor. Finish the workspace profile, including an optional photo. Returning users can sign in with the registered mobile or the completed profile's username, then verify SMS. Email recovery requires the previously enrolled phone factor before changing the password. The username function uses private server-side resolution and returns only an Auth session after the password is accepted. Business access still requires AAL2.

For a different project, apply migrations in order, deploy both Edge Functions, and set `DARBAR_APP_ORIGIN` to the exact hosted URL. Configure the public URL and publishable key in `.env.local` for a dedicated build. Avoid configuring an unrelated production project for tests.

## Local development and checks

```powershell
npm ci
npm run dev
npm run lint
npm test
npm run build
npx playwright test
```

Use Node 22.18 or later and Microsoft Edge. The isolated Postgres tests cover owner separation, case-insensitive username uniqueness, account cascades, payment retries and money rounding. Browser tests cover public and protected routes, mobile and desktop widths, account forms, an isolated interactive budget, and a generated PDF. Real email, phone OTP, and recovery require the hosted Auth providers.

## Data and devices

Business tables enforce owner and AAL2 policies. Images are private. The browser separates its IndexedDB caches by Supabase project and account. Reconnect, focus and periodic refresh synchronize the same account across devices. Global sign-out revokes refresh tokens. Existing access tokens expire according to the Auth configuration. Account deletion requires AAL2, password confirmation and a typed confirmation. It removes owned images and the Auth identity, with database relationships cascading only for that owner.

## Design asset

`public/palace.avif`, `public/palace.webp`, and matching mobile variants were made with built-in ImageGen and locally optimized. The prompt specified an original wide Rajasthani palace with jharokhas, domes, stairs, gardens and fountain, rendered as a copperplate engraving in Silk, Velvet, Champagne, Marble and Pearl with clear space for the editorial headline.

`public/example-helper-*.webp` are fictional example portraits. The ImageGen prompt specified three different adult Indian catering workers in ivory collared shirts against neutral studio backgrounds. They appear only in the public example.
