/**
 * What to do with an answer from GURU. A report can be used as evidence, so the clerk's words are
 * only replaced without asking when GURU has no doubt and nothing changed while it was working.
 */
export type GuruAnswer = { text: string; warnings: string[] };

export type Decision =
  | { kind: "apply"; text: string }
  /** Shown to the clerk. `text` is null when there is only something to tell them. */
  | { kind: "ask"; text: string | null; warnings: string[] }
  | { kind: "notice"; message: string };

/** `basis` identifies what the answer was written from: the notes and the ratings. */
export function guruDecision(asked: { basis: string; notes: string }, basisNow: string, answer: GuruAnswer): Decision {
  if (basisNow !== asked.basis) return { kind: "notice", message: "You changed this item while GURU was working. Ask again." };
  const text = answer.text.trim();
  const isNew = text !== "" && text !== asked.notes.trim();
  if (isNew && answer.warnings.length === 0) return { kind: "apply", text };
  if (isNew || answer.warnings.length > 0) return { kind: "ask", text: isNew ? text : null, warnings: answer.warnings };
  return { kind: "notice", message: text === "" ? "GURU had nothing to suggest." : "GURU found nothing to change." };
}
