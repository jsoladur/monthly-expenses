import { getTranslations } from "next-intl/server";
import { Bookmark, Receipt, Sigma, Wallet, type LucideIcon } from "lucide-react";
import { formatMoney } from "@/i18n/format";
import { IconSquare } from "@/components/ui/icon-square";
import type { MonthSummary } from "@/server/services/summary";

export interface SummaryBlockProps {
  summary: MonthSummary;
  currency: string;
}

// UC-24: when the month has savings-category rows, the hero spells out
// the money rule as a ledger line under "Left over":
//   + Invested = Total saved
// Months without savings rows render exactly as before.
export async function SummaryBlock({ summary, currency }: SummaryBlockProps) {
  const t = await getTranslations("months.summary");
  const negative = summary.potentialSavings < 0;

  return (
    <section
      aria-labelledby="summary-heading"
      className="flex flex-col gap-4"
    >
      <div
        className={
          negative
            ? "bg-destructive rounded-[1.625rem] p-5"
            : "rounded-[1.625rem] p-5"
        }
        style={!negative ? { background: "var(--brand-gradient)" } : undefined}
      >
        <h2 id="summary-heading" className="text-[14px] font-medium text-white/85">
          {t("savings")}
        </h2>
        <p
          className="amount text-[2.75rem] leading-tight font-bold tracking-tight text-white md:text-5xl"
          data-testid="summary-savings"
        >
          {formatMoney(summary.potentialSavings, currency)}
        </p>
        {summary.hasSavingsRows && (
          <dl
            className="mt-4 flex items-end gap-3 border-t border-white/30 pt-3 text-white sm:gap-4"
            title={t("totalSavedHelp")}
          >
            <SavingsTerm
              operator="+"
              label={t("invested")}
              value={formatMoney(summary.investedTotal, currency)}
              testId="summary-invested"
            />
            <SavingsTerm
              operator="="
              label={t("totalSaved")}
              value={formatMoney(summary.totalSaved, currency)}
              testId="summary-total-saved"
              strong
            />
          </dl>
        )}
      </div>
      {/* iOS inset grouped list: one row per total, coloured icon first. */}
      <div className="ios-list">
        <SummaryCell icon={Wallet} color="#34C759" label={t("income")} cents={summary.incomesTotal} currency={currency} testId="summary-income" />
        <SummaryCell icon={Receipt} color="#007AFF" label={t("actuals")} cents={summary.actualsTotal} currency={currency} testId="summary-actuals" />
        <SummaryCell icon={Bookmark} color="#FF9500" label={t("reserved")} cents={summary.reservedRemainingTotal} currency={currency} testId="summary-reserved" />
        <SummaryCell
          icon={Sigma}
          color="#8E8E93"
          label={t(summary.hasSavingsRows ? "totalExpensesInclInvested" : "totalExpenses")}
          cents={summary.actualsTotal + summary.reservedRemainingTotal}
          currency={currency}
          testId="summary-total-expenses"
          highlight
          caption={
            summary.hasSavingsRows ? (
              <>
                {t("spending")}{" "}
                <span className="amount" data-testid="summary-spending">
                  {formatMoney(summary.spendingTotal, currency)}
                </span>
              </>
            ) : undefined
          }
        />
      </div>
    </section>
  );
}

function SavingsTerm({
  operator,
  label,
  value,
  testId,
  strong,
}: {
  operator: "+" | "=";
  label: string;
  value: string;
  testId: string;
  strong?: boolean;
}) {
  return (
    <div className="flex min-w-0 items-end gap-2 sm:gap-3">
      <span aria-hidden className="pb-4 text-xl leading-none font-light text-white/70">
        {operator}
      </span>
      <div className="flex min-w-0 flex-col">
        <dt className="order-2 text-xs text-white/80">{label}</dt>
        <dd
          className={`amount order-1 truncate leading-tight ${strong ? "text-lg font-semibold md:text-xl" : "text-[15px] font-medium md:text-lg"}`}
          data-testid={testId}
        >
          {value}
        </dd>
      </div>
    </div>
  );
}

function SummaryCell({
  icon,
  color,
  label,
  cents,
  currency,
  testId,
  highlight,
  caption,
}: {
  icon: LucideIcon;
  color: string;
  label: string;
  cents: number;
  currency: string;
  testId: string;
  highlight?: boolean;
  caption?: React.ReactNode;
}) {
  // A row of the grouped list (`.ios-row`: its hairline starts after the icon).
  return (
    <div className="ios-row flex min-h-[3.25rem] items-center gap-3 px-4 py-2">
      <IconSquare icon={icon} color={color} />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className={`truncate text-[15px] leading-tight ${highlight ? "font-semibold" : ""}`}>{label}</span>
        {caption && <span className="text-muted-foreground text-[12px]">{caption}</span>}
      </div>
      <span
        className={`amount shrink-0 text-[15px] ${highlight ? "font-semibold" : "text-muted-foreground"}`}
        data-testid={testId}
      >
        {formatMoney(cents, currency)}
      </span>
    </div>
  );
}
