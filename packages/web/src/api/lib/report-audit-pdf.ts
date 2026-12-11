import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { auditLogoPng } from "./report-audit-logo";

export type AuditEvent = { at: Date; label: string; detail?: string | null };
export type AuditExport = {
  reference: string; address: string; status: string;
  events: AuditEvent[]; exportedAt: Date; incomplete?: boolean;
};

const W = 595.28, H = 841.89, L = 42, R = W - L, FLOOR = 70;
const navy = rgb(.071, .024, .361), ink = rgb(.073, .084, .153);
const muted = rgb(.31, .34, .43), line = rgb(.86, .88, .92);
const wash = rgb(.965, .969, .984), white = rgb(1, 1, 1);
const cyan = rgb(.09, .72, .84), gold = rgb(.98, .67, .12), pink = rgb(.87, .08, .42);

const clean = (value: string) => [...value.replace(/[\r\n\t]/g, " ").trim()].map(c =>
  /[\x20-\x7E\xA0-\xFF]/.test(c) ? c : "[U+" + c.codePointAt(0)!.toString(16).toUpperCase() + "]"
).join("");
const stamp = (date: Date) => date.toISOString().replace("T", " ").replace(/\.\d+Z$/, " UTC");

function wrap(value: string, font: PDFFont, size: number, width: number) {
  const rows: string[] = [];
  let row = "";
  const flush = () => { if (row) rows.push(row); row = ""; };
  for (const word of clean(value).split(/\s+/)) {
    const next = row ? row + " " + word : word;
    if (font.widthOfTextAtSize(next, size) <= width) { row = next; continue; }
    flush();
    for (const ch of word) {
      if (row && font.widthOfTextAtSize(row + ch, size) > width) flush();
      row += ch;
    }
  }
  flush();
  return rows;
}

