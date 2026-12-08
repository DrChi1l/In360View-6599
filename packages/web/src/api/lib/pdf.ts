import type { SubmittedTenantReview } from "./tenant-review";
import { splitInventoryItems, distinctDescription, cleanAddress, REPORT_READING_NOTE, GRADE_GUIDE, SIGNATURE_GUIDE, reportPurpose } from "./report-presentation";
import { circularLogoSize, FOOTER_LOGO_DIAMETER } from "./logo-layout";
import { PNG } from "pngjs";
import { checklistRoomType } from "./mid-term";
import {
  PDFDocument,
  PDFFont,
  PDFImage,
  PDFPage,
  PDFString,
  clip,
  closePath,
  endPath,
  lineTo,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  StandardFonts,
} from "pdf-lib";
import {
  CHANGE_STATUS_LABELS,
  CLEANLINESS_LABELS,
  CONDITION_LABELS,
  REPORT_TYPE_LABELS,
  type ChangeStatus,
  type ReportType,
} from "./domain";
import {
  DECLARATION,
  DISCLAIMER_INTRO,
  DISCLAIMER_POINTS,
  GUIDANCE_INTRO,
  GUIDANCE_NOTES,
  SAFETY_INTRO,
  SAFETY_NOTICES,
  TERMS,
  TERMS_INTRO,
  pickCoverPhoto,
} from "./legal";
import {galleryImageLink} from "./gallery-manifest";
import { getObjectBytes } from "./s3";
import { isWebp, webpToJpeg, cleanTenantImage } from "./tenant-image";

/**
 * Inspection report PDF.
 *
 * The layout follows the conventional UK "schedule of condition" format that
 * agents, tenants and deposit adjudicators already know how to read: a photo
 * cover, the legal notices up front, a table of contents, a summary reference
 * table, then every room as numbered entries with defects called out in
 * colour and photographs two-up beneath. Branding throughout is In360View.
 */

/* ------------------------------------------------------------------ brand */

const BRAND_900 = rgb(0.043, 0.012, 0.2); // #0B0333 — rules, cover band
const BRAND = rgb(0.071, 0.024, 0.361); // #12065C — label cells
const BRAND_500 = rgb(0.294, 0.212, 0.769); // #4B36C4 — annotated defects
const INK = rgb(0.078, 0.071, 0.122);
const INK_MID = rgb(0.227, 0.216, 0.282);
const INK_SOFT = rgb(0.42, 0.408, 0.502);
const RULE = rgb(0.851, 0.843, 0.886);
const TINT = rgb(0.961, 0.957, 0.988);
const WHITE = rgb(1, 1, 1);
const DANGER = rgb(0.706, 0.09, 0.235); // #B4173C

const STATUS_COLOURS: Record<string, ReturnType<typeof rgb>> = {
  excellent: rgb(0.055, 0.486, 0.353),
  good: rgb(0.122, 0.478, 0.878),
  fair: rgb(0.722, 0.451, 0.043),
  poor: rgb(0.761, 0.255, 0.047),
  damaged: DANGER,
  na: INK_SOFT,
  clean: rgb(0.055, 0.486, 0.353),
  generally_clean: rgb(0.122, 0.478, 0.878),
  very_poor: DANGER,
  unchanged: INK_SOFT,
  changed: rgb(0.722, 0.451, 0.043),
  missing: DANGER,
  cleaning_required: rgb(0.722, 0.451, 0.043),
};

/** Grades that turn a summary row red, the way a failed alarm test would. */
const ALERT_GRADES = new Set(["poor", "damaged", "very_poor", "missing"]);

/* ----------------------------------------------------------------- inputs */

export type PdfPhoto = {
  id: string;
  roomId: string | null;
  itemId: string | null;
  /** Set when the photo belongs to a meter reading, a set of keys or an alarm check. */
  meterId?: string | null;
  keyId?: string | null;
  alarmId?: string | null;
  caption: string | null;
  createdAt?: Date | null;
  storageKey: string;
  thumbKey: string | null;
};

export type PdfReportData = {
  report: {
    id: string;
    type: string;
    status: string;
    reference: string | null;
    inspectionDate: Date;
    clerkName: string | null;
    clerkEmail: string | null;
    tenantPresent: boolean;
    weather: string | null;
    generalCondition: string | null;
    generalCleanliness: string | null;
    maintenanceIssues: string | null;
    tenantObservations: string | null;
    summaryNotes: string | null;
    completedAt: Date | null;
    lockedAt: Date | null;
  };
  property: {
    addressLine1: string;
    addressLine2: string | null;
    city: string | null;
    postcode: string;
    reference: string | null;
    propertyType: string | null;
    furnishing: string | null;
    bedrooms: number;
    bathrooms: number;
    /** Front elevation uploaded against the property, used as the cover image. */
    frontPhotoKey?: string | null;
    frontPhotoThumbKey?: string | null;
    landlordName: string | null;
    landlordEmail: string | null;
    tenantName: string | null;
    tenantEmail: string | null;
    notes: string | null;
  };
  rooms: {
    roomType?: string;
    id: string;
    name: string;
    condition: string | null;
    cleanliness: string | null;
    notes: string | null;
    items: {
      id: string;
      name: string;
      quantity: number;
      condition: string | null;
      cleanliness: string | null;
      description: string | null;
      notes: string | null;
      changeStatus: string | null;
      previousItemId: string | null;
    }[];
  }[];
  photos: PdfPhoto[];
  signatures: {
    signerRole: string;
    signerName: string;
    signerEmail: string | null;
    statement: string | null;
    signedAt: Date;
    storageKey: string;
  }[];
  meters: {
    id?: string;
    meterType: string;
    serialNumber: string | null;
    reading: string | null;
    location: string | null;
  }[];
  keys: { id?: string; description: string; quantity: number; notes: string | null }[];
  alarms?: {
    id: string;
    alarmType: string;
    location: string | null;
    status: string | null;
    notes: string | null;
  }[];
  previousItems: Record<string, { condition: string | null; cleanliness: string | null; description: string | null }>;
  /** Indigo wordmark for white page headers and footers. */
  logoBytes?: Uint8Array | null;
  /** White wordmark for the dark cover band. */
  logoLightBytes?: Uint8Array | null;
  customLogo?: boolean;
  tenantReview?: SubmittedTenantReview;
  finalReview?: boolean;
  strictSignatures?: boolean;
  clerkCopy?: boolean;
  galleryUrl?: string | null;
};

/* -------------------------------------------------------------- utilities */

const A4 = { w: 595.28, h: 841.89 };
const M = { left: 44, right: 44, top: 88, bottom: 66 };
const CONTENT_W = A4.w - M.left - M.right;

const ukDate = (d: Date) =>
  new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "long", year: "numeric" }).format(d);
const shortDate = (d: Date) =>
  new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" }).format(d);
const ukDateTime = (d: Date) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);

const label = (map: Record<string, string>, key?: string | null) => (key ? (map[key] ?? key) : "—");
const sentence = (s: string) => {
  const t = s.trim();
  return t && !/[.!?)]$/.test(t) ? `${t}.` : t;
};

const ROLE_LABELS: Record<string, string> = {
  clerk: "Inventory clerk",
  tenant: "Tenant",
  landlord: "Landlord",
  agent: "Agent",
};

/** The running title, as it appears on the cover and at the top of every page. */
function documentTitle(type: string) {
  if (type === "check_out") return "Check-out report";
  if (type === "mid_term") return "Mid-term inspection";
  if (type === "inventory_only") return "Inventory only report";
  return "Inventory & check-in report";
}

/** One line of the table of contents, captured as each heading is drawn. */
type OutlineEntry = { title: string; page: number };

/** A run of text in one font and colour, for paragraphs that mix styles. */
type Segment = { text: string; font?: PDFFont; colour?: ReturnType<typeof rgb> };

