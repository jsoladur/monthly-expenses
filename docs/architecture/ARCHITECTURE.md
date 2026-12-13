# ARCHITECTURE — Monthly Expenses

> **Audience:** coding agents and humans scaffolding/implemented this repo.
> **Source of truth for product behavior:** `docs/prd.md` (the PRD). This document is the source of truth for *how* it is built. Where they conflict, the PRD wins for behavior, this doc wins for tech.
> **Status:** Approved for MVP scaffolding.

---

## 1. System overview

A personal, multi-tenant expense-tracking **PWA**. One Next.js application serves the UI and the entire backend (BFF pattern). PostgreSQL is the only datastore. Google is the only identity provider; an env-var allowlist gates access. There is **no Keycloak, no separate API service, no separate frontend app**.

```mermaid
flowchart LR
    subgraph Client["User device"]
        PWA["Installed PWA / Browser<br/>(online only)"]
    end

    subgraph Server["Docker Compose host"]
        APP["Next.js app container<br/>UI (RSC) + server actions + Auth.js"]
        DB[("PostgreSQL 16<br/>single database, user-scoped rows")]
        APP -->|"SQL (Drizzle)"| DB
    end

    GOOGLE["Google Accounts<br/>(OIDC provider)"]

    PWA -->|"HTTPS + session cookie (httpOnly)"| APP
    APP -->|"OIDC code exchange (server-side only)"| GOOGLE
```

Key properties:

- **Single deployable.** UI, auth, domain logic, and data access ship in one container. Compose = `app` + `postgres` (PRD C5).
- **No bearer tokens in the browser.** Google tokens are exchanged server-side by Auth.js; the browser only holds an httpOnly session cookie.
- **Online-only.** The PWA requirement is *installability* (manifest + service worker), not offline sync (PRD C11).
- **Every money query is tenant-scoped.** A missing `workspace_id` filter, or a missing membership and role check, is a P0 bug (PRD §5.1, C30–C31). This is enforced in the repository layer, not by convention alone (see §7).

---

## 2. Architecture decisions (ADRs)

