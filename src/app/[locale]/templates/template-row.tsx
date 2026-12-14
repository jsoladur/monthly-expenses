"use client";

import { EditSheet } from "@/components/edit-sheet";
import { TemplateKindTag } from "@/app/[locale]/templates/template-kind-tag";
import { Button } from "@/components/ui/button";
import { CategoryBadge } from "@/components/ui/category-badge";
import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useConfirm } from "@/components/confirm-sheet";
import { IconButton } from "@/components/ui/icon-button";
import { Pencil, CircleOff, RotateCcw, Trash2, CalendarPlus } from "lucide-react";
import { AmountInput } from "@/components/amount-input";
import { formatMoney, isAppLocale, monthYear } from "@/i18n/format";
import { routing } from "@/i18n/routing";
import { isValidEndMonth, type EndMonth } from "@/lib/template-end";
import {
  deactivateTemplateAction,
  deleteTemplateAction,
  reactivateTemplateAction,
  updateTemplateAction,
  type TemplateActionError,
} from "@/actions/templates";
import type { CategoryOption, TemplateRowData } from "./templates-screen";
import { MonthScheduleField, ScheduleRail } from "./month-schedule";
import { EndMonthField, EndMonthNote } from "./end-month";
import { AlignMonthsDrawer } from "./align-months-drawer";
import { RemoveCopiesDrawer } from "./remove-copies-drawer";

// ============================================================================
// Template row (UC-05).
//
// One row per template. Three modes:
//   - default: shows name + category + amount + (Deactivate | Reactivate) +
//     Edit button
//   - editing: shows the same fields as the add form (incl. the UC-20 month
//     schedule) + Save + Cancel
//   - Delete (hard delete, UC-20) is a row action next to Deactivate /
//     Reactivate, same destructive IconButton as income/actual rows
//   - Committed rows also edit and show the UC-29 last payment month;
//     Reactivate clears it, so it asks first when one is set
//   - reacting: while the server action is in flight, the buttons disable
//   - UC-34: active rows with current/upcoming months that would take the
//     fixed expense offer "Add to months already created" (calendar-plus).
//     Deactivate / Delete open the remove-copies sheet instead of the plain
//     flow when current/upcoming months hold a copy.
//
// All mutations go through server actions invoked via `formAction`. We use
// `useTransition` so the form submits without a hard navigation and the
// UI shows pending state.
//
// Inactive rows render with reduced opacity + an "Inactive" badge so users
// can scan the catalog and re-enable old entries without confusing them
// with active ones (PRD §6.2, §6.3).
// ============================================================================

