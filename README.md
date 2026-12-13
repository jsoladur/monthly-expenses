<p align="center">
  <a href="https://github.com/jsoladur/monthly-expenses/actions"><img alt="Build Status" src="https://github.com/jsoladur/monthly-expenses/actions/workflows/main.yml/badge.svg"></a>
  <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/"><img alt="License: CC BY-NC-SA 4.0" src="https://img.shields.io/badge/License-CC%20BY--NC--SA%204.0-lightgrey.svg"></a>
  <br>
  <a href="https://nodejs.org/"><img alt="Node.js Version" src="https://img.shields.io/badge/node-22%2B-339933.svg"></a>
  <a href="https://nextjs.org/"><img alt="Next.js" src="https://img.shields.io/badge/Next.js-16-black.svg"></a>
  <a href="https://www.typescriptlang.org/"><img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178C6.svg"></a>
  <a href="https://pnpm.io/"><img alt="pnpm" src="https://img.shields.io/badge/pnpm-11-F69220.svg"></a>
  <a href="https://eslint.org/"><img alt="ESLint" src="https://img.shields.io/badge/eslint-9-4B32C3.svg"></a>
</p>

# Monthly Expenses

A self-hosted Progressive Web App for planning and tracking your money **one calendar month at a time**. When you create a month, your fixed expenses and spending budgets are copied into it, so from day one you can see how much will be **left over** once everything already committed is paid. Then you record what you actually spend as it happens.

It looks and feels like an iOS app (San Francisco font, grouped lists, bottom sheets, Liquid Glass tab bar), works on phone and desktop, and is in English and Spanish. Every account has a private workspace that can be turned into a shared one for the household.

Product, architecture and implementation docs live in [`docs/README.md`](docs/README.md).

---

## How this was built

This repository is a **vibe-coding** experiment. Almost all of it (code, tests and documentation) was written by AI coding agents. Over the months we have switched between several agents, depending on the subscriptions we had at the time, to try out different approaches to harness engineering: how specs, rules and workflows steer an agent.

A human set the non-negotiables (the [PRD](docs/prds/GLOBAL.md), the [architecture ADRs](docs/architecture/ARCHITECTURE.md), integer-cents money rules and workspace isolation), split the work into use cases and reviewed every slice. The same written contract ([`AGENTS.md`](AGENTS.md) and [`docs/`](docs/README.md)) is what every agent works from. The goal is to see how far a tightly specified personal product can go when an engineer pairs with agents, not to hide that LLMs wrote large parts of the tree.

---

## ⚠️ Disclaimer

> **This app is a personal bookkeeping tool, not financial advice.**
> You are responsible for your own numbers, backups, hosting and Google OAuth setup. The author is not responsible for data loss, misconfigured deployments, or decisions you make from the totals on screen.

---

## How it works

1. **Set up your catalogs once:** expense and income categories, fixed expenses (rent, loans, subscriptions) and estimated budgets (groceries, fuel), and yearly reminders (car tax, insurance).
2. **Create a month** when you need it. Fixed expenses and budgets that apply to that month are copied into it **once**. Nothing is created automatically and nothing rolls over.
3. **Record as you go:** incomes and actual expense tickets. Paying a fixed expense moves it from *reserved* to *actual* with one tap.
4. **Watch the left over:** `incomes − (actuals + what is still reserved)`. It is right from the day the month is created, not only at the end.

---

## Features

### The month
- **Left over at a glance:** income, actuals, reserved and total expenses, with warnings (overspent budgets, unpaid fixed expenses, past months) and the yearly reminders due this month.
- **Actual expenses:** add tickets from a bottom sheet with name suggestions from your history. Type `12.50+3.20` to add several amounts into one ticket. Edit, delete, or move a ticket to another month.
- **Reserved money:** committed fixed expenses and estimated budgets. *Pass to actual* turns a fixed expense into a ticket (undo while the ticket is untouched); an estimated leftover can be passed to a later month of the same year. One-off expenses can be reserved for a single month.
- **Quick filter:** type part of a name, a note or an amount to narrow a long ticket list, with the count and total of what matches.
- **Review:** possible duplicate tickets (same amount and same category or name) to delete or mark as "not a duplicate", and the estimate check, which compares each budget with the tickets already recorded in that category so you can release what you have probably already spent.
- **Month stats:** expenses by category (chart and table), with the tickets behind each category.
- **Swipe** a row to reveal its actions; confirmations are iOS action sheets.
- Past months stay editable (with a warning); a month can be deleted.

### Fixed expenses, categories and annuals
- **Fixed expenses:** committed (rent, loans) or estimated (budgets). Choose the months they apply to, and a **last payment month** for loans and instalments; the template switches off by itself after it. Changes can be **aligned with months already created** after you confirm. Templates are deactivated or deleted for good.
- **Categories** for expenses and incomes, with icons and colours. Mark a category as **savings** (pension, index funds) so it reduces what is left over without counting as spending. Categories are deactivated, never lost, so old tickets keep their label.
- **Annuals:** yearly reminders that appear in the matching month and show when they are already added. They never create money rows on their own.

