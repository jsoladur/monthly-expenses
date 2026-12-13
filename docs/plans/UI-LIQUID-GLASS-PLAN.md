# Plan — Re-implement the UI with Liquid Glass UI

> **Status:** APPROVED. The Product Owner accepted every recommendation in §2 (D1–D6) on 2026-12-12. Work happens on branch `feat/uc-36-liquid-glass-ui`, starting with the 36a spike (§4).
> **Scope:** visual layer only. Behavior (PRD), data, server actions, services, repositories, i18n keys and routes stay as they are. Every PRD §15 scenario that is green today must stay green.
> **Library:** Liquid Glass UI — https://liquidglass.onemorethink.dev · source https://github.com/bilalgursen/liquid-glass · MIT.

---

## 1. What the library is (facts that shape the plan)

- **Shipped as copied source files, not as an npm package.** Install with `npx shadcn@4.24.1 add https://liquidglass.onemorethink.dev/r/<item>.json`, or copy `src/components/liquid-glass/` from GitHub. The files go into `src/components/liquid-glass/`, and the author's rule is **never edit them**. You customize them only through props, `className` (`bg-*`, `text-*`, width, position) and the `--glass-tint` CSS variable.
- **Requirements:** React 19, Tailwind v4 and an `@/` alias. We already have all three: React 19.2.8, Tailwind 4, and `@/*` pointing to `./src/*`. Every file starts with `"use client"`.
- **Rendering:** one shared WebGL2 canvas draws every glass surface, so there is one GL context per page and not one per component. Without WebGL2, or before the first frame, each component shows a plain CSS look. Reduced motion freezes the glass. The author says not to add our own fallbacks, dark-mode switches or motion guards.
- **New dependency:** the behavioral components need `@ui-sdk/core` and `@ui-sdk/react`, pinned at `0.1.0-beta.13`. They are in **beta**. Card, badge, action button and slide-to-confirm need nothing extra. The kit uses no `radix` or `next/*` imports.
- **No icons ship with it.** Any inline-SVG set works, so we keep `lucide-react`.
- **Design rules the kit imposes:**
  - Glass goes on controls; panels stay plain.
  - A row of controls is 40 px or 48 px tall, with one `size` for the whole row.
  - Glass buttons need at least 8 px between them, or they melt into one body.
  - Clear glass needs a backdrop to bend. On flat surfaces, use `material="tinted"` with a `bg-*` class.
  - `GlassSelect` and `GlassSearch` are always 48 px tall.
  - Dialog panes never scroll; their content scrolls in a child element.
  - Destructive confirmations follow Apple's alert rules: Cancel first, the main action last, and the main action `solid`.
- **Some text has English defaults that we must pass in translated:** `clearLabel` on `GlassInput`, `labels` and `title` on `GlassToaster`, and `locale` on `GlassDateReel`.

### Component catalogue

Each component is named after one verb that describes what it does.

| Verb | Component | Verb | Component |
| --- | --- | --- | --- |
| Press | `GlassButton` (`asChild` for `<Link>`) | Unfold | `GlassPopover` |
| Merge | `GlassActionButton` (async, one per screen) | Grow | `GlassMenu` (radio/checkbox items, submenus) |
| Travel | `GlassTabs` / `GlassLens` | Rise | `GlassDialog` (`alert`, `createConfirm()`) |
| Flow | `GlassBadge` (one word, 64 px) | Part | `GlassAccordion` |
| Drag | `GlassSlideToConfirm` | Arrive | `GlassToaster` + `toast()` |
| Hold | `GlassCard` (small card over colour) | Spin | `GlassDateReel` |
| Share | `GlassButtonGroup` (toolbar) | Slide / Flip / Tick | `RangeSlider` / `Switch` / `Checkbox` |
| Open | `GlassDropdownMenu` | Find / Type / Stretch | `GlassSearch` / `GlassInput` / `GlassSelect` |

---

## 2. Product Owner decisions

**Decided 2026-12-12: all six recommendations below are accepted as written.**

The repo rules forbid new libraries and visual styles without a PO decision (docs/README precedence rule 4, ARCH §10).

