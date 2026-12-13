"use client";

import { useEffect, useRef, type Ref } from "react";
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer";
import { cn } from "@/lib/utils";

// Keeps a bottom sheet above the on-screen keyboard. Browsers that do not
// resize the layout viewport for the keyboard (iOS Safari, or Chrome restoring
// a tab from the app switcher) overlay it instead, hiding a sheet anchored to
// `bottom: 0`. We read the visual viewport and expose, on the popup itself:
//   --keyboard-inset   how much of the layout viewport the keyboard covers
//   --visible-height   the height actually visible to the user
// and keep the focused field scrolled into view inside the sheet.
function useKeyboardAwareSheet(ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const vv = window.visualViewport;
    const el = ref.current;
    if (!vv || !el) return;

    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const inset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
        el.style.setProperty("--keyboard-inset", `${Math.round(inset)}px`);
        el.style.setProperty("--visible-height", `${Math.round(vv.height)}px`);
        const focused = document.activeElement;
        if (focused instanceof HTMLElement && el.contains(focused) && focused !== el) {
          focused.scrollIntoView({ block: "nearest" });
        }
      });
    };
    // A field focused in a sheet: wait for the keyboard animation to settle.
    const onFocusIn = () => window.setTimeout(update, 300);
    const onVisible = () => {
      if (document.visibilityState === "visible") update();
    };

    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    window.addEventListener("pageshow", update);
    document.addEventListener("visibilitychange", onVisible);
    el.addEventListener("focusin", onFocusIn);
    return () => {
      cancelAnimationFrame(frame);
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      window.removeEventListener("pageshow", update);
      document.removeEventListener("visibilitychange", onVisible);
      el.removeEventListener("focusin", onFocusIn);
    };
  }, [ref]);
}

function assignRef<T>(ref: Ref<T> | undefined, value: T) {
  if (typeof ref === "function") ref(value);
  else if (ref) (ref as React.RefObject<T>).current = value;
}

function Drawer(props: DrawerPrimitive.Root.Props) {
  return <DrawerPrimitive.Root data-slot="drawer" {...props} />;
}

function DrawerTrigger({ className, ...props }: DrawerPrimitive.Trigger.Props) {
  return (
    <DrawerPrimitive.Trigger data-slot="drawer-trigger" className={className} {...props} />
  );
}

function DrawerPortal(props: DrawerPrimitive.Portal.Props) {
  return <DrawerPrimitive.Portal data-slot="drawer-portal" {...props} />;
}

function DrawerBackdrop({ className, ...props }: DrawerPrimitive.Backdrop.Props) {
  return (
    <DrawerPrimitive.Backdrop
      data-slot="drawer-backdrop"
      className={cn(
        "fixed inset-0 z-50 bg-black/40 transition-opacity data-ending-style:opacity-0 data-starting-style:opacity-0",
        className,
      )}
      {...props}
    />
  );
}

// UC-36 iOS look: an iOS 26 sheet, floating 8pt in from the screen edges with
// large corners, sliding up with a spring-like ease.
// Every bottom sheet shows the grab handle at the top. It lives here, outside
// the scrolling `DrawerContent`, so no drawer can forget it and it stays put
// while long content scrolls.
function DrawerPopup({ className, children, ref, ...props }: DrawerPrimitive.Popup.Props) {
  const popupRef = useRef<HTMLDivElement | null>(null);
  useKeyboardAwareSheet(popupRef);
  return (
    <DrawerPrimitive.Popup
      data-slot="drawer-popup"
      ref={(node: HTMLDivElement | null) => {
        popupRef.current = node;
        assignRef(ref, node);
      }}
      className={cn(
        "bg-card text-card-foreground fixed inset-x-2 bottom-[calc(var(--keyboard-inset,0px)+0.5rem)] z-50 mx-auto flex max-h-[min(85dvh,calc(var(--visible-height,100dvh)-1.5rem))] max-w-lg flex-col rounded-[2.25rem] shadow-[0_-8px_48px_rgba(0,0,0,0.22)] outline-none transition-transform duration-[450ms] ease-[cubic-bezier(.2,.9,.25,1)] data-ending-style:translate-y-[110%] data-starting-style:translate-y-[110%]",
        className,
      )}
      {...props}
    >
      <div
        data-slot="drawer-handle"
        className="bg-muted-foreground/35 mx-auto mt-2 h-[5px] w-9 shrink-0 rounded-full"
        aria-hidden
      />
      {children}
    </DrawerPrimitive.Popup>
  );
}

function DrawerTitle({ className, ...props }: DrawerPrimitive.Title.Props) {
  return (
    <DrawerPrimitive.Title
      data-slot="drawer-title"
      className={cn("text-center text-[15px] font-semibold", className)}
      {...props}
    />
  );
}

function DrawerDescription({ className, ...props }: DrawerPrimitive.Description.Props) {
  return (
    <DrawerPrimitive.Description
      data-slot="drawer-description"
      className={cn("text-muted-foreground text-sm", className)}
      {...props}
    />
  );
}

function DrawerViewport({ className, ...props }: DrawerPrimitive.Viewport.Props) {
  return (
    <DrawerPrimitive.Viewport
      data-slot="drawer-viewport"
      className={cn("fixed inset-0 z-50 flex items-end justify-center", className)}
      {...props}
    />
  );
}

function DrawerContent({ className, ...props }: DrawerPrimitive.Content.Props) {
  return (
    <DrawerPrimitive.Content
      data-slot="drawer-content"
      className={cn("flex flex-col gap-3 overflow-y-auto px-5 pt-3 pb-[max(1.5rem,calc(0.75rem+env(safe-area-inset-bottom)))]", className)}
      {...props}
    />
  );
}

function DrawerClose({ className, ...props }: DrawerPrimitive.Close.Props) {
  return <DrawerPrimitive.Close data-slot="drawer-close" className={className} {...props} />;
}

export {
  Drawer,
  DrawerTrigger,
  DrawerPortal,
  DrawerBackdrop,
  DrawerPopup,
  DrawerTitle,
  DrawerDescription,
  DrawerViewport,
  DrawerContent,
  DrawerClose,
};
