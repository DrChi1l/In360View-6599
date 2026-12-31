export type ReviewStatus = "none" | "open" | "submitted" | "deadline_passed";
export function reviewRemaining(dueAt: string | Date | null | undefined, now: number) {
  const due = dueAt == null ? NaN : new Date(dueAt).getTime();
  if (!Number.isFinite(due)) return null;
  const minutes = Math.max(0, Math.ceil((due - now) / 60_000));
  const days = Math.floor(minutes / 1440), hours = Math.floor(minutes % 1440 / 60);
  return {due, minutes, text: [days ? `${days}d` : "", days || hours ? `${hours}h` : "", `${minutes % 60}m`].filter(Boolean).join(" ")};
}
export function deliveryAvailability(input: {
  complete: boolean; mid: boolean; standalone: boolean; locked: boolean; hasClerk: boolean;
  hasTenant: boolean; reviewKnown: boolean; status?: ReviewStatus; finalisedAt?: string | Date | null;
  draftFeedbackPresent?: boolean;
}) {
  const {complete,mid,standalone,locked,hasClerk,hasTenant,reviewKnown,status,finalisedAt,draftFeedbackPresent}=input;
  const expired=status==="deadline_passed";
  const finalReady=reviewKnown&&complete&&(mid || (locked&&hasClerk&&(
    standalone || (expired ? !!finalisedAt&&!hasTenant : status==="submitted" ? !!finalisedAt&&hasTenant : status!=="open"&&hasTenant)
  )));
  const copyReady=reviewKnown&&complete&&!mid&&!standalone&&!locked&&hasClerk&&!hasTenant&&(!status||status==="none"||status==="open");
  const prepareExpired=reviewKnown&&complete&&!mid&&!standalone&&!locked&&hasClerk&&!hasTenant&&expired&&!finalisedAt&&!draftFeedbackPresent;
  return {finalReady,copyReady,prepareExpired};
}
