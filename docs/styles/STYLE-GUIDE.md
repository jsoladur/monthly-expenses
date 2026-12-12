# Style Guide — Monthly Expenses (v2, Liquid Glass)

> **Audience:** coding agents. Apply this file to EVERY screen (all UI slices: UC-03 and up, UC-12 PWA chrome).
> **Stack:** Tailwind CSS v4 + shadcn/ui (ADR-9) + Liquid Glass controls (ADR-13, §9) · Next.js App Router · mobile-first, adaptive to desktop (PRD §10) · installable PWA (PRD C11).
> **Brand source:** the app logo — a navy/blue shield with a dollar sign, a sky→green upward arrow, and a teal coin stack. Personality: trustworthy finance (navy), growth/savings (green arrow), calm minimalism (white space).

---

## 1. Brand palette (extracted from the logo)

| Token | Hex | HSL | Usage |
| --- | --- | --- | --- |
| `navy` | `#1B3A6B` | `217 60% 26%` | Primary actions, headers, committed lines, brand anchor |
| `blue` | `#2E7DB2` | `204 59% 44%` | Primary hover, links, focus ring |
| `sky` | `#3E9BD8` | `204 66% 55%` | Info accents, one-off badge, reminder cards, gradient start |
| `teal` | `#2AA198` | `175 59% 40%` | Estimated (envelope) lines |
| `green` | `#7CB342` | `89 46% 48%` | Savings-positive, income, gradient end |
| `green-deep` | `#4C7A1F` | `90 59% 30%` | Text/icons on green tints (AA-safe) |
| `amber` | `#B45309` | `26 90% 37%` | Overspend + past-month warnings (warn only, never red) |
| `red` | `#DC2626` | `0 72% 51%` | Destructive/hard-delete actions ONLY |
| `ink` | `#0F1E33` | `215 55% 13%` | Body text (light mode) |
| `slate` | `#5B6B7F` | `213 17% 43%` | Muted/secondary text |
| `offwhite` | `#F6F8FB` | `216 38% 97%` | App background tint (light mode) |
| `border` | `#E2E8F0` | `214 32% 91%` | Hairline borders |
| `sky-tint` | `#E8F4FD` | `206 84% 95%` | Accent surfaces, selected states, reminder cards |
| `green-tint` | `#EFF7E3` | `84 56% 93%` | Success/income surfaces |

**Brand gradient** (from the logo arrow): `linear-gradient(135deg, #3E9BD8 0%, #7CB342 100%)`. Use ONLY for the potential-savings hero number background card and the PWA install banner. One gradient per screen, maximum.

Dark mode anchors: background `#0B1526` (`218 55% 10%`), card `#101E33` (`216 52% 13%`), foreground `#E8EEF6` (`214 44% 94%`), muted `#8FA3BC` (`213 25% 65%`), primary `#4FA3E0` (`205 70% 59%`), border `#1E3252` (`217 46% 22%`).

---

## 2. Typography (normative)

The Product Owner mandates this exact stack, with `!important`:

```css
font-family: "Pilat Wide Bold", "Pilat Wide Bold Fallback", -apple-system,
  BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif !important;
```

### Setup (Tailwind v4, `src/app/globals.css`)

```css
@font-face {
  font-family: "Pilat Wide Bold";
  src: url("/fonts/PilatWide-Bold.woff2") format("woff2");
  font-weight: 700;
  font-style: normal;
  font-display: swap; /* never block render on the webfont */
}

/* Metric-compatible stand-in while the webfont loads (prevents layout shift).
   Tune size-adjust once against the real font. */
@font-face {
  font-family: "Pilat Wide Bold Fallback";
  src: local("Arial Bold"), local("Helvetica Bold");
  size-adjust: 105%;
  font-weight: 700;
}

@theme {
  --font-sans: "Pilat Wide Bold", "Pilat Wide Bold Fallback", -apple-system,
    BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
}

@layer base {
  body {
    font-family: var(--font-sans) !important;
    letter-spacing: -0.01em; /* wide display faces read better slightly tight */
  }
}
```

Rules:

- Self-host the woff2 at `public/fonts/PilatWide-Bold.woff2`. It is a commercial typeface — confirm the webfont license before shipping; never hotlink a foundry CDN without one.
- **Money always uses tabular figures:** every amount, total, and the savings hero gets `font-variant-numeric: tabular-nums` (add a `.amount` utility). Amounts are right-aligned in lists. **Display** is `150,923.67 €` (comma thousands, **dot** decimal, currency symbol) in both locales. **Input** stays `1234.56` with no grouping (PRD C9).
- Scale (mobile → desktop): display/savings hero `text-4xl md:text-5xl`, screen titles `text-2xl`, section headers `text-lg`, body `text-base`, captions/badges `text-xs`.
- Pilat Wide Bold is a display face: keep paragraphs short (this app is numeric, so it fits); if a long help text ever appears, cap it at `max-w-prose` and `text-sm`.

