import { expect, test, type BrowserContext, type Locator } from "@playwright/test";
import postgres from "postgres";
import { buildSessionCookie, ensureUser, type E2EUser } from "./_helpers/auth";
import { uniqueId } from "./_helpers/unique";

// ============================================================================
// UC-35 — Sum several amounts into one actual expense (PRD C35 / UC-37,
// scenarios #126, #129–#132). The add and edit amount fields of an actual
// accept amounts joined by `+` / `-`; only the result reaches the server and the DB.
// ============================================================================

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
const AUTH_SECRET =
  process.env.AUTH_SECRET ?? "75221854ca655e59e773f4082ae8fc4ed28309b9f1b409d90b8edbae53df65bf";
const DB_URL =
  process.env.PLAYWRIGHT_TEST_DATABASE_URL ??
  "postgres://expenses:devpassword@localhost:5432/expenses";

test.describe("UC-35 sum amounts into one actual expense", () => {
  test("add a ticket typed as a sum saves the result (#126)", async ({ context, page }) => {
    const user = await setup(context, "add");
    await page.goto(`${BASE_URL}/en/months/2026/8`);
    await page.getByTestId("new-actual").click();
    await page.locator("#new-actual-name").fill("Groceries x2");
    const amount = page.locator("#new-actual-amount");
    await amount.fill("12.30+8.45");
    await expect(page.getByText("= 20.75", { exact: true })).toBeVisible();
    await amount.blur();
    await expect(amount).toHaveValue("20.75");
    await expect(page.getByText("12.30+8.45 = 20.75", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Add", exact: true }).click();

    const panel = page.locator("#tabpanel-actuals");
    await expect(panel.getByText("20.75 €", { exact: true })).toBeVisible();
    await expect(page.getByTestId("summary-actuals")).toHaveText("20.75 €");
    expect(await loadActualAmounts(user)).toEqual(["20.75"]);
  });

  test("submitting without leaving the field still sends the result", async ({
    context,
    page,
  }) => {
    const user = await setup(context, "enter");
    await page.goto(`${BASE_URL}/en/months/2026/8`);
    await page.getByTestId("new-actual").click();
    await page.locator("#new-actual-name").fill("Two tickets");
    await page.locator("#new-actual-amount").fill("12.30+8.45");
    await page.locator("#new-actual-amount").press("Enter");
    await expect(
      page.locator("#tabpanel-actuals").getByText("20.75 €", { exact: true }),
    ).toBeVisible();
    expect(await loadActualAmounts(user)).toEqual(["20.75"]);
  });

  test("edit an existing ticket by appending an amount keeps the same row (#130)", async ({
    context,
    page,
  }) => {
    const user = await setup(context, "edit");
    const id = await seedActual(user, "Market", "9.99");
    await page.goto(`${BASE_URL}/en/months/2026/8`);

    await page.getByRole("button", { name: "Edit", exact: true }).click();
    const amount = page.locator(`#edit-actual-amount-${id}`);
    await expect(amount).toHaveValue("9.99");
    await caretToEnd(amount);
    await amount.pressSequentially("+5.01");
    await page.getByRole("button", { name: "Save" }).click();

    await expect(
      page.locator("#tabpanel-actuals").getByText("15.00 €", { exact: true }),
    ).toBeVisible();
    const rows = await loadActuals(user);
    expect(rows).toEqual([{ id, amount: "15.00" }]);
  });

  test("a plain subtraction typed on the keyboard saves the difference (#127)", async ({
    context,
    page,
  }) => {
    const user = await setup(context, "minus");
    const id = await seedActual(user, "Market", "10.00");
    await page.goto(`${BASE_URL}/en/months/2026/8`);

    // Add: 40-6 -> 34.00
    await page.getByTestId("new-actual").click();
    await page.locator("#new-actual-name").fill("Discounted");
    const amount = page.locator("#new-actual-amount");
    await amount.pressSequentially("40-6");
    await expect(amount).toHaveValue("40-6");
    await expect(page.getByText("= 34.00", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(
      page.locator("#tabpanel-actuals").getByText("34.00 €", { exact: true }),
    ).toBeVisible();

    // Edit: 10.00 -> 10.00-3 -> 7.00
    await page.getByRole("button", { name: "Edit", exact: true }).first().click();
    const edit = page.locator(`#edit-actual-amount-${id}`);
    await caretToEnd(edit);
    await edit.pressSequentially("-3");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(
      page.locator("#tabpanel-actuals").getByText("7.00 €", { exact: true }),
    ).toBeVisible();

    expect((await loadActualAmounts(user)).sort()).toEqual(["34.00", "7.00"]);
  });

  test("an unfinished sum saves nothing (#129)", async ({ context, page }) => {
    const user = await setup(context, "invalid");
    await page.goto(`${BASE_URL}/en/months/2026/8`);
    await page.getByTestId("new-actual").click();
    await page.locator("#new-actual-name").fill("Broken");
    await page.locator("#new-actual-amount").fill("12.30+");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByText(/^Join amounts with \+ or -/).first()).toBeVisible();
    expect(await loadActualAmounts(user)).toEqual([]);
  });

  test("phone buttons: + appends, ± flips the last amount (#131)", async ({
    context,
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const user = await setup(context, "phone");
    await page.goto(`${BASE_URL}/en/months/2026/8`);
    await page.getByTestId("new-actual").click();
    await page.locator("#new-actual-name").fill("Refund mix");
    const amount = page.locator("#new-actual-amount");
    await amount.fill("20");
    await page.getByRole("button", { name: "Sum another amount" }).click();
    await amount.pressSequentially("5.5");
    await page.getByRole("button", { name: "Switch between positive and negative" }).click();
    await expect(amount).toHaveValue("20-5.5");
    await expect(amount).toBeFocused();
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(
      page.locator("#tabpanel-actuals").getByText("14.50 €", { exact: true }),
    ).toBeVisible();
    expect(await loadActualAmounts(user)).toEqual(["14.50"]);
  });

  test("phone − button builds a subtraction (#131)", async ({ context, page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const user = await setup(context, "phone-minus");
    await page.goto(`${BASE_URL}/en/months/2026/8`);
    await page.getByTestId("new-actual").click();
    await page.locator("#new-actual-name").fill("Coupon");
    const amount = page.locator("#new-actual-amount");
    await amount.fill("40");
    await page.getByRole("button", { name: "Subtract an amount" }).click();
    await expect(amount).toBeFocused();
    await amount.pressSequentially("6");
    await expect(amount).toHaveValue("40-6");
    await expect(page.getByText("= 34.00", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(
      page.locator("#tabpanel-actuals").getByText("34.00 €", { exact: true }),
    ).toBeVisible();
    expect(await loadActualAmounts(user)).toEqual(["34.00"]);
  });

  test("the income amount field has no sum button (#132)", async ({ context, page }) => {
    const user = await setup(context, "income");
    await withSql(
      (sql) => sql`
        INSERT INTO category (workspace_id, name, kind, active)
        VALUES (${user.id}, 'Salary', 'income', true)
      `,
    );
    await page.goto(`${BASE_URL}/en/months/2026/8`);
    await page.getByRole("tab", { name: /Incomes/ }).click();
    await page.getByTestId("new-income").click();
    await expect(page.locator("#new-income-amount")).toBeVisible();
    await expect(page.getByRole("button", { name: "Sum another amount" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Subtract an amount" })).toHaveCount(0);
  });

  test("Spanish label for the + button", async ({ context, page }) => {
    await setup(context, "es");
    await page.goto(`${BASE_URL}/es/months/2026/8`);
    await page.getByTestId("new-actual").click();
    await expect(page.getByRole("button", { name: "Sumar otro importe" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Restar un importe" })).toBeVisible();
  });
});

// ---------------------------------------------------------------------------

async function setup(context: BrowserContext, tag: string): Promise<E2EUser> {
  const user = await ensureUser(DB_URL, AUTH_SECRET, {
    email: `e2e-uc35-${tag}-${uniqueId()}@example.com`,
    googleSub: `e2e-uc35-${tag}-sub-${uniqueId()}`,
  });
  const cookie = await buildSessionCookie({
    secret: AUTH_SECRET,
    userId: user.id,
    email: user.email,
  });
  await context.addCookies([cookie]);
  await withSql(async (sql) => {
    await sql`INSERT INTO month (workspace_id, year, month) VALUES (${user.id}, 2026, 8)`;
    await sql`
      INSERT INTO category (workspace_id, name, kind, active)
      VALUES (${user.id}, 'Groceries', 'expense', true)
    `;
  });
  return user;
}

async function seedActual(user: E2EUser, name: string, amount: string): Promise<string> {
  return withSql(async (sql) => {
    const [row] = await sql<{ id: string }[]>`
      INSERT INTO month_actual_expense (month_id, category_id, name, amount, created_by_user_id)
      SELECT month.id, category.id, ${name}, ${amount}, ${user.id}
      FROM month, category
      WHERE month.workspace_id = ${user.id} AND category.workspace_id = ${user.id}
        AND category.kind = 'expense'
      RETURNING id::text
    `;
    if (!row) throw new Error("seedActual: insert returned no row");
    return row.id;
  });
}

async function loadActuals(user: E2EUser): Promise<{ id: string; amount: string }[]> {
  return withSql(
    (sql) => sql<{ id: string; amount: string }[]>`
      SELECT month_actual_expense.id::text AS id, month_actual_expense.amount::text AS amount
      FROM month_actual_expense
      INNER JOIN month ON month.id = month_actual_expense.month_id
      WHERE month.workspace_id = ${user.id}
      ORDER BY month_actual_expense.created_at
    `,
  );
}

async function loadActualAmounts(user: E2EUser): Promise<string[]> {
  return (await loadActuals(user)).map((row) => row.amount);
}

async function withSql<T>(fn: (sql: postgres.Sql) => Promise<T>): Promise<T> {
  const sql = postgres(DB_URL, { max: 1, prepare: false });
  try {
    return await fn(sql);
  } finally {
    await sql.end({ timeout: 1 });
  }
}

// Puts the caret at the end of a text field. `End` does not move the caret in
// WebKit on macOS (mobile-safari project), and a phone keyboard has no End key.
async function caretToEnd(field: Locator): Promise<void> {
  await field.focus();
  await field.evaluate((el) => {
    const input = el as HTMLInputElement;
    const end = input.value.length;
    input.setSelectionRange(end, end);
  });
}
