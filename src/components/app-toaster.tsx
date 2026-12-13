"use client";

import { useTranslations } from "next-intl";
import { GlassToaster } from "@/components/liquid-glass/glass-toast";

// UC-36 (ADR-13): the one Liquid Glass toast stack, mounted once per locale
// layout with its words translated. Nothing calls `toast()` yet; later slices
// use it only where the PRD already shows a message.
export function AppToaster() {
  const t = useTranslations("glass");
  return (
    <GlassToaster
      title={t("toasterTitle")}
      labels={{ less: t("toasterLess"), clear: t("toasterClear") }}
    />
  );
}