export async function buildReportAuditPDF(audit: AuditExport) {
  const pdf = await PDFDocument.create();
  pdf.setTitle("In360View - Inspection Audit Trail");
  pdf.setCreator("In360View");
  pdf.setCreationDate(audit.exportedAt);
  pdf.setModificationDate(audit.exportedAt);
  const plain = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logo = await pdf.embedPng(auditLogoPng);
  const events = [...audit.events].sort((a, b) => +a.at - +b.at).slice(0, 1000);
  let page = pdf.addPage([W, H]);
  let y = 0;
  const text = (str: string, x: number, baseline: number, size = 10, font = plain, color = ink) =>
    page.drawText(str, { x, y: baseline, size, font, color });
  const rule = (at: number, start = L, end = R) => page.drawLine({
    start: { x: start, y: at }, end: { x: end, y: at }, color: line, thickness: .7,
  });
  const right = (str: string, at: number, size: number, font = plain, color = muted) =>
    text(str, R - font.widthOfTextAtSize(str, size), at, size, font, color);
  const heading = (label: string, at: number, x = L) => text(label, x, at, 8, bold, muted);

  function header(first: boolean) {
    const top = 814;
    const mark = logo.scaleToFit(first ? 146 : 110, first ? 44 : 30);
    page.drawImage(logo, { x: L, y: top - mark.height, ...mark });
    right("PRIVATE RECORD", 796, 9, bold, navy);
    const accentY = first ? 753 : 761;
    for (const [offset, color] of [[0, cyan], [17, gold], [34, pink]] as const) {
      page.drawRectangle({ x: L + offset, y: accentY, width: 14, height: 2.5, color });
    }
    text("Inspection audit trail", L, first ? 710 : 725, first ? 33 : 24, bold, navy);
    if (first) {
      text("A chronological record of inspection activity", L, 687, 11, plain, muted);
      y = 665;
    } else {
      right("All times UTC", 725, 9);
      rule(710);
      y = 678;
    }
  }

  function nextPage() {
    page = pdf.addPage([W, H]);
    header(false);
  }

  function logHeading(continued = false) {
    text(continued ? "Activity timeline (continued)" : "Activity timeline", L, y, 15, bold, navy);
    right(continued ? "All times UTC" : events.length + (events.length === 1 ? " recorded event" : " recorded events") + "  |  UTC", y, 9);
    rule(y - 12);
    y -= 35;
  }

  header(true);
  const cardX = L + 17, rightX = L + 303, cardTop = y;
  const reference = wrap(audit.reference, bold, 11, rightX - cardX - 18);
  const status = wrap(audit.status, bold, 11, R - rightX - 17);
  const address = wrap(audit.address, bold, 12, R - cardX - 17);
  const pairHeight = Math.max(1, reference.length, status.length) * 15;
  const cardHeight = 77 + pairHeight + Math.max(1, address.length) * 16;
  // Inspection fields have schema bounds. Break pathological values across pages rather than clip them.
  if (cardHeight <= 280) {
    page.drawRectangle({ x: L, y: cardTop - cardHeight, width: R - L, height: cardHeight, color: wash, borderColor: line, borderWidth: .7 });
    heading("REPORT REFERENCE", cardTop - 21, cardX);
    heading("CURRENT STATUS", cardTop - 21, rightX);
    reference.forEach((row, i) => text(row, cardX, cardTop - 40 - 15 * i, 11, bold, navy));
    status.forEach((row, i) => text(row, rightX, cardTop - 40 - 15 * i, 11, bold, navy));
    rule(cardTop - 38 - pairHeight, cardX, R - 17);
    heading("PROPERTY ADDRESS", cardTop - 55 - pairHeight, cardX);
    address.forEach((row, i) => text(row, cardX, cardTop - 73 - pairHeight - 16 * i, 12, bold));
    y = cardTop - cardHeight - 22;
  } else {
    for (const value of ["Report reference: " + audit.reference, "Current status: " + audit.status, "Property address: " + audit.address]) {
      for (const row of wrap(value, bold, 11, R - L)) {
        if (y < FLOOR) nextPage();
        text(row, L, y, 11, bold);
        y -= 15;
      }
      y -= 8;
    }
  }
  if (y < 180) nextPage();
  text("Exported " + stamp(audit.exportedAt), L, y, 9, plain, muted);
  y -= 16;
  text("Email acceptance does not confirm delivery.", L, y, 9, plain, muted);
  if (audit.incomplete || audit.events.length > 1000) {
    y -= 16;
    text("Only the first 1,000 events are shown. This is not the complete history.", L, y, 9, bold, navy);
  }
  y -= 31;
  logHeading();

  const spine = L + 10, eventX = L + 178;
  for (const [index, event] of events.entries()) {
    const title = wrap(event.label, bold, 11, R - eventX).map(str => ({ str, font: bold, size: 11, color: ink }));
    const detail = event.detail ? wrap(event.detail, plain, 10, R - eventX).map(str => ({ str, font: plain, size: 10, color: muted })) : [];
    const rows = [...title, ...detail];
    if (y - Math.min(Math.max(rows.length, 1) * 14 + 30, 154) < FLOOR) {
      nextPage(); logHeading(true);
    }
    const top = y;
    const lastOnPage = Math.min(Math.max(rows.length, 1), Math.floor((top - FLOOR) / 14) + 1);
    page.drawLine({ start: { x: spine, y: top }, end: { x: spine, y: Math.max(FLOOR - 4, top - lastOnPage * 14 - 18) }, color: line, thickness: 1 });
    page.drawCircle({ x: spine, y: top + 3, size: 3.4, color: navy, borderColor: white, borderWidth: .6 });
    text(String(index + 1).padStart(2, "0"), L + 27, top, 9, bold, navy);
    text(stamp(event.at), L + 55, top, 8, plain, muted);
    for (const row of rows) {
      if (y < FLOOR) {
        rule(57, eventX);
        nextPage(); logHeading(true);
        heading("EVENT " + String(index + 1).padStart(2, "0") + " CONTINUED", y);
        y -= 18;
      }
      text(row.str, eventX, y, row.size, row.font, row.color);
      y -= 14;
    }
    if (!rows.length) y -= 14;
    y -= 10;
    rule(y + 3, L + 27);
    y -= 15;
  }
  if (!events.length) text("No events have been recorded for this inspection.", L, y, 10, plain, muted);

  for (const [i, p] of pdf.getPages().entries()) {
    page = p;
    rule(48);
    text("In360View  |  Inspection audit trail", L, 31, 8, bold, muted);
    right("Page " + (i + 1) + " of " + pdf.getPageCount(), 31, 8);
  }
  return pdf.save();
}
