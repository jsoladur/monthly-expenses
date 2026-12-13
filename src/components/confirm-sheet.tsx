"use client";

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import {
  Drawer,
  DrawerBackdrop,
  DrawerContent,
  DrawerDescription,
  DrawerPopup,
  DrawerPortal,
  DrawerViewport,
} from "@/components/ui/drawer";
import { cn } from "@/lib/utils";

// UC-36 iOS look: confirmations are an iOS action sheet (a bottom sheet with
// the question, the action and Cancel) instead of the browser's
// `window.confirm` pop-up. `useConfirm()` returns an async replacement:
//
//   if (!(await confirm({ message, confirmLabel, destructive: true }))) return;
//
// Closing the sheet any other way (backdrop, swipe down, Escape) is a Cancel.

export type ConfirmOptions = {
  message: string;
  confirmLabel: string;
  destructive?: boolean;
};

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

export function useConfirm(): ConfirmFn {
  const confirm = useContext(ConfirmContext);
  if (!confirm) throw new Error("useConfirm must be used inside <ConfirmProvider>");
  return confirm;
}

const actionClass =
  "flex min-h-[3.25rem] w-full items-center justify-center rounded-2xl bg-[var(--ios-fill)] px-4 text-[17px] transition-opacity active:opacity-60 focus-visible:ring-ring/50 focus-visible:ring-3 focus-visible:outline-none";

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const t = useTranslations("common");
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((value: boolean) => void) | null>(null);

  const settle = useCallback((value: boolean) => {
    resolver.current?.(value);
    resolver.current = null;
    setOpen(false);
  }, []);

  const confirm = useCallback<ConfirmFn>((next) => {
    // A second request while one is open cancels the first.
    resolver.current?.(false);
    setOptions(next);
    setOpen(true);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Drawer
        open={open}
        onOpenChange={(next) => {
          if (!next) settle(false);
        }}
      >
        <DrawerPortal>
          <DrawerBackdrop />
          <DrawerViewport>
            <DrawerPopup data-testid="confirm-sheet" role="alertdialog">
              <DrawerContent className="gap-2">
                <DrawerDescription className="px-2 pb-2 text-center text-[15px] leading-snug">
                  {options?.message}
                </DrawerDescription>
                <button
                  type="button"
                  data-testid="confirm-sheet-accept"
                  className={cn(
                    actionClass,
                    options?.destructive ? "text-destructive" : "text-primary",
                    "font-semibold",
                  )}
                  onClick={() => settle(true)}
                >
                  {options?.confirmLabel}
                </button>
                <button
                  type="button"
                  data-testid="confirm-sheet-cancel"
                  className={cn(actionClass, "text-primary")}
                  onClick={() => settle(false)}
                >
                  {t("cancel")}
                </button>
              </DrawerContent>
            </DrawerPopup>
          </DrawerViewport>
        </DrawerPortal>
      </Drawer>
    </ConfirmContext.Provider>
  );
}
