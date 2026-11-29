export type GuruImportedDraft = { draft: string; verification: string[]; requiresClerkApproval: true };
export function parseGuruDraft(raw: string): GuruImportedDraft | null {
  if (!raw.trim() || raw.length > 30000) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const v = value as Record<string, unknown>;
    if (v.requiresClerkApproval !== true || typeof v.draft !== "string" || !v.draft.trim() || v.draft.length > 4000 || !Array.isArray(v.verification) || v.verification.length > 20 || !v.verification.every(x => typeof x === "string" && x.length <= 500)) return null;
    return { draft: v.draft, verification: v.verification as string[], requiresClerkApproval: true };
  } catch { return null; }
}
