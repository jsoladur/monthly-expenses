"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

export function Collapsible({
  title,
  count,
  children,
  defaultOpen = false,
  variant = "default",
}: {
  title: React.ReactNode;
  count?: number;
  children: React.ReactNode;
  defaultOpen?: boolean;
  variant?: "default" | "warning";
}) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  // UC-36 iOS look: an iOS section that folds. The header is the section's
  // small uppercase title with a chevron; the content (usually a grouped list)
  // sits under it on the page background.
  return (
    <div className="flex flex-col">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`flex min-h-11 w-full items-center justify-between gap-2 px-4 text-left text-[12px] tracking-[0.02em] uppercase transition-opacity active:opacity-60 ${
          variant === "warning" ? "text-warning" : "text-muted-foreground"
        }`}
        aria-expanded={isOpen}
      >
        <span className="flex items-center gap-2">
          {title}
          {count !== undefined && (
            <span className={`rounded-full px-2 py-0.5 text-xs normal-case ${
              variant === "warning"
                ? "bg-warning/20 text-warning"
                : "bg-[var(--ios-fill)] text-muted-foreground"
            }`}>
              {count}
            </span>
          )}
        </span>
        <ChevronDown
          className={`text-primary size-5 transition-transform ${isOpen ? "rotate-180" : ""}`}
          strokeWidth={2.4}
        />
      </button>
      {isOpen && <div className="pt-1">{children}</div>}
    </div>
  );
}