| ID | Decision | Alternatives rejected | Rationale |
| --- | --- | --- | --- |
| ADR-1 | **Next.js (App Router) full-stack BFF** | Vite SPA + separate Go/Python API; Next.js front + separate API | Small app, solo dev, agent-driven: one TS codebase, one repo, one container. A standalone API adds a contract + a second service with no consumer other than this PWA. |
| ADR-2 | **Auth.js v5 (`next-auth`) with the Google provider only** | Keycloak (broker); Better Auth; custom OIDC | PRD C2 requires Google sign-in + env allowlist and nothing else. Keycloak is operational overhead (realm config, upgrades, stateful service) for zero MVP benefit. Can be added later as another Auth.js provider without app changes. |
| ADR-3 | **JWT session strategy, no Auth.js DB adapter** | Database sessions via Drizzle adapter | Allowlisted app with few users. Our own `users` table keyed by Google `sub`; session carries internal `userId`. Schema stays fully ours. |
| ADR-4 | **Drizzle ORM + `drizzle-kit` migrations** | Prisma; raw SQL; sqlc | Thin, SQL-shaped, excellent agent codegen, first-class Postgres `numeric` support. |
| ADR-5 | **Money = `numeric(14,2)` in DB, integer cents in domain code** | `float`/`double` anywhere | PRD §7: exact 2-decimal algebra, negatives allowed. Floats are forbidden (see §8). |
| ADR-6 | **Reads in React Server Components; mutations as Server Actions** | REST route handlers for everything | Idiomatic App Router, end-to-end types with no OpenAPI contract to maintain. One server action per PRD use case. |
| ADR-7 | **Serwist (`@serwist/next`) for PWA** | next-pwa (unmaintained); custom SW | Maintained Workbox successor with App Router support. Minimal config: precache app shell only; all data is online (PRD C11). |
| ADR-8 | **next-intl for i18n** | react-i18next; DIY | App Router support, cookie-persisted locale, matches PRD C4 (`en`/`es`, browser locale fallback). |
| ADR-9 | **Tailwind + shadcn/ui** | MUI; Chakra; plain CSS | Mobile-first (PRD §10), agents generate competent UI with it, tree-shakeable. |
| ADR-10 | **Vitest (unit/domain) + Playwright (E2E)** | Jest; Cypress | Vitest is native to the Vite-era toolchain; Playwright covers the PRD UC flows in a real browser. |
| ADR-11 | **ExcelJS for `.xlsx` export (UC-19)** | SheetJS community `xlsx` (weak styling, license trap for Pro); CSV zip | Need multi-sheet workbooks with header fills, 2-decimal number format, freeze panes, and print setup. ExcelJS is MIT and runs in Node only (`serverExternalPackages`). |
| ADR-12 | **Workspace-scoped tenancy (PRD C30–C32)** | Keep `user_id` and add `workspace_id` beside it (two scope columns to keep in every `WHERE`); a per-row ACL table of user grants (expensive to query, easy to forget) | Tenant rows (`category`, `template`, `annual`, `month`, and `actual` via its month) carry one `workspace_id`. Every user gets a private workspace. Sharing is a membership table (`workspace_member`) with one role per member. Repositories take `workspaceId` first (supersedes the `userId`-first rule in §5 rule 1 for tenant data). Services receive a `WorkspaceAccess` object from `requireWorkspaceAccess(workspaceId, action)`, which checks membership and the role matrix, so the check cannot be skipped. |
| ADR-13 | **Liquid Glass UI kit on top of ADR-9 (UC-36, PO 2026-12-12)** | Keep plain shadcn controls; restyle shadcn with CSS-only blur; install the kit through the shadcn registry | The kit (`bilalgursen/liquid-glass`, MIT) is copied verbatim into `src/components/liquid-glass/` at a pinned commit (see its `SOURCE.md`) and never edited; it is excluded from ESLint. Its behaviour comes from `@ui-sdk/core` and `@ui-sdk/react`, pinned at exactly `0.1.0-beta.13` (Apache-2.0, beta). One shared WebGL2 renderer draws every glass surface, with a CSS fallback. Screens keep importing our own adapters in `src/components/ui/*` (`Button`, `IconButton`, later select, input, menu, dialog), which map to the glass components, so a kit update touches the adapters only. The target look is iOS 26 (PO redirect 2026-12-12): glass goes on the bars (top-bar buttons, the floating tab bar) and on tinted main actions; content (cards, grouped lists, the Base UI `Drawer` sheet) stays plain iOS surfaces, and the iOS shapes come from shared CSS in `globals.css` plus small primitives (`segmented`, `icon-square`, `category-badge`). Every text the kit shows is passed in translated (`glass.*` keys). Tailwind and the shadcn tokens stay the styling base; `@base-ui/react` stays where the kit has no equivalent. |

---

## 3. Authentication & authorization

### 3.1 Sign-in flow

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant A as Next.js (Auth.js)
    participant G as Google
    participant D as PostgreSQL

    B->>A: GET /api/auth/signin/google
    A-->>B: 302 to Google consent
    B->>G: credentials + consent
    G-->>B: 302 /api/auth/callback/google?code=...
    B->>A: callback with code
    A->>G: code exchange (server-side, client secret)
    G-->>A: id_token (sub, email, name, picture)
    A->>A: signIn callback: normalize email (trim, lowercase)<br/>check against ALLOWED_EMAILS
    alt email NOT allowlisted (PRD C3)
        A-->>B: 302 /403 — no session, no user row, no tenant data
    else allowlisted
        A->>D: upsert user by google sub;<br/>first login: insert profile_settings(currency='EUR') (PRD UC-01)
        A->>A: jwt callback: token.userId = internal user id
        A-->>B: httpOnly session cookie (JWT)
        B->>A: app requests carry cookie; server reads session via auth()
    end
```

### 3.2 Rules (normative)

1. The allowlist is the `signIn` callback. Source: `ALLOWED_EMAILS` env var, comma-separated, normalized trim + lowercase (PRD §5.2). Deny → `return false` → user lands on `/403` (i18n page, PRD C3).
2. Denied users get **no session and no database rows**. Never provision a user before the allowlist check passes.
3. Internal identity = `users.id` (uuid). External identity = `users.google_sub`. The session JWT carries `userId`; server code never trusts client-supplied user ids.
4. Session checks live in the **data-access layer** (`requireUserId()`), not only in middleware. Middleware matcher gaps are a known Auth.js footgun; defense in depth is mandatory.
5. `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` come from env. Google Cloud Console redirect URIs: `https://expenses.jmsola.dev/api/auth/callback/google` and `http://localhost:3000/api/auth/callback/google`.
6. **Workspace access (ADR-12, PRD C31).** Every tenant read or write goes through `requireWorkspaceAccess(workspaceId, action)` in the data-access layer: it calls `requireUserId()`, loads the caller's `workspace_member` row, applies the role matrix (UC-31 §3) for `action`, and returns `{ userId, workspaceId, role }`. A workspace the caller does not belong to is reported as not found, never as forbidden. The active workspace comes from a cookie that is only a UX hint; membership is checked on every request.

