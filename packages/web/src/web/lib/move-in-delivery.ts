/** Pure status calculation. Production caller must verify provider events server-side
 * and bind each message ID to one authorised recipient and immutable document version. */
export type DeliveryOutcome = "pending" | "delivered" | "failed";
export type DeliveryAttempt = {
  readonly id: string;
  readonly revision: string;
  readonly recipients: Readonly<Record<string, DeliveryOutcome>>;
};
export type DeliveryEvent = {
  readonly attemptId: string;
  readonly revision: string;
  readonly recipient: string;
  readonly outcome: DeliveryOutcome;
};
export function startDeliveryAttempt(id: string, revision: string, recipients: readonly string[]): DeliveryAttempt {
  if (!id || !revision || !recipients.length || recipients.some(recipient => !recipient) || new Set(recipients).size !== recipients.length) {
    throw new Error("A delivery attempt needs a document version and distinct recipients.");
  }
  return { id, revision, recipients: Object.fromEntries(recipients.map(recipient => [recipient, "pending"])) };
}
export function applyDeliveryEvent(attempt: DeliveryAttempt, event: DeliveryEvent): DeliveryAttempt {
  if (attempt.id !== event.attemptId || attempt.revision !== event.revision ||
      !Object.hasOwn(attempt.recipients, event.recipient)) return attempt;
  const previous = attempt.recipients[event.recipient];
  // Do not regress on a delayed/queued event, or tick from a delivery after a recorded
  // failure for the same attempt: a fresh attempt is required for that recipient.
  if (previous === event.outcome || event.outcome === "pending" || previous === "failed") return attempt;
  return { ...attempt, recipients: { ...attempt.recipients, [event.recipient]: event.outcome } };
}
export type ChecklistStatus = "missing" | "ready" | "waiting" | "delivered" | "failed";
export function checklistStatus(revision?: string, attempt?: DeliveryAttempt): ChecklistStatus {
  if (!revision) return "missing";
  if (!attempt || attempt.revision !== revision) return "ready";
  const recipients = Object.values(attempt.recipients);
  if (recipients.includes("failed")) return "failed";
  return recipients.length > 0 && recipients.every(value => value === "delivered") ? "delivered" : "waiting";
}
