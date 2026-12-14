"use client";

import { useTranslations } from "next-intl";

type Kind = "committed" | "estimated";

// Shown at the top of the "New fixed expense" and edit sheets so the user can
// see which kind (the selected tab's) the fixed expense is (v0.24.3).
export function TemplateKindTag({ kind }: { kind: Kind }) {
  const t = useTranslations("templates.kindTag");
  const dot = kind === "committed" ? "bg-committed" : "bg-estimated";
  return (
    <span
      className="bg-secondary text-foreground inline-flex items-center gap-2 self-start rounded-full px-3 py-1 text-sm font-medium"
      data-testid="template-kind-tag"
      data-kind={kind}
    >
      <span className={`size-2 shrink-0 rounded-full ${dot}`} aria-hidden />
      {t(kind)}
    </span>
  );
}
