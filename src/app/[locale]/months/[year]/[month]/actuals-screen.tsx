"use client";

import { CategoryBadge } from "@/components/ui/category-badge";
import { useActionState, useCallback, useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useConfirm } from "@/components/confirm-sheet";
import { EditSheet } from "@/components/edit-sheet";
import { AmountInput } from "@/components/amount-input";
import { resolveSubmittedAmount } from "@/components/amount-input-helpers";
import { NameAutocomplete } from "@/components/name-autocomplete";
import { centsToInputString, formatMoney } from "@/i18n/format";
import {
  addActualAction,
  deleteActualAction,
  editActualAction,
  moveActualAction,
  type ActualActionResult,
  type MoveActualActionResult,
} from "@/actions/actuals";
import { deleteMonthLineAction } from "@/actions/reserved-lines";
import {
  undoPassToActualAction,
  passToActualAction,
  type PassToActualActionResult,
} from "@/actions/pass-to-actual";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Pencil, Trash2, Undo2, ArrowRightCircle, ArrowLeftRight, X, Search, Copy } from "lucide-react";
import { filterActuals } from "@/lib/actual-filter";
import { markNotDuplicateAction } from "@/actions/duplicate-actuals";
import { Link } from "@/i18n/navigation";
import {
  MoveActualDrawer,
  type MoveTargetGroups,
  type MoveTargetOption,
} from "@/components/move-actual-drawer";
import type { ReservedLineRowData } from "@/app/[locale]/months/[year]/[month]/reserved-lines-types";
import { Collapsible } from "@/components/ui/collapsible";
import { SwipeAction } from "@/components/ui/swipe-action";
import type { ActualNameSuggestion } from "@/lib/actual-name-suggestions";
import { CreateDrawer } from "@/components/create-drawer";

// ============================================================================
// Actuals screen (UC-08) — interactive part of the workspace's actuals block.
//
// Reads come from the RSC parent (`page.tsx`) which serializes each row's
// `amountCents` (integer, ADR-5 / ARCH §8) plus the category map. The screen
// is purely presentational + tab/form state; mutations happen through the
// `addActualAction` / `editActualAction` / `deleteActualAction` server actions
// which revalidate `/[locale]/months/<year>/<month>` on success.
//
// Historical actuals keep rendering even after their category is deactivated
// (PRD §6.2). The RSC passes the FULL category map (active + inactive) so the
// row can look up its category name; we render a muted note when the
// category is inactive.
//
// Adding an actual never auto-balances any envelope (PRD §7.2 / §7.3); the
// reserve remains a manual knob.
// ============================================================================

export interface ActualRowData {
  id: string;
  categoryId: string;
  categoryName: string;
  categoryActive: boolean;
  name: string;
  observations: string | null;
  amountCents: number;
  // Pass-to-actual (UC-10, PRD §7.5): `convertedFromLineId` is non-null when
  // the actual was created by `passToActual` (not by `addActual`). Undo is
  // allowed only while `editedAfterConversion` is false; the moment a user
  // edits this actual, the gate closes.
  convertedFromLineId: string | null;
  editedAfterConversion: boolean;
  // UC-31 §4.14: whether the viewer may edit / delete this ticket (Editor:
  // own only; Admin/Owner: any). Computed on the server.
  canEdit: boolean;
  // UC-31 §4.12: "Added by {name}" — shared workspaces only, else null.
  addedBy: string | null;
  // UC-38 (PRD C37): the ticket is in a flagged possible-duplicate group.
  possibleDuplicate?: boolean;
}

/** UC-31 §3: which month-level controls the viewer's role allows. */
export interface ActualsPermissions {
  addActual: boolean;
  moveActual: boolean;
  undoPass: boolean;
  manageMonthMoney: boolean;
}

const ALL_PERMISSIONS: ActualsPermissions = {
  addActual: true,
  moveActual: true,
  undoPass: true,
  manageMonthMoney: true,
};

export interface CategoryOption {
  id: string;
  name: string;
}

