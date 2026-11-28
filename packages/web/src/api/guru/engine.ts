/** GURU's three tasks with the same guardrails as guru/guru/infer.py. */
import { invented, meaningChanges } from "./guard";
import type { GuruModel } from "./model";
import { normalise } from "./model";

export const CONDITIONS = ["excellent", "good", "fair", "poor", "damaged", "na"] as const;
export const CLEANLINESS = ["clean", "generally_clean", "fair", "poor", "very_poor", "na"] as const;
const MAX_CHUNK = 220;

export function chunks(text: string): string[] {
  const out: string[] = [];
  let cur = "";
  for (const s of text.trim().split(/(?<=[.!?])\s+/)) {
    if (cur && cur.length + s.length + 1 > MAX_CHUNK) { out.push(cur); cur = s; }
    else cur = `${cur} ${s}`.trim();
  }
  if (cur) out.push(cur);
  const res: string[] = [];
  for (let c of out) {
    while (c.length > MAX_CHUNK && c.slice(0, MAX_CHUNK).includes(",")) {
      const i = c.lastIndexOf(",", MAX_CHUNK - 1);
      res.push(c.slice(0, i + 1));
      c = c.slice(i + 1).trim();
    }
    while (c.length > MAX_CHUNK) {
      let i = c.lastIndexOf(" ", MAX_CHUNK - 1);
      if (i <= 0) i = MAX_CHUNK;
      res.push(c.slice(0, i).trim());
      c = c.slice(i).trim();
    }
    res.push(c);
  }
  return res;
}

const digits = (s: string) => (s.match(/\d+/g) ?? []).sort().join(",");

export function labelsFromText(t: string): [string, string] {
  const m = t.match(/\bin (excellent|good|fair|poor) condition/);
  const cond = m ? m[1] : /\bdamaged\b/.test(t) ? "damaged" : "na";
  const clean = /very dirty|heavily soiled/i.test(t) ? "very_poor"
    : /fairly clean|Cleanliness is fair/.test(t) ? "fair"
    : /enerally clean/.test(t) ? "generally_clean"
    : /\b(It|They) (is|are) dirty|Cleanliness is poor/.test(t) ? "poor"
    : /\b[Cc]lean\b/.test(t) ? "clean" : "na";
  return [cond, clean];
}

export function fix(model: GuruModel, input: string) {
  const text = normalise(input).trim();
  if (!text) return { text: "", changed: false, warnings: [] as string[] };
  let fixed = chunks(text).map((c) => model.generate(`fix: ${c}`).trim()).join(" ");
  const warnings: string[] = [];
  if (digits(text) !== digits(fixed)) {
    warnings.push("Numbers changed, original kept. GURU does not edit text with figures it cannot verify.");
    fixed = text;
  } else if (!(fixed.length >= 0.5 * text.length - 10 && fixed.length <= 1.7 * text.length + 20)) {
    warnings.push("Output length looked wrong, original kept.");
    fixed = text;
  }
  if (fixed !== text) {
    const { lost, added } = meaningChanges(text, fixed);
    if (lost.length || added.length) {
      const changes = [lost.length ? `removed: ${lost.join(", ")}` : "", added.length ? `added: ${added.join(", ")}` : ""].filter(Boolean).join("; ");
      warnings.push(`GURU would have changed the meaning (${changes}), so your text was kept.`);
      fixed = text;
    }
  }
  return { text: fixed, changed: fixed !== text, warnings };
}

export function rate(model: GuruModel, text: string) {
  const out = model.generate(`rate: ${normalise(text).trim().slice(0, 300)}`);
  const m = out.match(/^condition=(\w+); cleanliness=(\w+)$/);
  const ok = m && (CONDITIONS as readonly string[]).includes(m[1]) && (CLEANLINESS as readonly string[]).includes(m[2]);
  return ok ? { condition: m[1], cleanliness: m[2] } : { condition: "na", cleanliness: "na" };
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function matchDefect(model: GuruModel, note: string): string | null {
  const n = note.toLowerCase();
  let best: string | null = null, len = 0;
  for (const [key, d] of Object.entries(model.header.defects))
    for (const v of [...d.variants, d.noun])
      if (v.length > len && new RegExp(`\\b${escapeRe(v)}\\b`).test(n)) { best = key; len = v.length; }
  return best;
}

export type DescribeInput = { item: string; condition: string; cleanliness: string; finish?: string; notes?: string };

export function describe(model: GuruModel, { item, condition, cleanliness, finish = "", notes = "" }: DescribeInput) {
  const clean = (s: string) => normalise(s).replace(/[;=\n]/g, " ").trim().slice(0, 120);
  const parts = [`item=${clean(item).toLowerCase()}`];
  if (finish.trim()) parts.push(`finish=${clean(finish)}`);
  parts.push(`condition=${condition}`, `cleanliness=${cleanliness}`);
  const segs = notes.split(/[;,\n]/).map((s) => s.trim()).filter(Boolean);
  // a note that is only a kind of dirt ("grease") belongs in the cleanliness sentence
  const at = segs.findIndex((s) => model.header.dirt.includes(s.toLowerCase()) && matchDefect(model, s) === null);
  const dirt = at >= 0 ? segs.splice(at, 1)[0] : "";
  if (dirt) parts.push(`dirt=${dirt.toLowerCase()}`);
  if (segs.length) parts.push("notes=" + segs.map(clean).join(", ").slice(0, 200));
  const text = model.generate(`describe: ${parts.join("; ")}`).trim();

  const warnings: string[] = [];
  const [c2, k2] = labelsFromText(text);
  if (c2 !== condition) warnings.push(`Condition in the text (${c2}) does not match the rating (${condition}). Check it.`);
  if (k2 !== cleanliness) warnings.push(`Cleanliness in the text (${k2}) does not match the rating (${cleanliness}). Check it.`);
  const unknown: string[] = [];
  for (const s of segs) {
    const key = matchDefect(model, s);
    if (key === null) { unknown.push(s); continue; }
    const noun = model.header.defects[key].noun;
    const head = noun.split(" ").slice(-1)[0].replace(/s+$/, "");
    if (!text.toLowerCase().includes(head) && !text.toLowerCase().includes(noun)) warnings.push(`The note "${s}" may be missing from the text.`);
  }
  if (unknown.length) warnings.push("GURU does not know these notes yet, add them by hand: " + unknown.join("; "));
  const nouns = segs.map((s) => matchDefect(model, s)).filter((k): k is string => k !== null)
    .map((k) => `${model.header.defects[k].noun} ${model.header.defects[k].plural}`);
  const extra = invented([item, finish, notes, dirt, ...nouns].join(" "), text);
  if (extra.length) warnings.unshift(`GURU added words you did not write (${extra.join(", ")}). Check the text before using it.`);
  return { text, warnings, unrecognised_notes: unknown };
}