### Insights
- **Stats** across years: Overview (income vs spend, savings rate), Trends (rolling category charts), Inflation (what drove the latest change), Expenses and Incomes per year. Filters for period, granularity, like-for-like comparison, and treating what is still reserved as spent.
- **Search** tickets across all years by name or notes.
- **History** of every year and month.
- **Excel export** of all months, whole years or chosen months, as a multi-sheet `.xlsx` whose totals are real Excel formulas.

### Workspaces
- **Private by default.** With only your own workspace the app looks exactly like a single-user app.
- **Shared workspaces:** convert your private workspace, or create a new one, and add other allowlisted users who have signed in once:

  | Role | Can do |
  | --- | --- |
  | Reader | See every screen and report. Change nothing. |
  | Editor | Create months, categories and expenses. Edit and delete only the expenses they added. |
  | Admin | Everything except deleting the workspace and transferring ownership. Manages members, except the Owner. |
  | Owner | Everything, including deleting the workspace and offering it to a member. |

- **Ownership transfer:** the Owner offers the workspace to a member, who accepts; the former Owner becomes an Admin.
- **Switching:** the selected workspace applies to every section. Users outside a workspace cannot see that it exists.

### Everything else
- **Google sign-in** limited to an email allowlist (`ALLOWED_EMAILS`).
- **English and Spanish,** month names from the locale; amounts are always typed as `1234.56`.
- **Currency** and **theme** (auto, light, dark) per profile.
- **Installable PWA** (online only, no offline sync).

---

## Screenshots

Taken with the fake household in [`docs/database/seed-ui-evaluation.sql`](docs/database/seed-ui-evaluation.sql) (2018 to September 2026, deliberately exaggerated amounts), not real data.

### iPhone

| Home | Month | Expense tickets | Edit sheet |
| :---: | :---: | :---: | :---: |
| <img src="docs/images/home.png" alt="Home: list of created months, Export and Create month" width="200"> | <img src="docs/images/month-workspace.png" alt="Month: left over, income, actuals, reserved and total expenses" width="200"> | <img src="docs/images/month-list.png" alt="Month: actual expense tickets with edit, move and delete" width="200"> | <img src="docs/images/month-edit-sheet.png" alt="Editing a ticket in a bottom sheet" width="200"> |

| Estimate check | Month stats | Stats | Stats charts |
| :---: | :---: | :---: | :---: |
| <img src="docs/images/month-review.png" alt="Estimate check: budget compared with recorded tickets" width="200"> | <img src="docs/images/month-stats.png" alt="Month stats: expenses by category" width="200"> | <img src="docs/images/stats.png" alt="Stats: tabs and filters" width="200"> | <img src="docs/images/stats-overview.png" alt="Stats: savings rate and income vs actual spend chart" width="200"> |

| Fixed expenses | Categories | Annuals | Search |
| :---: | :---: | :---: | :---: |
| <img src="docs/images/fixed.png" alt="Fixed expenses: total and committed templates" width="200"> | <img src="docs/images/categories.png" alt="Expense categories with savings toggle" width="200"> | <img src="docs/images/annuals.png" alt="Annuals: yearly reminders by month" width="200"> | <img src="docs/images/search.png" alt="Search results grouped by month" width="200"> |

| Stats trends | Settings | Dark month | Dark stats |
| :---: | :---: | :---: | :---: |
| <img src="docs/images/stats-trends.png" alt="Stats: notes and highlights" width="200"> | <img src="docs/images/settings.png" alt="Profile settings: currency, theme and workspaces" width="200"> | <img src="docs/images/month-workspace-dark.png" alt="Month in dark mode" width="200"> | <img src="docs/images/stats-dark.png" alt="Stats in dark mode" width="200"> |

### Desktop

<p align="center">
  <img src="docs/images/month-workspace-desktop.png" alt="Desktop month: sidebar, left over and summary" width="720">
</p>

<p align="center">
  <img src="docs/images/stats-desktop.png" alt="Desktop Stats: filters and KPI cards" width="360">
  &nbsp;
  <img src="docs/images/home-desktop.png" alt="Desktop Home: created months" width="360">
</p>

---

## Architecture Overview

One Next.js app is the UI and the backend (BFF). PostgreSQL is the only datastore. Google is the only identity provider.

```mermaid
flowchart LR
    subgraph Client["User device"]
        PWA["Installed PWA / Browser<br/>(online only)"]
    end

    subgraph Server["Host"]
        APP["Next.js app<br/>RSC + server actions + Auth.js"]
        DB[("PostgreSQL 16<br/>workspace-scoped rows")]
        APP -->|"SQL (Drizzle)"| DB
    end

    GOOGLE["Google Accounts<br/>(OIDC)"]

    PWA -->|"HTTPS + httpOnly session cookie"| APP
    APP -->|"OIDC code exchange (server-side)"| GOOGLE
```

