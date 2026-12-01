/** Three-way field merge. Only locally changed fields are written. A repeated
 * request is safe if the server already contains the requested values. */
export function mergeSyncFields<T extends Record<string, string | boolean | null>>(
  before: T, after: T, current: Record<keyof T, string | boolean | null>,
): { patch: Partial<T>; conflicts: string[] } {
  const patch: Partial<T> = {};
  const conflicts: string[] = [];
  for (const key of Object.keys(before) as (keyof T)[]) {
    if (Object.is(before[key], after[key])) continue;
    if (Object.is(current[key], after[key])) continue;
    if (!Object.is(current[key], before[key])) conflicts.push(String(key));
    else patch[key] = after[key];
  }
  return { patch, conflicts };
}
