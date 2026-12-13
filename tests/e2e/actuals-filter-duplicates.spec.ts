import { expect, test, type BrowserContext } from "@playwright/test";
import postgres from "postgres";
import { buildSessionCookie, ensureUser, type E2EUser } from "./_helpers/auth";
import { uniqueId } from "./_helpers/unique";

// ============================================================================
// UC-37 quick filter (PRD UC-38 / C36, §15 #133–#137) and UC-38 possible
// duplicates (PRD UC-39 / C37, §15 #143, #145) — end-to-end acceptance.
// ============================================================================

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
const AUTH_SECRET =
  process.env.AUTH_SECRET ?? "75221854ca655e59e773f4082ae8fc4ed28309b9f1b409d90b8edbae53df65bf";
const DB_URL =
  process.env.PLAYWRIGHT_TEST_DATABASE_URL ??
  "postgres://expenses:devpassword@localhost:5432/expenses";

const users: E2EUser[] = [];

test.afterAll(async () => {
  const sql = postgres(DB_URL, { max: 1, prepare: false });
  try {
    for (const u of users) {
      const ws = u.workspaceId;
      await sql`DELETE FROM month WHERE workspace_id = ${ws}`;
      await sql`DELETE FROM category WHERE workspace_id = ${ws}`;
      await sql`DELETE FROM workspace_member WHERE workspace_id = ${ws}`;
      await sql`DELETE FROM workspace WHERE id = ${ws}`;
      await sql`DELETE FROM app_user WHERE id = ${u.id}`;
    }
  } finally {
    await sql.end({ timeout: 1 });
  }
});

test.describe("UC-37 quick filter on the month's tickets", () => {
  test("#133–#137 — name, notes, amount prefix, result line, clear", async ({ context, page }) => {
    await seedMonth(context, "filter");
    await page.goto(`${BASE_URL}/en/months/2025/3`);
    const list = page.getByTestId("actuals-list");
    const filter = page.getByTestId("actuals-filter");
    const result = page.getByTestId("actuals-filter-result");
    await expect(list.locator("li")).toHaveCount(5);
    await expect(result).toHaveCount(0);

    // #133 name, case and accents ignored
    await filter.fill("REGALO");
    await expect(list.locator("li")).toHaveCount(1);
    await expect(list).toContainText("Regaló cumpleaños");
    // #136 result line
    await expect(result).toHaveText("1 of 5 · 125.00 €");

    // #134 notes
    await filter.fill("calcetines");
    await expect(list.locator("li")).toHaveCount(1);
    await expect(list).toContainText("Kiabi");

    // #135 amount prefix, comma as dot
    await filter.fill("25");
    await expect(list.locator("li")).toHaveCount(2);
    await expect(list).toContainText("Sfera");
    await expect(list).toContainText("Atlético");
    await expect(list).not.toContainText("Regaló");
    await filter.fill("25,9");
    await expect(list.locator("li")).toHaveCount(1);
    await expect(list).toContainText("Sfera");

    // #136 no match
    await filter.fill("zzz");
    await expect(result).toHaveText("No tickets match");
    await expect(list).toHaveCount(0);

    // #137 clear
    await page.getByTestId("actuals-filter-clear").click();
    await expect(filter).toHaveValue("");
    await expect(list.locator("li")).toHaveCount(5);
    await expect(result).toHaveCount(0);
  });
});

test.describe("UC-38 possible duplicates", () => {
  test("#145 #143 — tag, badge, Review list and Not a duplicate", async ({ context, page }) => {
    await seedMonth(context, "dupes");
    await page.goto(`${BASE_URL}/en/months/2025/3`);

    // #145 two tickets of 6.00 in Clothing are tagged; badge counts the group.
    await expect(page.getByTestId("possible-duplicate-tag")).toHaveCount(2);
    await expect(page.getByTestId("estimate-check-badge")).toHaveText("1");

    await page.getByTestId("month-tab-check").click();
    // v0.24.2: duplicates is the Review tab's first sub-tab, open by default.
    await expect(page.getByTestId("review-tab-duplicates")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page.getByTestId("estimate-check-panel")).toHaveCount(0);
    const panel = page.getByTestId("duplicates-panel");
    await expect(panel.getByTestId("duplicates-none")).toHaveCount(0);
    await expect(panel.getByTestId("duplicate-group")).toHaveCount(1);
    await expect(panel.getByTestId("duplicate-group")).toContainText("Same amount and category");
    await expect(panel.getByTestId("duplicate-group").locator("li")).toHaveCount(2);

    // #143 Not a duplicate → confirm → group and badge gone.
    await panel.getByTestId("duplicate-not-duplicate").click();
    await page.getByTestId("confirm-sheet-accept").click();
    await expect(panel.getByTestId("duplicate-group")).toHaveCount(0);
    await expect(panel.getByTestId("duplicates-none")).toBeVisible();
    await expect(page.getByTestId("estimate-check-badge")).toHaveCount(0);

    await page.getByTestId("month-tab-data").click();
    await expect(page.getByTestId("possible-duplicate-tag")).toHaveCount(0);
  });
});

// March 2025: five tickets; Kiabi and Decathlon are 6.00 € in Clothing.
async function seedMonth(context: BrowserContext, tag: string) {
  const stamp = `${tag}-${uniqueId()}`;
  const user = await ensureUser(DB_URL, AUTH_SECRET, {
    email: `e2e-uc37-${stamp}@example.com`,
    googleSub: `e2e-uc37-sub-${stamp}`,
  });
  users.push(user);
  await context.addCookies([
    await buildSessionCookie({ secret: AUTH_SECRET, userId: user.id, email: user.email }),
  ]);
  const ws = user.workspaceId;
  const sql = postgres(DB_URL, { max: 1, prepare: false });
  try {
    const cats = await sql<{ id: string; name: string }[]>`
      INSERT INTO category (workspace_id, name, kind) VALUES
        (${ws}, 'Clothing', 'expense'),
        (${ws}, 'Leisure', 'expense'),
        (${ws}, 'Gifts', 'expense')
      RETURNING id, name`;
    const id = (name: string) => cats.find((c) => c.name === name)!.id;
    const [m] = await sql<{ id: string }[]>`
      INSERT INTO month (workspace_id, year, month) VALUES (${ws}, 2025, 3) RETURNING id`;
    const rows: [string, string, string, string | null][] = [
      ["Clothing", "Sfera - Abrigo", "25.99", "Tarjeta ECI"],
      ["Leisure", "Entradas Atlético", "250.00", "Partido 16.15"],
      ["Gifts", "Regaló cumpleaños", "125.00", null],
      ["Clothing", "Kiabi", "6.00", "Calcetines"],
      ["Clothing", "Decathlon", "6.00", null],
    ];
    for (const [cat, name, amount, notes] of rows) {
      await sql`INSERT INTO month_actual_expense
          (month_id, category_id, name, observations, amount, created_by_user_id)
        VALUES (${m.id}, ${id(cat)}, ${name}, ${notes}, ${amount}, ${user.id})`;
    }
  } finally {
    await sql.end({ timeout: 1 });
  }
  return user;
}
