# Polly

Live audience polling for Microsoft PowerPoint. Participants scan a QR code, answer on their phones, and results update on the presentation screen.

- **App:** Next.js (TypeScript) on Vercel at https://polly.oucsda.org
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
APP_URL=https://polly.oucsda.org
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

### 4. Run the app

```powershell
npm run dev
```

Open http://localhost:3000. Check http://localhost:3000/api/health. It should return `"db": { "ok": true, "tls": true }`.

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
2. Add the variables from `.env.local` under **Settings → Environment Variables**.
3. Add the domain `polly.oucsda.org` under **Settings → Domains**.
4. In Cloudflare DNS, add `CNAME polly → cname.vercel-dns.com` with the proxy **off** (grey cloud).
