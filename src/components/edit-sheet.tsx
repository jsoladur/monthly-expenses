"use client";

import type { ReactNode } from "react";
import {
  Drawer,
  DrawerBackdrop,
  DrawerContent,
  DrawerPopup,
  DrawerPortal,
  DrawerTitle,
  DrawerViewport,
} from "@/components/ui/drawer";

// ============================================================================
// Edit pattern (PO decision 2026-12-13, UC-36 iOS look): a row's edit form
// opens in a bottom sheet, like "New …" (`CreateDrawer`), instead of turning
// the row into a form in place. The row stays in the list underneath; the form
// calls its own cancel / saved callbacks, which close the sheet.
//
// Render it next to the row (a sibling, not inside the swipeable row), so the
// sheet's pointer events never reach the row's swipe handlers.
// ============================================================================

export function EditSheet({
  open,
  onOpenChange,
  title,
  testId,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  testId?: string;
  children: ReactNode;
}) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerPortal>
        <DrawerBackdrop />
        <DrawerViewport>
          <DrawerPopup data-testid={testId ?? "edit-sheet"}>
            <DrawerContent>
              <DrawerTitle>{title}</DrawerTitle>
              {open && children}
            </DrawerContent>
          </DrawerPopup>
        </DrawerViewport>
      </DrawerPortal>
    </Drawer>
  );
}
