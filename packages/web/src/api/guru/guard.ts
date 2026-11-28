/**
 * Meaning guard: GURU may correct wording, never facts. Mirrors guru/guru/guard.py.
 * A content word that appears or disappears (beyond a spelling correction) means the meaning may have changed.
 */
const set = (s: string) => new Set(s.split(" "));
const FUNCTION = set("a an the is are was were be been being has have had there it its they them their this that these those with and or but in on at of to for from by as also some");
const NEGATIONS = ["no", "not", "never", "without", "missing", "un"];
const SHORT: Record<string, string> = { cond: "condition", gd: "good", approx: "approximately" };

export function words(s: string): string[] {
  const t = s.toLowerCase().replace(/w\//g, " with ").replace(/&/g, " and ");
  return (t.match(/[a-z]+/g) ?? []).map((w) => (Object.prototype.hasOwnProperty.call(SHORT, w) ? SHORT[w] : w));
}

/** Edit distance counting a swap of neighbouring letters as one edit. */
export function distance(a: string, b: string): number {
  let prev2: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i, ...Array.from({ length: b.length }, () => 0)];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] !== b[j - 1] ? 1 : 0));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], prev2[j - 2] + 1);
    }
    prev2 = prev;
    prev = cur;
  }
  return prev[b.length];
}

function same(a: string, b: string): boolean {
  if (a === b) return true;
  const longest = Math.max(a.length, b.length);
  if (a[0] !== b[0] || longest < 4) return false;
  if (a.replace(/s+$/, "") === b.replace(/s+$/, "")) return true;
  return distance(a, b) <= (longest < 8 ? 1 : 2);
}

const pairs = (ws: string[]) => ws.slice(1).map((w, i) => ws[i] + w);

/** Content words of `source` that have no counterpart in `target`. */
function unmatched(source: string[], target: string[]): string[] {
  const pool = [...target, ...pairs(target)];
  const glued = pairs(source);
  const functionWords = [...FUNCTION].filter((f) => f.length >= 3);
  return source.filter((w, i) => {
    if (w.length < 3 || FUNCTION.has(w) || functionWords.some((f) => distance(w, f) <= 1)) return false;
    if (pool.some((u) => same(w, u))) return false;
    // "scuff marks" <-> "scuffmarks"
    return !glued.slice(Math.max(0, i - 1), i + 1).some((g) => target.some((u) => same(g, u)));
  });
}

export function meaningChanges(before: string, after: string): { lost: string[]; added: string[] } {
  const a = words(before), b = words(after);
  const lost = unmatched(a, b), added = unmatched(b, a);
  for (const n of NEGATIONS) {
    // long negations ("missing") may be misspelt in the clerk's text; short ones must match exactly
    const count = (ws: string[]) => ws.filter((w) => w === n || (n.length > 4 && same(w, n))).length;
    if (count(a) > count(b)) lost.push(n);
    else if (count(b) > count(a)) added.push(n);
  }
  return { lost, added };
}

/** Words GURU's own sentence patterns use; anything else in a description must come from the clerk. */
const TEMPLATE = new Set(words(
  "the condition in excellent good fair poor damaged painted there is are with and it they clean generally fairly dirty very " +
  "would benefit from a further require required requires cleaning deep professional heavily soiled cleanliness throughout " +
  "light some visible heavy no present area"));

export const invented = (sourceWords: string, text: string) => unmatched(words(text).filter((w) => !TEMPLATE.has(w)), words(sourceWords));
