export type DraftStructureChange =
 | {action:"rename";id:string;name:string}
 | {action:"clone"|"delete";id:string}
 | {action:"reorder";before:string[];ordered:string[]};

export function moveInspectionRow<T>(rows: readonly T[], from: number, to: number): T[] {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from >= rows.length || to >= rows.length || from === to) return [...rows];
  const result = [...rows];
  const [row] = result.splice(from, 1);
  result.splice(to, 0, row!);
  return result;
}

export function inspectionDropIndex(start: number, delta: number, rowHeight: number, length: number) {
  if (length < 1 || rowHeight <= 0 || !Number.isFinite(delta)) return start;
  return Math.max(0, Math.min(length - 1, start + Math.round(delta / rowHeight)));
}

export function sameInspectionOrder(a: readonly string[], b: readonly string[]) {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}

export function isExactInspectionPermutation(original: readonly string[], next: readonly string[]) {
  const ids = new Set(original);
  return original.length === next.length && ids.size === original.length && next.every(id => ids.delete(id));
}

/** Only repeat the checklist structure. Never carry evidence, ratings, notes or prior-report links forward. */
export function cloneInspectionItemShape(item: {name: string; quantity: number}) {
  return {name: item.name, quantity: item.quantity};
}

export function inspectionCloneName(name: string, existing: readonly string[], max: number) {
  const used = new Set(existing.map(v => v.trim().toLowerCase()));
  for (let n = 1; n <= existing.length + 1; n++) {
    const suffix = n === 1 ? " (copy)" : ` (copy ${n})`;
    const copy = name.trim().slice(0, max - suffix.length).trimEnd() + suffix;
    if (!used.has(copy.toLowerCase())) return copy;
  }
  throw Error("Could not find a name for the clone.");
}