/** Standard PDF fonts cannot encode every Unicode character. Keep unsupported characters visible as code points rather than failing the entire report. Original text stays in the inspection. */
const fontCharacters=new WeakMap<PDFFont,Set<number>>();
function pdfText(font:PDFFont,text:string){let supported=fontCharacters.get(font);if(!supported){supported=new Set(font.getCharacterSet());fontCharacters.set(font,supported);}return Array.from(String(text).normalize("NFC")).map(c=>{const cp=c.codePointAt(0)!;return supported!.has(cp)||c==="\n"||c==="\r"||c==="\t"?c:`[U+${cp.toString(16).toUpperCase()}]`;}).join("");}
class Doc {
  doc: PDFDocument;
  page!: PDFPage;
  y = 0;
  pages: PDFPage[] = [];
  /** Headings collected in document order, used to fill the contents page. */
  outline: OutlineEntry[] = [];
  regular: PDFFont;
  bold: PDFFont;
  italic: PDFFont;

  constructor(doc: PDFDocument, fonts: { regular: PDFFont; bold: PDFFont; italic: PDFFont }) {
    this.doc = doc;
    this.regular = fonts.regular;
    this.bold = fonts.bold;
    this.italic = fonts.italic;
  }

  newPage() {
    this.page = this.doc.addPage([A4.w, A4.h]);
    this.pages.push(this.page);
    this.y = A4.h - M.top;
    return this.page;
  }

  /** The printed number of the page being drawn on (pages are only appended). */
  get pageNumber() {
    return this.pages.length;
  }

  ensure(space: number) {
    if (this.y - space < M.bottom) this.newPage();
  }

  wrap(text: string, font: PDFFont, size: number, maxWidth: number) {
    return this.wrapRich([{ text, font }], size, maxWidth).map((line) => line.map((w) => w.text).join(" "));
  }

  /**
   * Greedy word wrap across mixed-style segments. Returns lines of words, each
   * word keeping the font and colour of the segment it came from.
   */
  wrapRich(segments: Segment[], size: number, maxWidth: number) {
    type Word = { text: string; font: PDFFont; colour: ReturnType<typeof rgb>; newline?: boolean };
    const words: Word[] = [];
    for (const seg of segments) {
      const font = seg.font ?? this.regular;
      const colour = seg.colour ?? INK;
      pdfText(font,seg.text)
        .split(/(\r?\n)/)
        .forEach((part) => {
          if (/^\r?\n$/.test(part)) {
            words.push({ text: "", font, colour, newline: true });
            return;
          }
          for (const w of part.split(/\s+/)) if (w) words.push({ text: w, font, colour });
        });
    }

    const lines: Word[][] = [];
    let line: Word[] = [];
    let width = 0;
    for (const word of words) {
      if (word.newline) {
        lines.push(line);
        line = [];
        width = 0;
        continue;
      }
      const space = line.length ? word.font.widthOfTextAtSize(" ", size) : 0;
      let w = word.font.widthOfTextAtSize(word.text, size);
      if (line.length && width + space + w > maxWidth) {
        lines.push(line);
        line = [];
        width = 0;
      }
      // A single word longer than the column — hard-break it.
      let text = word.text;
      while (w > maxWidth && text.length > 1) {
        let cut = text.length - 1;
        while (cut > 1 && word.font.widthOfTextAtSize(text.slice(0, cut), size) > maxWidth) cut--;
        lines.push([{ ...word, text: text.slice(0, cut) }]);
        text = text.slice(cut);
        w = word.font.widthOfTextAtSize(text, size);
      }
      line.push({ ...word, text });
      width += (line.length > 1 ? word.font.widthOfTextAtSize(" ", size) : 0) + w;
    }
    if (line.length) lines.push(line);
    return lines;
  }

  /** Flowing paragraph at the cursor, paging as needed. */
  rich(segments: Segment[], opts: { x?: number; width?: number; size?: number; gapAfter?: number } = {}) {
    const size = opts.size ?? 9.5;
    const x0 = opts.x ?? M.left;
    const lh = size * 1.38;
    for (const line of this.wrapRich(segments, size, opts.width ?? CONTENT_W)) {
      this.ensure(lh);
      let x = x0;
      for (const word of line) {
        this.page.drawText(word.text, { x, y: this.y - size, size, font: word.font, color: word.colour });
        x += word.font.widthOfTextAtSize(word.text, size) + word.font.widthOfTextAtSize(" ", size);
      }
      this.y -= lh;
    }
    if (opts.gapAfter) this.y -= opts.gapAfter;
  }

  text(
    value: string,
    opts: { x?: number; size?: number; font?: PDFFont; colour?: ReturnType<typeof rgb>; width?: number; gapAfter?: number } = {},
  ) {
    this.rich([{ text: value, font: opts.font, colour: opts.colour ?? INK_MID }], opts);
  }
}

async function embedPhoto(doc: PDFDocument, bytes: Uint8Array, contentType?: string) {
  // The Flutter app stores photos and signatures as WebP, which pdf-lib cannot embed.
  if (isWebp(bytes)) {
    try {
      bytes = await webpToJpeg(bytes);
      contentType = "image/jpeg";
    } catch {
      return null;
    }
  }
  // Older uploads may have the wrong MIME type. Try both supported formats.
  const pngFirst = bytes[0] === 0x89 && bytes[1] === 0x50 || Boolean(contentType?.includes("png") && bytes[0] !== 0xff);
  try {
    return pngFirst ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
  } catch {
    try {
      return pngFirst ? await doc.embedJpg(bytes) : await doc.embedPng(bytes);
    } catch {
      return null;
    }
  }
}

/**
 * Turns a rectangle on the page into a clickable link. pdf-lib has no helper
 * for link annotations, so the annotation dictionary is built by hand.
 */
function drawLink(d: Doc, url: string, rect: { x: number; y: number; width: number; height: number }) {
  const annot = d.doc.context.obj({
    Type: "Annot",
    Subtype: "Link",
    Rect: [rect.x, rect.y, rect.x + rect.width, rect.y + rect.height],
    Border: [0, 0, 0],
    F: 4,
    A: { Type: "Action", S: "URI", URI: PDFString.of(url) },
  });
  d.page.node.addAnnot(d.doc.context.register(annot));
}

/** Draws an image aspect-filled into a rectangle, cropping the overflow. */
function drawImageFill(page: PDFPage, image: PDFImage, box: { x: number; y: number; w: number; h: number }) {
  const ratio = image.width / image.height;
  let w = box.w;
  let h = box.w / ratio;
  if (h < box.h) {
    h = box.h;
    w = box.h * ratio;
  }
  page.pushOperators(
    pushGraphicsState(),
    moveTo(box.x, box.y),
    lineTo(box.x + box.w, box.y),
    lineTo(box.x + box.w, box.y + box.h),
    lineTo(box.x, box.y + box.h),
    closePath(),
    clip(),
    endPath(),
  );
  page.drawImage(image, { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, width: w, height: h });
  page.pushOperators(popGraphicsState());
}

/* ---------------------------------------------------------------- headings */

/** Bold caps heading with a full-width rule beneath — rooms and sections. */
function sectionHeading(d: Doc, title: string, opts: { outline?: boolean; right?: Segment[]; space?: number } = {}) {
  d.ensure(opts.space ?? 60);
  if (opts.outline !== false) d.outline.push({ title, page: d.pageNumber });
  const text = pdfText(d.bold,title.toUpperCase());
  d.page.drawText(text, { x: M.left, y: d.y - 11, size: 10.5, font: d.bold, color: INK });
  if (opts.right?.length) {
    const size = 7.2;
    let width = 0;
    for (const s of opts.right) width += (s.font ?? d.bold).widthOfTextAtSize(s.text, size);
    let x = A4.w - M.right - width;
    for (const s of opts.right) {
      const font = s.font ?? d.bold;
      d.page.drawText(s.text, { x, y: d.y - 10, size, font, color: s.colour ?? INK_SOFT });
      x += font.widthOfTextAtSize(s.text, size);
    }
  }
  d.y -= 16;
  d.page.drawLine({ start: { x: M.left, y: d.y }, end: { x: A4.w - M.right, y: d.y }, thickness: 1, color: INK });
  d.y -= 10;
}

