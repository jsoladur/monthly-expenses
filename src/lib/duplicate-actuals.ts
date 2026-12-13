import { foldAccents } from "@/server/search/sanitize";

// ============================================================================
// Possible duplicate tickets (UC-38, PRD UC-39 / C37).
//
// Pure. Within one month, two tickets pair when they have the same amount (to
// the cent, sign included) AND the same category or the same folded name.
// Pairs join into groups (union-find). A group is returned while at least one
// of its tickets is not marked `duplicateChecked` ("Not a duplicate").
// ============================================================================

export interface DuplicateCandidate {
  id: string;
  name: string;
  categoryId: string;
  amountCents: number;
  duplicateChecked: boolean;
}

export interface DuplicateGroup {
  /** Ticket ids, in input order. */
  ids: string[];
  amountCents: number;
  /** Every ticket in the group shares the category. */
  sameCategory: boolean;
  /** Every ticket in the group shares the folded name. */
  sameName: boolean;
}

export function foldDuplicateName(raw: string): string {
  return foldAccents(raw).trim().replace(/\s+/g, " ");
}

export function findDuplicateGroups(
  tickets: readonly DuplicateCandidate[],
): DuplicateGroup[] {
  const parent = tickets.map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[Math.max(ra, rb)] = Math.min(ra, rb);
  };

  const folded = tickets.map((t) => foldDuplicateName(t.name));
  // Link every ticket to the first one seen with the same amount + category,
  // and with the same amount + folded name.
  const firstByCategory = new Map<string, number>();
  const firstByName = new Map<string, number>();
  tickets.forEach((t, i) => {
    const catKey = `${t.amountCents}|${t.categoryId}`;
    const seenCat = firstByCategory.get(catKey);
    if (seenCat === undefined) firstByCategory.set(catKey, i);
    else union(seenCat, i);
    if (folded[i].length > 0) {
      const nameKey = `${t.amountCents}|${folded[i]}`;
      const seenName = firstByName.get(nameKey);
      if (seenName === undefined) firstByName.set(nameKey, i);
      else union(seenName, i);
    }
  });

  const members = new Map<number, number[]>();
  tickets.forEach((_, i) => {
    const root = find(i);
    const list = members.get(root);
    if (list) list.push(i);
    else members.set(root, [i]);
  });

  const groups: DuplicateGroup[] = [];
  for (const [, idx] of [...members.entries()].sort((a, b) => a[0] - b[0])) {
    if (idx.length < 2) continue;
    if (idx.every((i) => tickets[i].duplicateChecked)) continue;
    const first = tickets[idx[0]];
    groups.push({
      ids: idx.map((i) => tickets[i].id),
      amountCents: first.amountCents,
      sameCategory: idx.every((i) => tickets[i].categoryId === first.categoryId),
      sameName: idx.every((i) => folded[i] === folded[idx[0]]),
    });
  }
  return groups;
}