---

## 3. Design tokens (shadcn/ui CSS variables)

Replace the blank defaults in `globals.css`. Light mode:

```css
:root {
  --radius: 0.75rem;
  --background: 216 38% 97%;        /* offwhite */
  --foreground: 215 55% 13%;        /* ink */
  --card: 0 0% 100%;
  --card-foreground: 215 55% 13%;
  --popover: 0 0% 100%;
  --popover-foreground: 215 55% 13%;
  --primary: 217 60% 26%;           /* navy — white text = 11.3:1 AAA */
  --primary-foreground: 0 0% 100%;
  --secondary: 206 84% 95%;         /* sky-tint */
  --secondary-foreground: 217 60% 26%;
  --muted: 214 32% 91%;
  --muted-foreground: 213 17% 43%;  /* slate — 5.45:1 AA */
  --accent: 206 84% 95%;
  --accent-foreground: 217 60% 26%;
  --success: 89 46% 48%;            /* green */
  --success-foreground: 90 59% 30%; /* green-deep text on tints */
  --warning: 26 90% 37%;            /* amber — white text 5.02:1 AA */
  --warning-foreground: 0 0% 100%;
  --destructive: 0 72% 51%;         /* red — white text 4.83:1 AA */
  --destructive-foreground: 0 0% 100%;
  --border: 214 32% 91%;
  --input: 214 32% 91%;
  --ring: 204 59% 44%;              /* blue */
  /* Domain tokens (Monthly Expenses) */
  --committed: 217 60% 26%;         /* navy — fixed/committed lines */
  --estimated: 175 59% 40%;         /* teal — envelope lines */
  --one-off: 204 66% 55%;           /* sky — month_only badge + reminders */
  --income: 89 46% 48%;             /* green */
  --brand-gradient: linear-gradient(135deg, #3E9BD8 0%, #7CB342 100%);
}

.dark {
  --background: 218 55% 10%;
  --foreground: 214 44% 94%;        /* 15.6:1 AAA on background */
  --card: 216 52% 13%;
  --card-foreground: 214 44% 94%;
  --popover: 216 52% 13%;
  --popover-foreground: 214 44% 94%;
  --primary: 205 70% 59%;           /* lighter blue — bg text 6.65:1 AA */
  --primary-foreground: 218 55% 10%;
  --secondary: 217 46% 22%;
  --secondary-foreground: 214 44% 94%;
  --muted: 217 46% 22%;
  --muted-foreground: 213 25% 65%;  /* 7.08:1 AAA */
  --accent: 217 46% 22%;
  --accent-foreground: 214 44% 94%;
  --success: 89 46% 48%;
  --success-foreground: 84 56% 93%;
  --warning: 32 95% 44%;
  --warning-foreground: 218 55% 10%;
  --destructive: 0 72% 61%;
  --destructive-foreground: 218 55% 10%;
  --border: 217 46% 22%;
  --input: 217 46% 22%;
  --ring: 205 70% 59%;
  --committed: 205 70% 59%;
  --estimated: 175 55% 55%;
  --one-off: 204 66% 65%;
  --income: 89 46% 55%;
}
```

Tailwind v4 mapping (same file):

```css
@theme inline {
  --color-committed: hsl(var(--committed));
  --color-estimated: hsl(var(--estimated));
  --color-one-off: hsl(var(--one-off));
  --color-income: hsl(var(--income));
  --color-success: hsl(var(--success));
  --color-warning: hsl(var(--warning));
}
```

---

## 4. Layout — mobile-first, adaptive

