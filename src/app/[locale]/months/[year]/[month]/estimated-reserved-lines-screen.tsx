"use client";

import { CategoryBadge } from "@/components/ui/category-badge";
import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { useConfirm } from "@/components/confirm-sheet";
import { EditSheet } from "@/components/edit-sheet";
import { AmountInput } from "@/components/amount-input";
import { centsToInputString, formatMoney } from "@/i18n/format";
import {
  addMonthOnlyLineAction,
  deleteMonthLineAction,
  updateRemainingAmountAction,
  type ReservedLineActionResult,
} from "@/actions/reserved-lines";
import {
  passToActualAction,
  type PassToActualActionResult,
} from "@/actions/pass-to-actual";
import {
  passToUpcomingMonthAction,
  type PassToUpcomingActionResult,
} from "@/actions/pass-to-upcoming";
import type {
  ReservedLineRowData,
  CategoryOption,
  UpcomingMonthOption,
} from "@/app/[locale]/months/[year]/[month]/reserved-lines-types";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { SwipeAction } from "@/components/ui/swipe-action";
import { PassToUpcomingMonthDrawer } from "@/components/pass-to-upcoming-month-drawer";
import { Pencil, Trash2, ArrowRightCircle, Calendar } from "lucide-react";
import { CreateDrawer } from "@/components/create-drawer";

// ============================================================================
// Estimated reserved lines screen — separate section for estimated lines only.
//
// This component displays only the estimated reserved lines (not committed).
// It includes the ability to add new month-only lines (both committed and
// estimated), edit remaining amounts, and delete lines.
// ============================================================================

export function EstimatedReservedLinesScreen({
  monthId,
  year,
  month,
  currency,
  rows,
  expenseCategories,
  upcomingMonths,
  canManage = true,
}: {
  monthId: string;
  year: number;
  month: number;
  currency: string;
  rows: ReservedLineRowData[];
  expenseCategories: CategoryOption[];
  upcomingMonths: UpcomingMonthOption[];
  /** UC-31 §3: reserved lines are Admin+; other roles see the list only. */
  canManage?: boolean;
}) {
  const t = useTranslations("reservedLines");

  return (
    <div className="flex flex-col gap-6">
      {/* "Create new" button on top, right-aligned (AGENTS.md §2). */}
      {canManage && (
        expenseCategories.length === 0 ? (
          // Nothing to create yet: show the form's "create a category first" hint inline.
            <AddMonthOnlyLineForm
              monthId={monthId}
              year={year}
              month={month}
              currency={currency}
              expenseCategories={expenseCategories}
            />
        ) : (
        <CreateDrawer label={t("new")} testId="new-month-line">
          {(close) => (
            <AddMonthOnlyLineForm
              monthId={monthId}
              year={year}
              month={month}
              currency={currency}
              expenseCategories={expenseCategories}
              onCreated={close}
            />
          )}
        </CreateDrawer>
        )
      )}
      <section className="flex flex-col gap-2">
        {rows.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t("noEstimated")}</p>
        ) : (
          <ul className="ios-list">
            {rows.map((row) => (
              <EstimatedReservedLineRow
                key={row.id}
                row={row}
                monthId={monthId}
                year={year}
                month={month}
                currency={currency}
                upcomingMonths={upcomingMonths}
                canManage={canManage}
              />
            ))}
          </ul>
        )}
      </section>

    </div>
  );
}

// ---------------------------------------------------------------------------
// Row (read / edit-remaining / delete)
// ---------------------------------------------------------------------------