/** Caps heading underlined to the width of its own text — sub-sections. */
function subHeading(d: Doc, title: string, opts: { size?: number; font?: PDFFont; right?: Segment[] } = {}) {
  const size = opts.size ?? 9.5;
  const font = opts.font ?? d.regular;
  d.ensure(size * 1.4 + 24);
  const text = pdfText(font,title.toUpperCase());
  const clipped = d.wrap(text, font, size, CONTENT_W - 170)[0] ?? text;
  d.page.drawText(clipped, { x: M.left, y: d.y - size, size, font, color: INK });
  const w = font.widthOfTextAtSize(clipped, size);
  d.page.drawLine({
    start: { x: M.left, y: d.y - size - 2.6 },
    end: { x: M.left + w, y: d.y - size - 2.6 },
    thickness: 0.6,
    color: INK,
  });
  if (opts.right?.length) {
    const rs = 6.8;
    let width = 0;
    for (const s of opts.right) width += (s.font ?? d.bold).widthOfTextAtSize(s.text, rs);
    let x = A4.w - M.right - width;
    for (const s of opts.right) {
      const f = s.font ?? d.bold;
      d.page.drawText(s.text, { x, y: d.y - size + 0.5, size: rs, font: f, color: s.colour ?? INK_SOFT });
      x += f.widthOfTextAtSize(s.text, rs);
    }
  }
  d.y -= size * 1.4 + 6;
}

/** "CONDITION: GOOD  ·  CLEANLINESS: CLEAN", each grade in its status colour. */
function gradeSegments(d: Doc, condition?: string | null, cleanliness?: string | null, change?: string | null): Segment[] {
  const out: Segment[] = [];
  const push = (key: string, value: string, colourKey: string) => {
    if (out.length) out.push({ text: "     ", font: d.regular });
    out.push({ text: `${key}: `, font: d.regular, colour: INK_SOFT });
    out.push({ text: value.toUpperCase(), font: d.bold, colour: STATUS_COLOURS[colourKey] ?? INK_SOFT });
  };
  if (condition) push("CONDITION", label(CONDITION_LABELS, condition), condition);
  if (cleanliness) push("CLEANLINESS", label(CLEANLINESS_LABELS, cleanliness), cleanliness);
  if (change && change !== "unchanged") push("CHANGE", label(CHANGE_STATUS_LABELS, change as ChangeStatus), change);
  return out;
}

/* ------------------------------------------------------------------- cover */

function drawCircularLogo(page: PDFPage, logo: PDFImage | null, font: PDFFont, cx: number, cy: number, diameter: number) {
  page.drawCircle({ x: cx, y: cy, size: diameter / 2, color: WHITE, borderColor: RULE, borderWidth: 0.6 });
  if (logo) {
    const size = circularLogoSize(logo.width, logo.height, diameter);
    page.drawImage(logo, { x: cx - size.width / 2, y: cy - size.height / 2, ...size });
  } else {
    const label = "In360View";
    const size = diameter * 0.11;
    page.drawText(label, { x: cx - font.widthOfTextAtSize(label, size) / 2, y: cy - size * 0.3, size, font, color: BRAND });
  }
}


/** Edge-to-edge hero, preserving the photo's proportions; fade its lower portion to white. */
async function drawFadedCoverPhoto(d: Doc, image: PDFImage, height = 535, fadeHeight = 180) {
  const y = A4.h - height;
  drawImageFill(d.page, image, { x: 0, y, w: A4.w, h: height });
  const fade = new PNG({ width: 2, height: 512 });
  fade.data.fill(255);
  for (let row = 0; row < fade.height; row++) {
    const t = row / (fade.height - 1);
    for(let col=0;col<fade.width;col++) fade.data[(row*fade.width+col)*4+3] = Math.round(255*t*t*(3-2*t));
  }
  const overlay = await d.doc.embedPng(PNG.sync.write(fade));
  d.page.drawImage(overlay, { x: 0, y, width: A4.w, height: fadeHeight });
}

async function drawCover(
  d: Doc,
  data: PdfReportData,
  images: { cover: PDFImage | null; logo: PDFImage | null },
) {
  const page = d.page;
  const center = (text: string, y: number, size: number, font: PDFFont = d.bold, colour = BRAND_900) => {
    const printable=pdfText(font,text);page.drawText(printable, { x: (A4.w - font.widthOfTextAtSize(printable, size)) / 2, y, size, font, color: colour });
  };
  page.drawRectangle({ x: 0, y: 0, width: A4.w, height: A4.h, color: WHITE });
  if (data.report.type === "mid_term") {
    // Edge-to-edge property photograph; the lower transition leaves a white title area.
    if (images.cover) await drawFadedCoverPhoto(d, images.cover, 485, 165);
    let y = images.cover ? 337 : 535;
    const address = cleanAddress([data.property.addressLine1, data.property.addressLine2, data.property.city, data.property.postcode]);
    const title = "MID-TERM INSPECTION REPORT";
    const titleSize = Math.min(26,  (CONTENT_W - 8) / d.bold.widthOfTextAtSize(title, 1));
    center(title, y, titleSize);
    y -= 35;
    // Allow long addresses and preparer names to wrap rather than overlap the footer.
    const prepared = "Prepared by: " + (data.report.clerkName?.trim() || "In360View");
    let addressSize = 15, preparedSize = 12;
    let addressLines = d.wrap(address, d.regular, addressSize, CONTENT_W);
    let preparedLines = d.wrap(prepared, d.regular, preparedSize, CONTENT_W);
    while (addressLines.length*(addressSize+5) + preparedLines.length*(preparedSize+4) > y-145 && (addressSize>9 || preparedSize>9)) {
      addressSize=Math.max(9,addressSize-1);preparedSize=Math.max(9,preparedSize-1);
      addressLines=d.wrap(address,d.regular,addressSize,CONTENT_W);
      preparedLines=d.wrap(prepared,d.regular,preparedSize,CONTENT_W);
    }
    for (const line of addressLines) { if(y<145) break; center(line,y,addressSize,d.regular,INK_MID);y-=addressSize+5; }
    y-=10;
    for (const line of preparedLines) { if(y<118) break; center(line,y,preparedSize,d.regular,INK);y-=preparedSize+4; }
    y-=9;
    if(y>=132)center("Inspection date: "+shortDate(data.report.inspectionDate),y,10,d.regular,INK_SOFT);
    const logoY=data.galleryUrl?100:72;
    if(images.logo){const size=images.logo.scaleToFit(190,data.galleryUrl?42:64);page.drawImage(images.logo,{x:(A4.w-size.width)/2,y:logoY-size.height/2,...size});}
    else center("In360View",logoY-5,15);
    center("Reference: "+(data.report.reference??data.report.id.slice(0,8).toUpperCase()),28,8,d.regular,INK_SOFT);
    if(data.galleryUrl){center("VIEW PHOTO GALLERY",53,9,d.bold,BRAND);drawLink(d,data.galleryUrl,{x:190,y:46,width:215,height:17});}
    return;
  }
  if (images.cover) await drawFadedCoverPhoto(d, images.cover);
  // Small, unframed original artwork, never a circular badge. A missing property image leaves a clean white cover.
  const logoY = images.cover ? 294 : 560;
  if (images.logo) {
    const size = images.logo.scaleToFit(126, 42);
    page.drawImage(images.logo, { x: (A4.w-size.width)/2, y: logoY-size.height/2, ...size });
  } else {
    center("In360View", logoY-5, 16);
  }
  let y = logoY - 40;
  center("PROPERTY CONDITION RECORD", y, 8, d.regular, INK_SOFT);
  y -= 32;
  const title = data.report.type === "check_out" ? "CHECK-OUT REPORT" : data.report.type === "inventory_only" ? "INVENTORY REPORT" : "CHECK-IN REPORT";
  const titleSize = 25;
  for (const line of d.wrap(title, d.bold, titleSize, CONTENT_W)) {
    center(line, y, titleSize);
    y -= 30;
  }
  const address = cleanAddress([data.property.addressLine1, data.property.addressLine2, data.property.city, data.property.postcode]);
  let addressSize = 14;
  let addressLines = d.wrap(address, d.regular, addressSize, CONTENT_W);
  while(addressLines.length>3&&addressSize>9){addressSize--;addressLines=d.wrap(address,d.regular,addressSize,CONTENT_W);}
  // Extremely long addresses remain fully recorded in the body of the report.
  const visibleAddress=addressLines.slice(0,4);
  for (const line of visibleAddress) {
    center(line, y, addressSize, d.regular);
    y -= addressSize + 4;
  }
  y -= 7;
  const ref = data.report.reference ?? data.report.id.slice(0, 8).toUpperCase();
  const details = ["Reference: "+ref, "Inspection date: "+shortDate(data.report.inspectionDate), "Prepared by: "+(data.report.clerkName??"In360View")];
  const infoTop=Math.min(y,images.cover?127:335);
  const infoWidth=CONTENT_W/3;
  details.forEach((value,i)=>{
    const x=M.left+i*infoWidth;
    let yy=infoTop;
    const split=value.indexOf(": ");
    page.drawText(value.slice(0,split).toUpperCase(),{x,y:yy,size:7.5,font:d.bold,color:INK_SOFT});
    yy-=14;
    for(const line of d.wrap(value.slice(split+2),d.regular,9,infoWidth-12).slice(0,3)){
      page.drawText(line,{x,y:yy,size:9,font:d.regular,color:BRAND_900});yy-=11;
    }
  });
  // Party information is retained in the report summary/body rather than crowding the hero cover.
  if(data.galleryUrl){center("VIEW PHOTO GALLERY",49,9,d.bold,BRAND);drawLink(d,data.galleryUrl,{x:190,y:43,width:215,height:17});}
  center("Produced using In360View", 25, 8, d.regular, INK_SOFT);
}

