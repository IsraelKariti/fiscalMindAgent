// The switches of the person page, with no browser or React import, so a unit
// test can load them (tests/permissionSwitches.test.ts). openspec
// `granular-permissions`, "Dependencies": switching a row on switches on the
// rows it needs, and switching a row off switches off the rows that need it.
// The server keeps the same rule (src/api/permissions/catalog.ts) and refuses
// a set that breaks it, so the page never offers a set it cannot save.

export interface SwitchRow {
  key: string;
  /** The rows this row needs: all of them. */
  requires: readonly string[];
  /** The rows this row needs: at least one of them. */
  requiresAny?: readonly string[];
}

/** The rows a row still misses in a set: each of `requires`, and the first of `requiresAny` when none of them is held. */
function missingFor(row: SwitchRow, held: ReadonlySet<string>): string[] {
  const missing = row.requires.filter((key) => !held.has(key));
  if (row.requiresAny && !row.requiresAny.some((key) => held.has(key))) missing.push(row.requiresAny[0]!);
  return missing;
}

/** The set after a row is switched on: the row, the rows it needs, and the rows those need. */
export function switchOn(rows: readonly SwitchRow[], held: ReadonlySet<string>, key: string): Set<string> {
  const byKey = new Map(rows.map((row) => [row.key, row]));
  const next = new Set(held);
  if (!byKey.has(key)) return next;
  next.add(key);
  for (let added = true; added; ) {
    added = false;
    for (const heldKey of [...next]) {
      const row = byKey.get(heldKey);
      if (!row) continue;
      for (const needed of missingFor(row, next)) {
        next.add(needed);
        added = true;
      }
    }
  }
  return next;
}

/** The set after a row is switched off: without the row, and without every row that can no longer have what it needs. */
export function switchOff(rows: readonly SwitchRow[], held: ReadonlySet<string>, key: string): Set<string> {
  const next = new Set(held);
  next.delete(key);
  for (let removed = true; removed; ) {
    removed = false;
    for (const row of rows) {
      if (next.has(row.key) && missingFor(row, next).length > 0) {
        next.delete(row.key);
        removed = true;
      }
    }
  }
  return next;
}

/** The access level buttons of the person page, in the order they are shown. */
export const ACCESS_LEVELS = ['none', 'preset', 'full'] as const;
export type AccessLevel = (typeof ACCESS_LEVELS)[number];

/**
 * The access level button that describes a person, so pressing it would change
 * nothing: the full level, no row at all, or exactly the rows of "sees
 * everything, changes nothing". Null = none of them: his rows were chosen one
 * by one.
 */
export function levelOf(fullAdmin: boolean, held: ReadonlySet<string>, preset: readonly string[]): AccessLevel | null {
  if (fullAdmin) return 'full';
  if (held.size === 0) return 'none';
  if (held.size === new Set(preset).size && preset.every((key) => held.has(key))) return 'preset';
  return null;
}

/** The keys of a set in the order of the list, without a key the list does not know. */
export function inListOrder(rows: readonly SwitchRow[], held: ReadonlySet<string>): string[] {
  return rows.map((row) => row.key).filter((key) => held.has(key));
}

/** What a save changes: the rows it gives and the rows it takes away, each in the order of the list. */
export function changedRows(rows: readonly SwitchRow[], before: ReadonlySet<string>, after: ReadonlySet<string>): { added: string[]; removed: string[] } {
  const keys = rows.map((row) => row.key);
  return { added: keys.filter((key) => after.has(key) && !before.has(key)), removed: keys.filter((key) => before.has(key) && !after.has(key)) };
}