| # | Decision | Recommendation |
| --- | --- | --- |
| D1 | Accept `@ui-sdk/core` and `@ui-sdk/react` (beta, pinned) plus the copied kit as **ADR-13**, layered on ADR-9 (Tailwind + shadcn). `@base-ui/react` stays only where the kit has no equivalent. | Accept, with the version pinned and the kit's commit SHA recorded. |
| D2 | **Create forms:** AGENTS.md requires a bottom-sheet `Drawer` for "New …" (PO decision 2026-11-27). The kit has no drawer or sheet. | **Keep the Base UI `Drawer` as a plain frosted panel and use glass controls inside it.** This matches the kit's "plain panels, glass controls" rule and keeps the mobile-first sheet. The alternative is `GlassDialog`, which would change the PO rule and the UX. |
| D3 | **STYLE-GUIDE v2:** brand palette kept, plus an app background that gives clear glass something to bend (a subtle brand mesh in light and dark), tinted glass for primary and destructive actions, and the kit's row heights and spacing. The current rule is "one gradient per screen". | Add a low-contrast background mesh token. Keep the potential-savings hero as the only saturated gradient and put a `GlassCard` on it. |
| D4 | Confirmations for hard deletes (delete month, template hard delete, actuals): keep a dialog (`GlassDialog alert`), or switch to `GlassSlideToConfirm`? | Keep the dialog. It matches "functionality is the same" and keeps the e2e flows. |
| D5 | Tracking: one umbrella slice **UC-36 "Liquid Glass UI"** (no PRD change, no schema change), split into the sub-slices in §4, each its own commit, changelog entry and status row. | Yes. |
| D6 | Network: `liquidglass.onemorethink.dev` (the docs and the shadcn registry) is not on this cloud environment's allowlist. | Copy the files from GitHub at a pinned commit, which the author allows. Or allow the host for `shadcn add`. |

---

## 3. Strategy

1. **Adapter layer, not a rewrite of every screen.** Screens keep importing `@/components/ui/*`, which is our own code. We point those adapters at the glass components:
   - `ui/button.tsx` (24 importers) → `GlassButton`
   - `ui/icon-button.tsx` (9 importers) → icon-only `GlassButton` (`w-10 !px-0`, `aria-label`)
   - `ui/collapsible.tsx` (7 importers) → `GlassAccordion` (`variant="tiles"`) or a plain disclosure where it is a layout box
   - `ui/drawer.tsx` (8 importers) → stays Base UI, restyled as a frosted plain panel (D2)

   We add the new adapters `ui/select.tsx`, `ui/input.tsx`, `ui/checkbox.tsx`, `ui/switch.tsx`, `ui/menu.tsx`, `ui/confirm.tsx` and `ui/tabs.tsx`. The kit files in `src/components/liquid-glass/` are never edited.
2. **Server and client boundary:** RSC pages stay RSC. Glass components are client leaves, mostly already inside our `*-screen.tsx` client components. `GlassButton asChild` wraps `next-intl`'s `<Link>` so navigation still prefetches.
3. **i18n:** every string the kit shows comes from `next-intl` (`clearLabel`, toaster labels, `aria-label` on icon buttons and toolbars). The `en` and `es` keys are added under a `glass.*` namespace.
4. **Money input is untouched in behavior.** `AmountInput` keeps its dot-decimal parsing, `inputMode="decimal"` and the UC-35 expression evaluation. Only the field shell becomes `GlassInput` (`start`/`end` slots for the currency). Validation messages use `GlassInputError`.
5. **Feature-flag-free, incremental.** Each sub-slice ships a fully working app. Old and new controls can coexist while the work is in progress.

---

## 4. Work breakdown (sub-slices of UC-36)

