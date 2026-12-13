import { ChevronRight } from "lucide-react";
import { redirect } from "@/i18n/navigation";
import { setRequestLocale, getTranslations } from "next-intl/server";
import { auth, signOut } from "@/auth";
import { resolveActiveWorkspace } from "@/server/auth/require-workspace-access";
import { getMonthYears } from "@/server/services/months";
import { isAppLocale } from "@/i18n/format";
import { routing } from "@/i18n/routing";
import { AppShell } from "@/components/app-shell";
import { Link } from "@/i18n/navigation";
import { isHistoryYear } from "@/lib/month-buckets";

export default async function HistoryPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isAppLocale(locale)) {
    redirect({ href: "/", locale: routing.defaultLocale });
  }
  setRequestLocale(locale);

  const access = await resolveActiveWorkspace(locale);
  const t = await getTranslations({ locale, namespace: "history" });
  const now = new Date();

  const years = await getMonthYears(access);
  const previousYears = years.filter((y) => isHistoryYear(y, now));

  const session = await auth();
  const email = session?.user?.email ?? "";
  const displayName = session?.user?.name ?? null;
  const avatarUrl = session?.user?.image ?? null;

  async function startSignOut() {
    "use server";
    await signOut({ redirectTo: `/${locale}/sign-in` });
  }

  return (
    <AppShell email={email} displayName={displayName} avatarUrl={avatarUrl} signOutAction={startSignOut}>
      <div className="flex flex-col gap-6">
        <h1 className="text-2xl font-semibold tracking-tight">
          {t("title")}
        </h1>

        {previousYears.length === 0 ? (
          <section
            aria-labelledby="empty-history"
            className="bg-card text-card-foreground flex flex-col gap-4 rounded-lg border p-6"
          >
            <div className="flex flex-col gap-2">
              <h2 id="empty-history" className="text-lg font-semibold">
                {t("empty.title")}
              </h2>
              <p className="text-muted-foreground text-sm leading-relaxed">
                {t("empty.body")}
              </p>
            </div>
          </section>
        ) : (
          <section aria-labelledby="year-list" className="flex flex-col gap-4">
            <h2 id="year-list" className="ios-section-title -mb-2">
              {t("years.title")}
            </h2>
            <ul className="ios-list">
              {previousYears.map((year) => (
                <li key={year}>
                  <Link
                    href={`/history/${year}`}
                    className="bg-card text-card-foreground hover:bg-accent flex items-center justify-between min-h-12 rounded-lg border px-4 py-3 text-[15px] transition-colors active:bg-[var(--ios-fill)]"
                  >
                    <span>{year}</span>
                    <ChevronRight className="text-muted-foreground/60 size-5 shrink-0" strokeWidth={2.5} aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </AppShell>
  );
}