/* ------------------------------------------------------------- page frame */

/** Running header and footer on every page after the cover. */
function drawFrames(d: Doc, data: PdfReportData, logo: PDFImage | null) {
  const total = d.pages.length;
  const title = documentTitle(data.report.type);
  const address = cleanAddress([data.property.addressLine1, data.property.postcode]);
  const ref = pdfText(d.regular,`Ref ${data.report.reference ?? data.report.id.slice(0, 8).toUpperCase()}`);
  const produced = shortDate(data.report.completedAt ?? new Date());

  d.pages.forEach((page, i) => {
    if (i === 0) return;
    const n = i + 1;
    /* header */
    page.drawText(title, { x: M.left, y: A4.h - 40, size: 8.5, font: d.regular, color: INK });
    page.drawText(d.wrap(address, d.regular, 8.5, CONTENT_W - 120)[0] ?? address, {
      x: M.left,
      y: A4.h - 51,
      size: 8.5,
      font: d.regular,
      color: INK,
    });
    const rightX = A4.w - M.right - 78;
    page.drawText(ref, { x: rightX, y: A4.h - 40, size: 8.5, font: d.regular, color: INK });

    page.drawRectangle({ x: M.left, y: A4.h - 62, width: CONTENT_W, height: 0.7, color: RULE });

    /* footer */
    page.drawRectangle({ x: M.left, y: 48, width: CONTENT_W, height: 0.7, color: RULE });
    page.drawText(`Page ${n} of ${total}`, { x: M.left, y: 28, size: 8.5, font: d.regular, color: INK });
    drawCircularLogo(page, logo, d.bold, A4.w / 2, 27, FOOTER_LOGO_DIAMETER);
    const p1 = "Produced";
    page.drawText(p1, { x: A4.w - M.right - d.regular.widthOfTextAtSize(p1, 8.5), y: 34, size: 8.5, font: d.regular, color: INK });
    page.drawText(produced, {
      x: A4.w - M.right - d.regular.widthOfTextAtSize(produced, 8.5),
      y: 23,
      size: 8.5,
      font: d.regular,
      color: INK,
    });
  });
}

/* -------------------------------------------------------- legal & guidance */

/** Plain caps heading with a paragraph beneath — the front-matter style. */
function legalBlock(d: Doc, title: string, body: string, opts: { heading?: "caps" | "underline" } = {}) {
  d.ensure(50);
  if (opts.heading === "underline") {
    subHeading(d, title, { size: 8.6, font: d.bold });
  } else {
    d.text(title.toUpperCase(), { size: 9, font: d.bold, colour: INK, gapAfter: 2 });
  }
  d.text(body, { size: 9.2, colour: INK_MID, gapAfter: 9 });
}

function drawFrontMatter(d: Doc, type: string) {
  sectionHeading(d, "Disclaimer & inspection scope");
  d.text(DISCLAIMER_INTRO,{size:9.5,gapAfter:8});
  d.text(reportPurpose(type), { size: 10, gapAfter: 9 });
  d.text(REPORT_READING_NOTE, { size: 9.5, gapAfter: 7 });
  d.text(GRADE_GUIDE, { size: 9.5, gapAfter: 12 });
  for (const point of DISCLAIMER_POINTS) {
    legalBlock(d, point.title, point.body);
  }
  sectionHeading(d, "Safety notices");
  for (const notice of SAFETY_NOTICES) legalBlock(d, notice.title, notice.body);
  sectionHeading(d, "Report use & review");
  d.text(TERMS_INTRO, { size: 9, gapAfter: 8 });
  for (const term of TERMS) legalBlock(d, term.title, term.body);
  sectionHeading(d,"Inspection guidance");
  const title=type==="mid_term"?"The mid-term":type==="check_out"?"The check-out":type==="inventory_only"?"The inventory":"The check-in";
  for(const note of GUIDANCE_NOTES.filter(n=>n.title===title||(type!=="mid_term"&&type!=="inventory_only"&&["End-of-tenancy preparation","Fair wear and tear"].includes(n.title))))legalBlock(d,note.title,note.body);
}

/* --------------------------------------------------------- contents page */

const CONTENTS_ROWS = 29;
function drawContentsPage(d: Doc, page: PDFPage, outline: OutlineEntry[], part: number, count: number) {
  let y = A4.h - M.top;
  page.drawText(part === 0 ? "Report contents" : "Report contents (continued)", { x: M.left, y: y - 19, size: 19, font: d.bold, color: BRAND_900 });
  y -= 42;
  page.drawText("SECTION", { x: M.left + 10, y: y - 10, size: 8, font: d.bold, color: INK_SOFT });
  page.drawText("PAGE", { x: A4.w - M.right - 31, y: y - 10, size: 8, font: d.bold, color: INK_SOFT });
  y -= 21;
  for (const [i, entry] of outline.entries()) {
    const size = 10;
    const text = d.wrap(entry.title, d.regular, size, CONTENT_W - 58)[0] ?? "";
    if (i % 2 === 0) page.drawRectangle({ x: M.left, y: y - 20, width: CONTENT_W, height: 20, color: TINT });
    page.drawText(text, { x: M.left + 10, y: y - 14, size, font: d.regular, color: BRAND_900 });
    const number = String(entry.page);
    page.drawText(number, { x: A4.w - M.right - 10 - d.bold.widthOfTextAtSize(number, size), y: y - 14, size, font: d.bold, color: BRAND_900 });
    const dest = d.pages[entry.page - 1];
    if (dest) {
      const link = d.doc.context.obj({ Type: "Annot", Subtype: "Link", Rect: [M.left, y - 20, A4.w - M.right, y], Border: [0, 0, 0], Dest: [dest.ref, "Fit"] });
      page.node.addAnnot(d.doc.context.register(link));
    }
    y -= 20;
  }
  if(count > 1) page.drawText("Contents " + (part+1) + " of " + count, { x: M.left, y: 70, size: 8, font: d.regular, color: INK_SOFT });
}

/* ------------------------------------------------------ summary reference */

type SummaryRow = { label: string; value: string; alert?: boolean };

/** Two-column reference table: indigo label cells, bordered value cells. */
function summaryTable(d: Doc, rows: SummaryRow[]) {
  const labelW = 148, size = 10, pad = 8, lh = 14;
  for (const row of rows) {
    const labels = d.wrap(row.label, d.bold, size, labelW - 2*pad);
    const values = d.wrap(row.value || "Not recorded", d.regular, size, CONTENT_W-labelW-2*pad);
    const count = Math.max(labels.length, values.length);
    // Long free-text observations continue on the next page rather than clipping.
    for(let start=0;start<count;) {
      d.ensure(lh+2*pad);
      const fit = Math.min(count-start,Math.max(1,Math.floor((d.y-M.bottom-2*pad)/lh)));
      const h=fit*lh+2*pad, top=d.y;
      d.page.drawRectangle({x:M.left,y:top-h,width:CONTENT_W,height:h,color:WHITE});
      d.page.drawRectangle({x:M.left,y:top-h,width:labelW,height:h,color:TINT});
      if(row.alert) d.page.drawRectangle({x:M.left,y:top-h,width:3,height:h,color:DANGER});
      for(let j=0;j<fit;j++) {
        if(labels[start+j]) d.page.drawText(labels[start+j],{x:M.left+pad,y:top-pad-size-j*lh,size,font:d.bold,color:row.alert?DANGER:BRAND_900});
        if(values[start+j]) d.page.drawText(values[start+j],{x:M.left+labelW+pad,y:top-pad-size-j*lh,size,font:d.regular,color:INK});
      }
      d.page.drawLine({start:{x:M.left,y:top-h},end:{x:A4.w-M.right,y:top-h},thickness:.45,color:RULE});
      d.y=top-h; start+=fit;
    }
  }
  d.y-=12;
}
function meterTable(d: Doc, title: string, rows: [string,string][]) {
  d.ensure(75);
  d.text(title,{size:11,font:d.bold,colour:BRAND_900,gapAfter:4});
  summaryTable(d, rows.map(([label,value])=>({label,value})));
}