function EstimatedReservedLineRow({
  row,
  monthId,
  year,
  month,
  currency,
  upcomingMonths,
  canManage,
}: {
  row: ReservedLineRowData;
  monthId: string;
  year: number;
  month: number;
  currency: string;
  upcomingMonths: UpcomingMonthOption[];
  canManage: boolean;
}) {
  const t = useTranslations("reservedLines");
  const tv = useTranslations("validation");
  const [editing, setEditing] = useState(false);
  const [passPending, setPassPending] = useState(false);
  const [passError, setPassError] = useState<string | null>(null);
  const [deletePending, setDeletePending] = useState(false);
  const confirm = useConfirm();
  const [upcomingOpen, setUpcomingOpen] = useState(false);
  const [upcomingPending, setUpcomingPending] = useState(false);
  const [upcomingError, setUpcomingError] = useState<string | null>(null);

  const handlePass = async () => {
    if (passPending) return;
    if (!(await confirm({ message: t("actions.confirmPassToActual"), confirmLabel: t("actions.passToActual") }))) return;
    setPassPending(true);
    setPassError(null);
    const result = await passToActualAction({ lineId: row.id, monthId, year, month });
    setPassPending(false);
    if (!result.ok) {
      setPassError(errorToMessagePass(result, tv));
    }
  };

  const handlePassToUpcoming = async (targetMonthId: string): Promise<boolean> => {
    if (upcomingPending) return false;
    setUpcomingPending(true);
    setUpcomingError(null);
    const result = await passToUpcomingMonthAction({
      lineId: row.id,
      targetMonthId,
      year,
      month,
    });
    setUpcomingPending(false);
    if (!result.ok) {
      setUpcomingError(errorToMessageUpcoming(result, tv));
      return false;
    }
    return true;
  };

  const handleDelete = async () => {
    if (deletePending) return;
    if (!(await confirm({ message: t("actions.confirmDelete"), confirmLabel: t("actions.delete"), destructive: true }))) return;
    setDeletePending(true);
    await deleteMonthLineAction({ lineId: row.id, monthId, year, month });
    setDeletePending(false);
  };

  const editForm = (
      <EditRemainingForm
        row={row}
        monthId={monthId}
        year={year}
        month={month}
        currency={currency}
        onCancel={() => setEditing(false)}
        onSaved={() => setEditing(false)}
      />
  );

  const isDirty = row.remainingCents !== row.originalCents;

  return (
    <>
    <SwipeAction
      onSwipeLeft={canManage ? handleDelete : undefined}
      onSwipeRight={canManage ? handlePass : undefined}
      leftIcon={<ArrowRightCircle className="size-5" />}
      rightIcon={<Trash2 className="size-5" />}
      leftLabel={t("actions.passToActual")}
      rightLabel={t("actions.delete")}
    >
      <div className="flex min-h-[3.25rem] flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-[15px]">
        <CategoryBadge name={row.categoryName} />
        <span className="min-w-0 flex-1 flex flex-col">
          <span className="truncate">{row.name}</span>
          <span className="text-muted-foreground truncate text-[12px]">
            {row.categoryName} · {t(`origin.${toCamelCase(row.origin)}`)}
          </span>
          {row.observations && (
            <span className="text-muted-foreground truncate text-[12px] italic">
              {row.observations}
            </span>
          )}
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span className="flex flex-col items-end">
            <span
              className={
                isDirty
                  ? "tabular-nums whitespace-nowrap font-medium"
                  : "tabular-nums whitespace-nowrap"
              }
              aria-label={t("remaining")}
            >
              {formatMoney(row.remainingCents, currency)}
            </span>
            {isDirty && (
              <span className="text-muted-foreground text-xs whitespace-nowrap">
                {t("amount")} {formatMoney(row.originalCents, currency)}
              </span>
            )}
          </span>
          {canManage && (
            <RowActions
              onEdit={() => setEditing(true)}
              onPass={handlePass}
              onDelete={handleDelete}
              onPassToUpcoming={
                upcomingMonths.length > 0 ? () => setUpcomingOpen(true) : undefined
              }
              passPending={passPending}
              deletePending={deletePending}
              passError={passError}
            />
          )}
        </span>
        {!row.categoryActive && (
          <p className="text-muted-foreground basis-full text-xs">
            {t("historicalInactiveNote")}
          </p>
        )}
      </div>
      {canManage && upcomingMonths.length > 0 && (
        <PassToUpcomingMonthDrawer
          open={upcomingOpen}
          onOpenChange={setUpcomingOpen}
          months={upcomingMonths}
          pending={upcomingPending}
          error={upcomingError}
          onConfirm={handlePassToUpcoming}
        />
      )}
    </SwipeAction>
    <EditSheet open={editing} onOpenChange={setEditing} title={t("actions.edit")}>
      {editForm}
    </EditSheet>
    </>
  );
}

function RowActions({
  onEdit,
  onPass,
  onDelete,
  onPassToUpcoming,
  passPending,
  deletePending,
  passError,
}: {
  onEdit: () => void;
  onPass: () => void;
  onDelete: () => void;
  onPassToUpcoming?: () => void;
  passPending: boolean;
  deletePending: boolean;
  passError: string | null;
}) {
  const t = useTranslations("reservedLines");

  return (
    <span className="flex flex-col items-end gap-1">
      <span className="flex items-center gap-1">
        <IconButton
          icon={<Pencil className="size-4" />}
          label={t("actions.edit")}
          onClick={onEdit}
        />
        <IconButton
          icon={<ArrowRightCircle className="size-4" />}
          label={t("actions.passToActual")}
          disabled={passPending}
          onClick={onPass}
        />
        {onPassToUpcoming && (
          <IconButton
            icon={<Calendar className="size-4" />}
            label={t("actions.passToUpcoming")}
            onClick={onPassToUpcoming}
          />
        )}
        <IconButton
          icon={<Trash2 className="size-4" />}
          label={t("actions.delete")}
          destructive
          disabled={deletePending}
          onClick={onDelete}
        />
      </span>
      {passError && (
        <span
          role="alert"
          aria-live="polite"
          className="text-destructive text-xs"
        >
          {passError}
        </span>
      )}
    </span>
  );
}

