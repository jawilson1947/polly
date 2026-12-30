# Polly

Live audience polling for Microsoft PowerPoint. Participants scan a QR code, answer on their phones, and results update on the presentation screen.

- **App:** Next.js (TypeScript) on Vercel at https://poll-y.com
- **Database:** MySQL (Bluehost dedicated server), accessed through Drizzle ORM
- **Real-time:** Ably

The full development plan is in the claude.ai project "Polly - Interactive polling API for Power Point".

## Getting started (Windows)

Requires Node.js 20.9 or newer (`node -v`).

```powershell
cd C:\polly
npm install
```

### 1. Environment

`.env.local` holds your secrets and is never committed. Compare it with `.env.example` and add any missing keys:

```
MYSQL_PORT=3306
MYSQL_SSL=required
ABLY_API_KEY=
APP_URL=https://poll-y.com
```

`MYSQL_SSL` options:
- `required` (default): encrypted, and the server certificate is verified.
- `required-no-verify`: encrypted, but certificate checks are skipped (use while the server has a self-signed certificate).
- `off`: local development only.

### 2. Check the database connection

```powershell
npm run db:check
```

This prints the MySQL version, whether TLS is in use, and `max_connections`, with warnings for anything that needs fixing on the server.

### 3. Create the tables

```powershell
npm run db:migrate
```

This applies the SQL in `db/migrations` (see `0000_init.sql` to review it first). It's safe to run again; already-applied migrations are skipped.

### 4. Add an encryption key for two-step sign-in

Generate a random key and add it to `.env.local` (and later to Vercel) as `APP_SECRET`:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

Keep it safe. If it changes, everyone's two-step sign-in stops working and has to be set up again.

### 5. Create your platform admin account

```powershell
npm run create-admin
```

This creates `ouc-it@oucsda.org` as the platform owner and asks for a name and password (12+ characters; typing is hidden, and nothing is saved to a file). Run it again any time to reset that password; it also offers to turn off two-step sign-in if you lost your authenticator.

The first time a platform admin signs in, Polly asks them to set up two-step sign-in with an authenticator app (Microsoft Authenticator, Google Authenticator, 1Password, Authy and similar) and shows 10 one-time recovery codes. After that, every sign-in asks for a 6-digit code.

### 6. Run the app

```powershell
npm run dev
```

Open http://localhost:3000/login and sign in. Check http://localhost:3000/api/health. It should return `"db": { "ok": true, "tls": true }`.

Without `SENDGRID_API_KEY`, invitation and reset emails are printed in the terminal running `npm run dev` instead of being sent, so you can copy the links while testing.

## Who can do what

| Role | Where | Can |
|---|---|---|
| Platform admin (you) | `/platform` | Create organizations, invite their first admin, suspend or reactivate organizations; add or remove platform admins and reset their two-step sign-in (**Platform admins** page) |
| Admin | `/admin` | Everything a facilitator can, plus invite users, change roles, remove users |
| Facilitator | `/admin` | Create, edit, duplicate and delete the organization's polls |

An organization always keeps at least one admin, and nobody can change their own role or remove themselves.

## Running a live session

1. Open a poll and click **Start live session**. The console shows a QR code, the join code and the participant counter.
2. Participants scan the QR code (or go to `/j` and type the code). Anonymous polls need no details; other polls ask for a name, or name and email.
3. Click **Start question 1**. Phones show the question and the countdown. Answers update the totals on the console as they arrive, and a participant can change their answer until the question closes.
4. Use **+15 s / +30 s** to add time or **Close now** to stop early. When time runs out, answers lock and the totals stay up until you click **Next question**.
5. **End session** when done. You can still review each question's results from the console.

**Presenter view:** in the console, click **Open presenter view ↗** and drag that window to the projector. Keys (presentation clickers work too): **→ / Space / Page Down** closes voting or opens the next question, **← / Page Up** reopens the previous one, **+** adds 15 seconds, **Q** shows or hides the join screen, **F** goes full screen.

Live updates use Ably (`ABLY_API_KEY`). Without it, phones and the console refresh every 2 to 3 seconds instead.

## PowerPoint add-in

Polly's PowerPoint add-in is a box you insert on a slide (works in PowerPoint for Windows and Mac with Microsoft 365, and PowerPoint for the web).

**Building a deck**
1. Insert → Add-ins → **Polly Live Poll**. Resize the box to fill the slide.
2. Click **Sign in to Polly** (a sign-in window opens; two-step sign-in works there too).
3. Choose the poll and what this slide shows: the **join screen** (QR code, code and counter) or one of the poll's **questions**. Click **Save for this slide**. The choice is saved in the .pptx.
4. Repeat on other slides. A typical deck: one join slide, then one slide per question.

**During the slideshow**
- The first Polly slide starts a session for the poll; every Polly slide in the deck shares it (and a restart within 12 hours reuses it).
- A question **opens automatically** when its slide appears (its timer starts) and **closes when you move on**. Going back reopens it.
- Each Polly slide uses one Ably connection, so a deck with 8 Polly slides uses 8 of the free plan's connections on top of the participants.

**Trying it on your PC before it's on Vercel**
1. Run Polly over HTTPS (Office requires it): `npm run dev:https`. The first time, allow it to install a local certificate.
2. Load `addin/manifest.dev.xml` (it points to `https://localhost:3000`):
   - **PowerPoint for the web:** open a presentation → Insert → Add-ins → My Add-ins → **Upload My Add-in** → choose the file.
   - **Windows:** share a folder (e.g. `C:\polly-addins`), copy the manifest into it, then in PowerPoint: File → Options → Trust Center → Trust Center Settings → Trusted Add-in Catalogs → add `\\YOUR-PC\polly-addins`, tick "Show in Menu", restart PowerPoint → Insert → My Add-ins → **Shared Folder**.
   - **Mac:** copy the manifest to `~/Library/Containers/com.microsoft.Powerpoint/Data/Documents/wef/` (create the `wef` folder if needed), restart PowerPoint → Insert → My Add-ins.

