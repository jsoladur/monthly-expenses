"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { PieChart, Pie, Cell, ResponsiveContainer, Legend, Tooltip } from "recharts";
import { AddTemplateForm, type CreatedTemplate } from "./add-template-form";
import { AlignMonthsDrawer, type AlignTarget } from "./align-months-drawer";
import { TemplateRow } from "./template-row";
import { formatMoney } from "@/i18n/format";
import { Collapsible } from "@/components/ui/collapsible";
import {
  ChartTooltip,
  CHART_LEGEND_WRAPPER,
  CHART_TOOLTIP_PROPS,
} from "@/components/chart-tooltip";
import { CreateDrawer } from "@/components/create-drawer";
import { TemplateKindTag } from "@/app/[locale]/templates/template-kind-tag";

type Kind = "committed" | "estimated";

export interface TemplateRowData {
  id: string;
  categoryId: string;
  categoryName: string;
  kind: Kind;
  name: string;
  observations: string;
  amountCents: number;
  // UC-20 month schedule: null = every month.
  months: number[] | null;
  // UC-29 last payment month (committed only): null = none.
  endMonth: { year: number; month: number } | null;
  active: boolean;
  // UC-34: current/upcoming months already created. null = not loaded
  // (Reader / Editor never see the align or remove-copies controls).
  alignment: RowAlignment | null;
}

export interface MonthOption {
  id: string;
  year: number;
  month: number;
}

export interface CopyOption {
  lineId: string;
  monthId: string;
  year: number;
  month: number;
  remainingCents: number;
  /** remaining ≠ original amount */
  edited: boolean;
  matchedBy: "link" | "name";
}

export interface RowAlignment {
  offered: MonthOption[];
  alreadyAdded: MonthOption[];
  copies: CopyOption[];
}

export interface CategoryOption {
  id: string;
  name: string;
}

const COLORS = [
  "hsl(var(--primary))",
  "hsl(var(--chart-2))",
  "hsl(var(--chart-3))",
  "hsl(var(--chart-4))",
  "hsl(var(--chart-5))",
  "hsl(var(--accent))",
  "hsl(var(--destructive))",
  "hsl(var(--muted-foreground))",
];

