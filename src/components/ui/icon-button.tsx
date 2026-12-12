"use client";

import type { ComponentProps, ReactNode } from "react";
import { GlassButton } from "@/components/liquid-glass";
import { HoverTooltip } from "./hover-tooltip";
import { cn } from "@/lib/utils";

// UC-36 (ADR-13): an icon-only Liquid Glass button. Clear glass by default;
// `variant="default"` is tinted in the primary colour, `"destructive"` in red.
// The label is the accessible name and the hover tooltip.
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
} & Omit<
  ComponentProps<typeof GlassButton>,
  "children" | "title" | "className" | "size" | "material" | "icon"
>) {
  // `size-11` asks for a 44px touch target: the kit's 48px row.
  const own = className ?? "";
  const touch = /(^|\s)size-11(\s|$)/.test(own);
  const rest = own.replace(/(^|\s)size-11(?=\s|$)/g, " ").trim();
  const tinted = variant === "default" || variant === "destructive";

  return (
    <HoverTooltip label={label}>
      <GlassButton
        type="button"
        size={touch ? "lg" : "sm"}
        material={tinted ? "tinted" : "clear"}
        title={label}
        aria-label={label}
        className={cn(
          touch ? "w-12 !px-0" : "w-8 !px-0",
          variant === "default" && "bg-primary text-primary-foreground",
          variant === "destructive" && "bg-destructive text-destructive-foreground",
          destructive && !tinted && "hover:text-destructive",
          rest,
        )}
        {...props}
      >
        {icon}
      </GlassButton>
    </HoverTooltip>
  );
}
