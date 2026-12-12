import type { LucideIcon } from "lucide-react";

// UC-36 iOS look: the coloured rounded-square icon that leads an iOS Settings
// row. Decorative: the row's text carries the meaning.
export function IconSquare({ icon: Icon, color }: { icon: LucideIcon; color: string }) {
  return (
    <span
      aria-hidden
      className="flex size-[1.875rem] shrink-0 items-center justify-center rounded-[0.5rem] text-white"
      style={{ background: color }}
    >
      <Icon className="size-[1.125rem]" strokeWidth={2.2} />
    </span>
  );
}