export function TemplatesScreen({
  initialTemplates,
  expenseCategories,
  currency,
  canManage = true,
  today,
}: {
  locale: string;
  currency: string;
  initialTemplates: TemplateRowData[];
  expenseCategories: CategoryOption[];
  /** UC-31 §3: the fixed/estimated catalog is Admin+. */
  canManage?: boolean;
  /** UC-34: the current calendar month (server, UTC). */
  today: { year: number; month: number };
}) {
  const t = useTranslations("templates");
  const [kind, setKind] = useState<Kind>("committed");
  // UC-34: right after a create, offer the new fixed expense to the months
  // already created that would take it (all pre-checked).
  const [offer, setOffer] = useState<AlignTarget | null>(null);
  const [offerOpen, setOfferOpen] = useState(false);
  const [offerNotice, setOfferNotice] = useState<string | null>(null);
  const handleCreated = (created: CreatedTemplate) => {
    setOfferNotice(null);
    if (created.alignOffer.length === 0) return;
    setOffer({
      templateId: created.id,
      name: created.name,
      kind: created.kind,
      amountCents: wireAmountToCents(created.amount),
      offered: created.alignOffer,
      alreadyAdded: [],
    });
    setOfferOpen(true);
  };
  const rows = initialTemplates.filter((row) => row.kind === kind);
  const activeTemplates = initialTemplates.filter((row) => row.active);

  const totalMonthlyExpenses = activeTemplates.reduce(
    (sum, row) => sum + row.amountCents,
    0,
  );

  const categoryData = aggregateByCategory(activeTemplates);
  const categoryPercentData = toPercentages(categoryData);
  const hasCategoryData = categoryData.length > 0;
  const moneyTip = (
    <Tooltip
      content={<ChartTooltip formatValue={(v) => formatMoney(v, currency)} />}
      {...CHART_TOOLTIP_PROPS}
    />
  );
  const percentTip = (
    <Tooltip
      content={<ChartTooltip formatValue={(v) => `${v.toFixed(1)}%`} />}
      {...CHART_TOOLTIP_PROPS}
    />
  );

  return (
    <section className="flex flex-col gap-4">
      <div className="rounded-lg p-5" style={{ background: "linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)" }}>
        <h2 className="text-white/80 text-sm font-medium">
          {t("totalMonthlyExpenses")}
        </h2>
        <p className="amount text-2xl font-semibold text-white md:text-3xl">
          {formatMoney(totalMonthlyExpenses, currency)}
        </p>
      </div>

      {hasCategoryData && (
        <Collapsible title={t("distribution")}>
          <div className="grid gap-6 md:grid-cols-2">
            <div>
              <p className="text-muted-foreground mb-2 text-center text-xs">
                {t("percent")}
              </p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryPercentData}
                      cx="50%"
                      cy="50%"
                      innerRadius={40}
                      outerRadius={80}
                      paddingAngle={2}
                      dataKey="percent"
                      nameKey="name"
                    >
                      {categoryPercentData.map((_, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Legend wrapperStyle={CHART_LEGEND_WRAPPER} />
                    {percentTip}
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div>
              <p className="text-muted-foreground mb-2 text-center text-xs">
                {t("absolute")}
              </p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryData}
                      cx="50%"
                      cy="50%"
                      innerRadius={40}
                      outerRadius={80}
                      paddingAngle={2}
                      dataKey="value"
                      nameKey="name"
                    >
                      {categoryData.map((_, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Legend wrapperStyle={CHART_LEGEND_WRAPPER} />
                    {moneyTip}
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </Collapsible>
      )}

      <div
        role="tablist"
        aria-label={t("title")}
        className="bg-muted/40 inline-flex w-full rounded-lg p-1 text-sm"
      >
        {(["committed", "estimated"] as const).map((option) => {
          const isActive = option === kind;
          return (
            <button
              key={option}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-current={isActive ? "page" : undefined}
              onClick={() => setKind(option)}
              className={`flex-1 rounded-md px-3 py-2 font-medium transition-all cursor-pointer ${
                isActive
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
              }`}
            >
              {t(`kind.${option}`)}
            </button>
          );
        })}
      </div>

      {canManage && (
        expenseCategories.length === 0 ? (
          // Nothing to create yet: show the form's "create a category first" hint inline.
            <AddTemplateForm
              kind={kind}
              currency={currency}
              expenseCategories={expenseCategories}
            />
        ) : (
        <CreateDrawer label={t("new")} testId="new-template">
          {(close) => (
            <div className="flex flex-col gap-3">
            <TemplateKindTag kind={kind} />
            <AddTemplateForm
              kind={kind}
              currency={currency}
              expenseCategories={expenseCategories}
              onCreated={(created) => {
                close();
                handleCreated(created);
              }}
            />
            </div>
          )}
        </CreateDrawer>
        )
      )}

      {canManage && (
        <AlignMonthsDrawer
          open={offerOpen}
          onOpenChange={setOfferOpen}
          target={offer}
          currency={currency}
          today={today}
          preselect
          onAligned={setOfferNotice}
        />
      )}
      {offerNotice && (
        <p role="status" className="text-success-foreground px-1 text-sm">
          {offerNotice}
        </p>
      )}

      {rows.length === 0 ? (
        <p className="text-muted-foreground px-1 py-6 text-center text-sm">
          {t("empty")}
        </p>
      ) : (
        <ul className="ios-list">
          {rows.map((row) => (
            <TemplateRow
              key={row.id}
              template={row}
              currency={currency}
              expenseCategories={expenseCategories}
              canManage={canManage}
              today={today}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function aggregateByCategory(templates: TemplateRowData[]) {
  const map = new Map<string, number>();
  for (const template of templates) {
    const current = map.get(template.categoryName) ?? 0;
    map.set(template.categoryName, current + template.amountCents);
  }
  return Array.from(map.entries())
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
}

function toPercentages(data: { name: string; value: number }[]) {
  const total = data.reduce((sum, d) => sum + d.value, 0);
  if (total === 0) return data.map((d) => ({ ...d, percent: 0 }));
  return data.map((d) => ({
    ...d,
    percent: (d.value / total) * 100,
  }));
}

// "15.99" / "-20.00" (wire format, PRD C9) → integer cents (ADR-5).
function wireAmountToCents(amount: string): number {
  const negative = amount.startsWith("-");
  const [whole = "0", frac = "00"] = (negative ? amount.slice(1) : amount).split(".");
  const cents = Number.parseInt(whole, 10) * 100 + Number.parseInt(frac.padEnd(2, "0").slice(0, 2), 10);
  return negative ? -cents : cents;
}
