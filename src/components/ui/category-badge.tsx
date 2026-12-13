// UC-36 iOS look: the coloured square that leads a money row, as the icons of
// iOS Settings rows. Categories have no icon of their own (the schema keeps
// none), so the square shows the category's initial in a colour picked from
// its name: the same category always gets the same colour. Decorative.
const COLORS = ["#34C759", "#007AFF", "#FF9500", "#AF52DE", "#FF2D55", "#5856D6", "#30B0C7", "#A2845E", "#FF3B30", "#00C7BE"];

function colorFor(name: string): string {
  // FNV-1a: spreads similar names over the palette.
  let h = 0x811c9dc5;
  for (const ch of name.trim().toLowerCase()) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return COLORS[h % COLORS.length];
}

export function CategoryBadge({ name }: { name: string }) {
  const initial = name.trim().charAt(0).toUpperCase() || "·";
  return (
    <span
      aria-hidden
      className="flex size-[1.875rem] shrink-0 items-center justify-center rounded-[0.5rem] text-[14px] font-semibold text-white"
      style={{ background: colorFor(name) }}
    >
      {initial}
    </span>
  );
}
