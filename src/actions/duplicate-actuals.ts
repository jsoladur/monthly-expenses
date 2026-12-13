"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { monthSchema, uuidSchema, yearSchema } from "@/server/validators";
import { resolveActiveWorkspace } from "@/server/auth/require-workspace-access";
import { WorkspaceForbiddenError } from "@/lib/workspace-roles";
import { MonthNotFoundError } from "@/server/services/months";
import {
  DuplicateGroupNotFoundError,
  markNotDuplicate as serviceMark,
} from "@/server/services/duplicate-actuals";

// ============================================================================
// UC-38 (PRD C37): "Not a duplicate" on a possible-duplicate group.
// Thin: Zod → service → revalidate the month page (ARCH §5).
// ============================================================================

const markSchema = z.object({
  monthId: uuidSchema,
  year: yearSchema,
  month: monthSchema,
  actualIds: z.array(uuidSchema).min(2).max(200),
});

export type DuplicateActionError =
  | "monthNotFound"
  | "groupNotFound"
  | "validation"
  | "workspaceForbidden";

export type DuplicateActionResult = { ok: true } | { ok: false; error: DuplicateActionError };

export async function markNotDuplicateAction(input: {
  monthId: string;
  year: number;
  month: number;
  actualIds: string[];
}): Promise<DuplicateActionResult> {
  const parsed = markSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "validation" };
  }
  const locale = await getLocaleFromHeaders();
  const access = await resolveActiveWorkspace(locale);
  try {
    await serviceMark(access, {
      monthId: parsed.data.monthId,
      actualIds: parsed.data.actualIds,
    });
  } catch (err) {
    if (err instanceof WorkspaceForbiddenError) {
      return { ok: false, error: "workspaceForbidden" };
    }
    if (err instanceof MonthNotFoundError) {
      return { ok: false, error: "monthNotFound" };
    }
    if (err instanceof DuplicateGroupNotFoundError) {
      return { ok: false, error: "groupNotFound" };
    }
    throw err;
  }
  revalidatePath("/[locale]/months/[year]/[month]", "page");
  revalidatePath(`/${locale}/months/${parsed.data.year}/${parsed.data.month}`, "page");
  return { ok: true };
}

async function getLocaleFromHeaders(): Promise<string> {
  const headerList = await headers();
  const locale = headerList.get("x-next-intl-locale");
  return locale && locale.length > 0 ? locale : "en";
}
