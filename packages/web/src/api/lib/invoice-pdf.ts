import { PDFDocument, StandardFonts, rgb, type PDFImage } from "pdf-lib";
import type { InvoiceLine } from "../database/schema";

const BRAND = rgb(0.071, 0.024, 0.361); // #12065C
const INK = rgb(0.23, 0.23, 0.23);
const RULE = rgb(0.82, 0.82, 0.86);

const money = (n: number) => `£${n.toFixed(2)}`;
const dmy = (d: Date) =>
  `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`;

export type InvoicePdfData = {
  number: string;
  clientName: string;
  clientAddress: string | null;
  issueDate: Date;
  lines: InvoiceLine[];
  total: number;
  paymentInfo: string[];
  logoBytes: Uint8Array | null;
};

/** A4 invoice laid out like the printed sample: logo, header, 5-column table, total, payment info. */
export async function buildInvoicePdf(data: InvoicePdfData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Invoice ${data.number}`);
  doc.setAuthor("In360View");
  doc.setCreator("In360View");
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const W = 595.28;
  const H = 841.89;
  const M = 50;
  const left = M;
  const right = W - M;
  const col = { rate: 330, qty: 410, total: 460 };
  const ROW = 26;
  const MIN_ROWS = 8;
  const LOGO_TOP = 32;
  const LOGO_MAX_WIDTH = 390;
  const LOGO_MAX_HEIGHT = 126;
  const CONTINUATION_TOP = H - LOGO_TOP - LOGO_MAX_HEIGHT - 22;

  let page = doc.addPage([W, H]);
  const printable=(s:string)=>Array.from(s.normalize("NFC")).map(c=>regular.getCharacterSet().includes(c.codePointAt(0)!)?c:"?").join("");
  const text = (t: string, x: number, y: number, size = 10, font = regular, spacing = 0) => {
    t=printable(t);
    if (!spacing) {
      page.drawText(t, { x, y, size, font, color: INK });
      return;
    }
    // pdf-lib does not expose characterSpacing on drawText. Position each glyph
    // explicitly to retain the invoice’s letter-spaced headings.
    let cursor = x;
    for (const glyph of t) {
      page.drawText(glyph, { x: cursor, y, size, font, color: INK });
      cursor += font.widthOfTextAtSize(glyph, size) + spacing;
    }
  };
  const rightText = (t: string, x: number, y: number, size = 10, font = regular) =>
    text(t, x - font.widthOfTextAtSize(printable(t), size), y, size, font);
  /** Truncates to a width so a long address never runs into the Rate column. */
  const fit = (t: string, max: number, size: number) => {
    let s = printable(t);
    const original=s;
    while (s.length > 1 && regular.widthOfTextAtSize(s + (s===original?"":"…"), size) > max) s = s.slice(0, -1);
    return s === original ? original : `${s.trimEnd()}…`;
  };

  const logo: PDFImage | undefined = data.logoBytes ? await (data.logoBytes[0]===0xff&&data.logoBytes[1]===0xd8?doc.embedJpg(data.logoBytes):doc.embedPng(data.logoBytes)) : undefined;
  const drawLogo = () => {
    if (logo) {
      const size = logo.scaleToFit(LOGO_MAX_WIDTH, LOGO_MAX_HEIGHT);
      page.drawImage(logo, { x: left, y: H - LOGO_TOP - size.height, ...size });
    } else {
      text("In360View", left, H - 62, 22, bold);
    }
  };
  drawLogo();

  const title = "INVOICE";
  const titleSize = 28;
  const titleW = Array.from(title).reduce((width, glyph) => width + bold.widthOfTextAtSize(glyph, titleSize), 0) + 6 * (title.length - 1);
  text(title, (W - titleW) / 2, H - 202, titleSize, bold, 6);

  let y = H - 245;
  text("ISSUED TO:", left, y, 10, bold, 1.5);
  // Keep the full manually entered recipient and billing address, wrapping
  // within the left column instead of clipping or hiding them.
  const wrap = (value: string, font = regular) => {
    const words = printable(value).trim().split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let line = "";
    for (const word of words) {
      const candidate = line ? line + " " + word : word;
      if (font.widthOfTextAtSize(candidate, 10) <= 225) { line = candidate; continue; }
      if (line) lines.push(line);
      line = "";
      for (const c of word) {
        if (line && font.widthOfTextAtSize(line + c, 10) > 225) { lines.push(line); line = ""; }
        line += c;
      }
    }
    if (line) lines.push(line);
    return lines;
  };
  const nameLines = wrap(data.clientName, bold);
  // Preserve ordinary address line breaks, but fold pathological runs of
  // single-word lines to keep user-entered addresses within the page.
  const addressParts = (data.clientAddress ?? "").split(/\r?\n/).map(v => v.trim()).filter(Boolean);
  const addressLines = (addressParts.length > 5 ? [addressParts.join(", ")] : addressParts).flatMap(v => wrap(v));
  const addr = [...nameLines, ...addressLines];
  addr.forEach((l, i) => text(l, left, y - 16 - i * 14, 10, i < nameLines.length ? bold : regular));
  text("INVOICE NO:", right - 160, y, 10, bold, 1.5);
  rightText(data.number, right, y, 10, bold);
  rightText(`DATE:   ${dmy(data.issueDate)}`, right, y - 52, 10);

  const rowsFor = (n: number) => Math.max(n, MIN_ROWS);
  const header = (top: number) => {
    page.drawRectangle({ x: left, y: top - 34, width: right - left, height: 34, color: BRAND });
    const white = rgb(1, 1, 1);
    const h = (t: string, x: number) => page.drawText(t, { x, y: top - 23, size: 13, font: regular, color: white });
    h("Description", left + 34);
    h("Rate", col.rate);
    h("Qty", col.qty);
    h("Total", col.total);
    return top - 34;
  };

  let tableTop = y - Math.max(96, 16 + addr.length * 14 + 18);
  if (tableTop < 135) { page = doc.addPage([W, H]); drawLogo(); tableTop = CONTINUATION_TOP; }
  let top = header(tableTop);
  const row = (n: number, l?: InvoiceLine) => {
    if (top - ROW < 80) {
      page = doc.addPage([W, H]);
      drawLogo();
      top = header(CONTINUATION_TOP);
    }
    page.drawRectangle({ x: left, y: top - ROW, width: right - left, height: ROW, borderColor: RULE, borderWidth: 0.6 });
    text(`${n}.`, left + 6, top - 17, 8);
    if (l) {
      text(fit(l.description, col.rate - left - 44, 10), left + 34, top - 17, 10);
      rightText(money(l.rate), col.qty - 9, top - 17, 10);
      text(String(l.qty), col.qty + 8, top - 17, 11);
      rightText(money(l.rate * l.qty), right - 8, top - 17, 10);
    }
    top -= ROW;
  };
  for (let i = 0; i < rowsFor(data.lines.length); i++) row(i + 1, data.lines[i]);

  if (top < Math.max(160, 120 + data.paymentInfo.length * 14)) {
    page = doc.addPage([W, H]);
    drawLogo();
    top = CONTINUATION_TOP;
  }
  page.drawLine({ start: { x: left + 10, y: top - 8 }, end: { x: right, y: top - 8 }, thickness: 0.8, color: INK });
  text("TOTAL", col.qty - 40, top - 30, 10, bold, 1.5);
  rightText(money(data.total), right - 8, top - 30, 10, bold);

  const payY = top - 80;
  text("PAYMENT INFO:", left, payY, 10, bold, 1.5);
  data.paymentInfo.forEach((l, i) => text(l, left, payY - 16 - i * 14, 10, regular, 0.8));

  return doc.save();
}
