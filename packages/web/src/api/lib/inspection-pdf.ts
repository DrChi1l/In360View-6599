import { PDFDocument, PDFFont, PDFImage, PDFPage, StandardFonts, rgb } from "pdf-lib";
import { checklistOptions, checklistSection, needsAction, type Branding } from "./checklist";
import { embedPhoto, type PdfReportData } from "./pdf";

/**
 * The tick-box Property Inspection Report with the person's own branding: the same
 * layout the inspector app produces. A logo (or the company name in a block of the
 * brand colour) sits top right on every page; there are no signature boxes, the
 * inspector's name is in the details table.
 */

const A4 = { w: 595.28, h: 841.89 };
const LEFT = 40;
const WIDTH = A4.w - LEFT * 2;
const TOP = A4.h - 100; // below the logo
const BOTTOM = 66; // above the footer
const BLACK = rgb(0, 0, 0);
const WHITE = rgb(1, 1, 1);
const SOFT = rgb(0.42, 0.408, 0.502);
const RULE = rgb(0.851, 0.843, 0.886);
const FLAG = rgb(0.706, 0.09, 0.235);
const PHOTO_BG = rgb(0.957, 0.957, 0.957);

export type InspectionPdfInput = {
  data: Pick<PdfReportData, "report" | "property" | "rooms" | "photos">;
  branding: Branding;
  /** PNG or JPEG. */
  logo: Uint8Array | null;
  /** Loads one stored photo; null when it cannot be read. */
  loadPhoto: (storageKey: string) => Promise<Uint8Array | null>;
};

function hexColour(hex: string) {
  const n = Number.parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255) as [number, number, number];
  // White or black text, whichever can be read on the colour (relative luminance).
  const lin = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const light = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b) > 0.45;
  return { fill: rgb(r, g, b), on: light ? BLACK : WHITE };
}