const SMOKE = /smoke/i;
const CO = /carbon|(^|\W)co(\W|$)|co2?\s*alarm|monoxide/i;
const FAILED = /not respond|did not|didn'?t|fail|missing|no alarm|not working|faulty|removed/i;

function alarmRows(data: PdfReportData) {
  const find = (re: RegExp) =>
    data.rooms.flatMap((room) =>
      room.items.filter((item) => re.test(item.name)).map((item) => ({ room: room.name, item })),
    );
  const describe = (kind: string, found: ReturnType<typeof find>): SummaryRow[] => {
    if (!found.length) return [];
    const location = found.map((f) => f.room).filter((v, i, a) => a.indexOf(v) === i).join(", ");
    const notes = found
      .map((f) => [f.item.description, f.item.notes].filter(Boolean).join(" — "))
      .filter(Boolean)
      .join(" ");
    const failed = found.some(
      (f) => ALERT_GRADES.has(f.item.condition ?? "") || FAILED.test(`${f.item.notes ?? ""} ${f.item.description ?? ""}`),
    );
    return [
      { label: `${kind} location`, value: sentence(location) },
      { label: `${kind} condition`, value: sentence(notes || "Recorded present; see room entries."), alert: failed },
    ];
  };
  return [...describe("Smoke alarm", find(SMOKE)), ...describe("CO alarm", find(CO).filter((f) => !SMOKE.test(f.item.name)))];
}

function drawSummary(d: Doc, data: PdfReportData) {
  sectionHeading(d, "Inspection overview");
  const p=data.property, r=data.report;
  const description=[p.bedrooms ? p.bedrooms+" bedroom" : null,p.furnishing?.toLowerCase(),p.propertyType?.toLowerCase()??"property",p.bathrooms ? "with "+p.bathrooms+" bathroom"+(p.bathrooms===1?"":"s"):null].filter(Boolean).join(" ");
  const rows: SummaryRow[]=[
    {label:"Property address",value:cleanAddress([p.addressLine1,p.addressLine2,p.city,p.postcode])},
    {label:"Property",value:sentence(description)},
    {label:"Report reference",value:r.reference??r.id.slice(0,8).toUpperCase()},
    {label:"Inspection date",value:shortDate(r.inspectionDate)},
    {label:"Prepared by",value:r.clerkName??"In360View"},
    {label:"Landlord",value:[p.landlordName,p.landlordEmail].filter(Boolean).join(" · ")||"—"},
    {label:"Tenant",value:[p.tenantName,p.tenantEmail].filter(Boolean).join(" · ")||"—"},
    {label:"Tenant present",value:r.tenantPresent?"Yes":"No"},
    {label:"Overall condition",value:r.generalCondition?label(CONDITION_LABELS,r.generalCondition):"Not recorded",alert:ALERT_GRADES.has(r.generalCondition??"")},
    {label:"Overall cleanliness",value:r.generalCleanliness?label(CLEANLINESS_LABELS,r.generalCleanliness):"Not recorded",alert:ALERT_GRADES.has(r.generalCleanliness??"")},
  ];
  if(r.weather) rows.push({label:"Weather",value:r.weather});
  if(r.summaryNotes?.trim()) rows.push({label:"Clerk's summary",value:r.summaryNotes});
  if(r.maintenanceIssues?.trim()) rows.push({label:"Maintenance observations",value:r.maintenanceIssues,alert:true});
  if(r.tenantObservations?.trim()) rows.push({label:"Tenant observations",value:r.tenantObservations});
  summaryTable(d,rows);
  const ids = new Set(data.photos.flatMap(p=>p.itemId?[p.itemId]:[]));
  const counts=data.rooms.map(room=>splitInventoryItems(room.items,ids));
  const unassessed=counts.reduce((sum,r)=>sum+r.unassessed.length,0);
  if(unassessed) d.text(unassessed+" template entries have no item-level assessment. They are listed separately in each room; do not treat them as confirmed contents.",{size:9.5,font:d.italic,colour:INK_MID,gapAfter:10});
  d.text(reportPurpose(r.type),{size:9.5,gapAfter:6});
  d.text(REPORT_READING_NOTE,{size:9,gapAfter:8});
}

const ALARM_STATUS_LABELS: Record<string, string> = {
  working: "Working",
  not_working: "Not working",
  missing: "Missing",
  not_tested: "Not tested",
};

const ALARM_NAMES: Record<string, string> = {
  smoke: "Smoke alarm",
  co: "CO alarm",
  heat: "Heat alarm",
  gas: "Gas detector",
  fire_blanket: "Fire blanket",
  fire_extinguisher: "Fire extinguisher",
  other: "Safety item",
};