Layering: React Server Components for reads; thin server actions (Zod → service → revalidate); services own domain rules and transactions; repositories are the only place SQL lives, and every tenant function takes `workspaceId` first. Services receive a membership-checked access object, so role rules cannot be skipped.

```mermaid
flowchart TD
    RSC["Server Components (reads)"] --> SVC
    ACT["Server Actions"] --> ZOD["Zod"]
    ZOD --> SVC["Services — domain rules"]
    SVC --> REPO["Repositories (Drizzle, workspaceId first)"]
    REPO --> DB[("PostgreSQL")]
```

Stack: Next.js 16 (App Router) · React 19 · Auth.js v5 · PostgreSQL 16 · Drizzle · Tailwind CSS 4 + shadcn/ui · Liquid Glass components · next-intl · Serwist · Recharts · ExcelJS · Vitest + Playwright.

---

## Installation

### Prerequisites
- Node.js 22+ (Docker image uses `22.15.0`)
- [pnpm](https://pnpm.io) 11.22.0 (`packageManager` in `package.json`)
- PostgreSQL 16 (or Docker, for the bundled `db` service)
- A Google OAuth **web** client

### Clone the repository
```sh
git clone https://github.com/jsoladur/monthly-expenses.git
cd monthly-expenses
```

### Install dependencies
```sh
pnpm install
```

### Environment setup
```sh
cp .env.example .env
```

Fill in at least `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, and `ALLOWED_EMAILS`. For `pnpm dev` on the host, point `DATABASE_URL` at localhost (the example hostname `db` is for Compose-internal networking).

---

## Usage

### Local development
Start Postgres (Compose currently ships the `db` service; the `app` service is commented out so the Next.js process runs on the host):

```sh
docker compose up -d db
pnpm dev
```

`pnpm dev` runs Drizzle migrations, then Next.js on [http://localhost:3000](http://localhost:3000).

Google redirect URI to register: `http://localhost:3000/api/auth/callback/google`.

### Tests and checks
```sh
pnpm test:unit      # Vitest unit specs (no database)
pnpm test           # unit + integration (integration skips if Postgres is unreachable)
pnpm test:e2e       # Playwright (needs the app running)
pnpm typecheck
pnpm lint
```

### Docker image
Every release is published on Docker Hub as `jsoladur/monthly-expenses:<version>` and `latest` (beta builds get only their own tag, never `latest`). The image is self-contained (no Compose, no bundled Postgres) and runs the database migrations on every start.

```sh
docker run -d --name expenses -p 3000:3000 \
  -e DATABASE_URL=postgres://user:pass@db.example.com:5432/expenses \
  -e AUTH_SECRET="$(openssl rand -base64 32)" \
  -e AUTH_GOOGLE_ID=... \
  -e AUTH_GOOGLE_SECRET=... \
  -e ALLOWED_EMAILS=you@example.com \
  -e AUTH_URL=https://expenses.example.com \
  -e NEXT_PUBLIC_APP_URL=https://expenses.example.com \
  jsoladur/monthly-expenses:latest
```

To run migrations only:

```sh
docker run --rm jsoladur/monthly-expenses:latest node scripts/migrate.mjs
```

---

## Configuration

Configuration is environment variables. See [`.env.example`](.env.example).

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres 16 connection string |
| `AUTH_SECRET` | Auth.js session encryption (`npx auth secret`) |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | Google OAuth web client |
| `ALLOWED_EMAILS` | Comma-separated allowlist (trim + lowercase) |
| `NEXT_PUBLIC_APP_URL` | Public URL of the app |
| `AUTH_URL` | Auth.js base URL; must match `NEXT_PUBLIC_APP_URL` behind a reverse proxy |
| `POSTGRES_DB` / `POSTGRES_USER` / `DB_PASSWORD` | Local Compose `db` service only |

OAuth callback: `${AUTH_URL}/api/auth/callback/google`.

---

## Contributing

Contributions are welcome if they stay under the same license: **free, public source, not for sale.**

The working contract for this repo is in [`docs/README.md`](docs/README.md) and [`AGENTS.md`](AGENTS.md). Behavior comes from the PRD, tech from the architecture doc, and the look from [`docs/styles/STYLE-GUIDE.md`](docs/styles/STYLE-GUIDE.md); do not invent libraries or product rules. Work is split into use cases tracked in [`docs/IMPLEMENTATION-STATUS.md`](docs/IMPLEMENTATION-STATUS.md).

1. Fork the repository.
2. Create a feature branch (`git checkout -b feature/your-change`).
3. Follow the slice conventions (workspace isolation, integer cents, i18n keys, changelog).
4. Open a Pull Request.

---

## License

Copyright jmsola.dev ©️ 2026.

This project is **free to use, fork, and improve**. It is **not** for sale.

Licensed under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). In plain terms:

- You **may** run it, study it, modify it, contribute, and fork it.
- You **may not** sell this product or a modified version of it.
- If you share a fork or improvement, it **must stay free** under CC BY-NC-SA 4.0 (ShareAlike).

See [`LICENSE`](LICENSE) for the full text.
