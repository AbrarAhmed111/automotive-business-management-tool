<div align="center">

<a href="https://www.abrarahmed.pro">
  <img src="https://www.abrarahmed.pro/assets/devAbby-fulllogo-glQjQDV1.png" alt="devAbby" width="260" />
</a>

# Auto Business Dashboard

**A private, owner-only dashboard for running a Japan → Tanzania vehicle import business.**

Every vehicle, every yen and every shilling — in one place.

![Next.js](https://img.shields.io/badge/Next.js-16-000?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-38bdf8?logo=tailwindcss&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Supabase%20%7C%20PGlite-336791?logo=postgresql&logoColor=white)

Built by **[devAbby](https://www.abrarahmed.pro)**

</div>

---

## Contents

- [Overview](#overview)
- [Features](#features)
- [Quick start](#quick-start)
- [How the numbers work](#how-the-numbers-work)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Going to production](#going-to-production-supabase--vercel)
- [Security](#security)
- [Backups](#backups)
- [Scripts](#scripts)
- [Credits](#credits)

## Overview

This dashboard replaces the `Automotive_Business_Management_Tracker_Upgraded.xlsx` workbook the owner
used to run the business. Everything the spreadsheet did — and the calculations it got wrong or left
manual — now lives in one fast, responsive web app that only the owner can sign in to.

There is no public site and no customer access. It is a working tool for one business.

The full product spec is in [documents/dealership-platform-claude-spec.md](documents/dealership-platform-claude-spec.md).

## Features

| Area | What you get |
| --- | --- |
| **Dashboard** | Live KPIs for any date range: stock, investment, landed cost, sales, profit, cash in/out, JPY wallet, outstanding balances, charts. |
| **Vehicles** | Full record per vehicle (chassis, make, model, year, colour, mileage, registration), status timeline, photos and documents, landed cost and profit. |
| **Containers** | Freight in any currency, split across vehicles automatically or by manual share %. |
| **Purchases & expenses** | Vehicle and general business expenses, 20 categories, original currency + actual rate kept on every row. |
| **Investments** | PKR → JPY funding with fees, and a running JPY wallet. |
| **Sales & payments** | Reserve, complete or cancel sales; record part payments; balances and paid status update automatically. |
| **Buyers & suppliers** | Contact details, history and outstanding balances. |
| **Needs attention** | Data checks: missing rates, unallocated freight, shares over 100 %, unlinked payments and more. |
| **Reports** | 15 reports, each exportable to CSV or Excel, plus a full backup workbook. |
| **Import Excel** | Bring in the existing tracker with a preview first; safe to re-run. |
| **Audit log** | Every financial change with who, when, and before/after values. |
| **Experience** | Ctrl+K search, quick-create menu, Ctrl+Enter to save, light/dark theme, mobile-friendly layout. |

## Quick start

No Docker, Supabase or database install needed for local use.

```bash
npm install
npm run dev
```

1. Open http://localhost:3000.
2. On first run, create the owner account.
3. Go to **Import Excel** and upload the existing workbook. A preview is shown before anything is saved.

Data is stored in an embedded PostgreSQL database (PGlite) in `.data/`.

> Forgot the local password? Stop the app, then run
> `npm run owner:reset-password -- <email> "<new password>"`.

## How the numbers work

All calculations live in SQL views (`supabase/migrations/20261130000003_views.sql`), so the dashboard,
tables, detail pages, reports and exports always agree.

- **Exact rates.** Every amount keeps its original currency, amount and the actual rate used. The TZS
  value is a stored generated column, so changing default rates in Settings never changes old records.
- **Landed cost** = purchase cost + allocated container freight + vehicle expenses.
- **Freight split**: vehicles with a share % get that share; the rest split the remainder equally.
- **Counted sale** = price − discount, for *completed* sales only (reserved or cancelled count as 0).
- **Profit** = counted sale − selling expenses − landed cost.
- **Paid status** of purchases, expenses and freight comes from linked payments, compared in the record's
  own currency, so exchange-rate differences never leave fake balances.
- **JPY wallet** = net JPY from investments − JPY paid out.
- General business expenses are never part of landed cost.

## Tech stack

| Layer | Tools |
| --- | --- |
| Framework | Next.js 16 (App Router, Server Components, Server Actions), React 19, TypeScript |
| UI | Tailwind CSS 4, shadcn/ui (Radix), TanStack Table, Recharts, cmdk, Sonner |
| Forms & validation | React Hook Form, Zod |
| Money & dates | decimal.js, date-fns |
| Data | PostgreSQL — Supabase in production, PGlite locally |
| Files | ExcelJS for import/export; private document storage |
| Auth | Supabase Auth in production; local password + signed session cookie in local mode |
| Tests | Vitest (runs the real migrations in memory) |

## Project structure

```
src/
  app/
    (auth)/          login, first-run setup, password reset
    (app)/           dashboard, vehicles, containers, purchases, expenses, investments,
                     sales, payments, buyers, suppliers, reports, import, settings, audit log
    api/             document upload/download, CSV/Excel exports
  components/        layout, forms, data table, dashboard charts, detail panels
  lib/
    actions/         server actions (all mutations, owner-only)
    auth/            session handling (local + Supabase)
    data/            read queries
    db/              database driver + migration runner
    reports.ts       report definitions
    import.ts        Excel import
    export.ts        CSV / Excel export
supabase/migrations/ schema, seed lists, calculation views, RLS
tests/               calculation and validation tests
```

## Going to production (Supabase + Vercel)

The app needs only the Supabase project URL and publishable key. The server reaches the database
through the Supabase API using the signed-in owner's session, so Row Level Security applies to every
query and no database password or secret key is stored in the app.

1. **Create the database (once):** open Supabase → **SQL Editor** → New query, paste the whole of
   [`supabase/setup.sql`](supabase/setup.sql) and click **Run**.
2. **Create the owner login:** Authentication → Users → **Add user** → *Create new user*, tick
   **Auto Confirm User**. The first user who signs in becomes the owner.
3. **Close sign-ups:** Authentication → Sign In / Providers → Email → turn off **Allow new users to sign up**.
4. **Environment variables** (locally in `.env.local`, and in Vercel → Settings → Environment Variables):
   ```env
   AUTH_PROVIDER=supabase
   NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   NEXT_PUBLIC_SITE_URL=https://your-domain
   ```
5. Add `https://your-domain/auth/callback` to Authentication → URL Configuration → Redirect URLs (password reset).
6. Deploy, sign in, and import the Excel workbook from **Import Excel**.

Optional: with `DATABASE_URL` (Postgres connection string) set, the server connects directly instead,
and `npm run db:migrate` / `npm run move-to-supabase` become available.

**Start from an empty book:** run [`supabase/reset-data.sql`](supabase/reset-data.sql) in the SQL Editor. It deletes every
vehicle, container, purchase, expense, investment, sale, payment, buyer, supplier and the audit log (cannot be undone) and
keeps the login, settings and lists. Empty the `documents` Storage bucket by hand for uploaded files.

After changing anything in `supabase/migrations`, regenerate `supabase/setup.sql` and run the new part in the SQL Editor.

## Security

- Every page, server action and API route checks the session on the server; changes require the owner role.
- Row Level Security is on for every table. The app talks to the database only from the server.
- Documents are stored privately (local folder or private Supabase bucket) and served only to the signed-in
  owner. File types are checked by content, not by extension.
- Every financial change is written to an append-only audit log.
- Records are archived, never hard-deleted.

## Backups

- **Local:** the app keeps `.data/pglite-snapshot.tar.gz`, a consistent copy written about 15 seconds after
  each change. If the database folder is damaged (for example, the app was force-killed mid-write), the
  snapshot is restored automatically on the next start and the damaged folder is kept as
  `.data/pglite-broken-*`. Still back up the `.data/` folder, or download **Settings → Backup → workbook** weekly.
- **Supabase:** enable daily backups / PITR, and keep a weekly workbook export somewhere separate.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the app in development |
| `npm run build && npm start` | Production build and server |
| `npm run check` | Typecheck, lint and tests |
| `npm test` | Calculation and validation tests |
| `npm run db:migrate` | Apply migrations to `DATABASE_URL` |
| `npm run owner:reset-password -- <email> "<password>"` | Local mode: reset the owner password (stop the app first) |

## Notes

- `_legacy-template/` holds the original template files that were replaced. It is ignored by git and can be deleted.
- This is an operational tracker, not a statutory accounting or tax system. Confirm tax and duty treatment
  with an accountant.

## Credits

<div align="center">

<a href="https://www.abrarahmed.pro">
  <img src="https://www.abrarahmed.pro/assets/devAbby-fulllogo-glQjQDV1.png" alt="devAbby" width="180" />
</a>

Designed and built by **[devAbby](https://www.abrarahmed.pro)**.

© 2026 devAbby. All rights reserved.

</div>