- **Base = 360px phone.** Design every screen mobile-first; enhance at `md` (768px) and `lg` (1024px). Never design desktop-first and shrink.
- **App shell, mobile:** single column; fixed navy top bar (`bg-sidebar`, both themes, `h-14` + `padding-top: env(safe-area-inset-top)`) with the logo + app name and the profile menu as a 44px round avatar button — the PWA draws under a translucent iOS status bar (`viewport-fit=cover`, `black-translucent`), so nothing tappable may sit in the top safe area; content and sticky docks offset by `--app-top-offset`; side padding honours `env(safe-area-inset-left/right)`; sticky summary header; bottom navigation with **exactly 5** items — **Home · Stats · Fixed · More · Settings** — with `padding-bottom: env(safe-area-inset-bottom)` for PWA standalone mode. **More** opens a bottom sheet (`Drawer`) listing **Search** (magnifying glass, first), Annuals, Categories, History, Workspaces (UC-31). Settings stays in the bar.
- **App shell, desktop (`lg+`):** left sidebar nav (240px, navy-tinted) with **Home · Stats · Fixed · Search · Annuals · Categories · History · Workspaces · Settings** (Workspaces since UC-31) + content column `max-w-4xl mx-auto`. **Exception:** Global Stats (`/stats`) may use `max-w-6xl` so multi-year charts stay readable. The app must not look like a stretched phone: cap content width, increase whitespace, show blocks side by side.
- **Month workspace on `lg+`:** two-column grid — summary + incomes left, reserved lines + actuals right (`lg:grid-cols-2 lg:gap-8`). On mobile they stack: summary → reminders (if any) → actuals → reserved → incomes.
- **Touch targets ≥ 44×44px** everywhere; the add-actual button is a floating action button (bottom-right, above the bottom nav) on mobile and a regular primary button in the header on desktop.
- **Create vs. edit (PO decision 2026-11-27):** every "create new" form opens from a single "New …" primary button — at the top of its section, aligned right — into the bottom sheet (`CreateDrawer`, built on the shared `Drawer`); no create form sits inline on a page. Edit forms stay inline in their row.
- **Forms:** bottom sheet on mobile, centered dialog on `md+` (shadcn `Drawer`/`Dialog` responsive pattern). Amount field is the first field, `inputMode="decimal"`, right-aligned, `.amount` utility. **Exception (UC-16 Search):** the finder is a sticky on-page dock, not a drawer — submit is the primary Search button.
- **Spacing:** 4pt scale (`p-4` base screen padding, `gap-3` list rows, `gap-6`/`gap-8` between sections). Generous whitespace is the minimalism — not extra borders or dividers.

---

## 5. Component recipes

- **Buttons (v2):** Liquid Glass pills through the `Button` adapter (§9): `primary` = navy tinted glass + white text; `outline`/`secondary` = clear glass; `ghost` stays plain for row actions; `destructive` (red tinted glass) ONLY for hard deletes (PRD §13 rows). The glass draws its own rim and shadow; add none.
- **Cards:** white (dark: `#101E33`), 1px `--border`, `rounded-[var(--radius)]`, shadow at most `shadow-sm`. Sections are cards; the page background is offwhite so cards read as surfaces.
- **Line-kind badges** (verified contrast pairs — use exactly these):
  - Committed → solid navy bg, white text (11.3:1).
  - Estimated → teal-tint bg (`#2AA198` at 12% opacity) + teal text, or solid teal with white text ONLY at badge size (3.16:1 = AA-large, acceptable for short bold labels).
  - Month-only (UC-13) → sky-tint bg + navy text + "one-off" label.
- **Reminders (UC-14 Annuals):** sky-tint info card + navy text + bell icon — informational, visually DISTINCT from amber warnings. One card per matching annual, stacked directly under the summary hero, with a ghost "Quick-add" action. Never amber, never red.
- **Potential-savings hero:** the only gradient element — brand gradient card, white tabular-nums number, label from i18n keys. Positive number in white; if negative, switch the card to solid `--destructive` (no gradient) so the state is unmistakable.
- **Warnings:** amber, never blocking (PRD §7.4). Overspend = amber badge on the category row; past-month = amber banner under the header. Red is reserved for destructive actions, not warnings.
- **Lists:** one row per money line — name (truncated), category badge, right-aligned tabular amount. Tap row → edit sheet. Delete lives inside the edit sheet, not as a row trash icon (prevents mis-taps on mobile).
- **Search (UC-16):** mobile-first finder. Sticky **sky-tint** dock (input + primary Search button, 44px targets). Results grouped by **year spine** then locale month name; each row is the Actuals **read** layout with **no** edit/delete/undo/swipe. No gradient hero, no live-as-you-type. Whole row links to that month workspace. Idle/empty copy is directional (STYLE-GUIDE empty-state rule: one sentence + no illustration).
- **Actual name autocomplete (UC-17):** inline list under `#new-actual-name` on the add-actual form (in flow, not overlay). Max **5** options, each `h-11` (44px), `text-sm`, ink on `--card`, active/keyboard row **sky-tint**. No search icon, no empty-state row, no month/amount captions. Native `<datalist>` forbidden. Same tokens in dark mode (`--card` / `--secondary`).
- **Pass to upcoming month (UC-18):** bottom `Drawer` from an estimated-card icon. Options are later **created** months of the current year only (`h-11`, locale month name). Selected row: **sky-tint** fill + teal (`--estimated`) left rail. Confirm is navy primary. No calendar grid, no native `<select>`, no empty “missing month” rows. Hidden on History and other years.
- **Excel export (UC-19):** Home header **Export** opens a bottom `Drawer`. Three mode cards (All / year / specific months). Year and month lists are **descending checkboxes**, only periods that already exist, `h-11`, sky-tint + navy left rail when selected. Download is navy primary. No date widget, no native `<select>`, no 12-month grid. No brand gradient on this control.
- **Fixed expense month schedule (UC-20):** inline in the add/edit form, under the amount. A checkbox "Only in some months" reveals a 12-cell month grid (4×3 phone, 6×2 `sm`, 12×1 `md`), locale short month names, `h-11` toggle buttons with `aria-pressed`. Turning the checkbox on starts with no month selected (or restores the previous selection made in the same form). Selected = sky-tint fill + navy text + navy border; unselected = transparent + slate text + dashed hairline border. No native `<select multiple>`, no calendar widget. On the read row, a 12-segment **schedule rail** (navy = applies, `--border` = skipped, `aria-hidden`) followed by the short month list in slate.
- **Fixed expense delete (UC-20):** row trash `IconButton` (destructive hover) next to Deactivate / Reactivate, same as income and actual rows; always confirm before deleting.
- **Empty states:** ink illustration-free — big tabular "0.00", one sentence of keyed copy (PRD §19), one primary button. No stock images. Search idle is copy-only (no fake `0.00`).
- **403 page:** centered, navy shield logo, keyed copy, no nav chrome (PRD C3 — no app shell).
- **Focus:** 2px `--ring` outline, `focus-visible` only. Never remove outlines.