export function TemplateRow({
  template,
  currency,
  expenseCategories,
  canManage = true,
  today,
}: {
  template: TemplateRowData;
  currency: string;
  expenseCategories: CategoryOption[];
  canManage?: boolean;
  today: { year: number; month: number };
}) {
  const t = useTranslations("templates");
  const tv = useTranslations("validation");
  const confirm = useConfirm();
  const [isEditing, setIsEditing] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [draftAmount, setDraftAmount] = useState(centsToInputString(template.amountCents));
  const [draftMonths, setDraftMonths] = useState<number[] | null>(template.months);
  const [draftEnd, setDraftEnd] = useState<EndMonth | null>(template.endMonth);
  const rawLocale = useLocale();
  const locale = isAppLocale(rawLocale) ? rawLocale : routing.defaultLocale;
  const [alignOpen, setAlignOpen] = useState(false);
  // Mode survives closing so the sheet keeps its wording while it animates out.
  const [removeMode, setRemoveMode] = useState<"deactivate" | "delete">("deactivate");
  const [removeOpen, setRemoveOpen] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const alignment = template.alignment;
  const copies = alignment?.copies ?? [];
  const canAlign = canManage && template.active && (alignment?.offered.length ?? 0) > 0;

  const runRemoval = (mode: "deactivate" | "delete", removeLineIds: string[]) => {
    setError(null);
    setRemoveError(null);
    setNotice(null);
    startTransition(async () => {
      const action = mode === "delete" ? deleteTemplateAction : deactivateTemplateAction;
      const result = await action({ id: template.id, removeLineIds });
      if (result.ok) {
        setRemoveOpen(false);
        if (result.removed > 0) setNotice(t("removeCopies.removed", { count: result.removed }));
        return;
      }
      const message = mapError(result.error, tv);
      if (removeOpen) setRemoveError(message);
      else setError(message);
    });
  };

  const handleDelete = async () => {
    if (copies.length > 0) {
      setRemoveError(null);
      setRemoveMode("delete");
      setRemoveOpen(true);
      return;
    }
    if (!(await confirm({ message: t("actions.confirmDelete"), confirmLabel: t("actions.delete"), destructive: true }))) return;
    runRemoval("delete", []);
  };

  const handleDeactivate = () => {
    if (copies.length > 0) {
      setRemoveError(null);
      setRemoveMode("deactivate");
      setRemoveOpen(true);
      return;
    }
    runRemoval("deactivate", []);
  };

  const handleReactivate = async () => {
    // Reactivating clears the last payment month (PRD C29) — say so first.
    if (
      template.endMonth &&
      !(await confirm({
        message: t("actions.confirmReactivateEnded", {
          month: monthYear(locale, template.endMonth.year, template.endMonth.month),
        }),
        confirmLabel: t("actions.reactivate"),
      }))
    ) {
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await reactivateTemplateAction({ id: template.id });
      if (!result.ok) {
        setError(mapError(result.error, tv));
      }
    });
  };

  const handleSave = (formData: FormData) => {
    const payload = {
      id: template.id,
      categoryId: String(formData.get("categoryId") ?? ""),
      name: String(formData.get("name") ?? "").trim(),
      observations: readObservations(formData),
      amount: draftAmount.trim(),
      kind: template.kind,
      months: draftMonths,
      endMonth: template.kind === "committed" ? draftEnd : null,
    };
    setError(null);
    if (draftMonths !== null && draftMonths.length === 0) {
      setError(mapError("emptySchedule", tv));
      return;
    }
    if (payload.endMonth !== null && !isValidEndMonth(payload.endMonth)) {
      setError(mapError("invalidEndMonth", tv));
      return;
    }
    startTransition(async () => {
      const result = await updateTemplateAction(payload);
      if (result.ok) {
        setIsEditing(false);
      } else {
        setError(mapError(result.error, tv));
      }
    });
  };

  const cancelEdit = () => {
    setIsEditing(false);
    setError(null);
    setDraftAmount(centsToInputString(template.amountCents));
    setDraftMonths(template.months);
    setDraftEnd(template.endMonth);
  };
  const editForm = (
      <div className="flex flex-col gap-3">
        <TemplateKindTag kind={template.kind} />
        <form action={handleSave} className="flex flex-col gap-2">
          <div className="flex flex-col gap-2">
            <label htmlFor={`edit-${template.id}-category`} className="sr-only">
              {t("category")}
            </label>
            <select
              id={`edit-${template.id}-category`}
              name="categoryId"
              required
              defaultValue={template.categoryId}
              className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 py-1 text-sm shadow-xs focus-visible:ring-3 focus-visible:outline-none"
            >
              {expenseCategories.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </select>
            <label htmlFor={`edit-${template.id}-name`} className="sr-only">
              {t("name")}
            </label>
            <input
              id={`edit-${template.id}-name`}
              name="name"
              type="text"
              autoComplete="off"
              defaultValue={template.name}
              required
              maxLength={80}
              className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 py-1 text-sm shadow-xs focus-visible:ring-3 focus-visible:outline-none"
            />
          </div>
          <label htmlFor={`edit-${template.id}-observations`} className="sr-only">
            {t("observations")}
          </label>
          <input
            id={`edit-${template.id}-observations`}
            name="observations"
            type="text"
            autoComplete="off"
            placeholder={t("observations")}
            maxLength={500}
            defaultValue={template.observations}
            className="border-input bg-background placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 py-1 text-sm shadow-xs focus-visible:ring-3 focus-visible:outline-none"
          />
          <div className="flex flex-col gap-2">
            <label htmlFor={`edit-${template.id}-amount`} className="sr-only">
              {t("amount")}
            </label>
            <div className="min-w-0 flex-1">
              <AmountInput
                value={draftAmount}
                onChange={setDraftAmount}
                ariaLabel={t("amount")}
                inputClassName="h-9"
                placeholder="1234.56"
              />
            </div>
          </div>
          <MonthScheduleField
            idPrefix={`edit-${template.id}`}
            value={draftMonths}
            onChange={setDraftMonths}
          />
          {template.kind === "committed" && (
            <EndMonthField
              idPrefix={`edit-${template.id}`}
              value={draftEnd}
              onChange={setDraftEnd}
            />
          )}
          {error && (
            <p role="alert" className="text-destructive text-xs">
              {error}
            </p>
          )}
          <div className="flex flex-col gap-2 pt-1">
            <Button type="submit" size="lg" disabled={pending} className="h-12 w-full">
              {t("actions.save")}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={pending}
              className="h-12 w-full"
              onClick={cancelEdit}
            >
              {t("actions.cancel")}
            </Button>
          </div>
        </form>
      </div>
  );

  return (
    <>
    <li
      className={
        "bg-card flex min-h-[3.25rem] flex-wrap items-center gap-x-3 gap-y-1 rounded-md border px-4 py-2 " +
        (template.active ? "" : "opacity-60")
      }
    >
      <CategoryBadge name={template.categoryName} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-[15px]">{template.name}</span>
        <span className="text-muted-foreground truncate text-[12px]">
          {template.categoryName} · {formatMoney(template.amountCents, currency)}
        </span>
        {template.observations && (
          <span className="text-muted-foreground text-xs italic wrap-break-word">
            {template.observations}
          </span>
        )}
        <ScheduleRail months={template.months} />
        <EndMonthNote end={template.endMonth} />
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {!template.active && (
          <span className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-xs">
            {t("inactive")}
          </span>
        )}
        {canAlign && (
          <IconButton
            icon={<CalendarPlus className="size-4" />}
            label={t("align.action")}
            disabled={pending}
            onClick={() => {
              setNotice(null);
              setAlignOpen(true);
            }}
            data-testid="align-template"
          />
        )}
        {canManage && (
          <IconButton
            icon={<Pencil className="size-4" />}
            label={t("actions.edit")}
            disabled={pending}
            onClick={() => {
              setIsEditing(true);
              setError(null);
              setDraftAmount(centsToInputString(template.amountCents));
              setDraftMonths(template.months);
              setDraftEnd(template.endMonth);
            }}
          />
        )}
        {!canManage ? null : template.active ? (
          <IconButton
            icon={<CircleOff className="size-4" />}
            label={t("actions.deactivate")}
            disabled={pending}
            onClick={handleDeactivate}
          />
        ) : (
          <IconButton
            icon={<RotateCcw className="size-4" />}
            label={t("actions.reactivate")}
            disabled={pending}
            onClick={handleReactivate}
          />
        )}
        {canManage && (
          <IconButton
            icon={<Trash2 className="size-4" />}
            label={t("actions.delete")}
            destructive
            disabled={pending}
            onClick={handleDelete}
          />
        )}
      </div>
      {error && !isEditing && (
        <p role="alert" className="text-destructive basis-full text-xs">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-success-foreground basis-full text-xs">
          {notice}
        </p>
      )}
      {canManage && alignment && (
        <>
          <AlignMonthsDrawer
            open={alignOpen}
            onOpenChange={setAlignOpen}
            target={{
              templateId: template.id,
              name: template.name,
              kind: template.kind,
              amountCents: template.amountCents,
              offered: alignment.offered,
              alreadyAdded: alignment.alreadyAdded,
            }}
            currency={currency}
            today={today}
            preselect={false}
            onAligned={setNotice}
          />
          <RemoveCopiesDrawer
            open={removeOpen}
            onOpenChange={setRemoveOpen}
            mode={removeMode}
            name={template.name}
            copies={copies}
            currency={currency}
            pending={pending}
            error={removeError}
            onConfirm={(ids) => runRemoval(removeMode, ids)}
          />
        </>
      )}
    </li>
    <EditSheet
      open={isEditing}
      onOpenChange={(open) => {
        if (open) setIsEditing(true);
        else cancelEdit();
      }}
      title={t("actions.edit")}
    >
      {editForm}
    </EditSheet>
    </>
  );
}

