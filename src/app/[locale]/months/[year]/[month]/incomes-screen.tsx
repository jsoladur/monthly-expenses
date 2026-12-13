"use client";

import { CategoryBadge } from "@/components/ui/category-badge";
import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { useConfirm } from "@/components/confirm-sheet";
import { EditSheet } from "@/components/edit-sheet";
import { AmountInput } from "@/components/amount-input";
import { NameAutocomplete } from "@/components/name-autocomplete";
import type { NameSuggestion } from "@/lib/actual-name-suggestions";
import { centsToInputString, formatMoney } from "@/i18n/format";
import {
  addIncomeAction,
  deleteIncomeAction,
  editIncomeAction,
  type IncomeActionResult,
} from "@/actions/incomes";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { SwipeAction } from "@/components/ui/swipe-action";
import { Pencil, Trash2 } from "lucide-react";
import { CreateDrawer } from "@/components/create-drawer";

// ============================================================================
// Incomes screen (UC-07) — interactive part of the workspace's incomes block.
//
// Reads come from the RSC parent (`page.tsx`) which serializes each row's
// `amountCents` (integer, ADR-5 / ARCH §8) plus the category map. The screen
// is purely presentational + tab/form state; mutations happen through the
// `addIncomeAction` / `editIncomeAction` / `deleteIncomeAction` server actions
// which revalidate `/[locale]/months/<year>/<month>` on success.
//
// Historical incomes keep rendering even after their category is deactivated
// (PRD §6.5). The RSC passes the FULL category map (active + inactive) so the
// row can look up its category name; we render a muted note when the
// category is inactive.
// ============================================================================

export interface IncomeRowData {
  id: string;
  categoryId: string;
  categoryName: string;
  categoryActive: boolean;
  name: string;
  amountCents: number;
}

export interface CategoryOption {
  id: string;
  name: string;
}

