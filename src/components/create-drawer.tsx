"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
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

// ============================================================================
// "Create new" pattern (AGENTS.md §2, PO decision 2026-11-27): every screen
// that creates something shows a single "New …" button; its form lives in a
// mobile-first bottom sheet (the same Drawer as move-an-expense / pass to
// upcoming month). The button sits at the TOP of its section, aligned right.
// Editing opens its own sheet (`EditSheet`, PO decision 2026-12-13).
//
// Compact trigger (PO decision 2026-12-14, v0.24.4): the button shows only
// "+ Add" ("+ Añadir"); the full label ("New expense ticket") stays as the
// sheet's title and the button's accessible name. Pass `compact={false}` for a
// trigger whose full text is the clearer one (e.g. "Create month").
//
// `children` receives `close`, which the form calls after a successful save
// (or is plain nodes when the form navigates away on success).
// ============================================================================

export function CreateDrawer({
  label,
  title,
  description,
  testId,
  openOnHash,
  icon,
  compact = true,
  children,
}: {
  /** Trigger button text, e.g. "New expense". */
  label: string;
  /** Drawer heading; defaults to the trigger label. */
  title?: string;
  description?: string;
  testId?: string;
  /** Opens on load (and on hash change) when the URL hash matches, e.g. "create" for `#create` links. */
  openOnHash?: string;
  /** Trigger icon; defaults to a plus. */
  icon?: ReactNode;
  /** Show "+ Add" on the button instead of the full label (default true). */
  compact?: boolean;
  /** A render function receiving `close`, or plain nodes (e.g. from an RSC) for forms that navigate away on success. */
  children: ReactNode | ((close: () => void) => ReactNode);
}) {
  const tc = useTranslations("common");
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  useEffect(() => {
    if (!openOnHash) return;
    const sync = () => {
      if (window.location.hash === `#${openOnHash}`) setOpen(true);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [openOnHash]);
  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <Button
        type="button"
        onClick={() => setOpen(true)}
        data-testid={testId}
        aria-label={compact ? label : undefined}
        title={compact ? label : undefined}
        className="h-11 self-end"
      >
        {icon ?? <Plus className="size-4" aria-hidden />}
        {compact ? tc("add") : label}
      </Button>
      <DrawerPortal>
        <DrawerBackdrop />
        <DrawerViewport>
          <DrawerPopup>
            <DrawerContent>
              <DrawerTitle>{title ?? label}</DrawerTitle>
              {description && <DrawerDescription>{description}</DrawerDescription>}
              {open && (typeof children === "function" ? children(close) : children)}
            </DrawerContent>
          </DrawerPopup>
        </DrawerViewport>
      </DrawerPortal>
    </Drawer>
  );
}