---

## 4. Data model

Logical model from PRD §6, physicalized. Tenant tables (`category`, `template`, `annual`, `month`) carry `workspace_id` (ADR-12), and rows below them reach it through `month`. All queries filter by `workspace_id` after the membership check in §3.2 rule 6. `users` and `profile_settings` are per user. Migrations 0008 (UC-31) and 0009 (UC-32) introduce the workspace tables; the `user_id` columns of the tenant tables are dropped in 0008 after backfill.

```mermaid
erDiagram
    USERS ||--|| PROFILE_SETTINGS : "1:1"
    USERS ||--o{ WORKSPACE_MEMBER : "member of (one role per workspace)"
    WORKSPACE ||--o{ WORKSPACE_MEMBER : "has (exactly one owner)"
    WORKSPACE ||--o{ CATEGORIES : owns
    WORKSPACE ||--o{ TEMPLATES : owns
    WORKSPACE ||--o{ MONTHS : owns
    WORKSPACE ||--o| WORKSPACE_TRANSFER : "may have one offer"
    MONTHS ||--o{ MONTH_INCOMES : contains
    MONTHS ||--o{ MONTH_FIXED_LINES : contains
    MONTHS ||--o{ MONTH_ACTUAL_EXPENSES : contains
    CATEGORIES ||--o{ TEMPLATES : categorizes
    CATEGORIES ||--o{ MONTH_INCOMES : categorizes
    CATEGORIES ||--o{ MONTH_FIXED_LINES : categorizes
    CATEGORIES ||--o{ MONTH_ACTUAL_EXPENSES : categorizes
    MONTH_FIXED_LINES ||--o| MONTH_ACTUAL_EXPENSES : "converted to (undo link)"

    WORKSPACE {
        uuid id PK
        text kind "private | shared"
        uuid personal_user_id UK "set only for private"
        text name "shared only"
        char(3) currency "default EUR"
    }
    WORKSPACE_MEMBER {
        uuid workspace_id FK
        uuid user_id FK
        text role "owner | admin | editor | reader"
    }
    WORKSPACE_TRANSFER {
        uuid workspace_id UK
        uuid from_user_id FK
        uuid to_user_id FK
    }
    USERS {
        uuid id PK
        text google_sub UK
        text email
        text display_name
        timestamptz created_at
    }
    PROFILE_SETTINGS {
        uuid user_id PK,FK
        char(3) currency "default 'EUR'"
    }
    CATEGORIES {
        uuid id PK
        uuid workspace_id FK
        text name
        text kind "expense | income"
        boolean active "soft delete = false"
        timestamptz deleted_at
    }
    TEMPLATES {
        uuid id PK
        uuid workspace_id FK
        uuid category_id FK
        text name
        text observations
        numeric amount "numeric(14,2), may be negative"
        text kind "committed | estimated"
        smallint_array months "NULL = every month; else month-numbers 1-12 (UC-20)"
        boolean active "inactive = not cloned"
    }
    MONTHS {
        uuid id PK
        uuid workspace_id FK
        int year
        int month "1-12; unique(workspace_id, year, month)"
        timestamptz created_at
    }
    MONTH_INCOMES {
        uuid id PK
        uuid month_id FK
        uuid category_id FK
        text name
        numeric amount "numeric(14,2); HARD delete"
    }
    MONTH_FIXED_LINES {
        uuid id PK
        uuid month_id FK
        uuid category_id FK
        text name
        text observations
        numeric remaining_amount "starts = cloned amount"
        numeric original_amount "amount at clone/insert time"
        text kind "committed | estimated"
        text origin "cloned | month_only"
        uuid template_id FK "nullable, ON DELETE SET NULL (UC-34)"
    }
    MONTH_ACTUAL_EXPENSES {
        uuid id PK
        uuid month_id FK
        uuid category_id FK
        text name
        text observations
        numeric amount "numeric(14,2); HARD delete"
        uuid created_by_user_id FK "member who added it (PRD C31)"
        uuid converted_from_line_id "nullable; set by pass-to-actual"
        boolean edited_after_conversion "default false; gates undo"
    }
```

