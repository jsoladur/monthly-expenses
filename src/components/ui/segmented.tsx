import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// UC-36 iOS look: an iOS segmented control. Equal segments on a grey track,
// the selected one on a raised thumb that slides between them. The segments
// themselves are the caller's tab buttons (roles, ids and handlers stay theirs);
// this only draws the track and the thumb.
export function SegmentedTrack({
  count,
  index,
  label,
  className,
  children,
}: {
  count: number;
  index: number;
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn("relative grid min-h-9 rounded-[0.625rem] bg-[var(--ios-fill)] p-0.5", className)}
      style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden
        className="absolute top-0.5 bottom-0.5 left-0.5 rounded-[0.5rem] bg-[var(--ios-thumb)] shadow-[0_3px_8px_rgba(0,0,0,0.12),0_3px_1px_rgba(0,0,0,0.04)] transition-transform duration-300 ease-[cubic-bezier(.2,.9,.25,1.1)]"
        style={{ width: `calc((100% - 0.25rem) / ${count})`, transform: `translateX(${index * 100}%)` }}
      />
      {children}
    </div>
  );
}

/** Classes for one segment button inside a SegmentedTrack. */
export function segmentClass(selected: boolean): string {
  return cn(
    "relative z-10 inline-flex min-h-8 min-w-0 items-center justify-center gap-1 rounded-[0.5rem] px-1.5 text-[12px] leading-tight whitespace-nowrap text-foreground transition-colors",
    selected ? "font-semibold" : "font-medium",
  );
}
