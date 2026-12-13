"use client";

import type { ComponentProps, ReactNode } from "react";
import { HoverTooltip } from "./hover-tooltip";
import { cn } from "@/lib/utils";

// UC-36 iOS look: an icon-only row button, drawn as an iOS accessory glyph in
// the tint colour (red for deletes) with a soft fill only under the pointer or
// finger. No glass here: on iOS, rows carry plain glyphs and glass is for bars
// and primary controls. `variant="default"` / `"destructive"` are filled
// circles for the rare stand-alone icon action. The label is the accessible
// name and the hover tooltip.
export function IconButton({
  icon,
  label,
  variant = "ghost",
  destructive = false,
  className,
  ...props
}: {
  icon: ReactNode;
  label: string;
  variant?: "ghost" | "default" | "outline" | "secondary" | "destructive";
  destructive?: boolean;
  className?: string;
} & Omit<ComponentProps<"button">, "children" | "title" | "className">) {
  // `size-11` asks for a 44pt touch target.
  const own = className ?? "";
  const touch = /(^|\s)size-11(\s|$)/.test(own);
  const rest = own.replace(/(^|\s)size-11(?=\s|$)/g, " ").trim();

  return (
    <HoverTooltip label={label}>
      <button
        type="button"
        title={label}
        aria-label={label}
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-full transition-colors outline-none select-none",
          "focus-visible:ring-ring/50 focus-visible:ring-3 disabled:pointer-events-none disabled:opacity-40",
          "active:bg-[var(--ios-fill)] [&_svg]:size-[1.15rem]",
          touch ? "size-11" : "size-9",
          variant === "default" && "bg-primary text-primary-foreground",
          variant === "destructive" && "bg-destructive text-destructive-foreground",
          (variant === "ghost" || variant === "outline" || variant === "secondary") &&
            (destructive ? "text-destructive hover:bg-destructive/10" : "text-primary hover:bg-[var(--ios-fill)]"),
          rest,
        )}
        {...props}
      >
        {icon}
      </button>
    </HoverTooltip>
  );
}
