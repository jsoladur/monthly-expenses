import { expect, test, type BrowserContext } from "@playwright/test";
import postgres from "postgres";
import { buildSessionCookie, ensureUser } from "./_helpers/auth";
import { uniqueId } from "./_helpers/unique";

// ============================================================================
// UC-34 align fixed expenses with months already created — end-to-end
// (PRD §15 #114, #115, #120, #121).
//
// Months are seeded relative to the real clock (UTC): last month, this month
// and the next two. Last month must never be offered nor touched.
// ============================================================================

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";
const AUTH_SECRET =
  process.env.AUTH_SECRET ?? "75221854ca655e59e773f4082ae8fc4ed28309b9f1b409d90b8edbae53df65bf";
const DB_URL =
  process.env.PLAYWRIGHT_TEST_DATABASE_URL ??
  "postgres://expenses:devpassword@localhost:5432/expenses";

type Period = { year: number; month: number };

function shift(base: Period, delta: number): Period {
  const index = base.year * 12 + (base.month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

const now = new Date();
const THIS_MONTH: Period = { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1 };
const PERIODS = [-1, 0, 1, 2].map((d) => shift(THIS_MONTH, d));

test.describe("UC-34 align with months already created", () => {
  test("offer after create, then remove copies on deactivate", async ({ context, page }) => {
    const user = await ensureUser(DB_URL, AUTH_SECRET, {
      email: `e2e-uc34-${uniqueId()}@example.com`,
      googleSub: `e2e-uc34-sub-${uniqueId()}`,
    });
    await attachSessionCookie(context, user);
    const monthIds = await seedLedger(user.workspaceId);

    await page.goto(`${BASE_URL}/en/templates`);
    await page.getByTestId("new-template").click();
    await page.locator("#new-committed-name").fill("HBO");
    await page.locator("#new-committed-amount").fill("15.99");
    await page.getByRole("button", { name: "Add" }).click();

    // #114: the offer opens with this month and the next two pre-checked.
    const offer = page.getByTestId("align-months-drawer");
    await expect(offer.getByText("Saved. Add HBO to months already created?")).toBeVisible();
    await expect(offer.getByRole("checkbox")).toHaveCount(3);
    for (const box of await offer.getByRole("checkbox").all()) {
      await expect(box).toBeChecked();
    }
    await expect(offer.getByText("This month")).toBeVisible();
    await offer.getByRole("button", { name: "Add to 3 months" }).click();
    await expect(page.getByText("Added to 3 months.")).toBeVisible();

    expect(await countLines(monthIds)).toEqual([0, 1, 1, 1]);
    // Nothing left to add: the row offers no align action.
    await expect(page.getByTestId("align-template")).toHaveCount(0);

    // #120 / #121: deactivate lists the three copies, none checked (PO
    // 2026-12-03); remove the first two, keep the last one.
    await page.getByRole("button", { name: "Deactivate" }).click();
    const remove = page.getByTestId("remove-copies-drawer");
    await expect(remove.getByRole("checkbox")).toHaveCount(3);
    for (const box of await remove.getByRole("checkbox").all()) {
      await expect(box).not.toBeChecked();
    }
    await expect(remove.getByRole("button", { name: "Deactivate only" })).toBeVisible();
    await remove.getByRole("checkbox").nth(0).check();
    await remove.getByRole("checkbox").nth(1).check();
    await remove.getByRole("button", { name: "Deactivate and remove 2 copies" }).click();
    await expect(page.getByText("Removed from 2 months.")).toBeVisible();
    await expect(page.getByText("Inactive", { exact: true })).toBeVisible();

    expect(await countLines(monthIds)).toEqual([0, 0, 0, 1]);
  });

  test("row action adds an existing fixed expense to a month that lacks it", async ({ context, page }) => {
    const user = await ensureUser(DB_URL, AUTH_SECRET, {
      email: `e2e-uc34-row-${uniqueId()}@example.com`,
      googleSub: `e2e-uc34-row-sub-${uniqueId()}`,
    });
    await attachSessionCookie(context, user);
    const monthIds = await seedLedger(user.workspaceId, { withTemplate: true });

    await page.goto(`${BASE_URL}/en/templates`);
    await page.getByTestId("align-template").click();
    const drawer = page.getByTestId("align-months-drawer");
    await expect(drawer.getByText("Add Gym to months already created")).toBeVisible();
    // This month already has it (cloned, unlinked → matched by name); the next two do not.
    await expect(drawer.getByText("Already added")).toBeVisible();
    await expect(drawer.getByRole("checkbox")).toHaveCount(2);
    await expect(drawer.getByRole("button", { name: "Add to months" })).toBeDisabled();
    await drawer.getByRole("checkbox").first().check();
    await drawer.getByRole("button", { name: "Add to 1 month" }).click();
    await expect(page.getByText("Added to 1 month.")).toBeVisible();

    expect(await countLines(monthIds)).toEqual([0, 1, 1, 0]);
  });
});

async function attachSessionCookie(context: BrowserContext, user: { id: string; email: string }) {
  const cookie = await buildSessionCookie({ secret: AUTH_SECRET, userId: user.id, email: user.email });
  await context.addCookies([cookie]);
}

async function seedLedger(
  workspaceId: string,
  opts: { withTemplate?: boolean } = {},
): Promise<string[]> {
  const sql = postgres(DB_URL, { max: 1, prepare: false });
  try {
    await sql`DELETE FROM month WHERE workspace_id = ${workspaceId}`;
    await sql`DELETE FROM template WHERE workspace_id = ${workspaceId}`;
    await sql`DELETE FROM category WHERE workspace_id = ${workspaceId}`;
    const [cat] = await sql<{ id: string }[]>`
      INSERT INTO category (workspace_id, name, kind, active)
      VALUES (${workspaceId}, 'Subscriptions', 'expense', true)
      RETURNING id
    `;
    const ids: string[] = [];
    for (const p of PERIODS) {
      const [m] = await sql<{ id: string }[]>`
        INSERT INTO month (workspace_id, year, month) VALUES (${workspaceId}, ${p.year}, ${p.month})
        RETURNING id
      `;
      ids.push(m!.id);
    }
    if (opts.withTemplate) {
      await sql`
        INSERT INTO template (workspace_id, category_id, name, amount, kind, active)
        VALUES (${workspaceId}, ${cat!.id}, 'Gym', '40.00', 'committed', true)
      `;
      // A pre-0010 copy in this month: cloned, no link.
      await sql`
        INSERT INTO month_fixed_line (month_id, category_id, name, remaining_amount, original_amount, kind, origin)
        VALUES (${ids[1]!}, ${cat!.id}, 'Gym', '40.00', '40.00', 'committed', 'cloned')
      `;
    }
    return ids;
  } finally {
    await sql.end({ timeout: 1 });
  }
}

async function countLines(monthIds: string[]): Promise<number[]> {
  const sql = postgres(DB_URL, { max: 1, prepare: false });
  try {
    const counts: number[] = [];
    for (const id of monthIds) {
      const [row] = await sql<{ n: number }[]>`
        SELECT count(*)::int AS n FROM month_fixed_line WHERE month_id = ${id}
      `;
      counts.push(row?.n ?? 0);
    }
    return counts;
  } finally {
    await sql.end({ timeout: 1 });
  }
}