function EditRemainingForm({
  row,
  monthId,
  year,
  month,
  currency,
  onCancel,
  onSaved,
}: {
  row: ReservedLineRowData;
  monthId: string;
  year: number;
  month: number;
  currency: string;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("reservedLines");
  const tv = useTranslations("validation");
  const [draftAmount, setDraftAmount] = useState(centsToInputString(row.remainingCents));

  const [state, formAction, pending] = useActionState<ReservedLineActionResult | null, FormData>(
    async (_prev, formData) => {
      const payload = {
        lineId: row.id,
        monthId,
        year,
        month,
        remainingAmount: readRemainingAmount(formData, draftAmount),
      };
      const result = await updateRemainingAmountAction(payload);
      if (result.ok) {
        onSaved();
      }
      return result;
    },
    null,
  );

  const errorMessage = errorToMessage(state, tv);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <span className="font-medium">{row.name}</span>
        <span className="text-muted-foreground text-xs">
          {row.categoryName} · {t("amount")} {formatMoney(row.originalCents, currency)}
        </span>
      </div>
      <p className="text-muted-foreground text-xs">{t("remainingHelp")}</p>
      <form action={formAction} className="flex flex-col gap-2">
        <label
          htmlFor={`edit-remaining-${row.id}`}
          className="sr-only"
        >
          {t("remaining")}
        </label>
        <div className="flex items-stretch gap-2">
          <div className="flex-1">
            <AmountInput
              value={draftAmount}
              onChange={setDraftAmount}
              id={`edit-remaining-${row.id}`}
              name="amount-shim"
              ariaLabel={t("remaining")}
              inputClassName="h-9"
              placeholder="1234.56"
            />
          </div>
        </div>
        {/* The edit sheet's actions: full-width, Save first. */}
        <div className="flex flex-col gap-2 pt-1">
          <Button type="submit" disabled={pending} size="lg" className="h-12 w-full">
            {t("actions.save")}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-12 w-full"
            onClick={onCancel}
          >
            {t("actions.cancel")}
          </Button>
        </div>
        {errorMessage && (
          <p role="alert" aria-live="polite" className="text-destructive text-xs">
            {errorMessage}
          </p>
        )}
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Add form (month-only line)
// ---------------------------------------------------------------------------

function AddMonthOnlyLineForm({
  onCreated,
  monthId,
  year,
  month,
  currency,
  expenseCategories,
}: {
  /** Called after a successful create (closes the CreateDrawer). */
  onCreated?: () => void;
  monthId: string;
  year: number;
  month: number;
  currency: string;
  expenseCategories: CategoryOption[];
}) {
  const tv = useTranslations("validation");

  if (expenseCategories.length === 0) {
    return (
      <p
        role="status"
        className="bg-muted/40 border-border/40 rounded-md border px-3 py-2 text-xs leading-relaxed"
      >
        {tv("noActiveExpenseCategories")}
      </p>
    );
  }

  return (
    <AddMonthOnlyLineFormBody
      onCreated={onCreated}
      monthId={monthId}
      year={year}
      month={month}
      currency={currency}
      expenseCategories={expenseCategories}
    />
  );
}

function AddMonthOnlyLineFormBody({
  onCreated,
  monthId,
  year,
  month,
  currency,
  expenseCategories,
}: {
  /** Called after a successful create (closes the CreateDrawer). */
  onCreated?: () => void;
  monthId: string;
  year: number;
  month: number;
  currency: string;
  expenseCategories: CategoryOption[];
}) {
  const t = useTranslations("reservedLines");
  const tv = useTranslations("validation");
  const [bumpOnSuccess, setBumpOnSuccess] = useState(0);
  const [draftAmount, setDraftAmount] = useState("");

  const [state, formAction, pending] = useActionState<ReservedLineActionResult | null, FormData>(
    async (_prev, formData) => {
      const payload = {
        monthId,
        year,
        month,
        categoryId: String(formData.get("categoryId") ?? ""),
        name: String(formData.get("name") ?? "").trim(),
        observations: readObservations(formData),
        amount: draftAmount.trim(),
        kind: (String(formData.get("kind") ?? "estimated") === "committed"
          ? "committed"
          : "estimated") as "committed" | "estimated",
      };
      const result = await addMonthOnlyLineAction(payload);
      if (result.ok) {
        setBumpOnSuccess((k) => k + 1);
        onCreated?.();
        setDraftAmount("");
      }
      return result;
    },
    null,
  );

  const formKey = `add-${bumpOnSuccess}`;
  const errorMessage = errorToMessage(state, tv);

  return (
    <section className="flex flex-col gap-2">
      <form key={formKey} action={formAction} className="flex flex-col gap-2">
        <div className="flex items-stretch gap-2">
          <label htmlFor="new-reserved-category" className="sr-only">
            {t("category")}
          </label>
          <select
            id="new-reserved-category"
            name="categoryId"
            required
            defaultValue={expenseCategories[0]?.id ?? ""}
            className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 flex-1 rounded-md border px-3 py-1 text-sm shadow-xs focus-visible:ring-3 focus-visible:outline-none"
          >
            {expenseCategories.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </select>
          <label htmlFor="new-reserved-kind" className="sr-only">
            {t("actions.selectKind")}
          </label>
          <select
            id="new-reserved-kind"
            name="kind"
            required
            defaultValue="estimated"
            className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-32 rounded-md border px-3 py-1 text-sm shadow-xs focus-visible:ring-3 focus-visible:outline-none"
          >
            <option value="committed">{t("kind.committed")}</option>
            <option value="estimated">{t("kind.estimated")}</option>
          </select>
        </div>
        <label htmlFor="new-reserved-name" className="sr-only">
          {t("name")}
        </label>
        <input
          id="new-reserved-name"
          name="name"
          type="text"
          autoComplete="off"
          placeholder={t("actions.placeholder")}
          required
          maxLength={80}
          className="border-input bg-background placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 py-1 text-sm shadow-xs focus-visible:ring-3 focus-visible:outline-none"
        />
        <label htmlFor="new-reserved-amount" className="sr-only">
          {t("amount")}
        </label>
        <div className="flex items-stretch gap-2">
          <div className="flex-1">
            <AmountInput
              value={draftAmount}
              onChange={setDraftAmount}
              id="new-reserved-amount"
              name="amount-shim"
              ariaLabel={t("amount")}
              inputClassName="h-9"
              placeholder="1234.56"
            />
          </div>
          <Button type="submit" disabled={pending} size="default">
            {t("actions.add")}
          </Button>
        </div>
        <p className="text-muted-foreground text-xs">
          {t("amount")} · {currency}
        </p>
        {errorMessage && (
          <p role="alert" aria-live="polite" className="text-destructive text-xs">
            {errorMessage}
          </p>
        )}
      </form>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function errorToMessage(
  state: ReservedLineActionResult | null,
  tv: ReturnType<typeof useTranslations<"validation">>,
): string | null {
  if (!state || state.ok) return null;
  switch (state.error) {
    case "incomeCategory":
      return tv("incomeCategoryNotAllowed");
    case "inactiveCategory":
      return tv("categoryNotFound");
    case "categoryNotFound":
      return tv("categoryNotFound");
    case "monthLineNotFound":
      return tv("reservedLineNotFound");
    case "monthNotFound":
      return tv("monthNotFound");
    case "amountFormat":
      return tv("amountFormat");
    case "validation":
      return tv("required");
    case "workspaceForbidden":
      return tv("workspaceForbidden");
  }
}

function readObservations(formData: FormData): string | null {
  const value = formData.get("observations");
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function readRemainingAmount(formData: FormData, fallback: string): string {
  const value = formData.get("amount-shim");
  if (typeof value === "string" && value.trim().length > 0) {
    return value.trim();
  }
  return fallback.trim();
}

function toCamelCase(str: string): string {
  return str.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
}

function errorToMessagePass(
  state: Extract<PassToActualActionResult, { ok: false }>,
  tv: ReturnType<typeof useTranslations<"validation">>,
): string {
  switch (state.error) {
    case "monthLineNotFound":
      return tv("reservedLineNotFound");
    case "actualNotFound":
      return tv("actualNotFound");
    case "notUndoable":
      return tv("notUndoable");
    case "undoForbiddenAfterEdit":
      return tv("cannotUndoPass");
    case "validation":
      return tv("required");
    case "workspaceForbidden":
      return tv("workspaceForbidden");
  }
}

function errorToMessageUpcoming(
  state: Extract<PassToUpcomingActionResult, { ok: false }>,
  tv: ReturnType<typeof useTranslations<"validation">>,
): string {
  switch (state.error) {
    case "monthLineNotFound":
      return tv("reservedLineNotFound");
    case "committedLineCannotPassToUpcoming":
      return tv("committedLineCannotPassToUpcoming");
    case "notCurrentYear":
      return tv("notCurrentYear");
    case "targetMonthNotFound":
      return tv("targetMonthNotFound");
    case "targetNotUpcoming":
      return tv("targetNotUpcoming");
    case "validation":
      return tv("required");
    case "workspaceForbidden":
      return tv("workspaceForbidden");
  }
}