function alarmName(type: string) {
  return ALARM_NAMES[type] ?? type.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

function meterName(type: string) {
  return type.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

/* ------------------------------------------------------------------ rooms */

type GridImage = { image: PDFImage | null; caption: string; sub?: string | null; url?: string | null; recordedAt?: Date | null };

function drawEvidenceImage(d: Doc,image: PDFImage|null,x:number,y:number,width:number,height:number) {
  if(image) {d.page.drawImage(image,{x,y,width,height});return;}
  d.page.drawRectangle({x,y,width,height,color:TINT,borderColor:RULE,borderWidth:0.7});
  const label="Image unavailable";
  d.page.drawText(label,{x:x+(width-d.bold.widthOfTextAtSize(label,9))/2,y:y+height/2-4,size:9,font:d.bold,color:INK_SOFT});
}

/** Evidence images are contained, not cropped. Wrap captions inside their own cells. */
function drawPhotoPairs(d: Doc, images: GridImage[]) {
  const gap=16, cellW=(CONTENT_W-gap)/2, maxH=210;
  for(let i=0;i<images.length;i+=2) {
    const pair=images.slice(i,i+2).map(p=>{
      const size=p.image ? p.image.scaleToFit(cellW-12,maxH) : { width:cellW-12,height:76 };
      const captions=d.wrap(p.caption+(p.url?" · View photo":""),d.bold,9,cellW-12);
      const sub=d.wrap([p.sub,p.recordedAt?"Recorded "+ukDateTime(p.recordedAt):null,!p.image?"Image unavailable in this export; verify the original record.":null].filter(Boolean).join(" · "),d.regular,8,cellW-12);
      return {...p,...size,captions,sub};
    });
    const rowH=Math.max(...pair.map(p=>p.height+p.captions.length*12+p.sub.length*11))+18;
    // Captions can be arbitrarily long: draw the full text in a flowing block
    // after the image instead of allowing a row taller than a page.
    if(rowH>A4.h-M.top-M.bottom) {
      for(const p of pair){
        d.ensure(p.height+30);
        const x=(A4.w-p.width)/2,y=d.y-p.height;
        drawEvidenceImage(d,p.image,x,y,p.width,p.height);
        if(p.url)drawLink(d,p.url,{x,y,width:p.width,height:p.height});
        d.y=y-8;
        d.text(p.caption,{size:9,font:d.bold,gapAfter:3});
        d.text([p.sub,p.recordedAt?"Recorded "+ukDateTime(p.recordedAt):null,!p.image?"Image unavailable in this export; verify the original record.":null].filter(Boolean).join(" · "),{size:8,gapAfter:12});
      }
      continue;
    }
    d.ensure(rowH+4);
    const top=d.y;
    pair.forEach((p,n)=>{
      const left=M.left+n*(cellW+gap),x=left+(cellW-p.width)/2,y=top-6-p.height;
      drawEvidenceImage(d,p.image,x,y,p.width,p.height);
      if(p.url)drawLink(d,p.url,{x:left,y:y-14-p.captions.length*12,width:cellW,height:p.height+14+p.captions.length*12});
      let cy=y-13;
      for(const line of p.captions){d.page.drawText(line,{x:left+6,y:cy,size:9,font:d.bold,color:BRAND_900});cy-=12;}
      for(const line of p.sub){d.page.drawText(line,{x:left+6,y:cy,size:8,font:d.regular,color:INK_SOFT});cy-=11;}
    });
    d.y=top-rowH-4;
  }
}

/** One title per item, with independent recorded ratings and linked evidence references. */
function itemEntry(d: Doc, number: string, item: PdfReportData["rooms"][number]["items"][number], previous: PdfReportData["previousItems"][string] | undefined, isCheckOut: boolean, evidence: string[]) {
  d.ensure(73);
  d.text(number+"  "+item.name,{size:11,font:d.bold,colour:BRAND_900,gapAfter:3});
  const grades = [
    {text:"Condition: ",colour:INK_SOFT},
    {text:item.condition?label(CONDITION_LABELS,item.condition):"Not recorded",font:d.bold,colour:STATUS_COLOURS[item.condition??""]??INK_SOFT},
    {text:"   Cleanliness: ",colour:INK_SOFT},
    {text:item.cleanliness?label(CLEANLINESS_LABELS,item.cleanliness):"Not recorded",font:d.bold,colour:STATUS_COLOURS[item.cleanliness??""]??INK_SOFT},
  ];
  d.rich(grades,{size:9,gapAfter:4});
  if(item.quantity>1) d.text("Quantity: "+item.quantity,{size:9,gapAfter:3});
  const description=distinctDescription(item);
  if(description) d.text(description,{size:10,gapAfter:4});
  if(item.notes?.trim()) d.text("Observation: "+item.notes,{size:10,colour:INK,gapAfter:4});
  if(isCheckOut){
    if(item.changeStatus) d.text("Recorded change: "+label(CHANGE_STATUS_LABELS,item.changeStatus),{size:9,font:d.bold,gapAfter:4});
    if(previous) {
      const prev=[previous.condition?"Condition: "+label(CONDITION_LABELS,previous.condition):"Condition not recorded",previous.cleanliness?"Cleanliness: "+label(CLEANLINESS_LABELS,previous.cleanliness):"Cleanliness not recorded",previous.description].filter(Boolean).join(" · ");
      d.text("Earlier inspection: "+prev,{size:9,colour:INK_SOFT,gapAfter:4});
    } else d.text("Earlier item comparison: not available.",{size:9,colour:INK_SOFT,gapAfter:4});
  }
  if(evidence.length) d.text("Photo evidence: "+evidence.join(", "),{size:8.5,colour:BRAND_900,gapAfter:4});
  d.ensure(5);
  d.page.drawLine({start:{x:M.left,y:d.y},end:{x:A4.w-M.right,y:d.y},thickness:.45,color:RULE});
  d.y-=8;
}

/* ------------------------------------------------------------- signatures */

async function drawSignatures(d: Doc, data: PdfReportData, doc: PDFDocument, readObject: typeof getObjectBytes) {
  sectionHeading(d,"Declaration & signatures",{space:100});
  d.text(SIGNATURE_GUIDE,{size:9.5,gapAfter:10});
  if(!data.signatures.length) d.text("No signatures recorded.",{size:10,font:d.bold,gapAfter:10});
  for(const sig of data.signatures) {
    d.ensure(100);
    d.text((ROLE_LABELS[sig.signerRole]??sig.signerRole)+" — "+sig.signerName,{size:11,font:d.bold,colour:BRAND_900,gapAfter:4});
    d.text([sig.signerEmail,"Signed "+ukDateTime(sig.signedAt)].filter(Boolean).join(" · "),{size:9,gapAfter:6});
    if(sig.statement) d.text(sig.statement,{size:9,gapAfter:6});
    const bytes=await readObject(sig.storageKey);
    const image=bytes?await embedPhoto(doc,bytes,"image/png"):null;
    if(!image) {
      if((data.finalReview||data.strictSignatures) && ["clerk","tenant"].includes(sig.signerRole))throw new Error("A required signature image is unavailable. Do not send an incomplete final report.");
      d.text("Signature image unavailable in this export. The signing record above is retained; verify the original signature before relying on it.",{size:9,font:d.bold,colour:DANGER,gapAfter:12});
    } else {
      const size=image.scaleToFit(180,60);
      d.ensure(size.height+12);
      d.page.drawImage(image,{x:M.left,y:d.y-size.height,...size});
      d.y-=size.height+10;
    }
  }
  const signedRoles=new Set(data.signatures.map(s=>s.signerRole));
  const pending=data.report.type==="mid_term"?[]:(data.report.type==="inventory_only"?["clerk"]:["clerk","tenant"]).filter(role=>!signedRoles.has(role)).map(role=>ROLE_LABELS[role]);
  if(data.report.type==="mid_term") d.text("Tenant signature is optional and records attendance only; it is not a requirement for issuing this inspection.",{size:9,colour:INK_SOFT,gapAfter:7});
  if(data.report.type==="inventory_only") d.text("Standalone inventory only. No tenant check-in or tenant agreement is implied; the clerk signs the recorded observations.",{size:9,colour:INK_SOFT,gapAfter:7});
  if(data.clerkCopy) d.text("Clerk-signed copy issued without tenant signature. No tenant agreement is implied.",{size:10,font:d.bold,gapAfter:8});
  if(pending.length) d.text("No signature recorded for: "+pending.join(", ")+".",{size:9,colour:INK_SOFT,gapAfter:7});
  if(data.tenantReview) d.text(data.finalReview?"Final review completed. Both required signatures are recorded.":"Tenant response locked on submission. Staff review is "+(data.tenantReview.groups.some(g=>!g.history.length)?"in progress.":"complete; awaiting final issue."),{size:9,font:d.bold,colour:BRAND_900,gapAfter:8});
  else d.text(data.report.lockedAt?"Finalised and locked "+ukDateTime(data.report.lockedAt):"Not finalised; the report is not locked.",{size:9,font:d.bold,colour:BRAND_900,gapAfter:8});
}

/* ------------------------------------------------------------------ build */

export class IncompletePdfEvidence extends Error {
  constructor(public readonly references: string[]) {
    super("Photo evidence is unavailable");
    this.name = "IncompletePdfEvidence";
  }
}

/** Use accelerated decoding when available, without making the PDF depend on a native binary. */
let sharpModule: Promise<typeof import("sharp")["default"] | null> | undefined;
async function encodeMidTermPhoto(bytes: Uint8Array, maxSide: number, quality: number, maxBytes: number) {
  sharpModule ??= import("sharp").then(module => module.default).catch(() => null);
  const sharp = await sharpModule;
  if (sharp) {
    const input = sharp(bytes, {limitInputPixels:40_000_000, failOn:"error"});
    for (const [scale, q] of [[1,quality],[.76,quality-10],[.55,quality-18],[.36,40],[.22,38]]) {
      const side = Math.round(maxSide*scale);
      const result = await input.clone().autoOrient().resize(side,side,{fit:"inside",withoutEnlargement:true})
        .flatten({background:"#ffffff"}).jpeg({quality:q,mozjpeg:true}).toBuffer().catch(() => null);
      if (!result) break;
      if (result.length <= maxBytes) return result;
    }
  }
  return cleanTenantImage(Buffer.from(bytes),"photo",{maxSide,quality,maxBytes});
}

export async function buildReportPdf(data: PdfReportData, readObject: typeof getObjectBytes = getObjectBytes, requireCompleteEvidence = false): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`${REPORT_TYPE_LABELS[data.report.type as ReportType] ?? "Report"} — ${data.property.addressLine1}`);
  doc.setAuthor("In360View");
  doc.setCreator("In360View");
  doc.setProducer("In360View");
  doc.setSubject("Property inventory and schedule of condition");

  const d = new Doc(doc, {
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    italic: await doc.embedFont(StandardFonts.HelveticaOblique),
  });

  const logo = data.logoBytes ? await embedPhoto(doc, data.logoBytes, "image/png") : null;
  const midTerm = data.report.type === "mid_term";
  // Keep original evidence in storage. Embed only display-sized derivatives in the PDF.
  // Allocate an approximately 6 MB image budget, leaving headroom for text, branding and signatures.
  const evidenceCount=data.photos.length+(data.tenantReview?.groups.reduce((n,g)=>n+g.photos.length,0)??0)+1;
  const photoBudget=Math.min(110_000,Math.floor(5_500_000/Math.max(1,evidenceCount)));
  const displayImage=async(bytes:Uint8Array,budget=photoBudget)=>{
    const maxSide=budget===250_000?1800:1100,quality=budget===250_000?83:72;
    try {
      const jpeg = midTerm ? await encodeMidTermPhoto(bytes,maxSide,quality,budget)
        : await cleanTenantImage(Buffer.from(bytes),"photo",{maxSide,quality,maxBytes:budget});
      return await doc.embedJpg(jpeg);
    } catch { return null; }
  };
  const missing = new Set<string>();
  let recoveredFromThumbnail = 0;
  const renderStoredPhoto = async (photo: {storageKey:string;thumbKey?:string|null}, budget=photoBudget) => {
    const keys = [...new Set([photo.storageKey, photo.thumbKey].filter((key): key is string => Boolean(key)))];
    const read = (key: string) => readObject(key,midTerm ? AbortSignal.timeout(6500) : undefined).catch(() => null);
    const unreadable = new Set<string>();
    for (const key of keys) {
      const bytes = await read(key);
      if (!bytes?.length) { unreadable.add(key); continue; }
      const image = await displayImage(bytes,budget);
      if (image) { if (key !== photo.storageKey) recoveredFromThumbnail++; return image; }
    }
    // Retry a failed storage read once; don't repeatedly decode the same bad bytes.
    if (midTerm && unreadable.size) {
      await new Promise(resolve => setTimeout(resolve,100));
      for (const key of unreadable) {
        const bytes = await read(key);
        const image = bytes?.length ? await displayImage(bytes,budget) : null;
        if (image) { if (key !== photo.storageKey) recoveredFromThumbnail++; return image; }
      }
    }
    return null;
  };
  if (data.customLogo && !logo) throw new Error("The report logo could not be embedded. Please re-upload the logo in Account.");

  /* Cover photograph: the uploaded front elevation wins over a guess. */
  const roomNameById = (roomId: string) => data.rooms.find((r) => r.id === roomId)?.name;
  const coverChoice = data.property.frontPhotoKey
    ? { storageKey: data.property.frontPhotoKey, thumbKey: data.property.frontPhotoThumbKey }
    : midTerm ? null : pickCoverPhoto(data.photos, roomNameById);
  const cover = coverChoice ? await renderStoredPhoto(coverChoice,midTerm?250_000:photoBudget) : null;
  if (requireCompleteEvidence && coverChoice && !cover) missing.add("cover");

  d.newPage();
  await drawCover(d, data, { cover, logo });
  if(data.galleryUrl&&data.property.frontPhotoKey){const link=galleryImageLink(data.galleryUrl,"cover")!;if(cover)drawLink(d,link,{x:0,y:A4.h-(midTerm?485:535),width:A4.w,height:midTerm?485:535});else {d.page.drawText("View cover photograph",{x:M.left,y:A4.h-65,size:10,font:d.bold,color:BRAND});drawLink(d,link,{x:M.left,y:A4.h-70,width:160,height:18});}}
  // Every report type has a dedicated cover; content starts on page two.
  d.newPage();

  const checklist = data.report.type === "mid_term" && data.rooms.some(room => room.roomType === checklistRoomType);
  let contentsIndex: number | undefined;
  if (midTerm) {
    if (!checklist) drawSummary(d, data);
    else {
      sectionHeading(d,"Inspection details");
      summaryTable(d,[
        {label:"Property address",value:cleanAddress([data.property.addressLine1,data.property.addressLine2,data.property.city,data.property.postcode])},
        {label:"Report reference",value:data.report.reference??data.report.id.slice(0,8).toUpperCase()},
        {label:"Inspection date",value:shortDate(data.report.inspectionDate)},
        {label:"Prepared by",value:data.report.clerkName??"In360View"},
        {label:"Tenant present",value:data.report.tenantPresent?"Yes":"No"},
      ]);
    }
  } else {
    drawSummary(d,data);
    d.text("Photo references identify the evidence associated with each entry.",{size:9,colour:INK_SOFT,gapAfter:5});
    contentsIndex=d.pages.length;
    d.newPage();
  }
  if(data.galleryUrl){d.ensure(54);const y=d.y;d.text("View private photo gallery — browse by room or select any linked photograph.",{size:10,font:d.bold,colour:BRAND,gapAfter:5});drawLink(d,data.galleryUrl,{x:M.left,y:d.y,width:CONTENT_W,height:y-d.y});d.text("Links allow anyone holding this report to view its stored evidence. Share only with authorised recipients; access is subject to revocation and retention.",{size:8.5,colour:INK_SOFT,gapAfter:8});}
  /* Rooms */
  const isCheckOut = data.report.type === "check_out";
  const MAX_PHOTOS = 700;
  const cache = new Map<string, Promise<PDFImage|null>>();
  const loadImage = (photo: PdfPhoto) => {
    const key=JSON.stringify([photo.storageKey,photo.thumbKey]);
    let pending=cache.get(key);
    if (!pending) {
      pending=renderStoredPhoto(photo);
      cache.set(key,pending);
    }
    return pending;
  };
  if (new Set(data.photos.map(p=>p.storageKey)).size > MAX_PHOTOS) {
    throw new Error("This report exceeds the 700-image PDF limit. Export cannot silently omit evidence.");
  }
  const renderGroup = async (rows: {photo:PdfPhoto; caption:string; sub?:string|null}[]) => {
    const images: GridImage[] = [];
    // Small batches bound both memory and simultaneous requests; Promise.all preserves exhibit order.
    const count = midTerm ? 4 : 1;
    for (let start=0; start<rows.length; start+=count) {
      images.push(...await Promise.all(rows.slice(start,start+count).map(async ({photo,caption,sub})=>{
        const image=await loadImage(photo);
        if (!image) missing.add(caption);
        return {image,caption,sub:sub??null,recordedAt:photo.createdAt,url:galleryImageLink(data.galleryUrl,photo.id)};
      })));
    }
    return images;
  };

  /* Photographs of meters, keys and alarms, right after the summary. */
  const sections: { title: string; photos: PdfPhoto[] }[] = [
    ...data.meters.map((m) => ({
      title: `${meterName(m.meterType)} meter`,
      photos: data.photos.filter((p) => m.id && p.meterId === m.id),
    })),
    ...data.keys.map((k) => ({
      title: `Keys - ${k.description}`,
      photos: data.photos.filter((p) => k.id && p.keyId === k.id),
    })),
    ...(data.alarms ?? []).map((a) => ({
      title: alarmName(a.alarmType),
      photos: data.photos.filter((p) => p.alarmId === a.id),
    })),
  ].filter((section) => section.photos.length);
  if (!checklist || sections.length) {
    sectionHeading(d,"Keys, meters & alarms",{space:100});
    if(data.keys.length) summaryTable(d,data.keys.map(k=>({label:"Keys",value:k.quantity+" recorded · "+k.description+(k.notes?" · "+k.notes:"")})));
    if(data.meters.length) for(const m of data.meters) meterTable(d,meterName(m.meterType)+" meter",[
      ["Reading",m.reading||"Not recorded"],["Serial number",m.serialNumber||"Not recorded"],["Location",m.location||"Not recorded"]
    ]);
    if(data.alarms?.length) summaryTable(d,data.alarms.map(a=>({label:alarmName(a.alarmType),value:[ALARM_STATUS_LABELS[a.status??""]??"Not recorded",a.location,a.notes].filter(Boolean).join(" · "),alert:a.status==="not_working"||a.status==="missing"})));
    if(!data.keys.length&&!data.meters.length&&!data.alarms?.length) d.text("No keys, meter readings or alarm checks recorded in these fields.",{size:9,gapAfter:8});
    const rows=sections.flatMap(section=>section.photos.map(photo=>({photo,sub:[section.title,photo.caption].filter(Boolean).join(" · ")})));
    drawPhotoPairs(d,await renderGroup(rows.map((row,index)=>({...row,caption:"E"+String(index+1).padStart(2,"0")}))));
  }

  const itemPhotoIds=new Set(data.photos.flatMap(p=>p.itemId?[p.itemId]:[]));
  for(const [roomIndex,room] of data.rooms.entries()) {
    d.y-=5;
    const roomNumber=String(roomIndex+1).padStart(2,"0");
    if(checklist){
      d.ensure(64);
      if(room.name==="Reception Rooms & Bedrooms") d.text("4. INTERIOR CONDITION",{size:13,font:d.bold,gapAfter:5});
      d.text(room.name,{size:12,font:d.bold,gapAfter:5});
    } else {
      sectionHeading(d,roomNumber+" / "+room.name,{space:100});
      d.text("Room assessment: "+(room.condition?label(CONDITION_LABELS,room.condition):"Condition not recorded")+" · "+(room.cleanliness?label(CLEANLINESS_LABELS,room.cleanliness):"Cleanliness not recorded"),{size:9.5,font:d.bold,colour:BRAND_900,gapAfter:6});
    }
    if(room.notes?.trim()) d.text(room.notes,{size:10,gapAfter:8});
    const split=splitInventoryItems(room.items,itemPhotoIds);
    const listed=checklist?room.items:split.recorded;
    const roomPhotos=data.photos.filter(p=>p.itemId?room.items.some(i=>i.id===p.itemId):p.roomId===room.id&&!p.meterId&&!p.keyId&&!p.alarmId);
    const refs=new Map(roomPhotos.map((p,i)=>[p.id,roomNumber+"-P"+String(i+1).padStart(2,"0")]));
    const itemRefs=new Map(room.items.map((item,i)=>[item.id,roomNumber+"."+String(i+1).padStart(2,"0")]));
    for(const item of listed){
      if(room.roomType===checklistRoomType){
        const answer=item.name==="Repairs Needed"?item.notes:item.description;
        d.text(item.name+": "+(answer||"Not recorded"),{size:10,gapAfter:4});
        if(item.description==="Observed"&&item.notes&&item.name!=="Repairs Needed") d.text("Details: "+item.notes,{size:9,gapAfter:4});
        continue;
      }
      itemEntry(d,itemRefs.get(item.id)!,item,item.previousItemId?data.previousItems[item.previousItemId]:undefined,isCheckOut,roomPhotos.filter(p=>p.itemId===item.id).map(p=>refs.get(p.id)!));
    }
    if(!checklist&&split.unassessed.length){
      d.ensure(48);
      d.text("Unassessed template entries ("+split.unassessed.length+")",{size:9.5,font:d.bold,colour:INK_SOFT,gapAfter:4});
      d.text(split.unassessed.map(i=>itemRefs.get(i.id)+" "+i.name).join(" · "),{size:9,colour:INK_SOFT,gapAfter:9});
    }
    if(!listed.length&&!split.unassessed.length) d.text("No item entries recorded.",{size:9,gapAfter:8});
    if(roomPhotos.length){
      const images=await renderGroup(roomPhotos.map(photo=>({photo,caption:refs.get(photo.id)!,
        sub:[photo.itemId?"Item "+itemRefs.get(photo.itemId):room.name+" overview",photo.caption].filter(Boolean).join(" · ")})));
      d.ensure(40+Math.min(210,images[0]?.image?.scaleToFit((CONTENT_W-16)/2-12,210).height??0));
      d.text(room.name+" — photographic evidence",{size:10,font:d.bold,colour:BRAND_900,gapAfter:6});
      drawPhotoPairs(d,images);
    }
  }

  /* Unattached photographs */
  // Include orphaned evidence instead of silently dropping references to removed items.
  const linkedRooms=new Set(data.rooms.map(r=>r.id));
  const linkedItems=new Set(data.rooms.flatMap(r=>r.items.map(i=>i.id)));
  const linkedServices=new Set(sections.flatMap(s=>s.photos.map(p=>p.id)));
  const loose = data.photos.filter(p=>!linkedServices.has(p.id) && !(p.itemId?linkedItems.has(p.itemId):p.roomId&&linkedRooms.has(p.roomId)&&!p.meterId&&!p.keyId&&!p.alarmId));
  if (loose.length) {
    sectionHeading(d, "Additional photographs");
    drawPhotoPairs(d,await renderGroup(loose.map((photo,index)=>({photo,caption:"A"+(index+1),sub:photo.caption}))));
  }

  if (midTerm && (missing.size || recoveredFromThumbnail)) console.info("PDF_EVIDENCE_FETCH",{unavailable:missing.size,thumbnailFallbacks:recoveredFromThumbnail});
  if (requireCompleteEvidence && missing.size) throw new IncompletePdfEvidence([...missing]);

  if(data.tenantReview){
    const review=data.tenantReview;
    sectionHeading(d,"Tenant feedback & review",{space:100});
    d.text("Tenant response: "+(review.approval==="approved"?"Approved without additional observations":review.approval==="with_observations"?"Signed with observations":"Signed response"),{size:10,font:d.bold,gapAfter:6});
    d.text("Submitted "+ukDateTime(new Date(review.submittedAt!))+". Tenant evidence and staff decisions are recorded separately from the original inspection.",{size:9,gapAfter:8});
    if(!review.groups.length)d.text("No additional comments or photographs submitted.",{size:10,gapAfter:9});
    for(const g of review.groups){
      d.ensure(70);
      d.text(g.label,{size:11,font:d.bold,colour:BRAND_900,gapAfter:5});
      for(const comment of g.comments)d.text("Tenant observation: "+comment,{size:10,gapAfter:4});
      const images:GridImage[]=[];
      for(const p of g.photos){
        const bytes=p.storageKey?await readObject(p.storageKey):null;
        const image=bytes?await displayImage(bytes):null;
        if(data.finalReview&&!image)throw new Error("A tenant photograph is unavailable. The final report has not been issued.");
        images.push({image,caption:"Tenant evidence",sub:p.caption||null,url:galleryImageLink(data.galleryUrl,"tenant-"+p.assetId)});
      }
      drawPhotoPairs(d,images);
      if(!g.history.length)d.text("Staff decision: awaiting review",{size:9,font:d.bold,gapAfter:8});
      for(const decision of g.history){
        d.text("Staff decision: "+(decision.decision==="accepted"?"Accepted":"Not accepted")+" — "+decision.reviewer+" · "+ukDateTime(new Date(decision.at)),{size:9,font:d.bold,gapAfter:4});
        if(decision.comment)d.text(decision.comment,{size:10,gapAfter:6});
      }
    }
    d.text("Reviewed snapshot reference (SHA-256): "+review.snapshotHash,{size:8,colour:INK_SOFT,gapAfter:10});
    d.newPage();
  }
  if (!midTerm || data.signatures.length || data.tenantReview) await drawSignatures(d, data, doc, readObject);

  d.newPage();
  drawFrontMatter(d,data.report.type);
  if(contentsIndex!==undefined){
    const count=Math.max(1,Math.ceil(d.outline.length/CONTENTS_ROWS));
    for(const entry of d.outline) if(entry.page>contentsIndex) entry.page+=count;
    for(let i=0;i<count;i++){
      const page=doc.insertPage(contentsIndex+i,[A4.w,A4.h]);
      d.pages.splice(contentsIndex+i,0,page);
    }
    for(let i=0;i<count;i++) drawContentsPage(d,d.pages[contentsIndex+i],d.outline.slice(i*CONTENTS_ROWS,(i+1)*CONTENTS_ROWS),i,count);
  }
  if (midTerm) {
    d.pages.forEach((page, index) => {
      if (index === 0) return;
      if(logo){const size=logo.scaleToFit(100,28);page.drawImage(logo,{x:M.left,y:26-size.height/2,...size});}else page.drawText("In360View",{x:M.left,y:23,size:9,font:d.bold,color:BRAND});
      const label = `Page ${index + 1} of ${d.pages.length}`;
      page.drawText(label, { x: A4.w - M.right - d.regular.widthOfTextAtSize(label, 8), y: 26, size: 8, font: d.regular, color: INK_SOFT });
    });
  } else {
    drawFrames(d, data, logo);
  }
  return doc.save();
}
