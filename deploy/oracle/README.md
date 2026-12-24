# Owner-only API migration to Oracle Cloud

This branch prepares the existing application for an Oracle Cloud VM. It does not create a tenancy, VM, DNS record, database, or live deployment. Keep the current Render service and database until the new service is verified.

## 1. Infrastructure

- Use an available **Always Free** compute shape in the home region; the free allowance and availability are subject to the Oracle console. Ubuntu LTS (ARM64 if using Ampere A1). Configure only resources marked eligible for Always Free, and do not enable a paid plan without deciding on costs.
- Use an SSH key (never publish the private key), an unprivileged service account, and HTTPS with Caddy. Permit SSH only from your own IP where practical, and TCP 80/443 for TLS. Do not expose port 5000 or the database to the public internet. Apply OS updates and install Node.js 22 LTS or later supported by the repo, npm, Git, and Caddy; verify that the chosen architecture can install and execute ffmpeg-static. If necessary, adapt the decoder to a trusted distro FFmpeg package and test with an authorized fixture.
- Create a DNS A record for api.driveplayer.online pointing to the VM. The browser frontend and API **must share the driveplayer.online site** because secure SameSite=Strict media cookies are used across the two origins. The old onrender.com host and an unrelated Vercel preview URL cannot be used for browser media cookies. Route the frontend production custom domain to the Vercel deployment only after the API passes the checks below.

## 2. Preserve the existing account and database

- Identify the actual PostgreSQL provider and take a backup before any migration. If it is an external database (e.g. Neon), reuse its existing connection string only if the new VM can connect securely. Do not create an empty replacement: existing user password hashes, favorites, playlists, and metadata reside there. If the database is Render-internal, a separately authorized export/restore is needed; the existing connection string may not be reachable from Oracle.
- Copy the existing read-only Google Drive service-account key securely (use a single authorized folder; do not share the key or connection string in chat or Git). Keep a separately protected backup of the user's existing custom covers and avatar uploads if available. Old ephemeral disk contents may be unavailable; confirm before cleanup.
- The public historical direct-stream endpoint previously returned a Google service-account access token. The new route is disabled; never re-enable it on a publicly reachable backend. Review active Google service-account permissions and consider key rotation separately if there is evidence of compromise. The new backend uses the private service credential server-side and proxies streaming.

## 3. Deploy the API

Clone the owner-only branch to /opt/driveplayer and install server dependencies as the dedicated unprivileged user:

- Verify Node.js and npm versions, run npm ci --prefix /opt/driveplayer/server and node --test /opt/driveplayer/server/test/ownerAccess.test.js.
- Give the service account read access to source and write access only to needed server directories (custom_covers, uploads). Keep the installed source and deployment configs protected from untrusted modification. Use the systemd template as a starting point; adapt paths if Node.js is installed elsewhere.
- Put the private configuration in /etc/driveplayer/driveplayer.env (root-owned, mode 0600). Do not save real secrets in this repository. Use the existing account username, a new randomly generated signing secret (openssl rand -hex 32), the existing DATABASE_URL, and a private path to the Google credential file accessible only to the service user.

Example (values are placeholders; the existing user's ID is not committed):

    NODE_ENV=production
    HOST=127.0.0.1
    PORT=5000
    OWNER_USERNAME=YOUR_EXISTING_ACCOUNT_USERNAME
    JWT_SECRET=GENERATE_A_FRESH_RANDOM_HEX_SECRET
    DATABASE_URL=YOUR_EXISTING_DATABASE_CONNECTION_STRING
    GOOGLE_APPLICATION_CREDENTIALS=/etc/driveplayer/google-service-account.json
    CLIENT_ORIGINS=https://www.driveplayer.online,https://driveplayer.online
    TRUST_PROXY_HOPS=1

The app fails closed if owner or signing secret is missing. New registration is disabled; the existing user's existing password is used. Previous tokens are deliberately invalidated; sign in again. Do not delete or rename the owner from the web UI. Only the health check and login/denied-registration responses are public. All library/API data and media require owner authentication; media cookies are HttpOnly, Secure, SameSite Strict, and scoped by route to read-only media; API requests require a Bearer token.

Install the Caddyfile and systemd service using the normal OS service manager. Validate Caddy config and TLS; enable the service. Do not open public port 5000. Logs must not include authorization headers, cookies, credentials, or passwords. Review service startup and DB authentication in the private console.

## 4. Verify before cutover

- Root returns HTTP 200 and the expected health text; this is not proof that the database or Drive has connected.
- From a logged-out browser or a test client, files, search, metadata, /api/stream-url, /api/stream, thumbnail, download, covers, uploads, and sync mutation all reject access. New account registration rejects; arbitrary existing users cannot sign in. Use synthetic test IDs, not recordings or real account data.
- Enter the owner's password on the private HTTPS login page (not in chat). Confirm browsing, favorites, playlists, artwork, and a seek/range playback test with the owner's authorized test file. Sign out and repeat logged-out media checks. Validate the cookie over the actual same-site HTTPS domains (local fixture tests cannot establish this).
- Bliss currently has no account-authentication flow and hardcodes the old Render API. Update it to the new origin and add owner login, authorization on catalog/stream/download/artwork requests, and secure local token handling before retiring the old host.

After verification, set VITE_API_URL=https://api.driveplayer.online for Vercel production and deploy the corresponding frontend build (not the old public-API frontend). Smoke test logged out and signed in. Do not delete Render, old DB, or existing data until the owner confirms the cutover. Monitor OCI bandwidth and quota without bypassing free-tier restrictions.
