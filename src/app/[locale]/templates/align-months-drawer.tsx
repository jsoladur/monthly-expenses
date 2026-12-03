"use client";

import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Check } from "lucide-react";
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
import { alignTemplateAction } from "@/actions/templates";
import type { MonthOption } from "./templates-screen";

// ============================================================================
// "Add to months already created" sheet (UC-34, PRD C34).
//
// Lists the current and later months that already exist: the ones that would
// take the fixed expense are checkboxes; the ones that already hold its copy
// are shown disabled ("Already added") so the user sees the whole picture.
// From the row action nothing starts checked; right after creating a fixed
// expense every offered month starts checked (`preselect`).
// ============================================================================

export interface AlignTarget {
  templateId: string;
  name: string;
  kind: "committed" | "estimated";
  amountCents: number;
  offered: MonthOption[];
  alreadyAdded: MonthOption[];
}

export function AlignMonthsDrawer({
  open,
  onOpenChange,
  target,
  currency,
  today,
  preselect,
  onAligned,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: AlignTarget | null;
  currency: string;
  today: { year: number; month: number };
  /** True for the after-create offer: every offered month starts checked. */
  preselect: boolean;
  onAligned: (message: string) => void;
}) {
  const t = useTranslations("templates");
  const tk = useTranslations("templates.kind");
  const tv = useTranslations("validation");
  const rawLocale = useLocale();
  const locale = isAppLocale(rawLocale) ? rawLocale : routing.defaultLocale;
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const openKey = open && target ? target.templateId : null;
  const [lastOpenKey, setLastOpenKey] = useState<string | null>(null);

  // Reset the selection each time the sheet opens (render-time sync, no
  // effect needed). Keyed by id, so a parent re-render never resets it.
  if (openKey !== lastOpenKey) {
    setLastOpenKey(openKey);
    if (openKey && target) {
      setChecked(new Set(preselect ? target.offered.map((m) => m.id) : []));
      setError(null);
    }
  }

  if (!target) return null;

  const rows = [
    ...target.offered.map((m) => ({ ...m, added: false })),
    ...target.alreadyAdded.map((m) => ({ ...m, added: true })),
  ].sort((a, b) => a.year * 12 + a.month - (b.year * 12 + b.month));

  const toggle = (id: string) => {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const submit = () => {
    if (checked.size === 0 || pending) return;
    setError(null);
    startTransition(async () => {
      const result = await alignTemplateAction({
        templateId: target.templateId,
        monthIds: [...checked],
      });
      if (result.ok) {
        const parts = [t("align.success", { count: result.added })];
        if (result.skipped > 0) parts.push(t("align.skipped", { count: result.skipped }));
        onAligned(parts.join(" "));
        onOpenChange(false);
        return;
      }
      switch (result.error) {
        case "nothingToAlign":
          setError(t("align.nothingToAlign"));
          break;
        case "inactive":
          setError(t("align.inactive"));
          break;
        case "workspaceForbidden":
          setError(tv("workspaceForbidden"));
          break;
        default:
          setError(tv("categoryNotFound"));
      }
    });
  };

  const kindRail = target.kind === "committed" ? "border-l-committed" : "border-l-estimated";
  const kindDot = target.kind === "committed" ? "bg-committed" : "bg-estimated";

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerPortal>
        <DrawerBackdrop />
        <DrawerViewport>
          <DrawerPopup data-testid="align-months-drawer">
            <DrawerContent>
              <DrawerTitle>
                {preselect
                  ? t("align.savedTitle", { name: target.name })
                  : t("align.title", { name: target.name })}
              </DrawerTitle>
              <p className="text-muted-foreground flex items-center gap-2 text-sm">
                <span className={`size-2 shrink-0 rounded-full ${kindDot}`} aria-hidden />
                <span>
                  {tk(target.kind)} · <span className="amount">{formatMoney(target.amountCents, currency)}</span>
                </span>
              </p>
              <DrawerDescription>{t("align.help")}</DrawerDescription>

              {target.offered.length > 3 && (
                <div className="flex justify-end gap-3 text-sm">
                  <button
                    type="button"
                    className="text-primary cursor-pointer underline-offset-4 hover:underline"
                    onClick={() => setChecked(new Set(target.offered.map((m) => m.id)))}
                  >
                    {t("align.selectAll")}
                  </button>
                  <button
                    type="button"
                    className="text-muted-foreground cursor-pointer underline-offset-4 hover:underline"
                    onClick={() => setChecked(new Set())}
                  >
                    {t("align.clear")}
                  </button>
                </div>
              )}

              <ul aria-label={t("align.monthList")} className="flex flex-col gap-1">
                {rows.map((row) => {
                  const label = monthYear(locale, row.year, row.month);
                  const isToday = row.year === today.year && row.month === today.month;
                  const todayTag = isToday ? (
                    <span className="border-border text-muted-foreground shrink-0 rounded-full border px-2 py-0.5 text-xs">
                      {t("align.thisMonth")}
                    </span>
                  ) : null;
                  if (row.added) {
                    return (
                      <li
                        key={row.id}
                        className="border-border bg-muted/30 text-muted-foreground flex min-h-11 items-center gap-3 rounded-md border px-3 text-sm"
                      >
                        <Check className="text-success size-4 shrink-0" aria-hidden />
                        <span className="flex-1">{label}</span>
                        {todayTag}
                        <span className="text-xs">{t("align.alreadyAdded")}</span>
                      </li>
                    );
                  }
                  const isChecked = checked.has(row.id);
                  return (
                    <li key={row.id}>
                      <label
                        className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-md border px-3 text-sm transition-colors focus-within:ring-ring/50 focus-within:ring-3 ${
                          isChecked
                            ? `border-border bg-secondary text-foreground border-l-4 ${kindRail}`
                            : "border-border bg-card text-foreground hover:bg-muted/50"
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="accent-primary size-4 shrink-0"
                          checked={isChecked}
                          onChange={() => toggle(row.id)}
                        />
                        <span className="flex-1">{label}</span>
                        {todayTag}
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
              <div className="flex items-stretch gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 flex-1"
                  onClick={() => onOpenChange(false)}
                >
                  {preselect ? t("align.notNow") : t("align.cancel")}
                </Button>
                <Button
                  type="button"
                  className="h-11 flex-1"
                  disabled={pending || checked.size === 0}
                  onClick={submit}
                >
                  {t("align.submit", { count: checked.size })}
                </Button>
              </div>
            </DrawerContent>
          </DrawerPopup>
        </DrawerViewport>
      </DrawerPortal>
    </Drawer>
  );
}