export async function buildInspectionPdf({ data, branding, logo, loadPhoto }: InspectionPdfInput): Promise<Uint8Array> {
  const { report: r, property: p } = data;
  const doc = await PDFDocument.create();
  const company = branding.companyName.trim();
  const address = [p.addressLine1, p.addressLine2, p.city, p.postcode].filter(Boolean).join(", ");
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const { fill: brand, on: onBrand } = hexColour(branding.colour);

  /** The built-in fonts only cover Latin text: anything else becomes a plain stand-in. */
  const known = new Set(regular.getCharacterSet());
  const covered = (c: string) => c === "\n" || known.has(c.codePointAt(0)!);
  const clean = (text: string) =>
    Array.from(text.normalize("NFC").replace(/\r/g, "").replace(/\t/g, " "), (c) => {
      if (covered(c)) return c;
      // Letters such as ș or ő lose their mark rather than becoming "?".
      const plain = c.normalize("NFD").replace(/\p{M}/gu, "");
      return plain && Array.from(plain).every(covered) ? plain : "?";
    }).join("");

  doc.setTitle(`${branding.heading} - ${address}`);
  doc.setAuthor(company || "In360View");
  doc.setSubject(r.reference ?? r.id);

  const logoImage: PDFImage | null = logo ? await embedPhoto(doc, logo, "image/png") : null;

  /** Splits text into lines no wider than `width`, breaking long words if it must. */
  function wrap(text: string, font: PDFFont, size: number, width: number) {
    const lines: string[] = [];
    for (const paragraph of clean(text).split("\n")) {
      let current = "";
      for (let word of paragraph.split(/ +/).filter(Boolean)) {
        const joined = current ? `${current} ${word}` : word;
        if (font.widthOfTextAtSize(joined, size) <= width) {
          current = joined;
          continue;
        }
        if (current) lines.push(current);
        while (font.widthOfTextAtSize(word, size) > width && word.length > 1) {
          let cut = word.length - 1;
          while (cut > 1 && font.widthOfTextAtSize(word.slice(0, cut), size) > width) cut--;
          lines.push(word.slice(0, cut));
          word = word.slice(cut);
        }
        current = word;
      }
      if (current) lines.push(current);
    }
    return lines;
  }

  const pages: PDFPage[] = [];
  let page!: PDFPage;
  let y = 0;

  function newPage() {
    page = doc.addPage([A4.w, A4.h]);
    pages.push(page);
    y = TOP;
    if (logoImage) {
      const scale = Math.min(180 / logoImage.width, 58 / logoImage.height);
      const w = logoImage.width * scale;
      const h = logoImage.height * scale;
      page.drawImage(logoImage, { x: A4.w - LEFT - w, y: A4.h - 28 - h, width: w, height: h });
    } else {
      const lines = wrap(company || "In360View", bold, 15, 188).slice(0, 2);
      const w = Math.max(...lines.map((l) => bold.widthOfTextAtSize(l, 15))) + 32;
      const h = lines.length * 18 + 20;
      const x = A4.w - LEFT - w;
      page.drawRectangle({ x, y: A4.h - 28 - h, width: w, height: h, color: brand });
      lines.forEach((l, i) => {
        const textX = x + (w - bold.widthOfTextAtSize(l, 15)) / 2;
        page.drawText(l, { x: textX, y: A4.h - 28 - 24 - i * 18, size: 15, font: bold, color: onBrand });
      });
    }
  }

  /** Starts a new page unless `height` still fits on this one. */
  function ensure(height: number) {
    if (y - height < BOTTOM) newPage();
  }

  function underlined(text: string, size = 11, space = 12) {
    y -= space;
    for (const l of wrap(text, bold, size, WIDTH)) {
      ensure(size + 8);
      page.drawText(l, { x: LEFT, y: y - size, size, font: bold, color: BLACK });
      page.drawLine({
        start: { x: LEFT, y: y - size - 3 },
        end: { x: LEFT + bold.widthOfTextAtSize(l, size), y: y - size - 3 },
        thickness: 1,
        color: brand,
      });
      y -= size + 6;
    }
    y -= 3;
  }

  function note(text: string | null | undefined, label?: string, indent = 9) {
    if (!text?.trim()) return;
    for (const l of wrap(label ? `${label}: ${text.trim()}` : text.trim(), regular, 9, WIDTH - indent)) {
      ensure(13);
      page.drawText(l, { x: LEFT + indent, y: y - 9, size: 9, font: regular, color: SOFT });
      y -= 13;
    }
    y -= 4;
  }

  /** "• Roof & Guttering: [X] Good [ ] Satisfactory [ ] Needs Maintenance", wrapping when long. */
  function tickLine(roomType: string, item: { name: string; condition: string | null }) {
    const options = checklistOptions(roomType, item.name, item.condition);
    const name = wrap(`${item.name}:`, regular, 9.5, WIDTH - 9);
    const widths = options.map((o) => {
      const font = item.condition === o.value ? bold : regular;
      return 11 + font.widthOfTextAtSize(clean(o.label), 9.5);
    });
    // Work out where each box goes first, so the whole line stays on one page.
    let x = LEFT + 9 + regular.widthOfTextAtSize(name[name.length - 1] ?? "", 9.5) + 9;
    let row = name.length - 1;
    const places = widths.map((w) => {
      if (x + w > LEFT + WIDTH) {
        row++;
        x = LEFT + 9;
      }
      const place = { x, row };
      x += w + 9;
      return place;
    });
    const height = (row + 1) * 13 + 4;
    ensure(height);
    page.drawCircle({ x: LEFT + 2, y: y - 6, size: 1.3, color: BLACK });
    name.forEach((l, i) => page.drawText(l, { x: LEFT + 9, y: y - 9 - i * 13, size: 9.5, font: regular }));
    options.forEach((o, i) => {
      const ticked = item.condition === o.value;
      const flagged = ticked && needsAction(o.value);
      const at = places[i]!;
      const base = y - 9 - at.row * 13;
      const colour = flagged ? FLAG : brand;
      page.drawRectangle({
        x: at.x,
        y: base - 0.5,
        width: 8,
        height: 8,
        borderColor: ticked ? colour : SOFT,
        borderWidth: 0.7,
        color: ticked ? colour : WHITE,
      });
      if (ticked) {
        page.drawText("X", { x: at.x + 1.8, y: base + 1.2, size: 6.5, font: bold, color: flagged ? WHITE : onBrand });
      }
      page.drawText(clean(o.label), {
        x: at.x + 11,
        y: base,
        size: 9.5,
        font: ticked ? bold : regular,
        color: flagged ? FLAG : BLACK,
      });
    });
    y -= height;
  }

  /** Photographs three to a row. */
  async function gallery(photos: PdfReportData["photos"], label: string) {
    const shots: { image: PDFImage; caption: string }[] = [];
    for (const [i, photo] of photos.entries()) {
      const bytes = (await loadPhoto(photo.storageKey)) ?? (photo.thumbKey ? await loadPhoto(photo.thumbKey) : null);
      const image = bytes ? await embedPhoto(doc, bytes) : null;
      if (image) shots.push({ image, caption: photo.caption ?? `${label} #${i + 1}` });
    }
    const [w, h, gap] = [164, 123, 7];
    for (let i = 0; i < shots.length; i += 3) {
      ensure(h + 20);
      shots.slice(i, i + 3).forEach((shot, n) => {
        const x = LEFT + 9 + n * (w + gap);
        page.drawRectangle({ x, y: y - h, width: w, height: h, color: PHOTO_BG });
        const scale = Math.min(w / shot.image.width, h / shot.image.height);
        const iw = shot.image.width * scale;
        const ih = shot.image.height * scale;
        page.drawImage(shot.image, { x: x + (w - iw) / 2, y: y - h + (h - ih) / 2, width: iw, height: ih });
        const caption = wrap(shot.caption, regular, 7, w)[0] ?? "";
        page.drawText(caption, { x, y: y - h - 9, size: 7, font: regular, color: SOFT });
      });
      y -= h + 20;
    }
  }

  // Every photo is printed once: under its line, under its section, or at the end.
  const printed = new Set<string>();
  function take(wanted: (x: PdfReportData["photos"][number]) => boolean) {
    const out = data.photos.filter((x) => !printed.has(x.id) && wanted(x));
    for (const x of out) printed.add(x.id);
    return out;
  }

  newPage();

  for (const l of wrap(branding.heading, bold, 17, WIDTH)) {
    const w = bold.widthOfTextAtSize(l, 17);
    const x = LEFT + (WIDTH - w) / 2;
    page.drawText(l, { x, y: y - 17, size: 17, font: bold });
    page.drawLine({ start: { x, y: y - 20 }, end: { x: x + w, y: y - 20 }, thickness: 1, color: brand });
    y -= 24;
  }
  y -= 12;

  const details: [string, string][] = [
    ["Property", address],
    [
      "Inspection date",
      new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" }).format(
        r.inspectionDate,
      ),
    ],
    ["Inspected by", r.clerkName ?? ""],
    ["Tenant", p.tenantName ?? ""],
    ["Tenant present", r.tenantPresent ? "Yes" : "No"],
    ["Reference", r.reference ?? r.id],
  ];
  for (const [label, value] of details) {
    const lines = wrap(value || "-", regular, 9, WIDTH - 122);
    const h = lines.length * 12 + 7;
    ensure(h);
    for (const [x, w] of [
      [LEFT, 110],
      [LEFT + 110, WIDTH - 110],
    ] as const) {
      page.drawRectangle({ x, y: y - h, width: w, height: h, borderColor: RULE, borderWidth: 0.6 });
    }
    page.drawText(label, { x: LEFT + 6, y: y - 12.5, size: 8.5, font: bold });
    lines.forEach((l, i) => page.drawText(l, { x: LEFT + 116, y: y - 12.5 - i * 12, size: 9, font: regular }));
    y -= h;
  }

  let group: string | undefined;
  for (const room of data.rooms) {
    const type = (room as { roomType?: string }).roomType ?? "";
    const section = checklistSection(type);
    // Keep a heading together with at least the start of its section.
    ensure(90);
    if (section?.group) {
      if (section.group !== group) underlined(`${section.number}. ${section.group.toUpperCase()}`);
      underlined(`${room.name}:`, 10, 4);
    } else {
      underlined(`${section ? `${section.number}. ` : ""}${room.name.toUpperCase()}`);
    }
    group = section?.group;

    for (const item of room.items) {
      tickLine(type, item);
      note(item.description);
      note(item.notes, section?.lineNotesLabel ?? "Notes");
      await gallery(take((x) => x.itemId === item.id), item.name);
    }

    if (type === "chk_notes") {
      const written: [string, string | null][] = [
        ["Repairs needed", room.notes],
        ["Maintenance issues", r.maintenanceIssues],
        ["Summary", r.summaryNotes],
        ["Tenant observations", r.tenantObservations],
      ];
      for (const [label, text] of written) {
        if (label !== "Repairs needed" && !text?.trim()) continue;
        underlined(`${label}:`, 10, 4);
        note(text?.trim() ? text : "None recorded.");
      }
    } else {
      note(room.notes, "Notes");
    }
    await gallery(take((x) => x.roomId === room.id), room.name);
  }

  const rest = take(() => true);
  if (rest.length) {
    ensure(170);
    underlined("ADDITIONAL PHOTOGRAPHS");
    await gallery(rest, "Photograph");
  }

  const footer = [company, ...wrap(branding.footer.trim(), regular, 7.5, WIDTH - 80)].filter(Boolean).slice(0, 4);
  pages.forEach((pg, i) => {
    pg.drawLine({ start: { x: LEFT, y: 54 }, end: { x: A4.w - LEFT, y: 54 }, thickness: 1.2, color: brand });
    footer.forEach((l, n) => pg.drawText(clean(l), { x: LEFT, y: 42 - n * 9.5, size: 7.5, font: regular, color: SOFT }));
    const number = `Page ${i + 1} of ${pages.length}`;
    pg.drawText(number, { x: A4.w - LEFT - regular.widthOfTextAtSize(number, 8), y: 42, size: 8, font: regular });
  });

  return doc.save();
}
