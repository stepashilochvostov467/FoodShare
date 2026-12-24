# FoodShare

FoodShare helps customers reserve surplus food boxes from local cafes, bakeries, and shops. The site includes customer, partner, and administrator accounts. Purchases require a customer account. The payment screen is a test stub and does not charge money.

The repository includes the Next.js site, PostgreSQL schema and migrations, database setup scripts, and starting records. Database structure changes are versioned in `site/prisma/migrations/`.

## Run on Windows

Requirements: Node.js, npm, and PostgreSQL 15 installed in `C:\Program Files\PostgreSQL\15`.

From the repository root, prepare the local database and administrator account:

```powershell
.\setup-local.ps1
```

Start the site:

```powershell
Set-Location site
npm run dev
```

Open `http://localhost:3000`. To open the site from a phone on the same Wi-Fi network, use the computer's IPv4 address and port `3000`.

The setup script creates a local `.env`, a PostgreSQL cluster on `127.0.0.1:5433`, applies all migrations, and creates the local administrator and starting venue records. Login details are written to ignored `*.local.txt` files on that computer.

## Manual setup

Create a PostgreSQL database and user, then copy `site/.env.example` to `site/.env` and set `DATABASE_URL`.

```sh
cd site
npm ci
npx prisma generate
npx prisma migrate deploy
node --env-file=.env prisma/admin.mjs
node --env-file=.env prisma/showcase.mjs
npm run dev
```

The Prisma schema is in `site/prisma/schema.prisma`. Migrations are applied by `prisma migrate deploy`; starting venue records are created by `prisma/showcase.mjs`.

## Build

```sh
cd site
npm run build
npm run start
```
