"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerBackdrop,
  DrawerContent,
  DrawerDescription,
  DrawerPopup,
  DrawerPortal,
  DrawerTitle,
  DrawerViewport,
} from "@/components/ui/drawer";
import { formatMoney, isAppLocale, monthYear } from "@/i18n/format";
import { routing } from "@/i18n/routing";
import type { CopyOption } from "./templates-screen";

// ============================================================================
// Remove copies on deactivate / delete (UC-34, PRD C34).
//
// Opens instead of the plain deactivate / delete flow when current or later
// months hold a copy of the fixed expense. Nothing starts checked (PO
// decision 2026-12-03): the user picks the copies to remove. Edited copies (remaining ≠ original) and copies found
// only by name are flagged so nothing is removed by surprise.
// ============================================================================

export function RemoveCopiesDrawer({
  open,
  onOpenChange,
  mode,
  name,
  copies,
  currency,
  pending,
  error,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "deactivate" | "delete";
  name: string;
  copies: CopyOption[];
  currency: string;
  pending: boolean;
  error: string | null;
  onConfirm: (lineIds: string[]) => void;
}) {
  const t = useTranslations("templates.removeCopies");
  const rawLocale = useLocale();
  const locale = isAppLocale(rawLocale) ? rawLocale : routing.defaultLocale;
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const openKey = open ? `${mode}:${copies.map((c) => c.lineId).join(",")}` : null;
  const [lastOpenKey, setLastOpenKey] = useState<string | null>(null);

  // Nothing is checked each time the sheet opens (PO 2026-12-03).
  if (openKey !== lastOpenKey) {
    setLastOpenKey(openKey);
    if (openKey) setChecked(new Set());
  }

  const toggle = (id: string) => {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const isDelete = mode === "delete";

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerPortal>
        <DrawerBackdrop />
        <DrawerViewport>
          <DrawerPopup data-testid="remove-copies-drawer">
            <DrawerContent>
              <DrawerTitle>
                {isDelete ? t("titleDelete", { name }) : t("titleDeactivate", { name })}
              </DrawerTitle>
              <DrawerDescription>
                {t("help", { name })} {t("pastMonthsKept")}
              </DrawerDescription>

              <ul aria-label={t("monthList")} className="flex flex-col gap-1">
                {copies.map((copy) => {
                  const isChecked = checked.has(copy.lineId);
                  return (
                    <li key={copy.lineId}>
                      <label
                        className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-md border px-3 py-2 text-sm transition-colors focus-within:ring-ring/50 focus-within:ring-3 ${
                          isChecked
                            ? `bg-secondary border-l-4 ${isDelete ? "border-l-destructive" : "border-l-primary"}`
                            : "bg-card hover:bg-muted/50"
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="accent-primary size-4 shrink-0"
                          checked={isChecked}
                          onChange={() => toggle(copy.lineId)}
                        />
                        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                          <span>{monthYear(locale, copy.year, copy.month)}</span>
                          {copy.edited && (
                            <span className="border-border text-muted-foreground rounded-full border px-2 py-0.5 text-xs">
                              {t("edited")}
                            </span>
                          )}
                          {copy.matchedBy === "name" && (
                            <span className="border-border text-muted-foreground rounded-full border px-2 py-0.5 text-xs">
                              {t("matchedByName")}
                            </span>
                          )}
                        </span>
                        <span className="amount shrink-0 tabular-nums">
                          {formatMoney(copy.remainingCents, currency)}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>

              {error && (
                <p role="alert" aria-live="polite" className="text-destructive text-xs">
                  {error}
                </p>
              )}
              <div className="flex flex-col-reverse items-stretch gap-2 pt-1 sm:flex-row">
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 sm:flex-1"
                  onClick={() => onOpenChange(false)}
                >
                  {t("cancel")}
                </Button>
                <Button
                  type="button"
                  variant={isDelete ? "destructive" : "default"}
                  className="h-11 sm:flex-1"
                  disabled={pending}
                  onClick={() => onConfirm([...checked])}
                >
                  {isDelete
                    ? t("submitDelete", { count: checked.size })
                    : t("submitDeactivate", { count: checked.size })}
                </Button>
              </div>
            </DrawerContent>
          </DrawerPopup>
        </DrawerViewport>
      </DrawerPortal>
    </Drawer>
  );
}
