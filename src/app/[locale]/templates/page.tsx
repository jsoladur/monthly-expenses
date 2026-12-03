import { redirect } from "@/i18n/navigation";
import { hasLocale } from "next-intl";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { resolveActiveWorkspace } from "@/server/auth/require-workspace-access";
import { roleAllows } from "@/lib/workspace-roles";
import { listTemplatesForManagement } from "@/server/services/templates";
import { listActiveCategoriesForPicker } from "@/server/services/categories";
import { getWorkspaceCurrency } from "@/server/services/workspaces";
import { getAlignmentOverview } from "@/server/services/template-alignment";
import { currentPeriod } from "@/lib/template-alignment";
import { TemplatesScreen } from "./templates-screen";
import { routing } from "@/i18n/routing";
import { AppShell } from "@/components/app-shell";
import { auth, signOut } from "@/auth";

export default async function TemplatesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    redirect({ href: "/templates", locale: routing.defaultLocale });
  }
  setRequestLocale(locale);

  const access = await resolveActiveWorkspace(locale);
  const canManage = roleAllows(access.role, "manageTemplates");
  // UC-34: one "now" for the whole render, so offers and copies agree.
  const now = new Date();
  const [templates, expenseCategories, profileSettings, t, session, alignment] = await Promise.all([
    listTemplatesForManagement(access, undefined),
    listActiveCategoriesForPicker(access, "expense"),
    getWorkspaceCurrency(access),
    getTranslations({ locale, namespace: "templates" }),
    auth(),
    canManage ? getAlignmentOverview(access, now) : Promise.resolve(null),
  ]);

  const currency = profileSettings;
  const email = session?.user?.email ?? "";
  const displayName = session?.user?.name ?? null;
  const avatarUrl = session?.user?.image ?? null;

  async function startSignOut() {
    "use server";
    await signOut({ redirectTo: `/${locale}/sign-in` });
  }

  return (
    <AppShell email={email} displayName={displayName} avatarUrl={avatarUrl} signOutAction={startSignOut}>
      <div className="flex flex-col gap-6">
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <TemplatesScreen
          locale={locale}
          currency={currency}
          canManage={canManage}
          today={currentPeriod(now)}
          initialTemplates={templates.map((row) => ({
            id: row.id,
            categoryId: row.categoryId,
            categoryName: resolveCategoryName(row.categoryId, expenseCategories),
            kind: row.kind,
            name: row.name,
            observations: row.observations ?? "",
            amountCents: amountStringToCents(row.amount),
            months: row.months ?? null,
            endMonth:
              row.endYear !== null && row.endMonth !== null
                ? { year: row.endYear, month: row.endMonth }
                : null,
            active: row.active,
            alignment: toRowAlignment(alignment?.get(row.id)),
          }))}
          expenseCategories={expenseCategories.map((row) => ({ id: row.id, name: row.name }))}
        />
      </div>
    </AppShell>
  );
}

function toRowAlignment(
  entry:
    | {
        offered: { id: string; year: number; month: number }[];
        alreadyAdded: { id: string; year: number; month: number }[];
        copies: {
          lineId: string;
          monthId: string;
          year: number;
          month: number;
          remainingAmount: string;
          originalAmount: string;
          matchedBy: "link" | "name";
        }[];
      }
    | undefined,
) {
  if (!entry) return null;
  return {
    offered: entry.offered,
    alreadyAdded: entry.alreadyAdded,
    copies: entry.copies.map((c) => ({
      lineId: c.lineId,
      monthId: c.monthId,
      year: c.year,
      month: c.month,
      remainingCents: amountStringToCents(c.remainingAmount),
      edited: c.remainingAmount !== c.originalAmount,
      matchedBy: c.matchedBy,
    })),
  };
}

function resolveCategoryName(
  categoryId: string,
  categories: ReadonlyArray<{ id: string; name: string }>,
): string {
  return categories.find((c) => c.id === categoryId)?.name ?? "—";
}

function amountStringToCents(amount: string): number {
  const sign = amount.startsWith("-") ? -1 : 1;
  const digits = amount.startsWith("-") ? amount.slice(1) : amount;
  const [whole, frac = "00"] = digits.split(".");
  return sign * (Number.parseInt(whole, 10) * 100 + Number.parseInt(frac.padEnd(2, "0"), 10));
}