**Deploying to organizations (Microsoft 365 admin)**
1. Make sure Polly is live at `https://poll-y.com` (the add-in loads from there).
2. Check the manifest: `npm run addin:validate` (uses Microsoft's online validator).
3. The organization's Microsoft 365 admin goes to **admin.microsoft.com → Settings → Integrated apps → Upload custom apps**, chooses **Office Add-in**, uploads `addin/manifest.xml`, and picks which users get it. It can take up to 24 hours to appear in PowerPoint (Insert → Add-ins → **Admin Managed**).
4. Admins and facilitators can download the manifest and get these steps, plus a message to forward to their IT department, from **PowerPoint add-in** in the menu (`/admin/addin`). The manifest is served at `https://poll-y.com/addin/manifest.xml`, and admin invitation emails link to both.

**Installing without a Microsoft 365 admin (self-install)**

Admin deployment only reaches people signed in with a work account in that organization. Anyone else can install Polly from the **PowerPoint add-in** page:
- **Windows:** `polly-setup.cmd` (served at `/addin/setup-windows`, built from the manifest by `lib/addin-windows.ts`) registers the add-in for that Windows user. It appears under **Developer Add-ins**. Run it again to remove Polly.
- **Mac:** copy the manifest into PowerPoint's `wef` folder.
- **PowerPoint for the web:** upload the manifest under My Add-ins.
- **No add-in:** start a live session on the website and use the presenter view.

## Billing (Clover Hosted Checkout)

Off until `BILLING_ENABLED=true`. Prices and dates are in `lib/billing-rules.ts`; payments, reminders and suspension are in `lib/billing.ts`.

**Setting it up**
1. Run `npm run db:migrate` **before** deploying the version that adds billing.
2. In Clover, create an Ecommerce API token with integration type **Hosted Checkout**. Set `CLOVER_ENV`, `CLOVER_MERCHANT_ID` and `CLOVER_PRIVATE_KEY`.
3. In Clover's Hosted Checkout settings, add the webhook address `https://<site>/api/clover/webhook` and put its signing secret in `CLOVER_WEBHOOK_SECRET`.
4. Set `CRON_SECRET` to any long random value. Vercel sends it with the daily job.
5. With `BILLING_ENABLED` still off, deploy and use **Platform → Billing → Test Clover** to make a $1 payment, then refund it in Clover. With `CLOVER_ENV=production` that's real money. (With a sandbox merchant, use `CLOVER_ENV=sandbox`. Clover can't reach `localhost` either way.)
6. To go live, set `BILLING_ENABLED=true`. Existing organizations' 30-day trials start that day.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` / `npm start` | Production build / run it |
| `npm run typecheck` | TypeScript check |
| `npm test` | Unit tests (Vitest) |
| `npm run db:check` | Test the MySQL connection and report server settings |
| `npm run db:generate` | Create a new migration after editing `db/schema.ts` |
| `npm run db:migrate` | Apply pending migrations |
| `npm run dev:https` | Start the dev server over HTTPS (needed for the PowerPoint add-in) |
| `npm run addin:validate` | Check `addin/manifest.xml` with Microsoft's validator |
| `npm run create-admin` | Create or reset a platform admin account (and optionally turn off its two-step sign-in) |

## Project layout

```
app/                 Next.js routes (pages + API)
  api/health         Health check (app + database + TLS)
  api/realtime/token Ably token endpoint
db/schema.ts         Database tables (source of truth)
db/migrations/       Generated SQL migrations
lib/                 Database pool, env validation, Ably, tally logic
scripts/             db-check and migrate CLIs
tests/               Unit tests
```

## MySQL server checklist (Bluehost)

Vercel connects from changing IP addresses, so the `polly_admin` account has to accept remote connections from any host. Protect it like this:

```sql
-- Run as a MySQL admin. Replace the password with a long random one.
CREATE USER IF NOT EXISTS 'polly_admin'@'%' IDENTIFIED BY '<long-random-password>' REQUIRE SSL;
ALTER USER 'polly_admin'@'%' REQUIRE SSL;
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, DROP, REFERENCES ON polly.* TO 'polly_admin'@'%';
FLUSH PRIVILEGES;
```

Also:
- Make sure TLS is enabled on the server (`SHOW VARIABLES LIKE 'have_ssl';` should be `YES`). The server is MariaDB 10.11, which needs `ssl_ca`, `ssl_cert` and `ssl_key` set in its config.
- Set `max_connections` to at least 200 in `my.cnf`.
- Add a failed-login lockout (fail2ban on port 3306; MariaDB has no `connection_control` plugin).
- Allow port 3306 through the server firewall.

## Deploying to Vercel

1. Import `jawilson1947/polly` in Vercel (framework: Next.js).
2. Add the variables from `.env.local` under **Settings → Environment Variables**, including `SENDGRID_API_KEY`, `EMAIL_FROM`, `ABLY_API_KEY`, `APP_SECRET`, and (for Sign in with Google) `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. In Google Cloud Console, the OAuth client's Authorized redirect URIs must include `https://poll-y.com/api/auth/google/callback`.
3. Add the domain `poll-y.com` under **Settings → Domains**.
4. The DNS for `poll-y.com` is at GoDaddy. Use the records Vercel shows for the domain, and have `www.poll-y.com` redirect to `poll-y.com`.
5. Keep the old address, `polly.oucsda.org`, on the project as well. Its pages forward to `poll-y.com` (see `next.config.ts`), and add-ins installed before the move still load from it.