Invariants enforced by the schema and service layer:

- `workspace_member(workspace_id, user_id)` unique; partial unique `workspace_member(workspace_id) WHERE role = 'owner'` — exactly one Owner per shared workspace (UC-31 §4.7). `workspace.personal_user_id` unique; private workspaces only.
- Every tenant table has `workspace_id NOT NULL` with `ON DELETE CASCADE`, so deleting a shared workspace removes exactly its rows (PRD C31).
- `workspace_invitation(workspace_id, email)` primary key; role never `owner` (check); email stored normalized (check). Holds a share with an allowlisted person who has not signed in yet; converted to `workspace_member` at their first sign-in (PRD C31 as amended 2026-11-27).
- `workspace_transfer` has at most one row per workspace (PRD C32, UC-32).
- `unique(workspace_id, year, month)` on `MONTHS` — duplicate month creation is rejected (PRD UC-08).
- Category name unique per `(workspace_id, kind)` **among active rows** (partial unique index `WHERE active`) (PRD §6.2).
- Soft delete on `CATEGORIES`, `TEMPLATES` (and future catalogs). `TEMPLATES` additionally allow an explicit hard delete (PRD C23 / UC-20) — safe because the only FK to `template` is `month_fixed_line.template_id` with `ON DELETE SET NULL` (UC-34, migration 0010); month lines are snapshots. Hard delete on all month-scoped money rows (PRD §13).
- `TEMPLATES.months` (`smallint[]`, nullable, UC-20): `NULL` = every month. Check `template_months_ck` keeps it non-empty, ≤ 11 entries, values 1–12; the service normalizes "all 12" to `NULL`. Clone source = `active AND (months IS NULL OR month = ANY(months))`.
- `TEMPLATES.end_year` / `end_month` (`smallint`, nullable, UC-29 / PRD C29): last payment month of a **committed** template. Check `template_end_ck` keeps both `NULL` or both set (committed, month 1–12, year 1970–9999). Periods compare by `year * 12 + (month − 1)`. Clone source additionally requires `end_year IS NULL OR new month <= end month`. `createMonth` deactivates, in the same transaction, every active template whose end month is ≤ the new month. Overspend baseline: a template with an end month counts for months ≤ it regardless of `active`.
- `converted_from_line_id` + `edited_after_conversion` implement PRD §7.5 undo: undo allowed only while the actual is unedited; the conversion and its undo run in **one transaction** each.

---

## 5. Request flow & layering

```mermaid
flowchart TD
    RSC["Server Components (reads)"] --> SVC
    ACT["Server Actions (mutations, one per PRD use case; UC-19 export is a read-shaped action that returns a file)"] --> ZOD["Zod input validation"]
    ZOD --> SVC["Service layer — domain rules<br/>cloneMonth, passToActual, undoPass,<br/>passToUpcomingMonth, potentialSavings, overspendWarnings, exportExpenses"]
    SVC --> REPO["Repository layer (Drizzle)<br/>EVERY tenant function takes workspaceId as first arg"]
    REPO --> DB[("PostgreSQL")]
    SVC --> TX["db.transaction for clone / pass-to-actual / undo / pass-to-upcoming"]
```

Rules:

1. **Repositories require `workspaceId` as an explicit first parameter** for tenant data and apply it in every `WHERE`. There is no way to call a tenant repository without a workspace id. This is the enforcement mechanism for PRD §5.1 (ADR-12). Identity and settings repositories (`app_user`, `profile_settings`) keep `userId`.
1a. **Services receive a `WorkspaceAccess` object**, never a bare id. It is produced only by `requireWorkspaceAccess(workspaceId, action)` (§3.2 rule 6), which also applies the role matrix (PRD C31, UC-31 §3).
2. Services contain all money rules (PRD §7): potential savings, no double-count, clone-once snapshot (only templates whose `months` schedule includes the new month-number, UC-20), pass-to-actual (committed only), pass-to-upcoming-month (estimated, current year, later created month), overspend vs **active template** sums.
3. Server actions are thin: parse with Zod → call service → revalidate. No business logic in actions, components, or `route.ts` files. **Reads** (including Search, UC-16, and the add-actual name corpus, UC-17) stay in RSC: GET `?q=` or page load → service → repository SQL. Do not add a mutation-shaped server action for a search or for name suggestions. **Pass to upcoming month** (UC-18) is a mutation: Zod → service transaction → revalidate source and target month pages. **Excel export** (UC-19) is a **read**: Zod → `requireUserId()` → service → `{ filename, base64 }`. RSC cannot trigger a file download, so a Server Action carries the bytes (CSRF). It must **not** `revalidatePath`. `exceljs` is imported only from server modules.
4. Amounts cross the wire as **strings** (`"1234.56"`). Zod schema: `^-?\d{1,12}\.\d{2}$` (PRD C9: dot decimal, 2 places, may be negative).