---

## 6. Accessibility (verified)

Contrast ratios computed for this palette: white-on-navy 11.27:1 (AAA), ink-on-white 16.75:1 (AAA), slate-on-white 5.45:1 (AA), white-on-amber 5.02:1 (AA), white-on-red 4.83:1 (AA), navy-on-sky-tint 10.08:1 (AAA), dark-mode body 15.65:1 (AAA). Rules: never put white text on `green` (use `green-deep` on `green-tint` instead); never put small white text on teal; warnings always amber, reminders always sky-tint, errors always paired with an icon + text, never color alone.

---

## 7. PWA chrome (UC-12)

- `theme-color`: `#1B3A6B` (light) / `#0B1526` (dark) via media-query meta tags.
- Icons in `public/icons/`: logo on a white (or `#0B1526` dark) padded background — never transparent-edge crop; maskable icon needs 20% safe padding.
- Splash/install banner: brand gradient allowed here (second permitted use).

---

## 8. Minimalism rules for agents (do / don't)

- DO: one accent color per screen; let the savings hero be the loudest element; use whitespace instead of dividers; keep the palette to the tokens above.
- DON'T: introduce new hex values outside §1/§3 (extend tokens instead); add gradients beyond the two sanctioned spots; use shadows heavier than `shadow-sm`; use red for anything except destructive actions; add illustrations, stock photos, or emoji as decoration.

---

## 9. Liquid Glass (v2, UC-36 / ADR-13)

The kit lives in `src/components/liquid-glass/` and is **never edited**. Screens import our adapters in `src/components/ui/*`, never the kit directly (exception: one-off kit parts an adapter does not cover yet, such as `AppToaster`).

- **Glass on controls, panels plain.** Buttons, icon buttons, selects, inputs, tabs, menus and dialogs become glass as the UC-36 slices land. Cards, list rows, tables, charts and the bottom-sheet `Drawer` stay plain surfaces (`bg-card`). Never put glass on a whole section.
- **Background mesh.** Every page sits on `--app-mesh` (`globals.css`): two or three soft radial blobs of brand `sky`, `teal` and `green` (light) or `blue`, `teal` and `navy` (dark) over `--background`. It is drawn once, fixed, behind `<body>`. It is low-contrast on purpose: clear glass needs colour to bend, but the savings hero stays the loudest element and the only saturated gradient. Do not add per-screen backgrounds.
- **Materials.** `clear` glass bends the mesh behind it (secondary and neutral actions). `tinted` glass takes its colour from a `bg-*` class: `bg-primary` for the main action, `bg-destructive` for hard deletes. Never colour clear glass with `bg-*`.
- **Row heights.** One height per row of controls: 40px (`md`, the default) or 48px (`lg`). Our 44px touch target (`h-11`) maps to 48px glass; the `Button` adapter does this for you. Icon-only buttons are square: 32px in dense rows, 48px when a 44px target is asked (`size-11`).
- **Spacing.** At least 8px (`gap-2`) between glass controls, or they melt into one body. Related actions that should share one body use `GlassButtonGroup` (later slices).
- **Dark mode.** The kit reads the brightness behind each control and picks its own tone; do not add `dark:` overrides on glass. Only the mesh and the `bg-*` tints change per theme.
- **Translations.** Every word the kit would show in English by default is passed in from `next-intl` (`glass.*` keys): `clearLabel` on inputs, the toaster's `title` and `labels`, `aria-label` on icon buttons.
- **Confirmations.** Destructive alerts keep Cancel first and the main action last, `solid`, in red (later slice 36e).
- **Fallback.** Without WebGL2, or before the first frame, each control shows the kit's CSS frosted look. Do not add our own fallback, motion guard or blur.