export function ActualsScreen({
  monthId,
  year,
  month,
  currency,
  initialActuals,
  expenseCategories,
  committedReservedLines = [],
  nameSuggestions = [],
  moveTargets = EMPTY_MOVE_TARGETS,
  permissions = ALL_PERMISSIONS,
}: {
  monthId: string;
  year: number;
  month: number;
  currency: string;
  initialActuals: ActualRowData[];
  expenseCategories: CategoryOption[];
  committedReservedLines?: ReservedLineRowData[];
  nameSuggestions?: ActualNameSuggestion[];
  moveTargets?: MoveTargetGroups;
  permissions?: ActualsPermissions;
}) {
  const t = useTranslations("actuals");
  const [movedTo, setMovedTo] = useState<MoveTargetOption | null>(null);
  const dismissMoved = useCallback(() => setMovedTo(null), []);
  const canMove =
    permissions.moveActual && moveTargets.previous.length + moveTargets.upcoming.length > 0;
  // UC-37 (PRD C36): browser-only quick filter over the loaded tickets.
  const [filterQuery, setFilterQuery] = useState("");
  const filtered = useMemo(
    () => filterActuals(initialActuals, filterQuery),
    [initialActuals, filterQuery],
  );

  return (
    <section className="flex flex-col gap-3">
      {permissions.addActual && (
        expenseCategories.length === 0 ? (
          // Nothing to create yet: show the form's "create a category first" hint inline.
            <AddActualForm
              monthId={monthId}
              year={year}
              month={month}
              currency={currency}
              expenseCategories={expenseCategories}
              nameSuggestions={nameSuggestions}
            />
        ) : (
        <CreateDrawer label={t("new")} testId="new-actual">
          {(close) => (
            <AddActualForm
              monthId={monthId}
              year={year}
              month={month}
              currency={currency}
              expenseCategories={expenseCategories}
              nameSuggestions={nameSuggestions}
              onCreated={close}
            />
          )}
        </CreateDrawer>
        )
      )}

      {initialActuals.length > 0 && (
        <ActualsFilterField
          query={filterQuery}
          onChange={setFilterQuery}
          shown={filtered.rows.length}
          total={initialActuals.length}
          totalCents={filtered.totalCents}
          active={filtered.active}
          currency={currency}
        />
      )}

      {filtered.rows.length > 0 && (
        <ul className="ios-list" data-testid="actuals-list">
          {filtered.rows.map((row) => (
            <ActualRow
              key={row.id}
              row={row}
              monthId={monthId}
              year={year}
              month={month}
              currency={currency}
              expenseCategories={expenseCategories}
              moveTargets={canMove ? moveTargets : null}
              canUndo={permissions.undoPass}
              onMoved={setMovedTo}
            />
          ))}
        </ul>
      )}

      {movedTo && (
        <MovedToast target={movedTo} onDismiss={dismissMoved} />
      )}

      {initialActuals.length === 0 && committedReservedLines.length === 0 && (
        <p className="text-muted-foreground text-sm">{t("empty")}</p>
      )}

      {committedReservedLines.length > 0 && (
        <Collapsible title={t("committedReserved")} count={committedReservedLines.length}>
          <ul className="ios-list">
            {committedReservedLines.map((row) => (
              <CommittedReservedRow
                key={row.id}
                row={row}
                monthId={monthId}
                year={year}
                month={month}
                currency={currency}
                canManage={permissions.manageMonthMoney}
              />
            ))}
          </ul>
        </Collapsible>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Add form
// ---------------------------------------------------------------------------

function AddActualForm({
  onCreated,
  monthId,
  year,
  month,
  currency,
  expenseCategories,
  nameSuggestions,
}: {
  /** Called after a successful create (closes the CreateDrawer). */
  onCreated?: () => void;
  monthId: string;
  year: number;
  month: number;
  currency: string;
  expenseCategories: CategoryOption[];
  nameSuggestions: ActualNameSuggestion[];
}) {
  const t = useTranslations("actuals");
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
    <AddActualFormBody
      onCreated={onCreated}
      monthId={monthId}
      year={year}
      month={month}
      currency={currency}
      expenseCategories={expenseCategories}
      nameSuggestions={nameSuggestions}
      t={t}
      tv={tv}
    />
  );
}

function AddActualFormBody({
  onCreated,
  monthId,
  year,
  month,
  currency,
  expenseCategories,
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
  expenseCategories: CategoryOption[];
  nameSuggestions: ActualNameSuggestion[];
  t: ReturnType<typeof useTranslations<"actuals">>;
  tv: ReturnType<typeof useTranslations<"validation">>;
}) {
  const [bumpOnSuccess, setBumpOnSuccess] = useState(0);
  const [draftAmount, setDraftAmount] = useState("");
  const [state, formAction, pending] = useActionState<ActualActionResult | null, FormData>(
    async (_prev, formData) => {
      // UC-35: an expression such as `A+B` or `A-B` is resolved to its result here; the
      // action only ever receives one amount.
      const resolved = resolveSubmittedAmount(draftAmount, { allowExpression: true });
      if (!resolved.ok) return { ok: false, error: "amountFormat" };
      setDraftAmount(resolved.amount);
      const payload = {
        monthId,
        year,
        month,
        categoryId: String(formData.get("categoryId") ?? ""),
        name: String(formData.get("name") ?? "").trim(),
        observations: readObservations(formData),
        amount: resolved.amount,
      };
      const result = await addActualAction(payload);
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
        <label htmlFor="new-actual-category" className="sr-only">
          {t("category")}
        </label>
        <select
          id="new-actual-category"
          name="categoryId"
          required
          defaultValue={expenseCategories[0]?.id ?? ""}
          className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full min-w-0 rounded-md border px-3 py-1 text-sm shadow-xs focus-visible:ring-3 focus-visible:outline-none"
        >
          {expenseCategories.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap items-stretch gap-2">
        <label htmlFor="new-actual-name" className="sr-only">
          {t("name")}
        </label>
        <NameAutocomplete
          id="new-actual-name"
          name="name"
          messages="actuals.autocomplete"
          suggestions={nameSuggestions}
          placeholder={t("actions.placeholder")}
          required
          maxLength={80}
        />
      </div>
      <label htmlFor="new-actual-observations" className="sr-only">
        {t("observations")}
      </label>
      <input
        id="new-actual-observations"
        name="observations"
        type="text"
        autoComplete="off"
        placeholder={t("actions.observationsPlaceholder")}
        maxLength={500}
        className="border-input bg-background placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 py-1 text-sm shadow-xs focus-visible:ring-3 focus-visible:outline-none"
      />
      <div className="flex items-stretch gap-2">
        <label htmlFor="new-actual-amount" className="sr-only">
          {t("amount")}
        </label>
        <div className="flex-1">
          <AmountInput
            value={draftAmount}
            onChange={setDraftAmount}
            id="new-actual-amount"
            name="amount-shim"
            allowExpression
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

function ActualRow({
  row,
  monthId,
  year,
  month,
  currency,
  expenseCategories,
  moveTargets,
  canUndo,
  onMoved,
}: {
  row: ActualRowData;
  monthId: string;
  year: number;
  month: number;
  currency: string;
  expenseCategories: CategoryOption[];
  moveTargets: MoveTargetGroups | null;
  canUndo: boolean;
  onMoved: (target: MoveTargetOption) => void;
}) {
  const t = useTranslations("actuals");
  const tv = useTranslations("validation");
  const tw = useTranslations("workspaces");
  const [editing, setEditing] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [movePending, setMovePending] = useState(false);
  const [moveError, setMoveError] = useState<string | null>(null);
  const [deletePending, setDeletePending] = useState(false);
  const confirm = useConfirm();
  const [undoPending, setUndoPending] = useState(false);
  const [undoError, setUndoError] = useState<string | null>(null);
  const canUndoPass = canUndo && row.convertedFromLineId !== null && !row.editedAfterConversion;
  // Disabled by absence (UC-31 §7.4): no control the role cannot use.
  const canEdit = row.canEdit;

  const handleDelete = async () => {
    if (deletePending) return;
    if (!(await confirm({ message: t("actions.confirmDelete"), confirmLabel: t("actions.delete"), destructive: true }))) return;
    setDeletePending(true);
    await deleteActualAction({ id: row.id, monthId, year, month });
    setDeletePending(false);
  };

  const handleUndo = async () => {
    if (!canUndoPass || undoPending) return;
    if (!(await confirm({ message: t("actions.confirmUndoPass"), confirmLabel: t("actions.undoPass") }))) return;
    setUndoPending(true);
    setUndoError(null);
    const result = await undoPassToActualAction({ actualId: row.id, monthId, year, month });
    setUndoPending(false);
    if (!result.ok) {
      setUndoError(errorToMessageUndo(result, tv));
    }
  };

  const handleMove = async (target: MoveTargetOption): Promise<boolean> => {
    if (movePending) return false;
    setMovePending(true);
    setMoveError(null);
    const result = await moveActualAction({ actualId: row.id, targetMonthId: target.id });
    setMovePending(false);
    if (!result.ok) {
      setMoveError(errorToMessageMove(result, tv));
      return false;
    }
    onMoved(target);
    return true;
  };

  const editForm = (
      <EditActualForm
        row={row}
        monthId={monthId}
        year={year}
        month={month}
        expenseCategories={expenseCategories}
        onCancel={() => setEditing(false)}
        onSaved={() => setEditing(false)}
      />
  );

  return (
    <>
    <SwipeAction
      onSwipeLeft={canEdit ? handleDelete : undefined}
      onSwipeRight={canUndoPass ? handleUndo : undefined}
      leftIcon={canUndoPass ? <Undo2 className="size-5" /> : undefined}
      rightIcon={<Trash2 className="size-5" />}
      leftLabel={canUndoPass ? t("actions.undoPass") : undefined}
      rightLabel={t("actions.delete")}
    >
      <div className="flex min-h-[3.25rem] flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-[15px]">
        <CategoryBadge name={row.categoryName} />
        <span className="min-w-0 flex-1 flex flex-col">
          <span className="truncate">{row.name}</span>
          <span className="text-muted-foreground truncate text-[12px]">
            {row.categoryName}
          </span>
          {row.possibleDuplicate && (
            <span
              className="mt-0.5 inline-flex w-fit items-center gap-1 rounded-full bg-[#ff9500]/15 px-2 py-0.5 text-[11px] font-medium text-[#c93400] dark:text-[#ffb340]"
              data-testid="possible-duplicate-tag"
            >
              <Copy className="size-3" aria-hidden />
              {t("possibleDuplicate")}
            </span>
          )}
          {row.observations && (
            <span className="text-muted-foreground truncate text-[12px] italic">
              {row.observations}
            </span>
          )}
          {row.addedBy && (
            <span className="text-muted-foreground truncate text-[12px]">
              {tw("addedBy", { name: row.addedBy })}
            </span>
          )}
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span className="tabular-nums whitespace-nowrap">
            {formatMoney(row.amountCents, currency)}
          </span>
          <RowActions
            canUndoPass={canUndoPass}
            canEdit={canEdit}
            onEdit={() => setEditing(true)}
            onMove={moveTargets ? () => setMoveOpen(true) : undefined}
            onUndo={handleUndo}
            onDelete={handleDelete}
            undoPending={undoPending}
            deletePending={deletePending}
            undoError={undoError}
          />
        </span>
        {!row.categoryActive && (
          <p className="text-muted-foreground basis-full text-xs">
            {t("historicalInactiveNote")}
          </p>
        )}
      </div>
      {moveTargets && (
        <MoveActualDrawer
          open={moveOpen}
          onOpenChange={setMoveOpen}
          ticketName={row.name}
          ticketAmountCents={row.amountCents}
          currency={currency}
          targets={moveTargets}
          showUndoLostNote={canUndoPass}
          pending={movePending}
          error={moveError}
          onConfirm={handleMove}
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
  canUndoPass,
  canEdit,
  onEdit,
  onMove,
  onUndo,
  onDelete,
  undoPending,
  deletePending,
  undoError,
}: {
  canUndoPass: boolean;
  canEdit: boolean;
  onEdit: () => void;
  onMove?: () => void;
  onUndo: () => void;
  onDelete: () => void;
  undoPending: boolean;
  deletePending: boolean;
  undoError: string | null;
}) {
  const t = useTranslations("actuals");

  return (
    <span className="flex flex-col items-end gap-1">
      <span className="flex items-center gap-1">
        {canEdit && (
          <IconButton
            icon={<Pencil className="size-4" />}
            label={t("actions.edit")}
            onClick={onEdit}
          />
        )}
        {onMove && (
          <IconButton
            icon={<ArrowLeftRight className="size-4" />}
            label={t("move.action")}
            onClick={onMove}
          />
        )}
        {canUndoPass && (
          <IconButton
            icon={<Undo2 className="size-4" />}
            label={t("actions.undoPass")}
            disabled={undoPending}
            onClick={onUndo}
          />
        )}
        {canEdit && (
          <IconButton
            icon={<Trash2 className="size-4" />}
            label={t("actions.delete")}
            destructive
            disabled={deletePending}
            onClick={onDelete}
          />
        )}
      </span>
      {undoError && (
        <span
          role="alert"
          aria-live="polite"
          className="text-destructive text-xs"
        >
          {undoError}
        </span>
      )}
    </span>
  );
}

function EditActualForm({
  row,
  monthId,
  year,
  month,
  expenseCategories,
  onCancel,
  onSaved,
}: {
  row: ActualRowData;
  monthId: string;
  year: number;
  month: number;
  expenseCategories: CategoryOption[];
  onCancel: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("actuals");
  const tv = useTranslations("validation");
  const [draftAmount, setDraftAmount] = useState(centsToInputString(row.amountCents));

  const [state, formAction, pending] = useActionState<ActualActionResult | null, FormData>(
    async (_prev, formData) => {
      const resolved = resolveSubmittedAmount(draftAmount, { allowExpression: true });
      if (!resolved.ok) return { ok: false, error: "amountFormat" };
      setDraftAmount(resolved.amount);
      const payload = {
        id: row.id,
        monthId,
        year,
        month,
        categoryId: String(formData.get("categoryId") ?? ""),
        name: String(formData.get("name") ?? "").trim(),
        observations: readObservations(formData),
        amount: resolved.amount,
      };
      const result = await editActualAction(payload);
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
            htmlFor={`edit-actual-category-${row.id}`}
            className="sr-only"
          >
            {t("category")}
          </label>
          <select
            id={`edit-actual-category-${row.id}`}
            name="categoryId"
            required
            defaultValue={row.categoryId}
            className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full min-w-0 rounded-md border px-3 py-1 text-sm shadow-xs focus-visible:ring-3 focus-visible:outline-none"
          >
            {expenseCategories.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap items-stretch gap-2">
          <label htmlFor={`edit-actual-name-${row.id}`} className="sr-only">
            {t("name")}
          </label>
          <input
            id={`edit-actual-name-${row.id}`}
            name="name"
            type="text"
            autoComplete="off"
            defaultValue={row.name}
            required
            maxLength={80}
            className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 min-w-0 flex-1 rounded-md border px-3 py-1 text-sm shadow-xs focus-visible:ring-3 focus-visible:outline-none"
          />
        </div>
        <label
          htmlFor={`edit-actual-observations-${row.id}`}
          className="sr-only"
        >
          {t("observations")}
        </label>
        <input
          id={`edit-actual-observations-${row.id}`}
          name="observations"
          type="text"
          autoComplete="off"
          defaultValue={row.observations ?? ""}
          placeholder={t("actions.observationsPlaceholder")}
          maxLength={500}
          className="border-input bg-background placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 py-1 text-sm shadow-xs focus-visible:ring-3 focus-visible:outline-none"
        />
        <div className="flex items-stretch gap-2">
          <label htmlFor={`edit-actual-amount-${row.id}`} className="sr-only">
            {t("amount")}
          </label>
          <div className="flex-1">
            <AmountInput
              value={draftAmount}
              onChange={setDraftAmount}
              id={`edit-actual-amount-${row.id}`}
              name="amount-shim"
              allowExpression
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
  state: ActualActionResult | null,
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
    case "actualNotFound":
      return tv("actualNotFound");
    case "monthNotFound":
      return tv("monthNotFound");
    case "amountFormat":
      return tv("amountExpressionFormat");
    case "validation":
      return tv("required");
    case "workspaceForbidden":
      return tv("workspaceForbidden");
  }
}

function errorToMessageMove(
  state: Extract<MoveActualActionResult, { ok: false }>,
  tv: ReturnType<typeof useTranslations<"validation">>,
): string {
  switch (state.error) {
    case "moveTargetOutOfWindow":
      return tv("moveTargetOutOfWindow");
    case "monthNotFound":
      return tv("monthNotFound");
    case "actualNotFound":
      return tv("actualNotFound");
    case "validation":
      return tv("required");
    case "workspaceForbidden":
      return tv("workspaceForbidden");
  }
}

const EMPTY_MOVE_TARGETS: MoveTargetGroups = { previous: [], upcoming: [] };
const MOVED_TOAST_MS = 6000;

// Success notice for UC-26: the moved row has already left the list (the
// action revalidated this page), so the notice lives on the screen, not the
// row. It links to the target month and dismisses itself.
function MovedToast({
  target,
  onDismiss,
}: {
  target: MoveTargetOption;
  onDismiss: () => void;
}) {
  const t = useTranslations("actuals");
  useEffect(() => {
    const timer = window.setTimeout(onDismiss, MOVED_TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [target, onDismiss]);

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-popover text-popover-foreground fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 lg:bottom-6 lg:left-64 mx-auto flex max-w-md items-center gap-3 rounded-lg border px-4 py-3 text-sm shadow-lg"
    >
      <span className="min-w-0 flex-1 truncate">
        {t("move.done", { month: target.label })}
      </span>
      <Link
        href={`/months/${target.year}/${target.month}`}
        className="text-primary shrink-0 font-medium underline-offset-4 hover:underline"
      >
        {t("move.openTarget")}
      </Link>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={t("actions.cancel")}
        className="text-muted-foreground hover:text-foreground -mr-1 shrink-0 rounded p-1"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// UC-37 quick filter field
// ---------------------------------------------------------------------------

function ActualsFilterField({
  query,
  onChange,
  shown,
  total,
  totalCents,
  active,
  currency,
}: {
  query: string;
  onChange: (value: string) => void;
  shown: number;
  total: number;
  totalCents: number;
  active: boolean;
  currency: string;
}) {
  const t = useTranslations("actuals.filter");
  return (
    <div className="flex flex-col gap-1.5">
      <div className="relative flex items-center">
        <label htmlFor="actuals-filter" className="sr-only">
          {t("label")}
        </label>
        <Search
          className="text-muted-foreground pointer-events-none absolute left-3 size-[18px]"
          aria-hidden
        />
        <input
          id="actuals-filter"
          type="search"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          value={query}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") onChange("");
          }}
          placeholder={t("placeholder")}
          data-testid="actuals-filter"
          className="border-input placeholder:text-muted-foreground focus-visible:ring-ring/50 h-11 w-full rounded-xl border pr-10 pl-9 focus-visible:ring-3 focus-visible:outline-none [&::-webkit-search-cancel-button]:appearance-none"
        />
        {query.length > 0 && (
          <button
            type="button"
            onClick={() => onChange("")}
            aria-label={t("clear")}
            data-testid="actuals-filter-clear"
            className="text-muted-foreground absolute right-2 flex size-7 items-center justify-center rounded-full transition-opacity active:opacity-60"
          >
            <X className="size-4" />
          </button>
        )}
      </div>
      {active && (
        <p
          className="text-muted-foreground px-4 text-[12px]"
          role="status"
          aria-live="polite"
          data-testid="actuals-filter-result"
        >
          {shown === 0
            ? t("none")
            : t("result", { shown, total, amount: formatMoney(totalCents, currency) })}
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// UC-38 possible duplicates (Review tab)
// ---------------------------------------------------------------------------

export interface DuplicateGroupView {
  ids: string[];
  amountCents: number;
  sameCategory: boolean;
  sameName: boolean;
}

export function DuplicateGroupsPanel({
  monthId,
  year,
  month,
  currency,
  groups,
  actuals,
  expenseCategories,
  moveTargets = EMPTY_MOVE_TARGETS,
  permissions = ALL_PERMISSIONS,
  canMark,
}: {
  monthId: string;
  year: number;
  month: number;
  currency: string;
  groups: DuplicateGroupView[];
  actuals: ActualRowData[];
  expenseCategories: CategoryOption[];
  moveTargets?: MoveTargetGroups;
  permissions?: ActualsPermissions;
  canMark: boolean;
}) {
  const t = useTranslations("duplicates");
  const [movedTo, setMovedTo] = useState<MoveTargetOption | null>(null);
  const dismissMoved = useCallback(() => setMovedTo(null), []);
  const byId = useMemo(() => new Map(actuals.map((a) => [a.id, a])), [actuals]);
  const canMove =
    permissions.moveActual && moveTargets.previous.length + moveTargets.upcoming.length > 0;
  return (
    <section className="flex flex-col gap-3" data-testid="duplicates-panel">
      <div className="flex flex-col gap-1">
        <h3 className="text-[15px] font-semibold">{t("title")}</h3>
        <p className="text-muted-foreground text-sm leading-relaxed">{t("description")}</p>
      </div>
      {groups.length === 0 && (
        <p
          className="bg-success/10 text-foreground rounded-lg px-3 py-3 text-sm"
          data-testid="duplicates-none"
        >
          {t("none")}
        </p>
      )}
      {groups.map((group) => {
        const rows = group.ids
          .map((id) => byId.get(id))
          .filter((r): r is ActualRowData => r !== undefined);
        return (
          <DuplicateGroupCard
            key={group.ids.join("|")}
            group={group}
            rows={rows}
            monthId={monthId}
            year={year}
            month={month}
            currency={currency}
            expenseCategories={expenseCategories}
            moveTargets={canMove ? moveTargets : null}
            canUndo={permissions.undoPass}
            canMark={canMark}
            onMoved={setMovedTo}
          />
        );
      })}
      {movedTo && <MovedToast target={movedTo} onDismiss={dismissMoved} />}
    </section>
  );
}

function DuplicateGroupCard({
  group,
  rows,
  monthId,
  year,
  month,
  currency,
  expenseCategories,
  moveTargets,
  canUndo,
  canMark,
  onMoved,
}: {
  group: DuplicateGroupView;
  rows: ActualRowData[];
  monthId: string;
  year: number;
  month: number;
  currency: string;
  expenseCategories: CategoryOption[];
  moveTargets: MoveTargetGroups | null;
  canUndo: boolean;
  canMark: boolean;
  onMoved: (target: MoveTargetOption) => void;
}) {
  const t = useTranslations("duplicates");
  const confirm = useConfirm();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reason = group.sameCategory && group.sameName
    ? t("reason.both")
    : group.sameCategory
      ? t("reason.category")
      : group.sameName
        ? t("reason.name")
        : t("reason.mixed");

  const handleMark = async () => {
    if (pending) return;
    if (!(await confirm({ message: t("confirm"), confirmLabel: t("notDuplicate") }))) return;
    setPending(true);
    setError(null);
    const result = await markNotDuplicateAction({
      monthId,
      year,
      month,
      actualIds: group.ids,
    });
    setPending(false);
    if (!result.ok) setError(t("error"));
  };

  return (
    <div className="flex flex-col gap-2" data-testid="duplicate-group">
      <p className="ios-section-title flex items-center justify-between gap-2">
        <span>{reason}</span>
        <span className="tabular-nums">{formatMoney(group.amountCents, currency)}</span>
      </p>
      <ul className="ios-list">
        {rows.map((row) => (
          <ActualRow
            key={row.id}
            row={{ ...row, possibleDuplicate: false }}
            monthId={monthId}
            year={year}
            month={month}
            currency={currency}
            expenseCategories={expenseCategories}
            moveTargets={moveTargets}
            canUndo={canUndo}
            onMoved={onMoved}
          />
        ))}
      </ul>
      {canMark && (
        <Button
          type="button"
          variant="secondary"
          size="lg"
          className="h-11 w-full"
          onClick={handleMark}
          disabled={pending}
          data-testid="duplicate-not-duplicate"
        >
          {t("notDuplicate")}
        </Button>
      )}
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
    </div>
  );
}

function readObservations(formData: FormData): string | null {
  const value = formData.get("observations");
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function errorToMessageUndo(
  state: Extract<PassToActualActionResult, { ok: false }>,
  tv: ReturnType<typeof useTranslations<"validation">>,
): string {
  switch (state.error) {
    case "actualNotFound":
      return tv("actualNotFound");
    case "notUndoable":
      return tv("notUndoable");
    case "undoForbiddenAfterEdit":
      return tv("cannotUndoPass");
    case "monthLineNotFound":
      return tv("reservedLineNotFound");
    case "validation":
      return tv("required");
    case "workspaceForbidden":
      return tv("workspaceForbidden");
  }
}

// ---------------------------------------------------------------------------
// Committed reserved line row (display + pass to actual + delete)
// ---------------------------------------------------------------------------

function CommittedReservedRow({
  row,
  monthId,
  year,
  month,
  currency,
  canManage,
}: {
  row: ReservedLineRowData;
  monthId: string;
  year: number;
  month: number;
  currency: string;
  canManage: boolean;
}) {
  const t = useTranslations("actuals");
  const tv = useTranslations("validation");
  const [pending, setPending] = useState(false);
  const [passError, setPassError] = useState<string | null>(null);
  const [deletePending, setDeletePending] = useState(false);
  const confirm = useConfirm();

  const handlePass = async () => {
    if (pending) return;
    if (!(await confirm({ message: t("actions.confirmPassToActual"), confirmLabel: t("actions.passToActual") }))) return;
    setPending(true);
    setPassError(null);
    const result = await passToActualAction({ lineId: row.id, monthId, year, month });
    setPending(false);
    if (!result.ok) {
      setPassError(errorToMessagePass(result, tv));
    }
  };

  const handleDelete = async () => {
    if (deletePending) return;
    if (!(await confirm({ message: t("actions.confirmDeleteReserved"), confirmLabel: t("actions.delete"), destructive: true }))) return;
    setDeletePending(true);
    await deleteMonthLineAction({ lineId: row.id, monthId, year, month });
    setDeletePending(false);
  };

  const isDirty = row.remainingCents !== row.originalCents;

  return (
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
            <>
              <IconButton
                icon={<ArrowRightCircle className="size-4" />}
                label={t("actions.passToActual")}
                disabled={pending}
                onClick={handlePass}
              />
              <IconButton
                icon={<Trash2 className="size-4" />}
                label={t("actions.delete")}
                destructive
                disabled={deletePending}
                onClick={handleDelete}
              />
            </>
          )}
        </span>
        {!row.categoryActive && (
          <p className="text-muted-foreground basis-full text-xs">
            {t("historicalInactiveNote")}
          </p>
        )}
        {passError && (
          <span
            role="alert"
            aria-live="polite"
            className="text-destructive basis-full text-xs"
          >
            {passError}
          </span>
        )}
      </div>
    </SwipeAction>
  );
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

function toCamelCase(str: string): string {
  return str.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
}