---

## 6. Project structure

```text
expenses/
├── docker-compose.yml
├── Dockerfile                     # multi-stage, node:22-alpine, output: 'standalone'
├── .env.example
├── AGENTS.md                      # agent conventions (points here + to docs/prd.md)
├── docs/
│   ├── prd.md                     # product source of truth
│   └── architecture.md            # this file
├── drizzle/                       # generated migrations
├── public/
│   └── icons/                     # PWA icons (192, 512, maskable)
├── src/
│   ├── auth.ts                    # Auth.js v5 config (Google provider, allowlist, jwt/session callbacks)
│   ├── middleware.ts              # locale + auth edge guards (NOT the only auth check)
│   ├── app/
│   │   ├── api/auth/[...nextauth]/route.ts
│   │   ├── manifest.ts            # PWA manifest
│   │   ├── sw.ts                  # Serwist service worker
│   │   ├── [locale]/
│   │   │   ├── sign-in/page.tsx
│   │   │   ├── 403/page.tsx
│   │   │   ├── page.tsx           # month list / empty state (never auto-creates, PRD C12)
│   │   │   ├── months/[year]/[month]/page.tsx   # month workspace (mobile-first)
│   │   │   ├── stats/page.tsx                   # Global Stats (UC-15)
│   │   │   ├── history/page.tsx
│   │   │   ├── search/page.tsx                  # Search actuals (UC-16)
│   │   │   ├── annuals/page.tsx
│   │   │   ├── categories/page.tsx              # expense + income tabs
│   │   │   ├── templates/page.tsx
│   │   │   └── settings/page.tsx                # currency
│   │   └── layout.tsx
│   ├── server/
│   │   ├── db/
│   │   │   ├── schema.ts          # Drizzle schema = §4 of this doc
│   │   │   └── client.ts
│   │   ├── repositories/          # workspaceId-first tenant data access; the ONLY place SQL lives
│   │   ├── services/              # domain logic; transactions live here
│   │   ├── export/                # ExcelJS workbook builder (UC-19, server-only)
│   │   └── money.ts               # cents-based arithmetic helpers
│   ├── actions/                   # server actions, one file per PRD use case
│   ├── components/
│   │   ├── ui/                    # shadcn/ui
│   │   └── ...                    # feature components (client components only where interactive)
│   └── i18n/
│       ├── messages/en.json
│       └── messages/es.json
├── tests/
│   ├── unit/                      # Vitest: money rules, clone, pass-to-actual (PRD §15)
│   ├── integration/               # Vitest + real Postgres (compose service)
│   └── e2e/                       # Playwright: UC-01…UC-19 happy paths
└── package.json
```

---

## 7. PWA, i18n, cookies

- **PWA:** Serwist generates the SW at build; precache the app shell only. No runtime caching of API/data responses — data is online-only (PRD C11). `manifest.ts` provides name, `expenses.jmsola.dev` start URL, icons, `display: 'standalone'`. A permanent install affordance is shown when the browser reports not-installed (PRD UC-04).
- **i18n:** next-intl with locales `en`, `es`. Resolution: persisted cookie → browser `Accept-Language` → `en` (PRD C4). All user-facing strings are keyed, including 403, validation errors, past-month warning, overspend warning (PRD §11). Month names come from locale, never hardcoded.
- **Cookies (PRD §5.4):** `locale` and `last_opened_month` (`year` + `month`). These are UX conveniences, never security boundaries. Home reads `last_opened_month` and resumes it only if that month exists; otherwise shows the month list (PRD UC-14).

---

## 8. Money handling (normative)

