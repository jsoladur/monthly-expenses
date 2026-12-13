"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import {
  updateCurrencyAction,
  updateThemeAction,
  type SettingsActionResult,
  type ThemeActionResult,
} from "@/actions/settings";
import { useTheme } from "@/components/theme-provider";
import type { ThemePreference } from "@/server/db/schema";

type CurrencyCode = string;

const THEME_OPTIONS: ThemePreference[] = ["auto", "light", "dark"];

const CURRENCY_SYMBOLS: Record<string, string> = {
  EUR: "€",
  USD: "$",
  GBP: "£",
  JPY: "¥",
  CHF: "CHF",
  CAD: "CA$",
  AUD: "A$",
  MXN: "MX$",
  ARS: "AR$",
};

function getCurrencyDisplay(code: string): string {
  const symbol = CURRENCY_SYMBOLS[code];
  return symbol ? `${symbol} (${code})` : code;
}

export function SettingsForm({
  currentCurrency,
  supportedCurrencies,
  currentTheme,
  canEditCurrency = true,
  currencyLabel,
}: {
  currentCurrency: CurrencyCode;
  supportedCurrencies: ReadonlyArray<CurrencyCode>;
  currentTheme: ThemePreference;
  /** UC-31 §3: the workspace currency is Admin+; others see it read-only. */
  canEditCurrency?: boolean;
  /** UC-31 §7.3: names the workspace in multi-workspace mode only. */
  currencyLabel?: string;
}) {
  const t = useTranslations("settings");
  const tv = useTranslations("validation");
  const { setPreference } = useTheme();
  const [bumpOnSuccess, setBumpOnSuccess] = useState(0);
  const [draftCurrency, setDraftCurrency] = useState<CurrencyCode>(currentCurrency);
  const [draftTheme, setDraftTheme] = useState<ThemePreference>(currentTheme);

  const [currencyState, currencyFormAction] = useActionState<
    SettingsActionResult | null,
    FormData
  >(
    async (_prev, formData) => {
      const next = String(formData.get("currency") ?? "").trim();
      const result = await updateCurrencyAction({ currency: next });
      if (result.ok) {
        setBumpOnSuccess((k) => k + 1);
      }
      return result;
    },
    null,
  );

  const [themeState, themeFormAction] = useActionState<
    ThemeActionResult | null,
    FormData
  >(
    async (_prev, formData) => {
      const next = String(formData.get("theme") ?? "").trim();
      const result = await updateThemeAction({ theme: next });
      if (result.ok) {
        setPreference(next as ThemePreference);
        setBumpOnSuccess((k) => k + 1);
      }
      return result;
    },
    null,
  );

  const currencyFormKey = `${currentCurrency}-${bumpOnSuccess}`;
  const themeFormKey = `${currentTheme}-${bumpOnSuccess}`;
  const currencyError = errorToMessage(currencyState, tv);
  const currencySuccess = currencyState?.ok ? t("status.saved") : null;
  const themeError = themeErrorToMessage(themeState, tv);
  const themeSuccess = themeState?.ok ? t("status.themeSaved") : null;

  // UC-36 iOS look: an iOS Settings group. Each picker is a row with its
  // value on the right in tint, and saves as soon as it changes (no Save).
  const autoSubmit = (event: React.ChangeEvent<HTMLSelectElement>) => {
    event.currentTarget.form?.requestSubmit();
  };

  return (
    <div className="flex flex-col gap-6">
      {!canEditCurrency ? (
        <section className="flex flex-col gap-1.5" aria-label={t("currency")}>
          <div className="bg-card flex min-h-11 items-center justify-between gap-3 rounded-[1.25rem] px-4 py-2 text-[15px]">
            <h2>{currencyLabel ?? t("currency")}</h2>
            <p className="text-muted-foreground">{getCurrencyDisplay(currentCurrency)}</p>
          </div>
        </section>
      ) : (
      <form
        key={currencyFormKey}
        action={currencyFormAction}
        className="flex flex-col gap-1.5"
        aria-label={t("currency")}
      >
        <label
          htmlFor="currency"
          className="bg-card flex min-h-11 items-center justify-between gap-3 rounded-[1.25rem] px-4 py-1 text-[15px]"
        >
          <span>{currencyLabel ?? t("currency")}</span>
          <select
            id="currency"
            name="currency"
            required
            value={draftCurrency}
            onChange={(event) => {
              setDraftCurrency(event.target.value);
              autoSubmit(event);
            }}
            className={PICKER}
          >
            {supportedCurrencies.map((code) => (
              <option key={code} value={code}>
                {getCurrencyDisplay(code)}
              </option>
            ))}
          </select>
        </label>
        {currencyError ? (
          <p role="alert" className="text-destructive px-4 text-[12px]">
            {currencyError}
          </p>
        ) : (
          <p
            aria-live="polite"
            className={"px-4 text-[12px] " + (currencySuccess ? "text-muted-foreground" : "text-transparent select-none")}
          >
            {currencySuccess ?? "·"}
          </p>
        )}
      </form>
      )}

      <form
        key={themeFormKey}
        action={themeFormAction}
        className="flex flex-col gap-1.5"
        aria-label={t("theme")}
      >
        <label
          htmlFor="theme"
          className="bg-card flex min-h-11 items-center justify-between gap-3 rounded-[1.25rem] px-4 py-1 text-[15px]"
        >
          <span>{t("theme")}</span>
          <select
            id="theme"
            name="theme"
            required
            value={draftTheme}
            onChange={(event) => {
              setDraftTheme(event.target.value as ThemePreference);
              autoSubmit(event);
            }}
            className={PICKER}
          >
            {THEME_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {t(`themeOptions.${option}`)}
              </option>
            ))}
          </select>
        </label>
        <p className="text-muted-foreground px-4 text-[12px] leading-snug">{t("themeHelp")}</p>
        {themeError ? (
          <p role="alert" className="text-destructive px-4 text-[12px]">
            {themeError}
          </p>
        ) : (
          <p
            aria-live="polite"
            className={"px-4 text-[12px] " + (themeSuccess ? "text-muted-foreground" : "text-transparent select-none")}
          >
            {themeSuccess ?? "·"}
          </p>
        )}
      </form>
    </div>
  );
}

const PICKER =
  "text-primary min-w-0 cursor-pointer appearance-none truncate bg-transparent py-2 text-right text-[16px] outline-none focus-visible:underline disabled:opacity-50";

function errorToMessage(
  state: SettingsActionResult | null,
  tv: ReturnType<typeof useTranslations<"validation">>,
): string | null {
  if (!state || state.ok) return null;
  switch (state.error) {
    case "currencyInvalid":
      return tv("currencyInvalid");
    case "notFound":
      return tv("categoryNotFound");
    case "validation":
      return tv("required");
    case "workspaceForbidden":
      return tv("workspaceForbidden");
  }
}

function themeErrorToMessage(
  state: ThemeActionResult | null,
  tv: ReturnType<typeof useTranslations<"validation">>,
): string | null {
  if (!state || state.ok) return null;
  switch (state.error) {
    case "invalidTheme":
      return tv("required");
    case "notFound":
      return tv("categoryNotFound");
    case "validation":
      return tv("required");
  }
}
