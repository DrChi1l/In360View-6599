import { INSPECTION_LABEL, isInspection } from "./checklist";
import { REPORT_TYPE_LABELS, type ReportType } from "./domain";

/** What a report is called on screen, in emails and on invoices. */
export function reportLabel(type: string, reference?: string | null) {
  if (isInspection(type, reference)) return INSPECTION_LABEL;
  return REPORT_TYPE_LABELS[type as ReportType] ?? type;
}
