"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { ChevronRight, Search } from "lucide-react";
import { CategoryBadge } from "@/components/ui/category-badge";
import { Button } from "@/components/ui/button";
import { formatMoney, isAppLocale, monthName } from "@/i18n/format";
import { routing } from "@/i18n/routing";
import { SEARCH_TERM_MAX_LENGTH, SEARCH_TERM_MIN_LENGTH } from "@/server/search/sanitize";
import type { SearchActualHit, SearchActualsResult } from "@/server/search/types";

export function SearchScreen({
  currency,
  rawQuery,
  result,
}: {
  currency: string;
  rawQuery: string;
  result: SearchActualsResult;
}) {
  const t = useTranslations("search");
  const tActuals = useTranslations("actuals");
  const localeRaw = useLocale();
  const locale = isAppLocale(localeRaw) ? localeRaw : routing.defaultLocale;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const alertRef = useRef<HTMLParagraphElement>(null);
  const [query, setQuery] = useState(rawQuery);
  const canSearch = query.trim().length >= SEARCH_TERM_MIN_LENGTH;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (!canSearch) {
      event.preventDefault();
    }
  }

  useEffect(() => {
    if (result.status === "idle") return;
    if (result.status === "tooShort") {
      alertRef.current?.focus();
      return;
    }
    headingRef.current?.focus();
  }, [result.status, rawQuery]);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>

      <div>
        <form
          action={`/${locale}/search`}
          method="GET"
          onSubmit={handleSubmit}
          className="flex items-center gap-2"
        >
          {/* UC-36 iOS look: a search bar (magnifier inside a filled field),
              with the action as a tint text button beside it. */}
          <div className="relative flex min-w-0 flex-1 items-center">
            <label htmlFor="search-q" className="sr-only">
              {t("placeholder")}
            </label>
            <Search
              className="text-muted-foreground pointer-events-none absolute left-3 size-[18px]"
              aria-hidden
            />
            <input
              id="search-q"
              name="q"
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              minLength={SEARCH_TERM_MIN_LENGTH}
              maxLength={SEARCH_TERM_MAX_LENGTH}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label={t("placeholder")}
              placeholder={t("placeholder")}
              className="border-input placeholder:text-muted-foreground focus-visible:ring-ring/50 h-11 w-full rounded-xl border pr-3 pl-9 focus-visible:ring-3 focus-visible:outline-none"
            />
          </div>
          <Button
            type="submit"
            variant="ghost"
            className="h-11 shrink-0 px-3 text-[15px]"
            data-testid="search-submit"
            disabled={!canSearch}
          >
            {t("actions.submit")}
          </Button>
        </form>
        {result.status === "tooShort" && (
          <p
            ref={alertRef}
            role="alert"
            tabIndex={-1}
            className="text-destructive mt-2 text-sm outline-none"
          >
            {t("tooShort")}
          </p>
        )}
      </div>

      {result.status === "idle" && (
        <p className="text-muted-foreground text-sm leading-relaxed">{t("idle")}</p>
      )}

      {result.status === "empty" && (
        <section aria-live="polite" data-testid="search-results">
          <h2
            ref={headingRef}
            tabIndex={-1}
            className="text-sm font-medium outline-none"
          >
            {t("a11y.results")}
          </h2>
          <p className="text-muted-foreground text-sm leading-relaxed">
            {t("empty", { q: rawQuery })}
          </p>
        </section>
      )}

      {result.status === "ok" && (
        <section
          aria-live="polite"
          data-testid="search-results"
          className="flex flex-col gap-4"
        >
          <h2
            ref={headingRef}
            tabIndex={-1}
            className="text-muted-foreground px-4 text-[12px] outline-none"
          >
            {t("a11y.results")}
            <span className="ml-1">
              {t("count", { count: result.hits.length })}
            </span>
          </h2>
          {result.truncated && (
            <p className="text-muted-foreground text-sm">{t("truncated")}</p>
          )}
          {groupHits(result.hits).map((yearGroup) => (
            <div key={yearGroup.year} className="flex flex-col gap-4">
              <h3 className="sr-only">{yearGroup.year}</h3>
              <div className="flex flex-col gap-5">
                {yearGroup.months.map((monthGroup) => (
                  <div key={monthGroup.month} className="flex flex-col gap-1.5">
                    <h4 className="ios-section-title">
                      {monthName(locale, monthGroup.month)} {yearGroup.year}
                    </h4>
                    <ul className="ios-list">
                      {monthGroup.hits.map((hit) => (
                        <li key={hit.id}>
                          <SearchHitRow
                            hit={hit}
                            currency={currency}
                            inactiveNote={tActuals("historicalInactiveNote")}
                          />
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

function SearchHitRow({
  hit,
  currency,
  inactiveNote,
}: {
  hit: SearchActualHit;
  currency: string;
  inactiveNote: string;
}) {
  return (
    <Link
      href={`/months/${hit.year}/${hit.month}`}
      data-testid="search-hit"
      className="bg-card focus-visible:ring-ring/50 flex min-h-[3.25rem] flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-[15px] outline-none focus-visible:ring-3 active:bg-[var(--ios-fill)]"
    >
      <CategoryBadge name={hit.categoryName} />
      <span className="min-w-0 flex-1 flex flex-col">
        <span className="truncate">{hit.name}</span>
        <span className="text-muted-foreground truncate text-[12px]">{hit.categoryName}</span>
        {hit.observations && (
          <span className="text-muted-foreground truncate text-xs italic">
            {hit.observations}
          </span>
        )}
      </span>
      <span className="tabular-nums shrink-0 whitespace-nowrap">
        {formatMoney(hit.amountCents, currency)}
      </span>
      <ChevronRight className="text-muted-foreground/60 size-5 shrink-0" aria-hidden />
      {!hit.categoryActive && (
        <p className="text-muted-foreground basis-full text-xs">{inactiveNote}</p>
      )}
    </Link>
  );
}

type YearGroup = {
  year: number;
  months: { month: number; hits: SearchActualHit[] }[];
};

function groupHits(hits: SearchActualHit[]): YearGroup[] {
  const years: YearGroup[] = [];
  for (const hit of hits) {
    let yearGroup = years[years.length - 1];
    if (!yearGroup || yearGroup.year !== hit.year) {
      yearGroup = { year: hit.year, months: [] };
      years.push(yearGroup);
    }
    let monthGroup = yearGroup.months[yearGroup.months.length - 1];
    if (!monthGroup || monthGroup.month !== hit.month) {
      monthGroup = { month: hit.month, hits: [] };
      yearGroup.months.push(monthGroup);
    }
    monthGroup.hits.push(hit);
  }
  return years;
}