export function IncomesScreen({
  monthId,
  year,
  month,
  currency,
  initialIncomes,
  incomeCategories,
  nameSuggestions = [],
  canManage = true,
}: {
  monthId: string;
  year: number;
  month: number;
  currency: string;
  initialIncomes: IncomeRowData[];
  incomeCategories: CategoryOption[];
  nameSuggestions?: NameSuggestion[];
  /** UC-31 §3: incomes are Admin+; other roles see the list only. */
  canManage?: boolean;
}) {
  const t = useTranslations("incomes");

  return (
    <section className="flex flex-col gap-3">
      {canManage && (
        incomeCategories.length === 0 ? (
          // Nothing to create yet: show the form's "create a category first" hint inline.
            <AddIncomeForm
              monthId={monthId}
              year={year}
              month={month}
              currency={currency}
              incomeCategories={incomeCategories}
              nameSuggestions={nameSuggestions}
            />
        ) : (
        <CreateDrawer label={t("new")} testId="new-income">
          {(close) => (
            <AddIncomeForm
              monthId={monthId}
              year={year}
              month={month}
              currency={currency}
              incomeCategories={incomeCategories}
              nameSuggestions={nameSuggestions}
              onCreated={close}
            />
          )}
        </CreateDrawer>
        )
      )}

      {initialIncomes.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t("empty")}</p>
      ) : (
        <ul className="ios-list">
          {initialIncomes.map((row) => (
            <IncomeRow
              key={row.id}
              row={row}
              monthId={monthId}
              year={year}
              month={month}
              currency={currency}
              incomeCategories={incomeCategories}
              canManage={canManage}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Add form
// ---------------------------------------------------------------------------

function AddIncomeForm({
  onCreated,
  monthId,
  year,
  month,
  currency,
  incomeCategories,
  nameSuggestions,
}: {
  /** Called after a successful create (closes the CreateDrawer). */
  onCreated?: () => void;
  monthId: string;
  year: number;
  month: number;
  currency: string;
  incomeCategories: CategoryOption[];
  nameSuggestions: NameSuggestion[];
}) {
  const t = useTranslations("incomes");
  const tv = useTranslations("validation");

  if (incomeCategories.length === 0) {
    return (
      <p
        role="status"
        className="bg-muted/40 border-border/40 rounded-md border px-3 py-2 text-xs leading-relaxed"
      >
        {tv("noActiveIncomeCategories")}
      </p>
    );
  }

  return (
    <AddIncomeFormBody
      onCreated={onCreated}
      monthId={monthId}
      year={year}
      month={month}
      currency={currency}
      incomeCategories={incomeCategories}
      nameSuggestions={nameSuggestions}
      t={t}
      tv={tv}
    />
  );
}

function AddIncomeFormBody({
  onCreated,
  monthId,
  year,
  month,
  currency,
  incomeCategories,
  nameSuggestions,
  t,
  tv,
}: {
  /** Called after a successful create (closes the CreateDrawer). */
  onCreated?: () => void;
  monthId: string;
  year: number;
  month: number;
  currency: string;
  incomeCategories: CategoryOption[];
  nameSuggestions: NameSuggestion[];
  t: ReturnType<typeof useTranslations<"incomes">>;
  tv: ReturnType<typeof useTranslations<"validation">>;
}) {
  const [bumpOnSuccess, setBumpOnSuccess] = useState(0);
  const [draftAmount, setDraftAmount] = useState("");
  const [state, formAction, pending] = useActionState<IncomeActionResult | null, FormData>(
    async (_prev, formData) => {
      const payload = {
        monthId,
        year,
        month,
        categoryId: String(formData.get("categoryId") ?? ""),
        name: String(formData.get("name") ?? "").trim(),
        amount: draftAmount.trim(),
      };
      const result = await addIncomeAction(payload);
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
    <form key={formKey} action={formAction} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-stretch gap-2">
        <label htmlFor="new-income-category" className="sr-only">
          {t("category")}
        </label>
        <select
          id="new-income-category"
          name="categoryId"
          required
          defaultValue={incomeCategories[0]?.id ?? ""}
          className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full min-w-0 rounded-md border px-3 py-1 text-sm shadow-xs focus-visible:ring-3 focus-visible:outline-none"
        >
          {incomeCategories.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap items-stretch gap-2">
        <label htmlFor="new-income-name" className="sr-only">
          {t("name")}
        </label>
        <NameAutocomplete
          id="new-income-name"
          name="name"
          messages="incomes.autocomplete"
          suggestions={nameSuggestions}
          placeholder={t("actions.placeholder")}
          required
          maxLength={80}
        />
      </div>
      <div className="flex items-stretch gap-2">
        <label htmlFor="new-income-amount" className="sr-only">
          {t("amount")}
        </label>
        <div className="flex-1">
          <AmountInput
            value={draftAmount}
            onChange={setDraftAmount}
            id="new-income-amount"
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
  );
}

// ---------------------------------------------------------------------------
// Row (read / edit / delete)
// ---------------------------------------------------------------------------

function IncomeRow({
  row,
  monthId,
  year,
  month,
  currency,
  incomeCategories,
  canManage,
}: {
  row: IncomeRowData;
  monthId: string;
  year: number;
  month: number;
  currency: string;
  incomeCategories: CategoryOption[];
  canManage: boolean;
}) {
  const t = useTranslations("incomes");
  const [editing, setEditing] = useState(false);
  const [deletePending, setDeletePending] = useState(false);
  const confirm = useConfirm();

  const handleDelete = async () => {
    if (deletePending) return;
    if (!(await confirm({ message: t("actions.confirmDelete"), confirmLabel: t("actions.delete"), destructive: true }))) return;
    setDeletePending(true);
    await deleteIncomeAction({ id: row.id, monthId, year, month });
    setDeletePending(false);
  };

  const editForm = (
      <EditIncomeForm
        row={row}
        monthId={monthId}
        year={year}
        month={month}
        incomeCategories={incomeCategories}
        onCancel={() => setEditing(false)}
        onSaved={() => setEditing(false)}
      />
  );

  return (
    <>
    <SwipeAction
      onSwipeLeft={canManage ? handleDelete : undefined}
      rightIcon={<Trash2 className="size-5" />}
      rightLabel={t("actions.delete")}
    >
      <div className="flex min-h-[3.25rem] flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-[15px]">
        <CategoryBadge name={row.categoryName} />
        <span className="min-w-0 flex-1 flex flex-col">
          <span className="truncate">{row.name}</span>
          <span className="text-muted-foreground truncate text-[12px]">
            {row.categoryName}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span className="tabular-nums whitespace-nowrap">
            {formatMoney(row.amountCents, currency)}
          </span>
          {canManage && (
            <RowActions
              onEdit={() => setEditing(true)}
              onDelete={handleDelete}
              deletePending={deletePending}
            />
          )}
        </span>
        {!row.categoryActive && (
          <p className="text-muted-foreground basis-full text-xs">
            {t("historicalInactiveNote")}
          </p>
        )}
      </div>
    </SwipeAction>
    <EditSheet open={editing} onOpenChange={setEditing} title={t("actions.edit")}>
      {editForm}
    </EditSheet>
    </>
  );
}

function RowActions({
  onEdit,
  onDelete,
  deletePending,
}: {
  onEdit: () => void;
  onDelete: () => void;
  deletePending: boolean;
}) {
  const t = useTranslations("incomes");
  return (
    <span className="flex items-center gap-1">
      <IconButton
        icon={<Pencil className="size-4" />}
        label={t("actions.edit")}
        onClick={onEdit}
      />
      <IconButton
        icon={<Trash2 className="size-4" />}
        label={t("actions.delete")}
        destructive
        disabled={deletePending}
        onClick={onDelete}
      />
    </span>
  );
}

function EditIncomeForm({
  row,
  monthId,
  year,
  month,
  incomeCategories,
  onCancel,
  onSaved,
}: {
  row: IncomeRowData;
  monthId: string;
  year: number;
  month: number;
  incomeCategories: CategoryOption[];
  onCancel: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("incomes");
  const tv = useTranslations("validation");
  const [draftAmount, setDraftAmount] = useState(centsToInputString(row.amountCents));

  const [state, formAction, pending] = useActionState<IncomeActionResult | null, FormData>(
    async (_prev, formData) => {
      const payload = {
        id: row.id,
        monthId,
        year,
        month,
        categoryId: String(formData.get("categoryId") ?? ""),
        name: String(formData.get("name") ?? "").trim(),
        amount: draftAmount.trim(),
      };
      const result = await editIncomeAction(payload);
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
      <form action={formAction} className="flex flex-col gap-2">
        <div className="flex flex-wrap items-stretch gap-2">
          <label
            htmlFor={`edit-income-category-${row.id}`}
            className="sr-only"
          >
            {t("category")}
          </label>
          <select
            id={`edit-income-category-${row.id}`}
            name="categoryId"
            required
            defaultValue={row.categoryId}
            className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full min-w-0 rounded-md border px-3 py-1 text-sm shadow-xs focus-visible:ring-3 focus-visible:outline-none"
          >
            {incomeCategories.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap items-stretch gap-2">
          <label htmlFor={`edit-income-name-${row.id}`} className="sr-only">
            {t("name")}
          </label>
          <input
            id={`edit-income-name-${row.id}`}
            name="name"
            type="text"
            autoComplete="off"
            defaultValue={row.name}
            required
            maxLength={80}
            className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 min-w-0 flex-1 rounded-md border px-3 py-1 text-sm shadow-xs focus-visible:ring-3 focus-visible:outline-none"
          />
        </div>
        <div className="flex items-stretch gap-2">
          <label htmlFor={`edit-income-amount-${row.id}`} className="sr-only">
            {t("amount")}
          </label>
          <div className="flex-1">
            <AmountInput
              value={draftAmount}
              onChange={setDraftAmount}
              id={`edit-income-amount-${row.id}`}
              name="amount-shim"
              ariaLabel={t("amount")}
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

function errorToMessage(
  state: IncomeActionResult | null,
  tv: ReturnType<typeof useTranslations<"validation">>,
): string | null {
  if (!state || state.ok) return null;
  switch (state.error) {
    case "expenseCategory":
      return tv("expenseCategoryNotAllowed");
    case "inactiveCategory":
      return tv("categoryNotFound");
    case "categoryNotFound":
      return tv("categoryNotFound");
    case "incomeNotFound":
      return tv("incomeNotFound");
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
