"use client";

import { EditSheet } from "@/components/edit-sheet";
import { Button } from "@/components/ui/button";
import { CategoryBadge } from "@/components/ui/category-badge";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { IconButton } from "@/components/ui/icon-button";
import { Pencil, CircleOff, RotateCcw } from "lucide-react";
import { AmountInput } from "@/components/amount-input";
import { formatMoney } from "@/i18n/format";
import {
  deactivateAnnualAction,
  reactivateAnnualAction,
  updateAnnualAction,
} from "@/actions/annuals";
import type { AnnualRowData, CategoryOption } from "./annuals-screen";

export function AnnualRow({
  annual,
  currency,
  expenseCategories,
  canManage = true,
}: {
  annual: AnnualRowData;
  currency: string;
  expenseCategories: CategoryOption[];
  canManage?: boolean;
}) {
  const t = useTranslations("annuals");
  const tv = useTranslations("validation");
  const [isEditing, setIsEditing] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [draftAmount, setDraftAmount] = useState(
    annual.amountCents !== null ? centsToInputString(annual.amountCents) : "",
  );

  const handleDeactivate = () => {
    setError(null);
    startTransition(async () => {
      const result = await deactivateAnnualAction({ id: annual.id });
      if (!result.ok) {
        setError(mapError(result.error, tv));
      }
    });
  };

  const handleReactivate = () => {
    setError(null);
    startTransition(async () => {
      const result = await reactivateAnnualAction({ id: annual.id });
      if (!result.ok) {
        setError(mapError(result.error, tv));
      }
    });
  };

  const handleSave = (formData: FormData) => {
    const payload = {
      id: annual.id,
      categoryId: String(formData.get("categoryId") ?? ""),
      name: String(formData.get("name") ?? "").trim(),
      observations: readObservations(formData),
      amount: draftAmount.trim() || undefined,
      chargeMonth: Number(formData.get("chargeMonth") ?? 1),
      isDirectDebit: formData.get("isDirectDebit") === "on",
    };
    setError(null);
    startTransition(async () => {
      const result = await updateAnnualAction(payload);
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
  };
  const editForm = (
      <div className="flex flex-col gap-3">
        <form action={handleSave} className="flex flex-col gap-2">
          <div className="flex flex-col gap-2">
            <label htmlFor={`edit-${annual.id}-category`} className="sr-only">
              {t("category")}
            </label>
            <select
              id={`edit-${annual.id}-category`}
              name="categoryId"
              required
              defaultValue={annual.categoryId}
              className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 py-1 text-sm shadow-xs focus-visible:ring-3 focus-visible:outline-none"
            >
              {expenseCategories.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </select>
            <label htmlFor={`edit-${annual.id}-name`} className="sr-only">
              {t("name")}
            </label>
            <input
              id={`edit-${annual.id}-name`}
              name="name"
              type="text"
              autoComplete="off"
              defaultValue={annual.name}
              required
              maxLength={80}
              className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 py-1 text-sm shadow-xs focus-visible:ring-3 focus-visible:outline-none"
            />
          </div>
          <label htmlFor={`edit-${annual.id}-observations`} className="sr-only">
            {t("observations")}
          </label>
          <input
            id={`edit-${annual.id}-observations`}
            name="observations"
            type="text"
            autoComplete="off"
            placeholder={t("observations")}
            maxLength={500}
            defaultValue={annual.observations}
            className="border-input bg-background placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 py-1 text-sm shadow-xs focus-visible:ring-3 focus-visible:outline-none"
          />
          <div className="flex flex-col gap-2">
            <label htmlFor={`edit-${annual.id}-amount`} className="sr-only">
              {t("amount")}
            </label>
            <div className="min-w-0 flex-1">
              <AmountInput
                value={draftAmount}
                onChange={setDraftAmount}
                ariaLabel={t("amount")}
                inputClassName="h-9"
                placeholder={t("amountOptional")}
              />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor={`edit-${annual.id}-chargeMonth`} className="sr-only">
              {t("chargeMonth")}
            </label>
            <select
              id={`edit-${annual.id}-chargeMonth`}
              name="chargeMonth"
              required
              defaultValue={annual.chargeMonth}
              className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 py-1 text-sm shadow-xs focus-visible:ring-3 focus-visible:outline-none"
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((month) => (
                <option key={month} value={month}>
                  {getMonthName(month)}
                </option>
              ))}
            </select>
            <label className="flex min-h-11 items-center justify-between gap-3 text-[15px]">
              <span>{t("isDirectDebit")}</span>
              <input
                type="checkbox"
                name="isDirectDebit"
                defaultChecked={annual.isDirectDebit}
                className="ios-switch"
              />
            </label>
          </div>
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
        "bg-card flex min-h-[3.25rem] items-center gap-3 rounded-md border px-4 py-2 " +
        (annual.active ? "" : "opacity-60")
      }
    >
      <CategoryBadge name={annual.categoryName} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex items-center gap-2">
          <span className="truncate text-[15px]">{annual.name}</span>
          {annual.isDirectDebit && (
            <span className="bg-sky-tint text-navy rounded-full px-2 py-0.5 text-xs">
              {t("isDirectDebit")}
            </span>
          )}
        </div>
        <span className="text-muted-foreground truncate text-xs">
          {annual.categoryName} · {getMonthName(annual.chargeMonth)}
          {annual.amountCents !== null && (
            <> · {formatMoney(annual.amountCents, currency)}</>
          )}
        </span>
        {annual.observations && (
          <span className="text-muted-foreground truncate text-xs italic">
            {annual.observations}
          </span>
        )}
      </div>
      {!annual.active && (
        <span className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-xs">
          {t("inactive")}
        </span>
      )}
      {canManage && (
        <IconButton
          icon={<Pencil className="size-4" />}
          label={t("actions.edit")}
          disabled={pending}
          onClick={() => {
            setIsEditing(true);
            setError(null);
          }}
        />
      )}
      {!canManage ? null : annual.active ? (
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
      {error && !isEditing && (
        <p role="alert" className="text-destructive basis-full text-xs">
          {error}
        </p>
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
  error:
    | "incomeCategory"
    | "inactiveCategory"
    | "notFound"
    | "alreadyInactive"
    | "alreadyActive"
    | "invalidChargeMonth"
    | "validation"
    | "workspaceForbidden",
  tv: ReturnType<typeof useTranslations<"validation">>,
): string {
  switch (error) {
    case "incomeCategory":
      return tv("incomeCategoryNotAllowed");
    case "inactiveCategory":
      return tv("categoryNotFound");
    case "notFound":
      return tv("categoryNotFound");
    case "invalidChargeMonth":
      return tv("monthInvalid");
    case "validation":
      return tv("required");
    case "alreadyInactive":
    case "alreadyActive":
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

function getMonthName(month: number): string {
  const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  return months[month - 1] ?? "";
}

function centsToInputString(cents: number): string {
  const negative = cents < 0;
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  return `${negative ? "-" : ""}${whole}.${frac.toString().padStart(2, "0")}`;
}
