"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { lineKindEnum } from "@/server/db/schema";
import {
  amountSchema,
  monthSchema,
  nonEmptyStringSchema,
  uuidSchema,
  yearSchema,
} from "@/server/validators";
import { resolveActiveWorkspace } from "@/server/auth/require-workspace-access";
import { WorkspaceForbiddenError } from "@/lib/workspace-roles";
import { AmountFormatError } from "@/server/money";
import { CategoryNotFoundError } from "@/server/services/categories";
import {
  EmptyScheduleError,
  EndMonthOnEstimatedError,
  InactiveCategoryError,
  InvalidEndMonthError,
  InvalidScheduleError,
  IncomeCategoryError,
  TemplateAlreadyActiveError,
  TemplateAlreadyInactiveError,
  TemplateNotFoundError,
  createTemplate as serviceCreate,
  deactivateTemplate as serviceDeactivate,
  deleteTemplate as serviceDelete,
  reactivateTemplate as serviceReactivate,
  updateTemplate as serviceUpdate,
} from "@/server/services/templates";
import {
  NothingToAlignError,
  TemplateInactiveError,
  TemplateNotFoundForAlignError,
  alignTemplate as serviceAlign,
  getAlignmentOffer,
} from "@/server/services/template-alignment";
import type { AlignMonth } from "@/lib/template-alignment";

// ============================================================================
// Templates server actions (UC-05, ADR-6).
//
// One action per mutation. Every action:
//   1. Parses the input with Zod (rejects anything else with
//      `{ ok: false, error: "validation" }`).
//   2. Resolves the active workspace via `resolveActiveWorkspace()` — session
//      (`requireUserId()`) + membership check (UC-31 §4.9, ARCH §3.2 rule 6);
//      the service applies the role matrix (`workspaceForbidden`). The locale is read from the
//      `x-next-intl-locale` header the middleware sets, so unauthenticated
//      callers land on a locale-prefixed sign-in URL.
//   3. Calls the service. Domain errors are translated into stable i18n keys
//      in the action result so the client component renders localized copy
//      (PRD §11, ARCH §5 rule 3).
//   4. `revalidatePath` invalidates the templates page on success. We
//      revalidate the dynamic route pattern so both locales' caches drop.
//
// `revalidatePath("/[locale]/templates", "page")` matches every concrete
// `/<locale>/templates` URL. The dynamic-segment + `type: "page"` form is
// the documented Next.js pattern.
// ============================================================================

const kindSchema = z.enum(lineKindEnum.enumValues);

// Month schedule (UC-20): null = every month. Empty arrays pass Zod so the
// service can answer with the specific `EmptyScheduleError`.
const monthsSchema = z.array(z.int().min(1).max(12)).max(12).nullable();

// Last payment month (UC-29): null = none. Committed only — the service
// answers with `EndMonthOnEstimatedError` otherwise.
const endMonthSchema = z.object({ year: yearSchema, month: monthSchema }).nullable();

const createSchema = z.object({
  categoryId: uuidSchema,
  name: nonEmptyStringSchema.max(80),
  observations: nonEmptyStringSchema.max(500).optional(),
  amount: amountSchema,
  kind: kindSchema,
  months: monthsSchema,
  endMonth: endMonthSchema,
});

const updateSchema = z.object({
  id: uuidSchema,
  categoryId: uuidSchema,
  name: nonEmptyStringSchema.max(80),
  observations: nonEmptyStringSchema.max(500).optional(),
  amount: amountSchema,
  kind: kindSchema,
  months: monthsSchema,
  endMonth: endMonthSchema,
});

const idSchema = z.object({
  id: uuidSchema,
});

// UC-34: deactivate / delete may also remove confirmed current/upcoming copies.
const removeSchema = z.object({
  id: uuidSchema,
  removeLineIds: z.array(uuidSchema).max(60).optional(),
});

const alignSchema = z.object({
  templateId: uuidSchema,
  monthIds: z.array(uuidSchema).min(1).max(24),
});

// Stable error codes — the client maps these to i18n keys.
export type TemplateActionError =
  | "incomeCategory"
  | "inactiveCategory"
  | "notFound"
  | "alreadyInactive"
  | "alreadyActive"
  | "amountFormat"
  | "emptySchedule"
  | "invalidSchedule"
  | "endMonthOnEstimated"
  | "invalidEndMonth"
  | "validation"
  | "workspaceForbidden";

export type TemplateActionResult =
  | { ok: true }
  | { ok: false; error: TemplateActionError };

/** UC-34: a month offered to the fixed expense just created. */
export type AlignOfferMonth = AlignMonth;