function mapError(
  error: TemplateActionError,
  tv: ReturnType<typeof useTranslations<"validation">>,
): string {
  switch (error) {
    case "incomeCategory":
      return tv("incomeCategoryNotAllowed");
    case "inactiveCategory":
      return tv("categoryNotFound");
    case "notFound":
      return tv("categoryNotFound");
    case "amountFormat":
      return tv("amountFormat");
    case "validation":
      return tv("required");
    case "emptySchedule":
      return tv("emptySchedule");
    case "invalidSchedule":
      return tv("invalidSchedule");
    case "endMonthOnEstimated":
      return tv("endMonthOnEstimated");
    case "invalidEndMonth":
      return tv("invalidEndMonth");
    case "alreadyInactive":
    case "alreadyActive":
      // UI already enforces this; if we hit it, the row state changed
      // between render and click. The next revalidate drops the stale row.
      return "";
    case "workspaceForbidden":
      return tv("workspaceForbidden");
  }
}

function readObservations(formData: FormData): string | undefined {
  const value = formData.get("observations");
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}

// Integer cents → wire string (`"-20.00"`, `"150.00"`). Mirror of the
// serializer in the RSC; reused on the client so the input always starts
// in a valid state.
function centsToInputString(cents: number): string {
  const negative = cents < 0;
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  return `${negative ? "-" : ""}${whole}.${frac.toString().padStart(2, "0")}`;
}
