import { expect, test, type BrowserContext } from "@playwright/test";
import postgres from "postgres";
import { buildSessionCookie, ensureUser } from "./_helpers/auth";
import { uniqueId } from "./_helpers/unique";

// ============================================================================
// UC-05 templates — end-to-end acceptance.
//
// Auth bypass: same helper as UC-03/UC-04 — seed an `app_user` row + forge
// an Auth.js session cookie via `next-auth/jwt#encode`. The app decodes the
// cookie the same way it decodes one produced by a real Google sign-in.
//
// Acceptance criteria covered:
//   - load /<locale>/templates and verify the clone copy is visible
//   - create a committed template (need an active expense category first —
//     the seed inserts one)
//   - the row appears with category + amount in €
//   - deactivate hides the row behind an "Inactive" badge and the action
//     label flips to "Reactivate"
//   - reactivate restores it
//   - the Spanish variant loads the translated copy
// ============================================================================

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
const AUTH_SECRET =
  process.env.AUTH_SECRET ?? "75221854ca655e59e773f4082ae8fc4ed28309b9f1b409d90b8edbae53df65bf";
const DB_URL =
  process.env.PLAYWRIGHT_TEST_DATABASE_URL ??
  "postgres://expenses:devpassword@localhost:5432/expenses";

test.describe("UC-05 fixed/estimated templates", () => {
  test("create / deactivate / reactivate (UC-05 acceptance)", async ({
    context,
    page,
  }) => {
    const user = await ensureUser(DB_URL, AUTH_SECRET, {
      email: `e2e-uc05-${uniqueId()}@example.com`,
      googleSub: `e2e-uc05-sub-${uniqueId()}`,
    });
    await attachSessionCookie(context, user);
    await resetUserState(DB_URL, user.id);

    // Seed an active expense category so the picker has options.
    await seedActiveExpenseCategory(DB_URL, user.id, "Groceries");

    await page.goto(`${BASE_URL}/en/templates`);

    // Heading + PRD §19 clone copy.
    await expect(page.getByRole("heading", { level: 1, name: "Fixed expenses" })).toBeVisible();

    // Add a committed template.
    await page.getByTestId("new-template").click();
    // v0.24.3: the sheet names the kind of the selected tab.
    await expect(page.getByTestId("template-kind-tag")).toHaveText("Committed expense");
    await page.locator("#new-committed-name").fill("Weekly groceries");
    await page.locator("#new-committed-amount").fill("150.00");
    await page.getByRole("button", { name: "Add" }).click();

    // Row appears with category + amount in €.
    await expect(page.getByText("Weekly groceries", { exact: true })).toBeVisible();
    await expect(page.getByText("Groceries · 150.00 €", { exact: true })).toBeVisible();

    // Deactivate.
    await page.getByRole("button", { name: "Deactivate" }).click();
    await expect(page.getByText("Inactive", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Reactivate" })).toBeVisible();

    // Reactivate.
    await page.getByRole("button", { name: "Reactivate" }).click();
    await expect(page.getByText("Inactive", { exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Deactivate" })).toBeVisible();
  });

  test("long observations keep edit and deactivate buttons visible on a narrow viewport", async ({
    context,
    page,
  }) => {
    const user = await ensureUser(DB_URL, AUTH_SECRET, {
      email: `e2e-uc05-obs-${uniqueId()}@example.com`,
      googleSub: `e2e-uc05-obs-sub-${uniqueId()}`,
    });
    await attachSessionCookie(context, user);
    await resetUserState(DB_URL, user.id);
    await seedActiveExpenseCategory(DB_URL, user.id, "Vivienda");

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE_URL}/en/templates`);

    const notes =
      "84 meses - 1ª cuota Oct 2026 - Ult. Cuota Sept 2033 extra payment schedule notes";
    await page.getByTestId("new-template").click();
    await page.locator("#new-committed-name").fill("Tesla Model 3");
    await page.locator("#new-committed-observations").fill(notes);
    await page.locator("#new-committed-amount").fill("44.33");
    await page.getByRole("button", { name: "Add" }).click();

    const row = page.locator("li").filter({ hasText: "Tesla Model 3" });
    await expect(row.getByRole("button", { name: "Edit" })).toBeInViewport();
    await expect(row.getByRole("button", { name: "Deactivate" })).toBeInViewport();
  });

  test("language switch renders the templates screen in Spanish", async ({
    context,
    page,
  }) => {
    const user = await ensureUser(DB_URL, AUTH_SECRET, {
      email: `e2e-uc05-es-${uniqueId()}@example.com`,
      googleSub: `e2e-uc05-es-sub-${uniqueId()}`,
    });
    await attachSessionCookie(context, user);
    await resetUserState(DB_URL, user.id);

    await page.goto(`${BASE_URL}/es/templates`);
    await expect(page.getByRole("heading", { level: 1, name: "Gastos fijos" })).toBeVisible();
    await expect(page.getByText("Aún no hay gastos fijos.")).toBeVisible();
  });

  test("new and edit sheets show the selected tab's kind (v0.24.3)", async ({
    context,
    page,
  }) => {
    const user = await ensureUser(DB_URL, AUTH_SECRET, {
      email: `e2e-uc05-${uniqueId()}@example.com`,
      googleSub: `e2e-uc05-sub-${uniqueId()}`,
    });
    await attachSessionCookie(context, user);
    await resetUserState(DB_URL, user.id);
    await seedActiveExpenseCategory(DB_URL, user.id, "Leisure");

    await page.goto(`${BASE_URL}/es/templates`);
    await page.getByRole("tab", { name: "Estimada" }).click();
    await page.getByTestId("new-template").click();
    const tag = page.getByTestId("template-kind-tag");
    await expect(tag).toHaveText("Gasto estimado");
    await expect(tag).toHaveAttribute("data-kind", "estimated");
    await page.locator("#new-estimated-name").fill("Cine");
    await page.locator("#new-estimated-amount").fill("30.00");
    await page.getByRole("button", { name: "Añadir" }).click();
    await expect(page.getByText("Cine", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Editar" }).click();
    await expect(page.getByTestId("edit-sheet").getByTestId("template-kind-tag")).toHaveText(
      "Gasto estimado",
    );
    await page.getByRole("button", { name: "Cancelar" }).click();

    await page.getByRole("tab", { name: "Comprometida" }).click();
    await page.getByTestId("new-template").click();
    await expect(page.getByTestId("template-kind-tag")).toHaveText("Gasto comprometido");
  });

  test("month schedule + hard delete (UC-20 acceptance)", async ({ context, page }) => {
    const user = await ensureUser(DB_URL, AUTH_SECRET, {
      email: `e2e-uc20-${uniqueId()}@example.com`,
      googleSub: `e2e-uc20-sub-${uniqueId()}`,
    });
    await attachSessionCookie(context, user);
    await resetUserState(DB_URL, user.id);
    await seedActiveExpenseCategory(DB_URL, user.id, "Utilities");

    await page.goto(`${BASE_URL}/en/templates`);

    // Add "Water" scheduled for Jan, Mar, Jul, Oct: toggle on starts with no
    // month selected, so pick the four that apply.
    await page.getByTestId("new-template").click();
    await page.locator("#new-committed-name").fill("Water");
    await page.locator("#new-committed-amount").fill("60.00");
    await page.getByLabel("Only in some months").check();
    for (const m of ["Jan", "Mar", "Jul", "Oct"]) {
      await page.getByRole("button", { name: m, exact: true }).click();
    }
    await page.getByRole("button", { name: "Add" }).click();
    await expect(page.getByText("Copied in: Jan · Mar · Jul · Oct")).toBeVisible();

    // Deselecting every month blocks the save with a keyed error.
    await page.getByRole("button", { name: "Edit" }).click();
    for (const m of ["Jan", "Mar", "Jul", "Oct"]) {
      await page.getByRole("button", { name: m, exact: true }).click();
    }
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText(/Pick at least one month/)).toBeVisible();

    // Cancel the edit, then Delete from the row after confirming.
    await page.getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("button", { name: "Delete" }).click();
    await page.getByTestId("confirm-sheet-accept").click();
    await expect(page.getByText("No fixed expenses yet.")).toBeVisible();

    const sql = postgres(DB_URL, { max: 1, prepare: false });
    try {
      const rows = await sql`SELECT id FROM template WHERE workspace_id = ${user.id}`;
      expect(rows.length).toBe(0);
    } finally {
      await sql.end({ timeout: 1 });
    }
  });

  test("last payment month ends a loan when its month is created (UC-29 acceptance)", async ({
    context,
    page,
  }) => {
    const user = await ensureUser(DB_URL, AUTH_SECRET, {
      email: `e2e-uc29-${uniqueId()}@example.com`,
      googleSub: `e2e-uc29-sub-${uniqueId()}`,
    });
    await attachSessionCookie(context, user);
    await resetUserState(DB_URL, user.id);
    await seedActiveExpenseCategory(DB_URL, user.id, "Loans");

    await page.goto(`${BASE_URL}/en/templates`);

    // Estimated fixed expenses do not offer a last payment.
    await page.getByRole("tab", { name: "Estimated" }).click();
    await expect(page.getByLabel("Has a last payment")).toHaveCount(0);
    await page.getByRole("tab", { name: "Committed" }).click();

    // A year that is not a year blocks the save with a keyed error.
    await page.getByTestId("new-template").click();
    await page.locator("#new-committed-name").fill("Car loan");
    await page.locator("#new-committed-amount").fill("250.00");
    await page.getByLabel("Has a last payment").check();
    await page.locator("#new-committed-end-month").selectOption("3");
    await page.locator("#new-committed-end-year").fill("27");
    await page.getByRole("button", { name: "Add" }).click();
    await expect(page.getByText(/four-digit year/)).toBeVisible();

    // React resets the uncontrolled name input after a form action.
    await page.locator("#new-committed-name").fill("Car loan");
    await page.locator("#new-committed-end-year").fill("2027");
    await expect(page.getByText(/Copied for the last time in March 2027/)).toBeVisible();
    await page.getByRole("button", { name: "Add" }).click();
    await expect(page.getByText("Last payment: March 2027")).toBeVisible();
    await expect(page.getByText("Inactive", { exact: true })).toHaveCount(0);

    // Creating the last payment month copies the loan one last time…
    await page.goto(`${BASE_URL}/en`);
    // Both fields are controlled: a value typed before hydration is reset to
    // today's month, so retry until the picked period survives.
    await page.getByTestId("new-month").click();
    const year = page.locator('input[name="year"]');
    const month = page.locator('select[name="month"]');
    await expect(async () => {
      await year.fill("");
      await year.fill("2027");
      await month.selectOption("3");
      await page.waitForTimeout(300);
      await expect(year).toHaveValue("2027", { timeout: 500 });
      await expect(month).toHaveValue("3", { timeout: 500 });
    }).toPass({ timeout: 15_000 });
    await page.getByRole("button", { name: "Create" }).click();
    await page.waitForURL(/\/months\/2027\/3/);
    await page.getByRole("button", { name: "Committed 1" }).click();
    await expect(page.getByText("Car loan").first()).toBeVisible();

    // …and deactivates it in the catalog, without deleting it.
    await page.goto(`${BASE_URL}/en/templates`);
    await expect(page.getByText("Inactive", { exact: true })).toBeVisible();
    await expect(page.getByText("Last payment: March 2027")).toBeVisible();

    // Reactivating asks first, then clears the last payment month.
    await page.getByRole("button", { name: "Reactivate" }).click();
    const confirmText = (await page.getByTestId("confirm-sheet").textContent()) ?? "";
    await page.getByTestId("confirm-sheet-accept").click();
    await expect(page.getByText("Inactive", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Last payment: March 2027")).toHaveCount(0);
    expect(confirmText).toContain("March 2027");

    const sql = postgres(DB_URL, { max: 1, prepare: false });
    try {
      const rows = await sql<
        { active: boolean; end_year: number | null; end_month: number | null }[]
      >`SELECT active, end_year, end_month FROM template WHERE workspace_id = ${user.id}`;
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ active: true, end_year: null, end_month: null });
    } finally {
      await sql.end({ timeout: 1 });
    }
  });
});

// ----------------------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------------------

async function attachSessionCookie(context: BrowserContext, user: { id: string; email: string }) {
  const cookie = await buildSessionCookie({
    secret: AUTH_SECRET,
    userId: user.id,
    email: user.email,
  });
  await context.addCookies([cookie]);
}

async function resetUserState(dbUrl: string, userId: string): Promise<void> {
  const sql = postgres(dbUrl, { max: 1, prepare: false });
  try {
    await sql`DELETE FROM template WHERE workspace_id = ${userId}`;
    await sql`DELETE FROM category WHERE workspace_id = ${userId}`;
  } finally {
    await sql.end({ timeout: 1 });
  }
}

async function seedActiveExpenseCategory(
  dbUrl: string,
  userId: string,
  name: string,
): Promise<void> {
  const sql = postgres(dbUrl, { max: 1, prepare: false });
  try {
    await sql`
      INSERT INTO category (workspace_id, name, kind, active)
      VALUES (${userId}, ${name}, 'expense', true)
    `;
  } finally {
    await sql.end({ timeout: 1 });
  }
}
