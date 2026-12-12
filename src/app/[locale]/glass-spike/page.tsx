import { notFound } from "next/navigation";
import { GlassSpike } from "./glass-spike";

// UC-36a spike (TEMPORARY): proves the vendored Liquid Glass kit renders in this
// app. Not linked from anywhere and 404 in production unless GLASS_SPIKE=1.
// Removed when UC-36b lands (docs/plans/UI-LIQUID-GLASS-PLAN.md §4).
export default async function GlassSpikePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  if (process.env.NODE_ENV === "production" && process.env.GLASS_SPIKE !== "1") {
    notFound();
  }
  const { locale } = await params;
  return <GlassSpike locale={locale === "es" ? "es" : "en"} />;
}