export type CreateTemplateActionResult =
  | { ok: true; templateId: string; alignOffer: AlignOfferMonth[] }
  | { ok: false; error: TemplateActionError };

export type RemoveCopiesActionResult =
  | { ok: true; removed: number }
  | { ok: false; error: TemplateActionError };

export type AlignActionError =
  | "notFound"
  | "inactive"
  | "nothingToAlign"
  | "validation"
  | "workspaceForbidden";

export type AlignActionResult =
  | { ok: true; added: number; skipped: number }
  | { ok: false; error: AlignActionError };

export async function createTemplateAction(input: {
  categoryId: string;
  name: string;
  observations?: string;
  amount: string;
  kind: "committed" | "estimated";
  months: number[] | null;
  endMonth: { year: number; month: number } | null;
}): Promise<CreateTemplateActionResult> {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "validation" };
  }
  const access = await resolveActiveWorkspace(await getLocaleFromHeaders());
  let created;
  try {
    created = await serviceCreate(access, {
      categoryId: parsed.data.categoryId,
      name: parsed.data.name,
      observations: parsed.data.observations ?? null,
      amount: parsed.data.amount,
      kind: parsed.data.kind,
      months: parsed.data.months,
      endMonth: parsed.data.endMonth,
    });
  } catch (err) {
    if (err instanceof WorkspaceForbiddenError) {
      return { ok: false, error: "workspaceForbidden" };
    }
    if (err instanceof IncomeCategoryError) {
      return { ok: false, error: "incomeCategory" };
    }
    if (err instanceof InactiveCategoryError) {
      return { ok: false, error: "inactiveCategory" };
    }
    if (err instanceof CategoryNotFoundError) {
      return { ok: false, error: "notFound" };
    }
    if (err instanceof AmountFormatError) {
      return { ok: false, error: "amountFormat" };
    }
    if (err instanceof EmptyScheduleError) {
      return { ok: false, error: "emptySchedule" };
    }
    if (err instanceof InvalidScheduleError) {
      return { ok: false, error: "invalidSchedule" };
    }
    if (err instanceof EndMonthOnEstimatedError) {
      return { ok: false, error: "endMonthOnEstimated" };
    }
    if (err instanceof InvalidEndMonthError) {
      return { ok: false, error: "invalidEndMonth" };
    }
    throw err;
  }
  revalidatePath("/[locale]/templates", "page");
  // UC-34: months already created that would take it (offered right away).
  const alignOffer = await getAlignmentOffer(access, created.id);
  return { ok: true, templateId: created.id, alignOffer };
}

export async function updateTemplateAction(input: {
  id: string;
  categoryId: string;
  name: string;
  observations?: string;
  amount: string;
  kind: "committed" | "estimated";
  months: number[] | null;
  endMonth: { year: number; month: number } | null;
}): Promise<TemplateActionResult> {
  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "validation" };
  }
  const access = await resolveActiveWorkspace(await getLocaleFromHeaders());
  try {
    await serviceUpdate(access, {
      id: parsed.data.id,
      categoryId: parsed.data.categoryId,
      name: parsed.data.name,
      observations: parsed.data.observations ?? null,
      amount: parsed.data.amount,
      kind: parsed.data.kind,
      months: parsed.data.months,
      endMonth: parsed.data.endMonth,
    });
  } catch (err) {
    if (err instanceof WorkspaceForbiddenError) {
      return { ok: false, error: "workspaceForbidden" };
    }
    if (err instanceof IncomeCategoryError) {
      return { ok: false, error: "incomeCategory" };
    }
    if (err instanceof InactiveCategoryError) {
      return { ok: false, error: "inactiveCategory" };
    }
    if (err instanceof TemplateNotFoundError) {
      return { ok: false, error: "notFound" };
    }
    if (err instanceof CategoryNotFoundError) {
      return { ok: false, error: "notFound" };
    }
    if (err instanceof AmountFormatError) {
      return { ok: false, error: "amountFormat" };
    }
    if (err instanceof EmptyScheduleError) {
      return { ok: false, error: "emptySchedule" };
    }
    if (err instanceof InvalidScheduleError) {
      return { ok: false, error: "invalidSchedule" };
    }
    if (err instanceof EndMonthOnEstimatedError) {
      return { ok: false, error: "endMonthOnEstimated" };
    }
    if (err instanceof InvalidEndMonthError) {
      return { ok: false, error: "invalidEndMonth" };
    }
    throw err;
  }
  revalidatePath("/[locale]/templates", "page");
  return { ok: true };
}