| Slice | Content | Notes / risk |
| --- | --- | --- |
| **36a Spike** (½–1 day) | Copy the kit at a pinned SHA. Add the `@ui-sdk/*` pins. Render one `GlassButton`, `GlassSelect` and `GlassDialog` on one page. | Prove 7 things. (1) `next build --webpack` works. (2) No SSR crash: the engine touches `window`/`document`, so check that nothing runs at module scope. (3) `tsc --noEmit` is clean under our `tsconfig`; the kit is authored with TS 7. (4) ESLint is clean or `src/components/liquid-glass/**` is ignored. (5) Measure the bundle size against the Serwist precache. (6) Playwright headless Chromium renders, at least through the CSS fallback. (7) No CSP blocks. **Go/no-go gate.** |
| **36b Foundation** | Background mesh plus glass tokens in `globals.css` (light and dark, following `theme-provider`). STYLE-GUIDE v2. ADR-13. Adapters: `Button`, `IconButton`. Add `GlassToaster` at the root, but don't use it yet. | Clear glass over a flat `offwhite` or `#0B1526` background reads as a grey pill, so the background must ship first. |
| **36c Shell & navigation** | `app-shell` top bar and nav, `month-workspace-tabs` → `GlassTabs`, `profile-menu` → `GlassMenu`, `workspace-switcher` and `language-switcher` → `GlassSelect` or a `GlassMenu` radio group, `month-actions-menu` → `GlassDropdownMenu`, `pwa-install-prompt`. | `mobile-shell.spec.ts`, `i18n.spec.ts`, `workspaces.spec.ts` |
| **36d Form primitives** | 26 native `<select>` (14 files) → `GlassSelect`. 37 `<input>` → `GlassInput`. 11 checkboxes → `Checkbox`, or `Switch` for settings that take effect at once (`settings-form`, `counts_as_savings`). `amount-input`. `name-autocomplete`: keep our logic and render the list with `GlassPopup`. | Rows with a select become 48 px rows, so buttons in those rows take `lg`. e2e: 7 `selectOption` and 6 `check` calls must become role-based (`getByRole('combobox')` → `getByRole('option')`). The 63 `.fill` calls should keep working if `GlassInput` renders a real `<input>`; verify this in 36a. |
| **36e Sheets & dialogs** | `create-drawer`, `move-actual-drawer`, `pass-to-upcoming-month-drawer`, `export-expenses-drawer`, `align-months-drawer`, `remove-copies-drawer` → frosted panel with glass controls. Base UI `alert-dialog` and the native `<dialog>` → `GlassDialog alert` / `createConfirm()`, with Cancel first and the main action last. | Excel export (UC-19) could use `GlassActionButton` with the real promise, but only one per screen. |
| **36f Month workspace** | Incomes, estimated/reserved lines, actuals, summary block (a `GlassCard` on the savings hero gradient), overspend badges (plain, because the text is longer than one word), annual reminder cards, estimate check, past-month banner, `swipe-action` rows (keep the gesture code; buttons inside become glass). | This is the densest screen and the most important for performance on low-end phones. `move-actual`, `pass-to-actual`, `actuals`, `summary`, `estimate-check` specs |
| **36g Catalogs** | Categories, templates (`month-schedule` checkboxes, `end-month` selects), annuals. Editing moved to sheets by the PO on 2026-12-13 (§11). | `categories`, `templates`, `template-alignment`, `savings-categories` specs |
| **36h Stats, history, search** | Stats screens: Recharts stays, the chart tooltip and range controls → `GlassTabs`, tables stay plain. History, and search (`GlassInput`; we don't use `GlassSearch` because its results list replaces ours and our search is a server query with filters). | `global-stats`, `search` specs |
| **36i Workspaces, settings, sign-in, 403** | Ownership transfer, conversion, settings form (`Switch`), sign-in (`GlassButton` tinted). | |
| **36j Hardening** | Axe accessibility pass (one tab stop per toolbar, labels on icon buttons). Dark and light, `en` and `es`. WebGL-off fallback (`--disable-webgl` run). Reduced motion. Lighthouse on mobile. Real-device check on iOS Safari and Android Chrome. Delete unused `@base-ui` parts. | Full Playwright suite green. `typecheck` and `lint` clean. |

Each slice follows the AGENTS.md loop: flip the status, update the e2e specs first where selectors change, implement, add a `CHANGELOG.md` entry under `Changed`, and flip to DONE in the same commit.

---

## 5. Component mapping (current → glass)

| Today | Glass | Keep plain because |
| --- | --- | --- |
| `ui/button` primary / secondary / destructive | `GlassButton` tinted `bg-[navy]` / clear / tinted `bg-[red]` | |
| `ui/icon-button` | `GlassButton` icon-only, or `GlassButtonGroupItem` in toolbars | |
| Native `<select>` | `GlassSelect` (`w-full` in forms) | |
| `<input>` text / number / amount | `GlassInput` (+ `GlassInputError`) | |
| `type="checkbox"` | `Checkbox` (lists, month schedule) / `Switch` (instant settings) | |
| Base UI `menu` | `GlassMenu` / `GlassDropdownMenu` | |
| Base UI `alert-dialog`, `<dialog>` | `GlassDialog alert` | |
| Base UI `drawer` | — | The kit has no sheet (D2) |
| Month tabs | `GlassTabs` | |
| `ui/collapsible`, `<details>` | `GlassAccordion variant="tiles"` where it is Q&A-like (`stats-glossary`) | Row expanders inside lists stay plain |
| Savings hero | `GlassCard` on the brand gradient | |
| Status chips (one-off, committed, overspend) | `GlassBadge` only for one word ("Annual") | Longer text stays a plain chip |
| `<table>`, Recharts, `hover-tooltip`, `swipe-action` | — | Not glass controls |
| *(new)* success feedback | `GlassToaster` — optional, only where the PRD already shows a message | |

---

## 6. Risks

1. **Beta dependency (`@ui-sdk` 0.1.0-beta).** Pin the exact versions, record the kit SHA, and update deliberately.
2. **Performance on dense mobile screens.** The month page has many controls on one shared WebGL canvas. The 36a and 36f gates measure frame time. The mitigation is tinted or plain controls in long lists and glass on the chrome and primary actions.
3. **E2E churn.** 343 `getByRole` calls are robust to restyling. The fragile ones are the 7 `selectOption`, the 6 `check` and some `locator(...)` CSS selectors. We budget spec updates per slice and change no PRD scenario.
4. **"Never edit kit files" vs. our lint, typecheck and strict settings.** Exclude the folder from lint if needed. If `tsc` fails inside the kit, we stop and report rather than patch it.
5. **Brand fidelity.** Glass tone comes from CSS, so the palette tokens still drive it. The mandated font stack stays.
6. **Accessibility.** The kit is built on UI SDK primitives with keyboard support. We verify it with axe and keyboard-only passes.

---

## 7. Estimate

About 8–12 working days for one developer or agent: spike 1, foundation 1, shell 1, form primitives 2, sheets and dialogs 1, month workspace 2, catalogs 1, stats/search/workspaces/settings 1–2, hardening 1. This assumes the 36a spike passes.

---

## 8. 36a spike results (2026-12-12): GO

Setup:
- The kit is copied verbatim from `bilalgursen/liquid-glass` at commit `7780238992b64e7938f45a8273a42c84c7e68f1c` into `src/components/liquid-glass/`: 40 files plus its MIT `LICENSE` and our `SOURCE.md`.
- `@ui-sdk/core` and `@ui-sdk/react` are pinned at exactly `0.1.0-beta.13`, the version the kit itself pins. Newer betas exist (up to `beta.25`), but we don't move until the kit does. Both are Apache-2.0, published by shadcn, with no install scripts and no runtime dependencies.
- Before vendoring, the kit was scanned: no network calls, no `eval` or `new Function`, no workers or `blob:` URLs, and no imports outside `react`, `react-dom` and `@ui-sdk/react/*`.
- A temporary test page `/[locale]/glass-spike` renders `GlassButton` (clear and tinted), `GlassSelect`, `GlassInput` in a UI SDK `Field`, and `GlassDialog alert`, with app copy in `en` and `es`.

| # | Check | Result |
| --- | --- | --- |
| 1 | `next build --webpack` | ✅ Passes. The only warnings are the existing Edge-runtime ones from `next-intl`'s middleware. |
| 2 | SSR | ✅ The page returns 200 with the controls in the server HTML, in dev and with `next start`. No `window`/`document` errors. |
| 3 | `tsc --noEmit` | ✅ 0 errors with our TypeScript 5 and strict `tsconfig`. The kit was authored with TS 7, but nothing needed changing. |
| 4 | ESLint | ⚠️→✅ The kit has 40 errors under our config (React Compiler rules `react-hooks/refs`, `set-state-in-effect`, `immutability`, plus `prefer-const`). Because we may not edit it, `src/components/liquid-glass/**` is in `globalIgnores`. Our adapters stay linted. |
| 5 | Bundle / precache | ✅ Acceptable. The four components add **121 KB gzip** (334 KB raw) of client JS. Serwist precaches every chunk, so this is **5.4%** of today's ~2.2 MB precache transfer. Expect it to grow as 36c–36i add menu, tabs, accordion and toast. Re-measure in 36j. |
| 6 | Playwright | ✅ with one caveat. Both projects render with real WebGL2 in headless mode. `getByRole('combobox')` → `getByRole('option')` drives `GlassSelect`. The `alertdialog` role is exposed, focus starts on Cancel, and Cancel/confirm work. **Caveat: on WebKit (`mobile-safari`), `locator.fill()` does not reach `GlassInput`.** The DOM value stays empty. Typing (`pressSequentially`) and a single text insert (`keyboard.insertText`, which is how paste and autofill arrive) both work, so real users are fine. In 36d, specs that target a `GlassInput` must type instead of `fill`. A small `typeInto(locator, text)` helper keeps that in one place. Chromium `fill` works. |
| 7 | CSP | ✅ No CSP header is configured, and the kit needs nothing a CSP would block: inline WebGL only, no `eval`, workers or `blob:`. |

Follow-ups for the next slices:
- **36b:**
  - `FieldLabel` text inherits a dark colour and is unreadable on a dark background. The glass tokens and theme colours in `globals.css` must set the label and foreground colours for both themes.
  - Delete the `glass-spike` page.
  - WebKit logs a harmless console error, `Viewport argument key "interactive-widget" not recognized`, from the v0.22.1 viewport meta. Chrome uses that key, so it stays. Spec console guards must ignore that line.
- **36f perf gate:** the spike page created 5 `<canvas>` elements for 4 controls plus the dialog. Check how many WebGL contexts that means on the month page before the dense lists are converted.


---

## 9. 36b Foundation (2026-12-12): DONE

- `--app-mesh` (light and dark) is drawn once, fixed, behind `<body>`; `<body>` is transparent and `<html>` keeps the base colour.
- `ui/button.tsx` and `ui/icon-button.tsx` now render `GlassButton`; no screen changed. Mapping in STYLE-GUIDE §9 and the adapter's header comment.
- `AppToaster` is mounted in `[locale]/layout.tsx` with `glass.*` translations; nothing calls `toast()` yet.
- ADR-13 is in ARCHITECTURE §2; STYLE-GUIDE is v2 (§5 buttons, new §9).
- The spike page is deleted. The dark `FieldLabel` seen in 36a does not occur in the app: labels inherit `text-foreground`.
- **Found and fixed:** a glass control's rim sticks out a few pixels. Our global `overflow-x: hidden` on `main` and `section` makes those boxes vertical scroll containers too, so a card became scrollable by 18px and a finger swipe that started on a glass button scrolled the card, not the page (`mobile-shell.spec` "finger swipe"). Now `overflow-x: clip` plus `min-width: 0` (which keeps the shrink behaviour `hidden` gave flex and grid items).
- **Spec change:** UI SDK's `Button` adds an empty `role="status"` announcer to the page, so `getByRole('status')` alone can match two elements. Filter it by text.
- **Testing note:** run the suite against a production build (`next build --webpack`, `next start -p 3100`, `PLAYWRIGHT_NO_WEBSERVER=1 PLAYWRIGHT_BASE_URL=http://localhost:3100`). Under the dev server the extra client code makes compiles slow enough that ~20 specs time out.
- Result: 199 passed, 2 failed (the known UC-35 #127/#130 mobile-safari failures, also failing on `main`).

---

## 10. PO redirect (2026-12-12): iOS look for the whole app — DONE (first pass)

After 36b the PO said the controls looked iOS but the rest of the app did not. A prototype of the month page in iOS style (sample data, deleted afterwards) was approved, and the PO asked to re-implement the whole app with that UI and UX. This replaces the per-component plan of §4 for 36c–36i: instead of swapping every control for a kit component, the app gets the iOS look through shared CSS and a few primitives, so every screen changes at once and the e2e selectors stay as they are.

What landed:

- **Tokens (`globals.css`).** iOS system colours: grouped background `#F2F2F7` / black, cells white / `#1C1C1E`, secondary label, separators, one blue tint (`--primary` `#1A73C9`, lighter in dark). The brand mesh is off (`--app-mesh: none`); the savings hero keeps the brand gradient. The system font (San Francisco on Apple devices) replaces Pilat Wide. `--radius` 1.25rem.
- **iOS CSS layer** (unlayered, so it wins over utilities without editing each screen): 34pt bold large titles (`main h1`), borderless cards, filled 44pt text fields at 17pt (no iOS zoom on focus), `.ios-list` inset grouped lists with hairlines, `.ios-section-title`, and translucent blurred menus (`.bg-popover.shadow-lg`).
- **Shell.** Phone top bar: no solid bar. Round glass-like buttons float over the content (back button when the page passes `back`, else the app icon; workspace chip and profile on the right), and once the large title scrolls away a blur fades in with the title small in the middle (`usePageTitle`). The bottom nav is a floating glass pill (`GlassCard`), same five tabs and test ids. Desktop sidebar is iPad-style with a tinted selected row.
- **Primitives.** `SegmentedTrack` (iOS segmented control, used for the month's two tab rows), `IconSquare` (Settings-style coloured icon), `CategoryBadge` (category initial on a colour picked from its name; categories have no icon in the schema). `IconButton` is now a plain tint glyph (red for deletes), not a glass circle. `Button` outline/secondary are iOS gray capsules (clear glass inside a sheet bent the page behind the sheet); ghost is tint text; default and destructive stay tinted glass.
- **Screens.** Month: back button in the bar, large title, summary as a grouped list with coloured icons, segmented tabs, rows with category badges; Comprometidas and other folding sections are iOS section headers. Home and History lists are grouped lists with chevrons. Fixed, Categories, Annuals, Search, Workspaces rows sit in grouped lists. Settings forms are cards. Sheets float 8pt in from the edges with 36pt corners and a grabber.
- **Rules kept.** "New …" still opens a sheet; editing stays inline (the row turns into its form). Row actions stay visible buttons (glyphs), so desktop, keyboard and the e2e specs keep working; the existing swipe gestures stay.
- **Tests.** Full Playwright suite on a production build: 199 passed, 2 failed (the known UC-35 #127/#130 mobile-safari failures). `mobile-shell.spec` now taps plain page space to close the profile menu, because the open menu covers the large title.

Still open (later passes): the stats page's own tab row is still underline tabs; Revisión / Estadísticas / Ayuda could become pushed screens instead of segments; swipe-to-reveal actions (Mail style) instead of direct swipe; checkboxes → iOS switches in Settings; real-device check on iOS Safari.

## 11. PO redirect (2026-12-13): iOS everywhere, sheets for edit and confirm — DONE (second pass)

The PO asked for the iOS look on every screen (the Stats page was only an example), for the browser's confirm pop-ups to become sheets, and for inline editing to move into sheets as well ("more iOS-style"). The last point reverses the 2026-11-27 rule that editing stays inline; AGENTS.md §2 and STYLE-GUIDE were updated.

What landed:

- **Confirm sheet.** `ConfirmProvider` (mounted in the locale layout) and `useConfirm()` (`src/components/confirm-sheet.tsx`): an iOS action sheet with the question, the action (red when destructive) and Cancel. Replaces all 12 `window.confirm` calls (delete ticket/income/line, pass to actual, undo pass, delete or reactivate a fixed expense, remove member, cancel invitation, leave workspace).
- **Edit sheet.** `EditSheet` (`src/components/edit-sheet.tsx`). Expense tickets, reserved/estimated lines, incomes, fixed expenses, annuals and category rename open their edit form in a sheet; Save/Cancel are full-width at the bottom; the row's own error line hides while the sheet is open (no duplicate message).
- **Controls.** iOS switches (`.ios-switch`) for on/off settings (comparable, project remaining, show all, direct debit, counts as savings, only in some months, has a last payment); round selection circles for the other checkboxes.
- **Stats.** Capsule tab row under the title; filters as an iOS settings group (pickers in tint on the right, switches); no sticky filter panel; open-month note as an info card; stat cards and chart cards rounder with iOS type sizes.
- **Settings.** Currency and Theme are rows that save on change (no Save buttons); the Workspaces link is an icon-square row.
- **Search.** Search bar with magnifier and a tint "Search" button; results grouped per month with badges and chevrons.
- **Workspaces.** Rows with icon squares, the share button wraps under the name.
- **Shell.** The collapsed top bar is now solid with a hairline (the translucent one let text show through).
- **Tests.** e2e specs accept the confirm sheet (`confirm-sheet-accept`) instead of the browser dialog; the settings spec no longer clicks Save. Full suite on a production build: 197 passed, 4 failed; 2 are the known UC-35 #127/#130 mobile-safari failures, the 2 workspace failures pass when run on their own (`--workers=1`, 20/20).

Still open: Mail-style swipe-to-reveal; Revisión / Estadísticas / Ayuda as pushed screens; a real-device check on iOS Safari.

**Follow-up (PO, 2026-12-13, after deploying v0.23.0-beta2):** text one step smaller (body/rows 15px, captions 12px, large titles 30px; fields and pickers stay 16px) and Inter (next/font) as the stand-in for San Francisco on non-Apple systems. Full suite on a production build: 201 passed, 0 failed.