1. DB columns: `numeric(14,2)`. Never `float`, `real`, or JS `number` arithmetic on amounts.
2. Domain code converts to **integer cents** on entry and back to `"1234.56"` strings on exit (wire + amount input). All sums (potential savings, overspend baselines, Excel cached totals) are integer-cents algebra — including negatives (PRD §7.6). **Display** via `formatMoney` adds a comma thousands separator (`1,234.56 €`); the decimal remains a dot in both locales. **Excel cells** (UC-19) convert line items once at the write boundary with `Number(formatCents(cents))`. Section Totals and the Summary block are Excel formulas that reference those cells; the cached formula `result` is the same integer-cents value. Amount cells use currency number format from the profile (`#,##0.00 "€"` with the `formatMoney` symbol after the amount).
3. Potential savings (PRD §7.1): `sum(incomes) − (sum(actuals) + sum(remaining_amount of fixed/estimated lines))`. Hard-deleted rows are excluded by virtue of being gone.
4. Overspend warning (PRD §7.4): `sum(actuals in category)` vs `sum(ACTIVE TEMPLATE amounts in category)` (committed + estimated) **that apply to the open month-number** (`months IS NULL OR month ∈ months`, UC-20) — never the month remaining. Warn only, never block. Categories with no applicable active templates get no warning.
5. **Percent change (UC-15):** `ratioChangeToPercentTenths(currentCents, priorCents)` returns `(current/prior − 1)` as integer tenths of a percent (25.0% → `250`), half-up. Omit when `prior === 0`. Never divide euro floats.
6. **CAGR (UC-15):** `cagrPercentTenths(startCents, endCents, years)` is `(end/start)^(1/n) − 1` via an integer nth-root of a scaled cents ratio — **not** `Math.pow` on euro amounts. Skip when `startCents === 0` (treat as a new category instead). `formatPercentTenths` renders the 1-decimal string.

---

## 9. Local dev & deployment

```yaml
# docker-compose.yml (shape — agent fills in details)
services:
  app:
    build: .
    ports: ["3000:3000"]
    env_file: .env
    depends_on:
      db:
        condition: service_healthy
  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: expenses
      POSTGRES_USER: expenses
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    volumes: ["pgdata:/var/lib/postgresql/data"]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U expenses"]
      interval: 5s
      retries: 10
volumes:
  pgdata:
```

Environment variables (`.env.example` must list all):

| Var | Purpose |
| --- | --- |
| `AUTH_SECRET` | Auth.js session encryption (`npx auth secret`) |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | Google OAuth web client |
| `ALLOWED_EMAILS` | Comma-separated allowlist (PRD C2) |
| `DATABASE_URL` | `postgres://expenses:***@db:5432/expenses` |
| `NEXT_PUBLIC_APP_URL` | `https://expenses.jmsola.dev` |

Target deployment: single Compose project on the home server, behind the existing Cloudflare wildcard cert for `*.jmsola.dev`. Migrations run via `drizzle-kit migrate` on container start (or a one-shot migrate service).

---

## 10. Scaffolding instructions for the agent

Execute in order. Do not deviate from ADRs without asking.

```bash
npx create-next-app@latest expenses --typescript --tailwind --eslint \
  --app --src-dir --import-alias "@/*" --turbopack
cd expenses
npm i next-auth@beta drizzle-orm postgres zod next-intl
npm i -D drizzle-kit tsx
npx shadcn@latest init
npm i @serwist/next serwist
npm i -D vitest @vitejs/plugin-react playwright @playwright/test
```

Then:

1. Write `src/server/db/schema.ts` from §4 and generate the first migration.
2. Write `src/auth.ts` implementing §3 exactly (allowlist in `signIn`, `userId` in jwt/session callbacks, `pages.error = '/403'`).
3. Implement repositories with the tenancy-first rule (ARCH §5 rule 1, as it stood at UC-00: `userId`; from UC-31: `workspaceId`), then services, then server actions — following the PRD §18 build order.
4. Wire Serwist + `manifest.ts`, then next-intl with the cookie rule from §7.
5. Translate PRD §15 test scenarios 1–19 into Vitest/Playwright specs **before** implementing the corresponding features (TDD against the PRD).
6. `docker compose up` must yield a working app: sign-in → allowlist → create month → clone → add actual → savings number.

Definition of done per feature: typecheck + lint clean, PRD scenario tests green, and no tenant repository call without a workspace or user id exists.
