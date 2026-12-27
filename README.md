# DARBAR

Multi-user catering ledger with private business workspaces. The public landing example is isolated from Supabase. Production business tables start empty.

## Deployment and connection

- Site: https://darbar-crew-event-ledger.focusedgrant256.chatgpt.site/
- Supabase: https://supabase.com/dashboard/project/xcqlmqhlbwwouzesbini
- Test the HTTPS connection and deployed database schema at `/#/connect`. The hosted build includes the project's public key. A publishable key is intended for the browser. Keep privileged keys, passwords, SMS provider secrets and verification codes private.

## Auth provider setup

The database migrations and the `username-sign-in` and `delete-account` Edge Functions are deployed. Configure the Auth Site URL and allowlist the hosted origin. In the **hosted** Auth email templates, replace Confirm signup, Reset password and Magic Link/OTP with the corresponding files in `supabase/templates`. Each uses `{{ .Token }}` and has no confirmation link. The local CLI configuration does not update hosted settings. If Supabase locks template editing on the current plan, configure custom SMTP or use an authorized Send Email hook. Confirm email should stay enabled.

Choose either Email or SMS for account confirmation and enter the code in DARBAR. A second SMS code is optional: users who confirm by email can secure the workspace with an authenticator app. Enable TOTP enrollment and verification in Supabase. For SMS, configure a delivery provider, enable Phone Auth with **phone confirmations**, and enable Phone MFA if offered. Test real delivery with an authorized number before advertising SMS support. The form accepts the latest OTP after resending; old links are not part of this flow.

Returning users can sign in with their registered email, mobile, or completed profile username, then use their enrolled security factor. Recovery accepts an email or SMS code in DARBAR and also requires the previously enrolled factor before a password change. The username function resolves accounts on the server and returns an Auth session only after the password is accepted. Business access still requires AAL2.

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