export async function deactivateTemplateAction(input: {
  id: string;
  removeLineIds?: string[];
}): Promise<RemoveCopiesActionResult> {
  const parsed = removeSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "validation" };
  }
  const locale = await getLocaleFromHeaders();
  const access = await resolveActiveWorkspace(locale);
  let removedFrom: AlignMonth[];
  try {
    ({ removedFrom } = await serviceDeactivate(access, parsed.data));
  } catch (err) {
    if (err instanceof WorkspaceForbiddenError) {
      return { ok: false, error: "workspaceForbidden" };
    }
    if (err instanceof TemplateNotFoundError) {
      return { ok: false, error: "notFound" };
    }
    if (err instanceof TemplateAlreadyInactiveError) {
      return { ok: false, error: "alreadyInactive" };
    }
    throw err;
  }
  revalidatePath("/[locale]/templates", "page");
  revalidateMonths(locale, removedFrom);
  return { ok: true, removed: removedFrom.length };
}

export async function reactivateTemplateAction(input: {
  id: string;
}): Promise<TemplateActionResult> {
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "validation" };
  }
  const access = await resolveActiveWorkspace(await getLocaleFromHeaders());
  try {
    await serviceReactivate(access, parsed.data);
  } catch (err) {
    if (err instanceof WorkspaceForbiddenError) {
      return { ok: false, error: "workspaceForbidden" };
    }
    if (err instanceof TemplateNotFoundError) {
      return { ok: false, error: "notFound" };
    }
    if (err instanceof TemplateAlreadyActiveError) {
      return { ok: false, error: "alreadyActive" };
    }
    if (err instanceof InactiveCategoryError) {
      return { ok: false, error: "inactiveCategory" };
    }
    throw err;
  }
  revalidatePath("/[locale]/templates", "page");
  return { ok: true };
}

export async function deleteTemplateAction(input: {
  id: string;
  removeLineIds?: string[];
}): Promise<RemoveCopiesActionResult> {
  const parsed = removeSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "validation" };
  }
  const locale = await getLocaleFromHeaders();
  const access = await resolveActiveWorkspace(locale);
  let removedFrom: AlignMonth[];
  try {
    ({ removedFrom } = await serviceDelete(access, parsed.data));
  } catch (err) {
    if (err instanceof WorkspaceForbiddenError) {
      return { ok: false, error: "workspaceForbidden" };
    }
    if (err instanceof TemplateNotFoundError) {
      return { ok: false, error: "notFound" };
    }
    throw err;
  }
  revalidatePath("/[locale]/templates", "page");
  revalidateMonths(locale, removedFrom);
  return { ok: true, removed: removedFrom.length };
}

// UC-34: copy one fixed expense into months already created (current or later).
export async function alignTemplateAction(input: {
  templateId: string;
  monthIds: string[];
}): Promise<AlignActionResult> {
  const parsed = alignSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "validation" };
  }
  const locale = await getLocaleFromHeaders();
  const access = await resolveActiveWorkspace(locale);
  let result;
  try {
    result = await serviceAlign(access, parsed.data);
  } catch (err) {
    if (err instanceof WorkspaceForbiddenError) {
      return { ok: false, error: "workspaceForbidden" };
    }
    if (err instanceof TemplateNotFoundForAlignError) {
      return { ok: false, error: "notFound" };
    }
    if (err instanceof TemplateInactiveError) {
      return { ok: false, error: "inactive" };
    }
    if (err instanceof NothingToAlignError) {
      return { ok: false, error: "nothingToAlign" };
    }
    throw err;
  }
  revalidatePath("/[locale]/templates", "page");
  revalidateMonths(locale, result.added);
  return { ok: true, added: result.added.length, skipped: result.skipped };
}

function revalidateMonths(
  locale: string,
  months: ReadonlyArray<{ year: number; month: number }>,
): void {
  for (const m of months) {
    revalidatePath(`/[locale]/months/${m.year}/${m.month}`, "page");
    revalidatePath(`/${locale}/months/${m.year}/${m.month}`, "page");
  }
}

// The edge middleware sets `x-next-intl-locale` on every request it
// processes. Server actions running from a form posted to a locale-prefixed
// page see the same header. If for some reason the header is missing (e.g.
// the action was invoked from a non-locale context), fall back to the default
// so `requireUserId()` still produces a valid sign-in redirect.
async function getLocaleFromHeaders(): Promise<string> {
  const headerList = await headers();
  const locale = headerList.get("x-next-intl-locale");
  return locale && locale.length > 0 ? locale : "en";
}
