import {photoCaptureLabel} from "../../shared/photo-capture-time";
import type { ReportTemplateConfig } from "../../shared/report-template";
import { CHECK_IN_TITLE_PATH, CHECK_IN_TITLE_UNITS } from "./check-in-title";
import { mapPdfWork } from "./pdf-work-queue";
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
  INVENTORY_CARE_GUIDANCE,
  INVENTORY_TENANCY_GUIDANCE,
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

// Match the inspection screen’s light-mode rating tints. Keep the label
// visible so grayscale printing never relies on colour alone.
const ratingColour=(value:number)=>rgb((value>>16)/255,((value>>8)&255)/255,(value&255)/255);
const RATING_TINTS = {
  positive: { fill: ratingColour(0xe2f4e9), ink: ratingColour(0x185844) },
  caution: { fill: ratingColour(0xfff0ce), ink: ratingColour(0x764600) },
  negative: { fill: ratingColour(0xfae8ec), ink: ratingColour(0x912840) },
  neutral: { fill: ratingColour(0xf2f3f5), ink: ratingColour(0x505361) },
};
const RATING_TONES: Partial<Record<string, keyof typeof RATING_TINTS>> = {
  excellent:"positive", good:"positive", clean:"positive", generally_clean:"positive",
  fair:"caution", poor:"negative", damaged:"negative", very_poor:"negative", na:"neutral",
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
  /** Legacy fixtures may supply upload time; it is never used as evidence time. */
  createdAt?: Date | null;
  captureTime?: string | null;
  storageKey: string;
  thumbKey: string | null;
};

export type PdfReportData = {
  /** Set only by the public fictional fixtures, never from a report record. */
  illustratedSample?: boolean;
  reportTemplate?: ReportTemplateConfig;
  report: {
    id: string;
    type: string;
    status: string;
    reference: string | null;
    inspectionDate: Date;
    clerkName: string | null;
    clerkEmail: string | null;
    tenantPresent: boolean;
    tenancyStartDate?: string | null;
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
    notes?: string | null;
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
  /** Default wordmark alongside optional customer branding on the Inventory and Check-In covers. */
  brandLogoBytes?: Uint8Array | null;
  tenantReview?: SubmittedTenantReview;
  finalReview?: boolean;
  strictSignatures?: boolean;
  clerkCopy?: boolean;
  tenantDeadlineAt?: string;
  galleryUrl?: string | null;
  /** Optional summaries explicitly selected and confirmed by the inspecting clerk. */
  keyFindings?: readonly {roomId:string; text:string}[];
};

/* -------------------------------------------------------------- utilities */

const A4 = { w: 595.28, h: 841.89 };
const M = { left: 44, right: 44, top: 88, bottom: 66 };
const CONTENT_W = A4.w - M.left - M.right;

const ukDate = (d: Date) =>
  new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "long", year: "numeric" }).format(d);
const shortDate = (d: Date) =>
  new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" }).format(d);
const coverDate = (d: Date) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" }).format(d);
const usesInventoryLayout = (data: PdfReportData) => data.report.type === "check_in" || data.report.type === "inventory_only";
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
type OutlineEntry = { title: string; page: number; roomId?: string };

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
  display?: PDFFont;
  compactCheckIn = false;
  templateInk?:ReturnType<typeof rgb>;
  measuring = false;
  deepest = 0;
  onContinuation?: () => void;

  measure(draw: (target: Doc) => void) {
    const metric=new Doc(this.doc,{regular:this.regular,bold:this.bold,italic:this.italic});
    metric.compactCheckIn=this.compactCheckIn;
    metric.templateInk=this.templateInk;
    metric.display=this.display;
    metric.measuring=true;
    const noop=()=>{};
    metric.page={drawRectangle:noop,drawText:noop,drawLine:noop,drawImage:noop} as unknown as PDFPage;
    draw(metric);
    return {used:-metric.y,required:Math.max(-metric.y,metric.deepest)};
  }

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
    if(this.measuring){this.deepest=Math.max(this.deepest,space-this.y);return;}
    if (this.y - space < M.bottom) {
      this.newPage();
      this.onContinuation?.();
    }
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

/** Trim upload padding for display only. Keep original artwork in storage. */
async function embedReportWordmark(doc:PDFDocument,bytes:Uint8Array,fallback:PDFImage|null){
  try{
    const sharp=await (sharpModule??=import("sharp").then(module=>module.default).catch(()=>null));
    if(!sharp)return fallback;
    const {data,info}=await sharp(bytes,{limitInputPixels:16_000_000}).rotate()
      .resize({width:1200,height:450,fit:"inside",withoutEnlargement:true}).toColourspace("srgb").ensureAlpha().raw().toBuffer({resolveWithObject:true});
    let l=info.width,t=info.height,r=-1,b=-1;
    for(let y=0;y<info.height;y++)for(let x=0;x<info.width;x++){
      const i=(y*info.width+x)*4;
      if(data[i+3]<24 || Math.min(data[i],data[i+1],data[i+2])>=245)continue;
      l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);b=Math.max(b,y);
    }
    if(r<l||b<t)return fallback;
    const pad=3;
    const left=Math.max(0,l-pad),top=Math.max(0,t-pad);
    const width=Math.min(info.width-1,r+pad)-left+1,height=Math.min(info.height-1,b+pad)-top+1;
    if(width/info.width>.92&&height/info.height>.92)return fallback;
    const png=await sharp(data,{raw:{width:info.width,height:info.height,channels:4}}).extract({left,top,width,height}).png().toBuffer();
    return await doc.embedPng(png);
  }catch{return fallback;}
}

/**
 * Turns a rectangle on the page into a clickable link. pdf-lib has no helper
 * for link annotations, so the annotation dictionary is built by hand.
 */
function drawLink(d: Doc, url: string, rect: { x: number; y: number; width: number; height: number }) {
  if(d.measuring)return;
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
function sectionHeading(d: Doc, title: string, opts: { outline?: boolean; right?: Segment[]; space?: number; roomId?: string } = {}) {
  d.ensure(opts.space ?? 60);
  if (opts.outline !== false) d.outline.push({ title, page: d.pageNumber, roomId:opts.roomId });
  if(d.display) {
    if(d.compactCheckIn) d.page.drawRectangle({x:M.left,y:d.y-21,width:3,height:18,color:d.templateInk??rgb(.05,.60,.67)});
    d.text(title,{x:d.compactCheckIn?M.left+11:M.left,width:d.compactCheckIn?CONTENT_W-11:CONTENT_W,size:d.compactCheckIn?17:19,font:d.display,colour:d.templateInk??BRAND_900,gapAfter:5});
    d.page.drawLine({start:{x:M.left,y:d.y},end:{x:A4.w-M.right,y:d.y},thickness:0.65,color:RULE});
    d.y-=11;
    return;
  }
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

/** Postal ordering on the cover, independent of the single-line address used elsewhere.
 * Older records can store a comma-separated address or a postcode in a street field.
 * Do not infer missing towns or change the recorded property data.
 */
function coverAddressParts(property: PdfReportData["property"]) {
  const split = (value: string | null | undefined) =>
    (value ?? "").split(/[,\r\n]+/).map(part => cleanAddress([part])).filter(Boolean);
  const city = split(property.city);
  const parts = [...split(property.addressLine1), ...split(property.addressLine2)].filter(part => !city.some(c => c.toLowerCase() === part.toLowerCase())).concat(city);
  const postcodePattern = /(?:^|[\s,])((?:GIR\s*0AA|[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}))$/i;
  let postcode = cleanAddress([property.postcode]);
  const formatPostcode = (value: string) => value.toUpperCase().replace(/\s+/g, "").replace(/(.+)(\d[A-Z]{2})$/, "$1 $2");
  if (postcode && postcodePattern.test(postcode)) postcode = formatPostcode(postcode);
  // Remove a repeated postcode from the end of any stored address component.
  // A different postcode is retained as recorded rather than silently discarded.
  const rows = parts.map(part => {
    const match = part.match(postcodePattern);
    if (!match) return part;
    const found = formatPostcode(match[1]);
    if (!postcode) postcode = found;
    return found === postcode ? part.slice(0, match.index).trim() : part;
  }).filter(Boolean).filter((part, i, all) =>
    all.findIndex(other => other.toLowerCase() === part.toLowerCase()) === i);
  return { rows, postcode };
}

/** Fit each address component separately; in particular, keep the postcode atomic. */
function fitCoverAddress(d: Doc, property: PdfReportData["property"], font: PDFFont, width: number, height: number, maxSize: number, preferSingleLine = false) {
  const {rows, postcode} = coverAddressParts(property);
  let size = Math.min(maxSize, postcode ? width / Math.max(1, font.widthOfTextAtSize(pdfText(font, postcode), 1)) : maxSize);
  if (preferSingleLine && rows.length) {
    const widest = Math.max(...rows.map(row => font.widthOfTextAtSize(pdfText(font,row),1)));
    size = Math.min(size, Math.max(14,width*.94/Math.max(1,widest)));
  }
  const layout = () => [...rows.flatMap(row => d.wrap(row, font, size, width)), ...(postcode ? [postcode] : [])];
  let lines = layout();
  while (size * (1 + 1.25 * Math.max(0, lines.length-1)) > height && size > 1) {
    size = Math.max(1, size - .5);
    lines = layout();
  }
  return { lines, size, step: size * 1.25 };
}

/** Quiet, vector-only orbital linework, fading toward the centre of the cover.
 * Clip to its decorative area so it cannot cross into the photographs or footer.
 */
function coverAddressPattern(page: PDFPage, box: {x:number;y:number;w:number;h:number}) {
  page.pushOperators(pushGraphicsState(),moveTo(box.x,box.y),lineTo(box.x+box.w,box.y),
    lineTo(box.x+box.w,box.y+box.h),lineTo(box.x,box.y+box.h),closePath(),clip(),endPath());
  const scale=Math.min(box.h,box.w)*.11;
  for(let i=0;i<7;i++){
    page.drawCircle({x:box.x+box.w+scale*.6,y:box.y-scale*.3,size:scale*(1.4+i*.82),
      borderColor:BRAND_500,borderWidth:.75,borderOpacity:.145-i*.016});
  }
  // A smaller secondary orbit adds depth without distracting from the address.
  page.drawCircle({x:box.x+box.w+scale*2.3,y:box.y+scale*1.3,size:scale*5.2,
    borderColor:rgb(.071,.675,.776),borderWidth:.7,borderOpacity:.075});
  page.pushOperators(popGraphicsState());
}

const WIDE_COVER_PHOTO={x:M.left,y:174,w:CONTENT_W,h:356};
const hasWideCover = (type: string) => type === "check_in" || type === "check_out" || type === "inventory_only";
/** The commissioning party comes from the recorded landlord/agency field.
 * The inspector's identity is independently recorded in the body/declaration. */
function coverRecipient(data:PdfReportData) {
  return data.property.landlordName?.trim().replace(/\s+/g," ") || "Not recorded";
}
function coverFactLines(d:Doc,value:string,font:PDFFont,width:number,maxSize:number,minSize:number,rows=3){
  let size=maxSize;
  while(size>minSize&&d.wrap(value,font,size,width).length>rows) size--;
  const lines=d.wrap(value,font,size,width),visible=lines.slice(0,rows);
  if(lines.length>rows){
    let last=visible[rows-1];
    while(last&&font.widthOfTextAtSize(last+"…",size)>width)last=last.slice(0,-1).trimEnd();
    visible[rows-1]=last+"…";
  }
  return {lines:visible,size};
}
/** Shared cover box: visibly bigger than the running header, without overlapping the reference. */
function coverWordmark(page:PDFPage, image:PDFImage, x:number, centerY:number){
  const size=image.scaleToFit(154,39);
  page.drawImage(image,{x,y:centerY-size.height/2,...size});
}

async function drawWideInventoryCover(d: Doc, data: PdfReportData, cover: PDFImage | null, logo: PDFImage | null, brand: PDFImage | null) {
  const p=d.page,r=data.report;
  p.drawRectangle({x:0,y:A4.h-7,width:A4.w,height:7,color:BRAND_900});
  const ref=pdfText(d.bold,"REF  "+(r.reference??r.id.slice(0,8).toUpperCase()));
  const refSize=Math.min(10,174/Math.max(1,d.bold.widthOfTextAtSize(ref,1)));
  p.drawText(ref,{x:A4.w-M.right-d.bold.widthOfTextAtSize(ref,refSize),y:763,size:refSize,font:d.bold,color:BRAND_900});
  const primary=logo??brand;
  if(primary)coverWordmark(p,primary,M.left,767);
  else p.drawText("In360View",{x:M.left,y:763,size:16,font:d.bold,color:BRAND_900});
  p.drawLine({start:{x:M.left,y:729},end:{x:A4.w-M.right,y:729},thickness:.65,color:RULE});
  [rgb(.071,.675,.776),rgb(.933,.725,.224),rgb(.808,.129,.400)].forEach((color,i)=>p.drawRectangle({x:M.left+i*21,y:697,width:15,height:2.3,color}));
  p.drawText(r.type==="check_out"?"END OF TENANCY  /  PROPERTY CONDITION RECORD":"PROPERTY CONDITION RECORD",{x:M.left,y:671,size:9,font:d.bold,color:INK_SOFT});
  if(r.type!=="check_in") {
    const title=r.type==="check_out"?(data.illustratedSample?"Inventory & Check-Out":"Check-Out Inspection"):"Inventory Report";
    const titleSize=Math.min(38,CONTENT_W/d.bold.widthOfTextAtSize(title,1));
    p.drawText(title,{x:M.left,y:614,size:titleSize,font:d.bold,color:BRAND_900});
  } else {
    const title="Inventory & Check-In";
    p.drawSvgPath(CHECK_IN_TITLE_PATH,{x:M.left,y:614,scale:38/CHECK_IN_TITLE_UNITS,color:BRAND_900});
    p.drawText(title,{x:M.left,y:614,size:38,font:d.bold,opacity:0});
  }
  coverAddressPattern(p,{x:M.left+CONTENT_W*.64,y:532,w:CONTENT_W*.36,h:62});
  const address=fitCoverAddress(d,data.property,d.regular,CONTENT_W,57,15);
  address.lines.forEach((line,i)=>p.drawText(pdfText(d.regular,line),{x:M.left,y:582-i*address.step,size:address.size,font:d.regular,color:INK_SOFT}));
  const box=WIDE_COVER_PHOTO;
  p.drawRectangle({x:box.x,y:box.y,width:box.w,height:box.h,color:TINT});
  if(cover){
    // Keep the complete elevation, including portrait and unusually wide uploads.
    const size=cover.scaleToFit(box.w,box.h);
    p.drawImage(cover,{x:box.x+(box.w-size.width)/2,y:box.y+(box.h-size.height)/2,...size});
  }else{
    const label=data.property.frontPhotoKey&&data.galleryUrl?"View property photograph":"No cover photograph recorded";
    p.drawText(label,{x:box.x+(box.w-d.regular.widthOfTextAtSize(label,10))/2,y:box.y+box.h/2,size:10,font:d.regular,color:INK_SOFT});
  }
  if(data.galleryUrl&&data.property.frontPhotoKey){
    const uri=galleryImageLink(data.galleryUrl,"cover");
    if(uri)drawLink(d,uri,{x:box.x,y:box.y,width:box.w,height:box.h});
  }
  const issued=r.lockedAt ?? (data.clerkCopy?new Date():null);
  const row=[["INSPECTION DATE",coverDate(r.inspectionDate)],[data.illustratedSample?"REPORT STATUS":"ISSUED DATE",
    data.illustratedSample?"Illustrated sample":issued?coverDate(issued):"Not yet issued"],["PREPARED FOR",coverRecipient(data)]];
  p.drawRectangle({x:M.left,y:92,width:CONTENT_W,height:69,color:TINT});
  const col=CONTENT_W/3;
  row.forEach(([key,value],i)=>{
    const x=M.left+14+col*i;
    p.drawText(key,{x,y:141,size:8.5,font:d.bold,color:INK_SOFT});
    const fitted=coverFactLines(d,value,d.bold,col-28,11,8);
    fitted.lines.forEach((line,j)=>p.drawText(line,{x,y:122-j*(fitted.size+2),size:fitted.size,font:d.bold,color:BRAND_900}));
  });
  if(data.galleryUrl){
    const caption="Open photo gallery";
    p.drawText(caption,{x:M.left,y:72,size:10,font:d.bold,color:BRAND});
    drawLink(d,data.galleryUrl,{x:M.left,y:65,width:d.bold.widthOfTextAtSize(caption,10)+8,height:16});
  }
  p.drawLine({start:{x:M.left,y:57},end:{x:A4.w-M.right,y:57},thickness:.65,color:RULE});
  const status=data.illustratedSample?"ILLUSTRATED SAMPLE / NOT AN ISSUED REPORT":!issued?"DRAFT / NOT YET ISSUED":r.lockedAt?"FINALISED REPORT":"CLERK-SIGNED COPY";
  p.drawText(status,{x:M.left,y:34,size:8,font:d.bold,color:INK_SOFT});
}

async function drawConfiguredCover(d:Doc,data:PdfReportData,images:{cover:PDFImage|null;logo:PDFImage|null;brand:PDFImage|null},cfg:ReportTemplateConfig) {
  const {page:p}=d, L=M.left, R=A4.w-M.right, W=CONTENT_W;
  const r=data.report;
  const hex=/^#[0-9a-f]{6}$/i.test(cfg.accent)?cfg.accent:"#12065C";
  const n=parseInt(hex.slice(1),16), parts=[(n>>16)&255,(n>>8)&255,n&255].map(v=>v/255);
  const accent=rgb(parts[0],parts[1],parts[2]);
  const tint=rgb(...parts.map(x=>.94+x*.06) as [number,number,number]);
  const dark=rgb(...parts.map(x=>.018+x*.21) as [number,number,number]);
  const display=cfg.font==="serif"?await d.doc.embedFont(StandardFonts.TimesRomanBold):cfg.font==="mono"?await d.doc.embedFont(StandardFonts.CourierBold):d.bold;
  const rect=(x:number,y:number,w:number,h:number,color:ReturnType<typeof rgb>)=>p.drawRectangle({x,y,width:w,height:h,color});
  function text(value:string,x:number,y:number,size:number,font=d.bold,color=BRAND_900){p.drawText(pdfText(font,value),{x,y,size,font,color});}
  function stack(value:string,x:number,y:number,width:number,max:number,min:number,rows:number,font=d.bold,color=BRAND_900){
    let size=max;while(size>min&&d.wrap(value,font,size,width).length>rows) size--;
    const lines=d.wrap(value,font,size,width);
    const visible=lines.slice(0,rows);
    if(lines.length>rows){
      let last=visible[rows-1];
      while(last&&font.widthOfTextAtSize(last+"…",size)>width) last=last.slice(0,-1).trimEnd();
      visible[rows-1]=last+"…";
    }
    visible.forEach((line,i)=>text(line,x,y-i*(size+4),size,font,color));
    return y-visible.length*(size+4);
  }
  function photo(x:number,y:number,w:number,h:number,background=tint){
    const image=cfg.showCoverPhoto?images.cover:null;
    rect(x,y,w,h,background);
    if(image){
      if(cfg.photoFit==="cover")drawImageFill(p,image,{x,y,w,h});
      else {const fit=image.scaleToFit(w,h);p.drawImage(image,{x:x+(w-fit.width)/2,y:y+(h-fit.height)/2,...fit});}
    }else{
      const label=cfg.showCoverPhoto?"No cover photograph recorded":"PROPERTY CONDITION RECORD";
      text(label,x+16,y+19,9,d.bold,INK_SOFT);
    }
    const url=cfg.showCoverPhoto&&data.galleryUrl&&data.property.frontPhotoKey&&galleryImageLink(data.galleryUrl,"cover");
    if(url)drawLink(d,url,{x,y,width:w,height:h});
  }
  const defaultTitle=r.type==="check_in"?"Inventory & Check-In":r.type==="check_out"?(data.illustratedSample?"Inventory & Check-Out":"Check-Out Inspection"):r.type==="mid_term"?"Mid-Term Inspection":"Inventory Report";
  const title=cfg.title.trim()||defaultTitle;
  function addressStack(x:number,y:number,width:number,bottom:number,max:number,color=INK_MID){
    const fitted=fitCoverAddress(d,data.property,d.regular,width,Math.max(10,y-bottom),max-1);
    fitted.lines.forEach((value,i)=>text(value,x,y-i*fitted.step,fitted.size,d.regular,color));
  }
  const primary=images.logo??images.brand;
  rect(0,A4.h-7,A4.w,7,accent);
  if(primary)coverWordmark(p,primary,L,763);
  else text("In360View",L,762,17);
  const ref=pdfText(d.bold,"REF  "+(r.reference??r.id.slice(0,8).toUpperCase()));
  const refSize=Math.min(9,170/Math.max(1,d.bold.widthOfTextAtSize(ref,1)));
  text(ref,R-d.bold.widthOfTextAtSize(ref,refSize),762,refSize);
  rect(L,730,W,.65,RULE);
  const strap=r.type==="mid_term"?"ROUTINE PROPERTY VISIT":r.type==="check_out"?"END OF TENANCY":r.type==="check_in"?"START OF TENANCY":"PROPERTY CONDITION RECORD";
  const polygon=(points:Array<[number,number]>,colour:ReturnType<typeof rgb>)=>{
    p.drawSvgPath("M "+points.map(([x,y])=>x+" "+(A4.h-y)).join(" L ")+" Z",{x:0,y:A4.h,color:colour});
  };
  const centered=(value:string,y:number,size:number,font=d.bold,color=BRAND_900)=>text(value,(A4.w-font.widthOfTextAtSize(pdfText(font,value),size))/2,y,size,font,color);
  switch(cfg.preset){
    // Atelier: folio frame, warm paper, and a traditional estate-book composition.
    default: {
      const paper=rgb(.987,.979,.962);
      rect(L-12,183,W+24,529,paper);
      p.drawRectangle({x:L-3,y:192,width:W+6,height:511,borderColor:accent,borderWidth:.6});
      const cx=A4.w/2;
      polygon([[cx-5,665],[cx,670],[cx+5,665],[cx,660]],accent);
      centered(strap,638,10);
      let size=52;while(size>22&&display.widthOfTextAtSize(pdfText(display,title),size)>W-48)size--;
      if(!cfg.title.trim()&&r.type==="check_in"){
        centered("Inventory",588,60,display);
        centered("& Check-In",541,42,display);
      }else if(display.widthOfTextAtSize(pdfText(display,title),size)<=W-48)centered(title,571,size,display);
      else stack(title,L+24,598,W-48,36,22,2,display);
      addressStack(L+24,510,W-48,477,16);
      photo(L+24,214,W-48,253,paper);
      break;
    }
    // Gallery: oversized off-grid image, vertical detail and low-set headline.
    case "editorial": {
      photo(L,379,W-56,322,tint);
      const edge=R-34;
      rect(edge,379,.85,322,accent);
      p.drawCircle({x:edge,y:679,size:11,color:WHITE,borderColor:accent,borderWidth:1.3});
      p.drawCircle({x:edge,y:679,size:3,color:accent});
      polygon([[edge-6,379],[edge,385],[edge+6,379],[edge,373]],accent);
      text(strap,L,343,10);
      const end=stack(title,L,304,W,33,20,2,display);
      addressStack(L,end-4,W,169,16);
      break;
    }
    // Forma: offset columns with a tall image and structural corner marks.
    case "split": {
      const x=L+222, bottom=212, wide=R-x;
      polygon([[L-14,201],[R+13,201],[R+13,692],[R-75,692],[R-75,262],[L-14,262]],tint);
      rect(x-11,678,50,2,accent);rect(x-11,635,2,45,accent);
      photo(x,bottom,wide,451,dark);
      rect(R-40,199,48,2,accent);rect(R+6,199,2,40,accent);
      text(strap,L,630,10);
      const end=stack(title,L,580,199,34,24,4,display);
      addressStack(L,end-11,189,215,17);
      break;
    }
    // Obsidian: dark diagonal volume; photograph floats against the lower edge.
    case "ledger": {
      polygon([[0,340],[A4.w,290],[A4.w,711],[0,711]],dark);
      polygon([[0,711],[64,711],[0,648]],accent);
      text(strap,L,639,10,d.bold,WHITE);
      const end=stack(title,L,576,W,53,22,2,display,WHITE);
      addressStack(L,end-6,W,399,16,WHITE);
      photo(L+68,186,W-68,203,tint);
      rect(L,237,43,1,accent);
      break;
    }
    // Horizon: edge-to-edge panoramic photograph with a geometric horizon line.
    case "panorama": {
      photo(0,392,A4.w,316,tint);
      polygon([[0,392],[A4.w,414],[A4.w,383],[0,383]],WHITE);
      polygon([[0,383],[A4.w,405],[A4.w,401],[0,379]],accent);
      text(strap,L,359,10);
      const end=stack(title,L,309,W,54,22,2,display);
      addressStack(L,end-4,W,169,16);
      break;
    }
  }
  const factLeft=cfg.preset==="editorial"?L+47:L;
  const factWidth=cfg.preset==="split"?W-80:cfg.preset==="editorial"?W-47:W;
  const factTop=cfg.preset==="panorama"?151:160;
  rect(factLeft,factTop,factWidth,.75,accent);
  const issued=r.lockedAt??(data.clerkCopy?new Date():null);
  const facts=[["INSPECTION DATE",coverDate(r.inspectionDate)],["PREPARED FOR",coverRecipient(data)],[data.illustratedSample?"REPORT STATUS":"ISSUED DATE",data.illustratedSample?"Illustrated sample":issued?coverDate(issued):"Not yet issued"]];
  facts.forEach(([k,v],i)=>{
    const x=factLeft+12+(factWidth/3)*i;text(k,x,factTop-18,8,d.bold,INK_SOFT);
    stack(v,x,factTop-36,factWidth/3-24,11,9,3);
  });
  if(data.galleryUrl){text("Open photo gallery",L,72,10);drawLink(d,data.galleryUrl,{x:L,y:65,width:106,height:16});}
  rect(L,57,W,.65,RULE);
  text(data.illustratedSample?"ILLUSTRATED SAMPLE / NOT AN ISSUED REPORT":!issued?"DRAFT / NOT YET ISSUED":r.lockedAt?"FINALISED REPORT":"CLERK-SIGNED COPY",L,34,8,d.bold,INK_SOFT);
}

async function drawCover(
  d: Doc,
  data: PdfReportData,
  images: { cover: PDFImage | null; logo: PDFImage | null; brand: PDFImage | null },
) {
  const page = d.page;
  const center = (text: string, y: number, size: number, font: PDFFont = d.bold, colour = BRAND_900) => {
    const printable=pdfText(font,text);page.drawText(printable, { x: (A4.w - font.widthOfTextAtSize(printable, size)) / 2, y, size, font, color: colour });
  };
  page.drawRectangle({ x: 0, y: 0, width: A4.w, height: A4.h, color: WHITE });
  if(data.reportTemplate) return drawConfiguredCover(d,data,images,data.reportTemplate);
  if(hasWideCover(data.report.type)) return drawWideInventoryCover(d,data,images.cover,images.logo,images.brand);
  if (data.report.type === "mid_term") {
    const report=data.report;
    const line=(text:string,x:number,y:number,size:number,font=d.bold,color=BRAND_900)=>{
      page.drawText(pdfText(font,text),{x,y,size,font,color});
    };
    const rule=(y:number)=>page.drawLine({start:{x:M.left,y},end:{x:A4.w-M.right,y},thickness:.65,color:RULE});
    page.drawRectangle({x:0,y:A4.h-6,width:A4.w,height:6,color:BRAND_900});
    if(images.logo){
      coverWordmark(page,images.logo,M.left,767);
    }else line("In360View",M.left,762,17);
    const ref=pdfText(d.bold,"REF  "+(report.reference??report.id.slice(0,8).toUpperCase()));
    const refSize=Math.min(9,176/Math.max(1,d.bold.widthOfTextAtSize(ref,1)));
    line(ref,A4.w-M.right-d.bold.widthOfTextAtSize(ref,refSize),763,refSize);
    rule(730);
    [rgb(.06,.68,.77),rgb(.92,.72,.20),rgb(.79,.12,.37)].forEach((color,i)=>{
      page.drawRectangle({x:M.left+i*21,y:697,width:15,height:2.3,color});
    });
    line("ROUTINE PROPERTY VISIT",M.left,671,9,d.bold,INK_SOFT);
    line("Mid-Term Inspection",M.left,617,37);
    // Dedicated two-column cover: photograph left, address right.
    // Fit the selected photo without cropping or stretching inspection evidence.
    const photoWidth=Math.round(CONTENT_W*.53), columnGap=20, columnTop=567, columnBottom=300;
    const coverBox={x:M.left,y:columnBottom,w:photoWidth,h:columnTop-columnBottom};
    const addressX=M.left+photoWidth+columnGap;
    const addressCardWidth=CONTENT_W-photoWidth-columnGap;
    const addressWidth=addressCardWidth-36;

    page.drawRectangle({x:coverBox.x,y:coverBox.y,width:coverBox.w,height:coverBox.h,color:WHITE,borderColor:RULE,borderWidth:.65});
    if(images.cover){
      const size=images.cover.scaleToFit(coverBox.w-2,coverBox.h-2);
      page.drawImage(images.cover,{x:coverBox.x+(coverBox.w-size.width)/2,y:coverBox.y+(coverBox.h-size.height)/2,...size});
    }else{
      const caption=data.property.frontPhotoKey?"View property photograph":"No cover photograph selected";
      const captionX=coverBox.x+(coverBox.w-d.regular.widthOfTextAtSize(caption,10))/2;
      line(caption,captionX,coverBox.y+coverBox.h/2-4,10,d.regular,INK_SOFT);
    }
    if(data.galleryUrl&&data.property.frontPhotoKey){
      const uri=galleryImageLink(data.galleryUrl,"cover");
      if(uri)drawLink(d,uri,{x:coverBox.x,y:coverBox.y,width:coverBox.w,height:coverBox.h});
    }
    page.drawRectangle({x:addressX,y:columnBottom,width:addressCardWidth,height:coverBox.h,color:TINT});
    coverAddressPattern(page,{x:addressX,y:columnBottom,w:addressCardWidth,h:coverBox.h});
    const address=fitCoverAddress(d,data.property,d.bold,addressWidth,coverBox.h-70,18,true);
    const labelY=columnBottom+(coverBox.h+28+Math.max(0,address.lines.length-1)*address.step)/2;
    line("PROPERTY ADDRESS",addressX+18,labelY,9,d.bold,INK_SOFT);
    address.lines.forEach((value,i)=>line(value,addressX+18,labelY-28-i*address.step,address.size,d.bold,BRAND_900));
    const details=273;
    page.drawRectangle({x:M.left,y:details-76,width:CONTENT_W,height:76,color:TINT});
    line("INSPECTION DATE",M.left+14,details-22,8,d.bold,INK_SOFT);
    line(coverDate(report.inspectionDate),M.left+14,details-43,11);
    const preparedX=M.left+182;
    line("PREPARED FOR",preparedX,details-22,8,d.bold,INK_SOFT);
    const recipient=coverFactLines(d,coverRecipient(data),d.bold,CONTENT_W-198,11,8);
    recipient.lines.forEach((value,i)=>line(value,preparedX,details-43-i*(recipient.size+1),recipient.size));
    rule(61);
    line(data.illustratedSample?"ILLUSTRATED SAMPLE / NOT AN ISSUED REPORT":"MID-TERM INSPECTION",M.left,39,8,d.bold,INK_SOFT);
    if(data.galleryUrl){
      const caption="VIEW PHOTO GALLERY", width=d.bold.widthOfTextAtSize(caption,8.5), x=A4.w-M.right-width;
      line(caption,x,39,8.5,d.bold,BRAND);
      drawLink(d,data.galleryUrl,{x:x-3,y:33,width:width+6,height:16});
    }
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
  const details = ["Reference: "+ref, "Inspection date: "+shortDate(data.report.inspectionDate), "Prepared for: "+coverRecipient(data)];
  const infoTop=Math.min(y,images.cover?127:335);
  const infoWidth=CONTENT_W/3;
  details.forEach((value,i)=>{
    const x=M.left+i*infoWidth;
    let yy=infoTop;
    const split=value.indexOf(": ");
    page.drawText(value.slice(0,split).toUpperCase(),{x,y:yy,size:7.5,font:d.bold,color:INK_SOFT});
    yy-=14;
    const fitted=coverFactLines(d,value.slice(split+2),d.regular,infoWidth-12,9,7);
    for(const line of fitted.lines){
      page.drawText(line,{x,y:yy,size:fitted.size,font:d.regular,color:BRAND_900});yy-=fitted.size+2;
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
  const inventoryLayout=usesInventoryLayout(data);

  d.pages.forEach((page, i) => {
    if (i === 0) return;
    const n = i + 1;
    /* header */
    if(inventoryLayout){
      if(logo){const size=logo.scaleToFit(84,19);page.drawImage(logo,{x:M.left,y:A4.h-45-size.height/2,...size});}
      else page.drawText("In360View",{x:M.left,y:A4.h-47,size:10,font:d.bold,color:BRAND});
      const head=d.wrap((data.report.type==="inventory_only"?"INVENTORY ONLY":"CHECK-IN")+"  /  "+ref,d.bold,8,CONTENT_W/2)[0];
      page.drawText(head,{x:A4.w-M.right-d.bold.widthOfTextAtSize(head,8),y:A4.h-48,size:8,font:d.bold,color:INK_SOFT});
      page.drawLine({start:{x:M.left,y:A4.h-62},end:{x:A4.w-M.right,y:A4.h-62},thickness:0.65,color:RULE});
      page.drawLine({start:{x:M.left,y:48},end:{x:A4.w-M.right,y:48},thickness:0.65,color:RULE});
      const foot=d.wrap(address,d.regular,8,CONTENT_W-76)[0];
      if(foot) page.drawText(foot,{x:M.left,y:28,size:8,font:d.regular,color:INK_SOFT});
      const count=String(n).padStart(2,"0")+" / "+String(total).padStart(2,"0");
      page.drawText(count,{x:A4.w-M.right-d.bold.widthOfTextAtSize(count,8),y:28,size:8,font:d.bold,color:INK_SOFT});
      return;
    }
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

function drawInventoryGuidance(d: Doc,data:PdfReportData) {
  const render=(title:string,entries:readonly {title:string;body:string}[],intro?:string)=>{
    drawPaginatedRoom(d,title,target=>{
      sectionHeading(target,title,{space:0});
      if(intro)target.text(intro,{size:10,gapAfter:9});
    },entries.map(entry=>({draw:target=>legalBlock(target,entry.title,entry.body)})));
  };
  render("Disclaimer & inspection scope",DISCLAIMER_POINTS,DISCLAIMER_INTRO);
  render("Safety & supporting records",SAFETY_NOTICES,SAFETY_INTRO);
  render("Reviewing the report",TERMS);
  if(data.report.type==="check_in"){
    render("Guidance for tenants",INVENTORY_TENANCY_GUIDANCE);
    render("Care during the tenancy",INVENTORY_CARE_GUIDANCE);
  }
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
function drawContentsPage(d: Doc, page: PDFPage, outline: OutlineEntry[], part: number, count: number, inlineTop?: number, dense=false) {
  let y = inlineTop ?? A4.h - M.top;
  const rowHeight=dense?13:inlineTop?16:20;
  page.drawText(part === 0 ? "Report contents" : "Report contents (continued)", { x: M.left, y: y - 19, size: 19, font: d.bold, color: BRAND_900 });
  y -= inlineTop?28:42;
  page.drawText("SECTION", { x: M.left + 10, y: y - 10, size: 8, font: d.bold, color: INK_SOFT });
  page.drawText("PAGE", { x: A4.w - M.right - 31, y: y - 10, size: 8, font: d.bold, color: INK_SOFT });
  y -= 21;
  for (const [i, entry] of outline.entries()) {
    const size = dense?9:10;
    const baseline=y-(dense?10:14);
    const text = d.wrap(entry.title, d.regular, size, CONTENT_W - 58)[0] ?? "";
    if (i % 2 === 0) page.drawRectangle({ x: M.left, y: y - rowHeight, width: CONTENT_W, height: rowHeight, color: TINT });
    page.drawText(text, { x: M.left + 10, y: baseline, size, font: d.regular, color: BRAND_900 });
    const number = String(entry.page);
    page.drawText(number, { x: A4.w - M.right - 10 - d.bold.widthOfTextAtSize(number, size), y: baseline, size, font: d.bold, color: BRAND_900 });
    const dest = d.pages[entry.page - 1];
    if (dest) {
      const link = d.doc.context.obj({ Type: "Annot", Subtype: "Link", Rect: [M.left, y - rowHeight, A4.w - M.right, y], Border: [0, 0, 0], Dest: [dest.ref, "Fit"] });
      page.node.addAnnot(d.doc.context.register(link));
    }
    y -= rowHeight;
  }
  if(count > 1) page.drawText("Contents " + (part+1) + " of " + count, { x: M.left, y: 70, size: 8, font: d.regular, color: INK_SOFT });
}

type FindingLink={roomId:string;page:PDFPage;y:number};
type RoomFinding={label:string;comment:string};

function findingExcerpt(value:string) {
  const cleaned=value.trim().replace(/\s+/g," ");
  const chars=Array.from(cleaned);
  if(chars.length<=240)return cleaned;
  const prefix=chars.slice(0,239).join("");
  const breakAt=prefix.lastIndexOf(" ");
  return (breakAt>=170?prefix.slice(0,breakAt):prefix)+"…";
}

function roomKeyFindings(room:PdfReportData["rooms"][number],manual:readonly string[]) {
  const seen=new Set<string>(),findings:RoomFinding[]=[];
  const add=(label:string,value:string|null|undefined)=>{
    const raw=value?.trim();
    if(!raw)return;
    const normal=raw.replace(/\s+/g," ").replace(/[.!?]+$/,"").toLowerCase();
    if(seen.has(normal))return;
    seen.add(normal);
    findings.push({label,comment:findingExcerpt(raw)});
  };
  add("Room comment",room.notes);
  for(const note of manual)add("Recorded finding",note);
  for(const item of room.items){
    const adverse=["poor","damaged"].includes(item.condition??"")||
      ["poor","very_poor"].includes(item.cleanliness??"")||
      ["damaged","missing","cleaning_required"].includes(item.changeStatus??"");
    if(!adverse)continue;
    const {description,notes}=itemCommentFields(item,true);
    const details=[description,notes].map(value=>value?.trim()).filter(Boolean).join(" · ");
    const name=item.name.trim();
    if(details)add("Item observation",name?name+": "+details:details);
  }
  return findings;
}

/** Room comments and written issues from adverse assessments, never inferred from photos. */
function drawKeyFindingsPage(d:Doc,data:PdfReportData) {
  const title="Key findings";
  const links:FindingLink[]=[];
  const enteredByRoom=new Map<string,string[]>();
  for(const {roomId,text} of data.keyFindings??[]){
    const roomNotes=enteredByRoom.get(roomId)??[];
    roomNotes.push(text);
    enteredByRoom.set(roomId,roomNotes);
  }
  const groups=data.rooms.flatMap((room,index)=>{
    const entries=roomKeyFindings(room,enteredByRoom.get(room.id)??[]);
    return entries.length?[{room,label:String(index+1).padStart(2,"0")+" / "+room.name,entries}]:[];
  });
  const additional=data.report.summaryNotes?.trim();
  sectionHeading(d,title,{space:0});
  const onPage=()=>sectionHeading(d,title+" (continued)",{space:0,outline:false});
  if(!groups.length&&!additional){
    d.text("No key findings were recorded.",{size:10,gapAfter:8});
    return links;
  }
  d.text("Room comments and written observations that need attention. The room entries contain the full record.",{size:10,gapAfter:17});
  let activeRoom:string|undefined;
  d.onContinuation=()=>{
    onPage();
    if(activeRoom)d.text(activeRoom+" (continued)",{size:10,font:d.bold,colour:BRAND_900,gapAfter:8,width:CONTENT_W-71});
  };
  try{
    for(const group of groups) {
      activeRoom=undefined;
      const heading=(target:Doc)=>target.text(group.label,{size:12,font:target.bold,colour:BRAND_900,gapAfter:8,width:CONTENT_W-71});
      const first=(target:Doc)=>drawItemComments(target,group.entries[0].label,group.entries[0].comment);
      d.ensure(d.measure(target=>{heading(target);first(target);}).required);
      const y=d.y;
      heading(d);
      links.push({roomId:group.room.id,page:d.page,y});
      activeRoom=group.label;
      for(const row of group.entries)drawItemComments(d,row.label,row.comment);
      d.y-=7;
    }
    activeRoom=undefined;
    if(additional)drawItemComments(d,"Additional key findings",additional);
  }finally{d.onContinuation=undefined;}
  return links;
}

function linkFindingsToRooms(d:Doc,links:FindingLink[]){
  for(const {roomId,page,y} of links){
    const entry=d.outline.find(entry=>entry.roomId===roomId);
    const dest=entry&&d.pages[entry.page-1];
    if(!entry||!dest)continue;
    const printed="Page "+entry.page,size=9;
    const x=A4.w-M.right-d.bold.widthOfTextAtSize(printed,size);
    page.drawText(printed,{x,y:y-12,size,font:d.bold,color:BRAND});
    const link=d.doc.context.obj({Type:"Annot",Subtype:"Link",Rect:[x-5,y-17,A4.w-M.right,y+1],Border:[0,0,0],Dest:[dest.ref,"Fit"]});
    page.node.addAnnot(d.doc.context.register(link));
  }
}

/* ------------------------------------------------------ summary reference */

type SummaryRow = { label: string; value: string; alert?: boolean };

/** Two-column reference table: indigo label cells, bordered value cells. */
function summaryTable(d: Doc, rows: SummaryRow[], condensed=false) {
  const labelW = 148, size = 10, pad = condensed?5:8, lh = 14;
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

function drawInventorySummary(d: Doc,data: PdfReportData,outline=true){
  sectionHeading(d,"Inspection overview",{outline});
  const p=data.property,r=data.report;
  const standalone=r.type==="inventory_only";
  const concise=d.compactCheckIn;
  d.text(standalone?"A record of the contents and visible condition on the inspection date. It does not record a tenant check-in or agreement.":"Recorded at the start of the tenancy, for reference during the tenancy and at check-out.",{size:10.5,gapAfter:concise?9:14});
  d.text("Includes room assessments, linked photo evidence, recorded keys and readings, alarm observations and declarations.",{size:9,colour:INK_SOFT,gapAfter:9});
  const grades:[string,string,string?][]=[
    ["Overall condition",r.generalCondition?label(CONDITION_LABELS,r.generalCondition):"Not recorded",r.generalCondition??""],
    ["Overall cleanliness",r.generalCleanliness?label(CLEANLINESS_LABELS,r.generalCleanliness):"Not recorded",r.generalCleanliness??""],
  ];
  if(!standalone) grades.push(["Tenant at inspection",r.tenantPresent?"Present":"Not present"]);
  const top=d.y,gap=10,w=(CONTENT_W-(grades.length-1)*gap)/grades.length;
  grades.forEach(([key,value,rating],i)=>{
    const x=M.left+i*(w+gap);
    const tint=rating===undefined?undefined:RATING_TINTS[RATING_TONES[rating]??"neutral"];
    d.page.drawRectangle({x,y:top-(concise?47:59),width:w,height:concise?47:59,color:tint?.fill??TINT});
    d.page.drawText(key.toUpperCase(),{x:x+10,y:top-(concise?15:19),size:7.8,font:d.bold,color:INK_SOFT});
    d.page.drawText(value,{x:x+10,y:top-(concise?34:41),size:12,font:d.bold,color:tint?.ink??BRAND_900});
  });
  d.y-=concise?57:75;
  subHeading(d,"Property and parties");
  const description=[p.bedrooms ? p.bedrooms+"-bedroom" : null,p.furnishing?.toLowerCase(),p.propertyType?.toLowerCase()??"property",p.bathrooms ? "with "+p.bathrooms+" bathroom"+(p.bathrooms===1?"":"s"):null].filter(Boolean).join(" ");
  const rows: SummaryRow[]=[
    {label:"Address",value:cleanAddress([p.addressLine1,p.addressLine2,p.city,p.postcode])},
    {label:"Property",value:sentence(description)},
    {label:"Inspector",value:r.clerkName??"In360View"},
    {label:"Landlord / Agency",value:[p.landlordName,p.landlordEmail].filter(Boolean).join(" · ")||"Not recorded"},
  ];
  if(!standalone){
    rows.push({label:"Tenant",value:[p.tenantName,p.tenantEmail].filter(Boolean).join(" · ")||"Not recorded"});
    const date=r.tenancyStartDate?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    rows.push({label:"Tenancy start date",value:date?date[3]+"/"+date[2]+"/"+date[1]:"Not recorded"});
  }
  if(r.weather) rows.push({label:"Weather",value:r.weather});
  summaryTable(d,rows,concise);
  const notes:SummaryRow[]=[];
  if(r.maintenanceIssues?.trim()) notes.push({label:"Maintenance to follow up",value:r.maintenanceIssues,alert:true});
  if(r.tenantObservations?.trim()) notes.push({label:standalone?"Additional remarks":"Tenant comments at inspection",value:r.tenantObservations});
  if(notes.length){subHeading(d,"Notes worth reading"); summaryTable(d,notes,concise);}
  const itemPhotos=new Set(data.photos.flatMap(p=>p.itemId?[p.itemId]:[]));
  const unassessed=data.rooms.reduce((n,room)=>n+splitInventoryItems(room.items,itemPhotos).unassessed.length,0);
  if(unassessed) d.text(`${unassessed} checklist ${unassessed===1?"item was":"items were"} not assessed. See the register at the end of the report.`,{size:9.5,colour:INK_SOFT,gapAfter:8});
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
    {label:"Inspector",value:r.clerkName??"In360View"},
    {label:"Landlord / Agency",value:[p.landlordName,p.landlordEmail].filter(Boolean).join(" · ")||"Not recorded"},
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

type GridImage = { image: PDFImage | null; caption: string; sub?: string | null; url?: string | null; captureTime?: string | null };

function drawEvidenceImage(d: Doc,image: PDFImage|null,x:number,y:number,width:number,height:number) {
  if(image) {d.page.drawImage(image,{x,y,width,height});return;}
  d.page.drawRectangle({x,y,width,height,color:TINT,borderColor:RULE,borderWidth:0.7});
  const label="Image unavailable";
  d.page.drawText(label,{x:x+(width-d.bold.widthOfTextAtSize(label,9))/2,y:y+height/2-4,size:9,font:d.bold,color:INK_SOFT});
}

/** Evidence images are contained, not cropped. Wrap captions inside their own cells. */
function drawPhotoPairs(d: Doc, images: GridImage[]) {
  const columns=d.compactCheckIn&&images.length>=3?3:2;
  const gap=d.compactCheckIn?10:16, cellW=(CONTENT_W-gap*(columns-1))/columns, maxH=d.compactCheckIn?146:210;
  for(let i=0;i<images.length;i+=columns) {
    const pair=images.slice(i,i+columns).map(p=>{
      const size=p.image ? p.image.scaleToFit(cellW-12,maxH) : { width:cellW-12,height:76 };
      const captions=d.wrap(p.caption+(p.url?" · View photo":""),d.bold,9,cellW-12);
      const detail=[p.sub,!p.image?"Image unavailable in this export; verify the original record.":null].filter(Boolean).join(" · ");
      const date=photoCaptureLabel(p.captureTime);
      const sub=[...d.wrap(detail,d.regular,8,cellW-12),...d.wrap(date,d.regular,8,cellW-12)];
      return {...p,...size,captions,sub};
    });
    const imageBand=Math.max(...pair.map(p=>p.height));
    const rowH=imageBand+Math.max(...pair.map(p=>p.captions.length*12+p.sub.length*11))+18;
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
        d.text([p.sub,photoCaptureLabel(p.captureTime),!p.image?"Image unavailable in this export; verify the original record.":null].filter(Boolean).join(" · "),{size:8,gapAfter:12});
      }
      continue;
    }
    d.ensure(rowH+4);
    const top=d.y;
    pair.forEach((p,n)=>{
      const left=M.left+n*(cellW+gap),x=left+(cellW-p.width)/2,y=top-6-(imageBand+p.height)/2;
      if(d.compactCheckIn) d.page.drawRectangle({x:left,y:top-rowH+3,width:cellW,height:rowH-3,color:d.templateInk?rgb(.986,.983,.975):TINT});
      if(d.templateInk) d.page.drawRectangle({x:left+6,y:top-2,width:23,height:.75,color:d.templateInk});
      drawEvidenceImage(d,p.image,x,y,p.width,p.height);
      let cy=top-6-imageBand-13;
      if(p.url)drawLink(d,p.url,{x:left,y:cy+2-p.captions.length*12,width:cellW,height:top-6-(cy+2-p.captions.length*12)});
      for(const line of p.captions){d.page.drawText(line,{x:left+6,y:cy,size:9,font:d.bold,color:d.templateInk??BRAND_900});cy-=12;}
      for(const line of p.sub){d.page.drawText(line,{x:left+6,y:cy,size:8,font:d.regular,color:INK_SOFT});cy-=11;}
    });
    d.y=top-rowH-4;
  }
}

/** One title per item, with independent recorded ratings and linked evidence references. */
function drawInventoryPhotos(d: Doc, images: GridImage[]) {
  if(images.length!==1 || !images[0].image){drawPhotoPairs(d,images);return;}
  const p=images[0],image=p.image!;
  const imageW=d.compactCheckIn?233:290,gap=d.compactCheckIn?16:22,notesW=CONTENT_W-imageW-gap-12;
  const x=M.left+imageW+gap;
  const imageSize=image.scaleToFit(imageW-16,d.compactCheckIn?125:176);
  const caption=d.wrap(p.caption+(p.url?" · View photo":""),d.bold,9,notesW);
  const description=d.wrap(p.sub??"",d.regular,9,notesW);
  const date=photoCaptureLabel(p.captureTime);
  const height=Math.max(imageSize.height+20,42+13*(caption.length+description.length+(date?1:0)));
  if(height>250){drawPhotoPairs(d,images);return;}
  d.ensure(height+9);
  const top=d.y,bottom=top-height;
  d.page.drawRectangle({x:M.left,y:bottom,width:CONTENT_W,height,borderWidth:0.6,borderColor:RULE,color:WHITE});
  d.page.drawRectangle({x:M.left+6,y:bottom+6,width:imageW-4,height:height-12,color:TINT});
  const ix=M.left+(imageW-imageSize.width)/2+4,iy=bottom+(height-imageSize.height)/2;
  d.page.drawImage(image,{x:ix,y:iy,...imageSize});
  if(p.url) drawLink(d,p.url,{x:ix,y:iy,width:imageSize.width,height:imageSize.height});
  let cy=top-19;
  for(const line of caption){d.page.drawText(line,{x,y:cy,size:9,font:d.bold,color:BRAND_900});cy-=13;}
  if(p.url) drawLink(d,p.url,{x,y:cy+2,width:notesW,height:13*caption.length+6});
  cy-=4;
  for(const line of description){d.page.drawText(line,{x,y:cy,size:9,font:d.regular,color:INK});cy-=13;}
  if(date)d.page.drawText(date,{x,y:cy-5,size:8,font:d.regular,color:INK_SOFT});
  d.y=bottom-11;
}

function itemCommentFields(item:PdfReportData["rooms"][number]["items"][number],concise:boolean){
  const description=distinctDescription(item);
  const notes=item.notes?.trim();
  const same=notes&&notes.replace(/[.!?]+$/,"").toLowerCase()===description.trim().replace(/[.!?]+$/,"").toLowerCase();
  return {description,notes:notes&&(!concise||!same)?item.notes:null};
}

/** Restrained callout that can carry arbitrary free text over page boundaries. */
function drawItemComments(d:Doc,label:string,comment:string){
  const size=10, step=14, pad=11, overhead=32;
  const lines=d.wrap(comment,d.regular,size,CONTENT_W-2*pad);
  let index=0;
  while(index<lines.length){
    d.ensure(overhead+step);
    const available=d.measuring?lines.length-index:Math.max(1,Math.floor((d.y-M.bottom-overhead)/step));
    const count=Math.min(lines.length-index,available), height=overhead+count*step;
    d.ensure(height);
    const top=d.y, bottom=top-height;
    d.page.drawRectangle({x:M.left,y:bottom,width:CONTENT_W,height,color:TINT,borderColor:RULE,borderWidth:.5});
    d.page.drawRectangle({x:M.left,y:bottom,width:2,height,color:d.templateInk??BRAND_500});
    d.page.drawText(index?label+" (continued)":label,{x:M.left+pad,y:top-15,size:9,font:d.bold,color:BRAND_900});
    for(let i=0;i<count;i++)d.page.drawText(lines[index+i],{x:M.left+pad,y:top-29-i*step,size,font:d.regular,color:INK});
    d.y=bottom-8;
    index+=count;
  }
}

/** Label and recorded value are printed together, even when the chips wrap. */
function ratingBadgeLayout(d:Doc,condition:string|null,cleanliness:string|null,width:number,showMissing=true) {
  const size=8.5,height=18,step=23;
  let x=0,row=0;
  const badges=[
    { name:"Condition", value:condition, labels:CONDITION_LABELS },
    { name:"Cleanliness", value:cleanliness, labels:CLEANLINESS_LABELS },
  ].filter(field=>showMissing||field.value).map(field=>{
    const value=field.value?label(field.labels,field.value):"Not recorded";
    const prefix=field.name+": ";
    const prefixWidth=d.regular.widthOfTextAtSize(prefix,size);
    const words=d.wrap(value,d.bold,size,Math.max(40,width-prefixWidth-14));
    const w=prefixWidth+Math.max(...words.map(word=>d.bold.widthOfTextAtSize(word,size)))+14;
    if(x&&x+w>width){x=0;row++;}
    const tint=RATING_TINTS[RATING_TONES[field.value??""]??"neutral"];
    const badge={x,row,w,prefix,prefixWidth,words,tint};
    x+=w+8;
    return badge;
  });
  const h=badges.length?(row+1)*step+badges.reduce((n,b)=>n+(b.words.length-1)*11,0):0;
  return {height:h,draw:(left:number,top:number)=>{
    let extra=0;
    for(const badge of badges){
      const bx=left+badge.x,bt=top-badge.row*step-extra,over=(badge.words.length-1)*11;
      d.page.drawRectangle({x:bx,y:bt-height-over,width:badge.w,height:height+over,color:badge.tint.fill});
      d.page.drawText(badge.prefix,{x:bx+7,y:bt-12,size,font:d.regular,color:badge.tint.ink});
      badge.words.forEach((word,j)=>d.page.drawText(word,{x:bx+7+badge.prefixWidth,y:bt-12-j*11,size,font:d.bold,color:badge.tint.ink}));
      extra+=over;
    }
  }};
}
type GlossaryAnchor = {page:PDFPage;y:number};
type GlossaryAnchors = {ratings:GlossaryAnchor;photos:GlossaryAnchor};

/** Glossary matches actual In360View ratings, not a different grading scale. */
function drawInventoryGlossary(d:Doc):GlossaryAnchors{
  d.ensure(60);
  const ratings={page:d.page,y:d.y};
  sectionHeading(d,"Glossary of terms");
  d.text("Condition and cleanliness are separate visual ratings. Use the written comments and evidence to understand each assessment.",{size:10,gapAfter:13});
  const groups=[
    {title:"Condition",labels:CONDITION_LABELS,items:[
      ["excellent","No notable wear or visible defect recorded."],["good","Minor signs of age or ordinary use."],
      ["fair","Noticeable wear or marks; condition is mixed."],["poor","Substantial deterioration or defects observed."],
      ["damaged","Specific damage or fault has been recorded."],["na","Rating does not apply to this entry."],
    ]},
    {title:"Cleanliness",labels:CLEANLINESS_LABELS,items:[
      ["clean","No notable dirt or residue visible."],["generally_clean","Mostly clean, with minor localised residue."],
      ["fair","Some cleaning apparent; visible dust or marks remain."],["poor","Noticeable soiling; further cleaning needed."],
      ["very_poor","Heavy soiling; substantial cleaning needed."],["na","Rating does not apply to this entry."],
    ]},
  ];
  const gap=12,w=(CONTENT_W-gap)/2,pad=11,step=12,size=9.2;
  const lines=groups.map(group=>group.items.map(([key,desc])=>({key,label:label(group.labels,key),desc:d.wrap(desc,d.regular,size,w-pad*2)})));
  const heights=lines[0].map((_,i)=>Math.max(...lines.map(rows=>rows[i].desc.length))*step+29);
  const h=29+heights.reduce((a,b)=>a+b,0);
  d.ensure(h+9);
  const top=d.y;
  groups.forEach((group,index)=>{
    const x=M.left+index*(w+gap);
    d.page.drawRectangle({x,y:top-h,width:w,height:h,color:WHITE,borderWidth:.6,borderColor:RULE});
    d.page.drawRectangle({x,y:top-28,width:w,height:28,color:TINT});
    d.page.drawText(group.title,{x:x+pad,y:top-18,size:11,font:d.bold,color:BRAND_900});
    let y=top-35;
    for(const [i,row] of lines[index].entries()){
      const tint=RATING_TINTS[RATING_TONES[row.key]??"neutral"];
      const badgeW=d.bold.widthOfTextAtSize(row.label,9)+12;
      d.page.drawRectangle({x:x+pad,y:y-14,width:badgeW,height:16,color:tint.fill});
      d.page.drawText(row.label,{x:x+pad+6,y:y-8,size:9,font:d.bold,color:tint.ink});
      row.desc.forEach((line,j)=>d.page.drawText(line,{x:x+pad,y:y-24-j*step,size,font:d.regular,color:INK}));
      y-=heights[i];
    }
  });
  d.y=top-h-16;
  d.ensure(60);
  const photos={page:d.page,y:d.y};
  sectionHeading(d,"Photo and record terms",{space:60});
  for(const entry of [
    {title:"Taken",body:"The stored capture date and time, derived from the photograph or recorded at capture within the app. The label specifies UK time or photo-local time when known."},
    {title:"Capture time unavailable",body:"No reliable capture time is recorded. The date the file was uploaded is not substituted."},
    {title:"Photo evidence",body:"Reference numbers connect observations with photographs. Select a linked photograph or the private gallery to view the evidence where available."},
    {title:"Not recorded / unassessed",body:"No assessment was recorded for the field. This is different from N/A and does not establish whether an item was present, absent, clean or undamaged."},
    {title:"Recorded change and tenant objections",body:"Change labels describe recorded differences, including damage, missing items or cleaning required; they do not assign liability. Tenant objections record a submitted disagreement, separately from the clerk's assessment."},
  ])legalBlock(d,entry.title,entry.body);
  return {ratings,photos};
}

/** Keep a compact colour key beside every room's own ratings, including continuations.
 * The key is distinct from assessment badges and links to the full definitions.
 */
function drawRoomGlossary(d:Doc,anchors:GlossaryAnchors){
  const size=8,rowH=14,pad=6,height=48;
  d.ensure(height+8);
  const top=d.y;
  d.page.drawRectangle({x:M.left,y:top-height,width:CONTENT_W,height,color:TINT,borderColor:RULE,borderWidth:.45});
  const link=(text:string,x:number,anchor:GlossaryAnchor)=>{
    const w=d.bold.widthOfTextAtSize(text,size);
    d.page.drawText(text,{x,y:top-11,size,font:d.bold,color:BRAND});
    d.page.drawLine({start:{x,y:top-12.5},end:{x:x+w,y:top-12.5},thickness:.45,color:BRAND});
    if(!d.measuring){
      const annot=d.doc.context.obj({Type:"Annot",Subtype:"Link",Rect:[x-2,top-15,x+w+2,top-1],Border:[0,0,0],Dest:[anchor.page.ref,"FitH",anchor.y+3]});
      d.page.node.addAnnot(d.doc.context.register(annot));
    }
    return w;
  };
  const x=M.left+pad;
  const ratingsWidth=link("Rating glossary",x,anchors.ratings);
  link("Photo and record terms",x+ratingsWidth+17,anchors.photos);
  const rows=[
    {heading:"Condition key",labels:CONDITION_LABELS,keys:["excellent","good","fair","poor","damaged","na"]},
    {heading:"Cleanliness key",labels:CLEANLINESS_LABELS,keys:["clean","generally_clean","fair","poor","very_poor","na"]},
  ];
  rows.forEach((row,i)=>{
    const y=top-26-i*rowH;
    d.page.drawText(row.heading,{x,y,size,font:d.regular,color:INK_MID});
    let at=x+68;
    for(const key of row.keys){
      const value=label(row.labels,key),w=d.bold.widthOfTextAtSize(value,size)+9,tint=RATING_TINTS[RATING_TONES[key]??"neutral"];
      d.page.drawRectangle({x:at,y:y-2,width:w,height:12,color:tint.fill});
      d.page.drawText(value,{x:at+4,y,size,font:d.bold,color:tint.ink});
      at+=w+4;
    }
  });
  d.y-=height+8;
}

function drawRoomRatingSchedule(d:Doc,data:PdfReportData){
  const title="Schedule of condition & cleanliness";
  const roomWidth=CONTENT_W-225;
  const heading=(target:Doc)=>{
    sectionHeading(target,title,{space:0});
    target.text("Overall room ratings recorded by the clerk; consult the full entries for individual item assessments.",{size:9.5,gapAfter:11});
  };
  const blocks:RoomBlock[]=data.rooms.map((room,index)=>({draw:target=>{
    const name=String(index+1).padStart(2,"0")+" / "+room.name;
    const size=9.5,lines=target.wrap(name,target.bold,size,roomWidth-14);
    const rating=ratingBadgeLayout(target,room.condition,room.cleanliness,214);
    const h=Math.max(lines.length*13+13,rating.height+11);
    target.ensure(h+4);
    const y=target.y;
    target.page.drawRectangle({x:M.left,y:y-h,width:CONTENT_W,height:h,color:index%2?WHITE:TINT});
    lines.forEach((line,j)=>target.page.drawText(line,{x:M.left+8,y:y-16-j*13,size,font:target.bold,color:BRAND_900}));
    rating.draw(M.left+roomWidth,y-6);
    target.page.drawLine({start:{x:M.left,y:y-h},end:{x:A4.w-M.right,y:y-h},thickness:.4,color:RULE});
    target.y=y-h-3;
  }}));
  if(!blocks.length)blocks.push({draw:target=>target.text("No rooms or spaces recorded.",{size:10,gapAfter:7})});
  drawPaginatedRoom(d,title,heading,blocks);
}

function drawRatingBadges(d:Doc,condition:string|null,cleanliness:string|null,showMissing=true) {
  const ratings=ratingBadgeLayout(d,condition,cleanliness,CONTENT_W,showMissing);
  if(ratings.height){d.ensure(ratings.height);ratings.draw(M.left,d.y);d.y-=ratings.height;}
}

/** Short entries without comments can still pair their photograph with the grades. */
function drawCompactItem(d: Doc, number: string, item: PdfReportData["rooms"][number]["items"][number], photo: GridImage): boolean {
  if(!photo.image) return false;
  const {description,notes}=itemCommentFields(item,true);
  if(description||notes)return false;
  const left=M.left+12, leftWidth=CONTENT_W*.51-24, right=M.left+CONTENT_W*.51+9, rightWidth=A4.w-M.right-right-10;
  const ratings=ratingBadgeLayout(d,item.condition,item.cleanliness,leftWidth,false);
  const fields=[
    {t:number+"  "+item.name,f:d.bold,size:11,c:BRAND_900,gap:6},
    {t:item.quantity>1?"Quantity: "+item.quantity:"",f:d.regular,size:9,c:INK,gap:4},
  ].filter(field=>field.t).map(field=>({...field,lines:d.wrap(field.t,field.f,field.size,leftWidth)}));
  const cap=d.wrap(photo.caption+(photo.url?" · View photo":""),d.bold,9,rightWidth);
  const detail=d.wrap([photo.sub,photoCaptureLabel(photo.captureTime)].filter(Boolean).join(" · "),d.regular,8,rightWidth);
  const img=photo.image.scaleToFit(rightWidth,120);
  const height=22+Math.max(ratings.height+fields.reduce((n,f)=>n+f.lines.length*f.size*1.38+f.gap,0),img.height+7+cap.length*12+detail.length*11);
  if(height>230)return false;
  d.ensure(height+9);
  const top=d.y;
  d.page.drawRectangle({x:M.left,y:top-height,width:CONTENT_W,height,color:d.templateInk?rgb(.986,.983,.975):TINT,borderColor:RULE,borderWidth:.5});
  if(d.templateInk){
    d.page.drawRectangle({x:M.left,y:top-height,width:2,height,color:d.templateInk});
    d.page.drawLine({start:{x:right-6,y:top-11},end:{x:right-6,y:top-height+11},color:RULE,thickness:.5});
  }
  let y=top-12;
  for(const [index,f] of fields.entries()){
    for(const line of f.lines){d.page.drawText(line,{x:left,y:y-f.size,size:f.size,font:f.f,color:f.c});y-=f.size*1.38;}
    y-=f.gap;
    if(index===0){ratings.draw(left,y);y-=ratings.height;}
  }
  const ix=right+(rightWidth-img.width)/2,iy=top-9-img.height;
  d.page.drawImage(photo.image,{x:ix,y:iy,...img});
  y=iy-14;
  for(const line of cap){d.page.drawText(line,{x:right,y,size:9,font:d.bold,color:d.templateInk??BRAND_900});y-=12;}
  if(photo.url) drawLink(d,photo.url,{x:right,y:y+8,width:rightWidth,height:top-6-(y+8)});
  for(const line of detail){d.page.drawText(line,{x:right,y,size:8,font:d.regular,color:INK_SOFT});y-=11;}
  d.y=top-height-9;
  return true;
}

function itemEntry(d: Doc, number: string, item: PdfReportData["rooms"][number]["items"][number], previous: PdfReportData["previousItems"][string] | undefined, isCheckOut: boolean, evidence: string[], concise=false) {
  d.ensure(73);
  d.text(number+"  "+item.name,{size:11,font:d.bold,colour:BRAND_900,gapAfter:3});
  drawRatingBadges(d,item.condition,item.cleanliness,!concise);
  if(item.quantity>1) d.text("Quantity: "+item.quantity,{size:9,gapAfter:3});
  const {description,notes}=itemCommentFields(item,concise);
  if(description)drawItemComments(d,"Inspection comments",description);
  if(notes)drawItemComments(d,description?"Additional observations":"Inspection comments",notes);
  if(isCheckOut){
    if(item.changeStatus) d.text("Recorded change: "+label(CHANGE_STATUS_LABELS,item.changeStatus),{size:9,font:d.bold,gapAfter:4});
    if(previous) {
      const prev=[previous.condition?"Condition: "+label(CONDITION_LABELS,previous.condition):"Condition not recorded",previous.cleanliness?"Cleanliness: "+label(CLEANLINESS_LABELS,previous.cleanliness):"Cleanliness not recorded",previous.description].filter(Boolean).join(" · ");
      d.text("Earlier inspection: "+prev,{size:9,colour:INK_SOFT,gapAfter:4});
    } else d.text("Earlier item comparison: not available.",{size:9,colour:INK_SOFT,gapAfter:4});
  }
  if(evidence.length) d.text(concise?"Photographic evidence · "+evidence.length+(evidence.length===1?" photo":" photos"):"Photo evidence: "+evidence.join(", "),{size:8.5,font:d.bold,colour:INK_SOFT,gapAfter:6});
  d.ensure(5);
  d.page.drawLine({start:{x:M.left,y:d.y},end:{x:A4.w-M.right,y:d.y},thickness:.45,color:RULE});
  d.y-=8;
}

type RoomBlock = { draw: (d: Doc) => void; continuation?: string; firstRow?: (d:Doc)=>void };

/** Pack short rooms whole, and long rooms in whole item blocks when possible. */
function drawPaginatedRoom(d:Doc,title:string,heading:(d:Doc)=>void,blocks:RoomBlock[],continuedReference?:(d:Doc)=>void){
  const roomStart=A4.h-M.top, capacity=roomStart-M.bottom;
  const whole=d.measure(doc=>{heading(doc);for(const block of blocks)block.draw(doc);});
  const gap=(d.y===roomStart?0:14);
  if(whole.required<=capacity){
    d.ensure(whole.required+gap);
    if(d.y!==roomStart)d.y-=gap;
    heading(d);
    for(const block of blocks)block.draw(d);
    return;
  }
  // A long room starts with at least its opening text and first usable entry, not just a title.
  const head=d.measure(heading);
  const first=blocks[0] ? d.measure(blocks[0].firstRow??blocks[0].draw).required : 0;
  d.ensure(Math.min(capacity,head.used+first+gap));
  if(d.y!==roomStart)d.y-=gap;
  let activeItem:string|undefined;
  let pageStart=d.y;
  const continuationHeader=(target:Doc)=>{
    sectionHeading(target,title+" (continued)",{outline:false,space:0});
    continuedReference?.(target);
  };
  const continuation=()=>{
    continuationHeader(d);
    if(activeItem)d.text(activeItem+" (continued)",{size:10,font:d.bold,colour:BRAND_900,gapAfter:6});
    pageStart=d.y;
  };
  const continuedCapacity=capacity-d.measure(continuationHeader).used;
  d.onContinuation=continuation;
  try{
    heading(d);
    for(const [i,block] of blocks.entries()){
      activeItem=undefined;
      const remaining=d.y-M.bottom;
      const item=d.measure(block.draw);
      if(item.required<=continuedCapacity) d.ensure(item.required);
      else if(i>0&&d.y<pageStart-1){
        // Even a multi-page item starts with its label and first row, when those fit.
        const firstPart=block.firstRow?d.measure(block.firstRow).required:continuedCapacity;
        if(firstPart>remaining){d.newPage();continuation();}
      }
      activeItem=block.continuation;
      block.draw(d);
    }
  }finally{d.onContinuation=undefined;}
}

/* ------------------------------------------------------------- signatures */

async function drawSignatures(d: Doc, data: PdfReportData, doc: PDFDocument, readObject: typeof getObjectBytes) {
  const standalone=data.report.type==="inventory_only";
  const title=standalone?"Clerk’s sign-off":usesInventoryLayout(data)?"Sign-off & declarations":"Declaration & signatures";
  const blocks:RoomBlock[]=[];
  const missingImageBlocks:RoomBlock[]=[];
  let missingSignatures=0;
  const cards:{sig:PdfReportData["signatures"][number];image:PDFImage}[]=[];
  for(const sig of data.signatures) {
    const signer=(ROLE_LABELS[sig.signerRole]??sig.signerRole)+" — "+sig.signerName;
    const bytes=await readObject(sig.storageKey,AbortSignal.timeout(6500));
    const image=bytes?await embedPhoto(doc,bytes,"image/png"):null;
    if(!image){
      missingSignatures++;
      if((data.finalReview||data.strictSignatures) && ["clerk","tenant"].includes(sig.signerRole))throw new Error("A required signature image is unavailable. Do not send an incomplete final report.");
    }
    if(image)cards.push({sig,image});
    const writeText=(target:Doc)=>{
      target.text(signer,{size:11,font:target.bold,colour:BRAND_900,gapAfter:4});
      target.text([sig.signerEmail,"Signed "+ukDateTime(sig.signedAt)].filter(Boolean).join(" · "),{size:9,gapAfter:6});
      if(sig.statement) target.text(sig.statement,{size:9,gapAfter:6});
    };
    (image?blocks:missingImageBlocks).push({continuation:signer,firstRow:writeText,draw:target=>{
      writeText(target);
      if(image){
        const w=186,h=68,pad=6;
        target.ensure(h+12);
        const y=target.y-h;
        target.page.drawRectangle({x:M.left,y,width:w,height:h,color:WHITE,borderColor:RULE,borderWidth:.65});
        const size=image.scaleToFit(w-pad*2,h-pad*2);
        target.page.drawImage(image,{x:M.left+(w-size.width)/2,y:y+(h-size.height)/2,...size});
        target.y=y-12;
      }else target.text("Signature image unavailable in this export. The signing record above is retained; verify the original signature before relying on it.",{size:9,font:target.bold,colour:DANGER,gapAfter:12});
    }});
  }
  if(data.report.type==="check_in"&&cards.length===2&&data.signatures.length===2&&cards.some(c=>c.sig.signerRole==="clerk")&&cards.some(c=>c.sig.signerRole==="tenant")){
    const width=(CONTENT_W-12)/2,pad=11,step=12,signatureHeight=65;
    const sorted=[...cards].sort((a,b)=>a.sig.signerRole==="clerk"?-1:b.sig.signerRole==="clerk"?1:0);
    const measurements=sorted.map(({sig,image})=>({
      sig,image,name:d.wrap(sig.signerName,d.bold,10,width-pad*2),
      meta:d.wrap([sig.signerEmail,"Signed "+ukDateTime(sig.signedAt)].filter(Boolean).join(" · "),d.regular,9,width-pad*2),
      statement:d.wrap(sig.statement??"",d.regular,9,width-pad*2),
    }));
    const height=Math.max(...measurements.map(c=>c.name.length*step+c.meta.length*step+c.statement.length*step+signatureHeight+54));
    if(height<=330)blocks.splice(0,2,{draw:target=>{
      target.ensure(height+12);
      const top=target.y;
      measurements.forEach((card,i)=>{
        const left=M.left+i*(width+12);
        target.page.drawRectangle({x:left,y:top-height,width,height,color:WHITE,borderColor:RULE,borderWidth:.65});
        target.page.drawRectangle({x:left,y:top-27,width,height:27,color:TINT});
        target.page.drawText(i===0?"Inspector signature":"Tenant signature",{x:left+pad,y:top-17,size:10,font:target.bold,color:BRAND_900});
        const iy=top-36-signatureHeight;
        target.page.drawRectangle({x:left+pad,y:iy,width:width-2*pad,height:signatureHeight,borderColor:RULE,borderWidth:.5,color:WHITE});
        const size=card.image.scaleToFit(width-2*pad-8,signatureHeight-8);
        target.page.drawImage(card.image,{x:left+(width-size.width)/2,y:iy+(signatureHeight-size.height)/2,...size});
        let y=iy-14;
        for(const line of card.name){target.page.drawText(line,{x:left+pad,y,size:10,font:target.bold,color:BRAND_900});y-=step;}
        for(const line of [...card.meta,...card.statement]){target.page.drawText(line,{x:left+pad,y,size:9,font:target.regular,color:INK_MID});y-=step;}
      });
      target.y=top-height-12;
    }});
  }
  const signedRoles=new Set(data.signatures.map(s=>s.signerRole));
  const pending=data.report.type==="mid_term"?[]:(data.report.type==="inventory_only"?["clerk"]:["clerk","tenant"]).filter(role=>!signedRoles.has(role)).map(role=>ROLE_LABELS[role]);
  // Retain unavailable signing records, but show actual signature images last.
  blocks.unshift(...missingImageBlocks);
  // Show status and pending signatures before the actual cards. No trailing
  // status-only overflow page may follow a recorded signature.
  blocks.unshift({draw:target=>{
  if(data.report.type==="mid_term") target.text("Tenant signature is optional and records attendance only; it is not a requirement for issuing this inspection.",{size:9,colour:INK_SOFT,gapAfter:7});
  if(data.tenantDeadlineAt) target.text("Review period ended "+ukDateTime(new Date(data.tenantDeadlineAt))+". No tenant signature was received. No tenant agreement is implied.",{size:10,font:target.bold,gapAfter:8});
  if(data.clerkCopy&&!standalone&&!data.tenantDeadlineAt) target.text("Clerk-signed copy issued without tenant signature. No tenant agreement is implied.",{size:10,font:target.bold,gapAfter:8});
  if(pending.length) target.text("No signature recorded for: "+pending.join(", ")+".",{size:9,colour:INK_SOFT,gapAfter:7});
  if(data.tenantReview) target.text(data.finalReview?"Final review completed. Both required signatures are recorded.":"Tenant response locked on submission. Staff review is "+(data.tenantReview.groups.some(g=>!g.history.length)?"in progress.":"complete; awaiting final issue."),{size:9,font:target.bold,colour:BRAND_900,gapAfter:8});
  else target.text(data.report.lockedAt?"Finalised and locked "+ukDateTime(data.report.lockedAt):"Not finalised; the report is not locked.",{size:9,font:target.bold,colour:BRAND_900,gapAfter:8});
  }});
  drawPaginatedRoom(d,title,target=>{
    sectionHeading(target,title,{space:0});
    if(data.report.type!=="check_in")target.text(standalone?"The clerk signs the observations recorded on the day. Once finalised, any correction is recorded separately.":SIGNATURE_GUIDE,{size:9.5,gapAfter:10});
    if(data.report.type==="check_in"){
      target.text("Tenant present during inspection: "+(data.report.tenantPresent?"Yes":"No"),{size:10,font:target.bold,colour:BRAND_900,gapAfter:6});
      target.text(DECLARATION,{size:9.5,gapAfter:9});
      target.text("Any alarm test is evidenced only by the recorded test and result. Signing this report does not confirm that an unrecorded test took place.",{size:9.5,gapAfter:10});
    }
    if(!data.signatures.length&&!usesInventoryLayout(data)) target.text("No signatures recorded.",{size:10,font:target.bold,gapAfter:10});
  },blocks);
  return missingSignatures;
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

/**
 * Inventory photos arrive at phone resolution. On large reports, decode and
 * orient each original once, then encode bounded JPEG derivatives in libvips.
 * Match the portable path's size/quality ladder and retain it as a fallback.
 */
async function encodeLargeInventoryPhoto(
  sharp: NonNullable<Awaited<NonNullable<typeof sharpModule>>>,
  bytes: Uint8Array, maxSide: number, quality: number, maxBytes: number,
) {
  try {
    const {data,info}=await sharp(bytes,{limitInputPixels:40_000_000,failOn:"warning"})
      .autoOrient().resize(maxSide,maxSide,{fit:"inside",withoutEnlargement:true})
      .flatten({background:"#ffffff"}).toColourspace("srgb").raw()
      .toBuffer({resolveWithObject:true});
    const raw={width:info.width,height:info.height,channels:info.channels};
    let side=maxSide;
    for(let pass=0;pass<=9;pass++){
      const output=await sharp(data,{raw}).resize(side,side,{fit:"inside",withoutEnlargement:true})
        .jpeg({quality,optimiseCoding:true}).toBuffer();
      if(output.byteLength<=maxBytes)return output;
      if(side===220&&quality===38)break;
      side=Math.max(220,Math.floor(side*.78));
      quality=Math.max(38,quality-7);
    }
  }catch{/* Keep the established portable decoder for unsupported or unusual images. */}
  return null;
}

export type PdfEvidenceSummary={missingPhotos:number;thumbnailFallbacks:number;missingSignatures:number};

export async function buildReportPdf(data: PdfReportData, readObject: typeof getObjectBytes = getObjectBytes, requireCompleteEvidence = false, onEvidence?: (summary:PdfEvidenceSummary)=>void): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`${data.illustratedSample&&data.report.type==="check_out"?"Inventory & Check-Out":REPORT_TYPE_LABELS[data.report.type as ReportType] ?? "Report"} — ${data.property.addressLine1}`);
  doc.setAuthor("In360View");
  doc.setCreator("In360View");
  doc.setProducer("In360View");
  doc.setSubject("Property inventory and schedule of condition");

  const d = new Doc(doc, {
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    italic: await doc.embedFont(StandardFonts.HelveticaOblique),
  });

  d.compactCheckIn=usesInventoryLayout(data);
  if(data.reportTemplate && /^#[0-9a-f]{6}$/i.test(data.reportTemplate.accent)){
    const n=parseInt(data.reportTemplate.accent.slice(1),16);
    d.templateInk=rgb(...([(n>>16)&255,(n>>8)&255,n&255].map(v=>.035+v/255*.30) as [number,number,number]));
  }
  const rawLogo = data.logoBytes ? await embedPhoto(doc,data.logoBytes,"image/png") : null;
  // Use the same visible artwork bounds on the cover and inside pages.
  const logo=rawLogo&&data.logoBytes?await embedReportWordmark(doc,data.logoBytes,rawLogo):rawLogo;
  const midTerm = data.report.type === "mid_term";
  const inventoryLayout = usesInventoryLayout(data);
  if(inventoryLayout) d.display=d.compactCheckIn?d.bold:await doc.embedFont(StandardFonts.TimesRoman);
  const rawBrand=inventoryLayout&&data.brandLogoBytes?await embedPhoto(doc,data.brandLogoBytes,"image/png"):null;
  const brand=rawBrand&&data.brandLogoBytes&&!logo?await embedReportWordmark(doc,data.brandLogoBytes,rawBrand):rawBrand;
  const interiorLogo=inventoryLayout?logo??brand:logo;
  // Keep original evidence in storage. Embed only display-sized derivatives in the PDF.
  // Allocate an approximately 6 MB image budget, leaving headroom for text, branding and signatures.
  const evidenceCount=data.photos.length+(data.tenantReview?.groups.reduce((n,g)=>n+g.photos.length,0)??0)+1;
  const photoBudget=Math.min(110_000,Math.floor(5_500_000/Math.max(1,evidenceCount)));
  // A cover fills a substantial portion of an A4 page; never let hundreds of
  // small evidence images squeeze it down to a thumbnail-sized derivative.
  // Preserve the original in storage and cap the extra PDF cost at 600 KB.
  const coverBudget=600_000;
  const accelerated = !midTerm && evidenceCount-1>120;
  const inventoryEncoder=accelerated ? await (sharpModule ??= import("sharp").then(module => module.default).catch(() => null)) : null;
  if(accelerated)console.info("INVENTORY_PDF_IMAGE_PIPELINE",{photos:evidenceCount-1,encoder:inventoryEncoder?"native":"portable"});
  let processed=0,portableFallbacks=0;
  const displayImage=async(bytes:Uint8Array,budget=photoBudget,isCover=false)=>{
    const maxSide=isCover?2400:1100,quality=isCover?90:72;
    try {
      let jpeg:Uint8Array;
      if (midTerm||isCover) jpeg=await encodeMidTermPhoto(bytes,maxSide,quality,budget);
      else {
        const native=inventoryEncoder?await encodeLargeInventoryPhoto(inventoryEncoder,bytes,maxSide,quality,budget):null;
        if (accelerated&&!native) portableFallbacks++;
        jpeg=native??await cleanTenantImage(Buffer.from(bytes),"photo",{maxSide,quality,maxBytes:budget});
      }
      // pdf-lib 1.17 reads the backing buffer from byte zero, even for a sliced Buffer.
      const exactJpeg = jpeg.byteOffset===0 && jpeg.byteLength===jpeg.buffer.byteLength ? jpeg : Uint8Array.from(jpeg);
      return await doc.embedJpg(exactJpeg);
    } catch { return null; }
    finally {
      if(accelerated&&++processed%64===0)console.info("INVENTORY_PDF_IMAGE_PROGRESS",{processed,portableFallbacks});
    }
  };
  const missing = new Set<string>();
  let recoveredFromThumbnail = 0;
  const renderStoredPhoto = async (photo: {storageKey:string;thumbKey?:string|null}, budget=photoBudget,isCover=false) => {
    const keys = [...new Set([photo.storageKey, photo.thumbKey].filter((key): key is string => Boolean(key)))];
    const read = (key: string) => readObject(key,AbortSignal.timeout(6500)).catch(() => null);
    const unreadable = new Set<string>();
    for (const key of keys) {
      const bytes = await read(key);
      if (!bytes?.length) { unreadable.add(key); continue; }
      const image = await displayImage(bytes,budget,isCover);
      if (image) { if (key !== photo.storageKey) recoveredFromThumbnail++; return image; }
    }
    // Retry a failed storage read once; don't repeatedly decode the same bad bytes.
    if (unreadable.size) {
      await new Promise(resolve => setTimeout(resolve,100));
      for (const key of unreadable) {
        const bytes = await read(key);
        const image = bytes?.length ? await displayImage(bytes,budget,isCover) : null;
        if (image) { if (key !== photo.storageKey) recoveredFromThumbnail++; return image; }
      }
    }
    return null;
  };
  if (data.customLogo && !logo) throw new Error("The report logo could not be embedded. Please re-upload the logo in Account.");

  /* Cover photograph: the uploaded front elevation wins over a guess. */
  const roomNameById = (roomId: string) => data.rooms.find((r) => r.id === roomId)?.name;
  const coverChoice = data.reportTemplate?.showCoverPhoto === false ? null : data.property.frontPhotoKey
    ? { storageKey: data.property.frontPhotoKey, thumbKey: data.property.frontPhotoThumbKey }
    : midTerm || hasWideCover(data.report.type) ? null : pickCoverPhoto(data.photos, roomNameById);
  const cover = coverChoice ? await renderStoredPhoto(coverChoice,coverBudget,true) : null;
  if (coverChoice && !cover) missing.add("cover");

  d.newPage();
  await drawCover(d, data, { cover, logo, brand });
  if(!midTerm&&!hasWideCover(data.report.type)&&data.galleryUrl&&data.property.frontPhotoKey){const link=galleryImageLink(data.galleryUrl,"cover")!;if(cover){const height=inventoryLayout?540:535;drawLink(d,link,{x:0,y:A4.h-height,width:A4.w,height});}else {const y=inventoryLayout?96:A4.h-65;d.page.drawText("View cover photograph",{x:M.left,y,size:10,font:d.bold,color:BRAND});drawLink(d,link,{x:M.left,y:y-5,width:160,height:18});}}
  // Every report type has a dedicated cover; content starts on page two.
  d.newPage();

  const checklist = data.report.type === "mid_term" && data.rooms.some(room => room.roomType === checklistRoomType);
  const contentsIndex=midTerm?undefined:d.pages.length-1;
  let glossaryAnchors:GlossaryAnchors|undefined;
  if (midTerm) {
    if (!checklist) drawSummary(d, data);
    else {
      sectionHeading(d,"Inspection at a glance");
      d.text("Routine visual visit covering observed condition and any recorded follow-up.",{size:9.5,gapAfter:8});
      summaryTable(d,[
        {label:"Property address",value:cleanAddress([data.property.addressLine1,data.property.addressLine2,data.property.city,data.property.postcode])},
        {label:"Report reference",value:data.report.reference??data.report.id.slice(0,8).toUpperCase()},
        {label:"Inspection date",value:shortDate(data.report.inspectionDate)},
        {label:"Prepared for",value:coverRecipient(data)},
        {label:"Inspector",value:data.report.clerkName??"In360View"},
        {label:"Tenant present",value:data.report.tenantPresent?"Yes":"No"},
      ]);
    }
  } else {
    if(inventoryLayout) {
      // Explain the report's ratings and evidence labels before showing assessments.
      // Contents pages are inserted ahead of the glossary after final pagination.
      glossaryAnchors=drawInventoryGlossary(d);
      d.newPage();
      drawInventorySummary(d,data);
    }else {
      drawSummary(d,data);
      d.text("Photo references identify the evidence associated with each entry.",{size:9,colour:INK_SOFT,gapAfter:5});
    }
    d.newPage();
  }
  if(data.galleryUrl&&!inventoryLayout){d.ensure(54);const y=d.y;d.text("View private photo gallery — browse by room or select any linked photograph.",{size:10,font:d.bold,colour:BRAND,gapAfter:5});drawLink(d,data.galleryUrl,{x:M.left,y:d.y,width:CONTENT_W,height:y-d.y});d.text("Links allow anyone holding this report to view its stored evidence. Share only with authorised recipients; access is subject to revocation and retention.",{size:8.5,colour:INK_SOFT,gapAfter:8});}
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
  // Inventory places photos beside individual items. Warm the cache across
  // those small groups, so a one-photo item does not serialise the entire PDF.
  // Bound storage and decode work; layout order is unchanged.
  if (!midTerm) await mapPdfWork(data.photos, inventoryEncoder ? 6 : 4, loadImage);
  const renderGroup = async (rows: {photo:PdfPhoto; caption:string; sub?:string|null}[]) => {
    const images = await mapPdfWork(rows, 4, async ({photo,caption,sub}) => ({
      image:await loadImage(photo),caption,sub:sub??null,captureTime:photo.captureTime,url:galleryImageLink(data.galleryUrl,photo.id),
    }));
    for (const row of images) if (!row.image) missing.add(row.caption);
    return images;
  };

  if(inventoryLayout){
    drawRoomRatingSchedule(d,data);
    d.newPage();
  }
  const findingLinks=inventoryLayout?drawKeyFindingsPage(d,data):[];
  if(inventoryLayout)d.newPage();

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
  if(inventoryLayout) {
    const standalone=data.report.type==="inventory_only";
    const servicesTitle=standalone?"Keys, readings & alarm observations":"Keys, meters & alarms";
    const evidenceRefs=new Map(sections.flatMap(section=>section.photos).map((p,i)=>[p.id,"E"+String(i+1).padStart(2,"0")]));
    const entries=[
      ...data.meters.map(m=>({title:meterName(m.meterType)+" meter",detail:[m.reading?"Reading: "+m.reading:"Reading: Not recorded",m.location&&"Location: "+m.location,m.serialNumber&&"Serial: "+m.serialNumber,m.notes&&"Notes: "+m.notes].filter(Boolean).join(" · ")||"No reading, serial or location recorded.",pictures:data.photos.filter(p=>m.id&&p.meterId===m.id),alert:false})),
      ...data.keys.map(k=>({title:k.description,detail:[k.quantity+" key"+(k.quantity===1?"":"s")+(standalone?" recorded":""),k.notes].filter(Boolean).join(" · "),pictures:data.photos.filter(p=>k.id&&p.keyId===k.id),alert:false})),
      ...(data.alarms??[]).map(a=>({title:alarmName(a.alarmType),detail:[a.status&&"Recorded status: "+(ALARM_STATUS_LABELS[a.status]??"Not recorded"),a.location,a.notes].filter(Boolean).join(" · ")||"No check recorded.",pictures:data.photos.filter(p=>p.alarmId===a.id),alert:a.status==="not_working"||a.status==="missing"})),
    ];
    const blocks:RoomBlock[]=[];
    if(!entries.length)blocks.push({draw:doc=>doc.text("No keys, meter readings or alarm checks were recorded.",{size:9.5,gapAfter:10})});
    for(const row of entries){
      const entry=(doc:Doc)=>{
        doc.ensure(46);
        doc.text(row.title,{size:11,font:doc.bold,colour:BRAND_900,gapAfter:4});
        doc.text(row.detail,{size:10,colour:row.alert?DANGER:INK,gapAfter:8});
        if(d.compactCheckIn&&row.pictures.length)doc.text("Photo evidence: "+row.pictures.map(p=>evidenceRefs.get(p.id)).join(", "),{size:8.5,colour:BRAND_900,gapAfter:8});
      };
      const images=!d.compactCheckIn&&row.pictures.length?await renderGroup(row.pictures.map(photo=>({photo,caption:evidenceRefs.get(photo.id)!,sub:[row.title,photo.caption].filter(Boolean).join(" · ")}))):[];
      blocks.push({continuation:row.title,draw:doc=>{entry(doc);drawInventoryPhotos(doc,images);},firstRow:entry});
    }
    if(d.compactCheckIn&&sections.length){
      const images=await renderGroup(entries.flatMap(row=>row.pictures.map(photo=>({photo,caption:evidenceRefs.get(photo.id)!,sub:[row.title,photo.caption].filter(Boolean).join(" · ")}))));
      const heading=(doc:Doc)=>doc.text("Photographic evidence",{size:9,font:doc.bold,colour:INK_SOFT,gapAfter:7});
      blocks.push({
        draw:doc=>{heading(doc);drawInventoryPhotos(doc,images);},
        firstRow:doc=>{heading(doc);drawInventoryPhotos(doc,images.slice(0,3));},
      });
    }
    drawPaginatedRoom(d,servicesTitle,doc=>sectionHeading(doc,servicesTitle,{space:0}),blocks);
  } else if (!checklist || sections.length) {
    sectionHeading(d,"Keys, meters & alarms",{space:100});
    if(data.keys.length) summaryTable(d,data.keys.map(k=>({label:"Keys",value:k.quantity+" recorded · "+k.description+(k.notes?" · "+k.notes:"")})));
    if(data.meters.length) for(const m of data.meters) meterTable(d,meterName(m.meterType)+" meter",[
      ["Reading",m.reading||"Not recorded"],["Serial number",m.serialNumber||"Not recorded"],["Location",m.location||"Not recorded"],...(m.notes?[["Notes",m.notes] as [string,string]]:[])
    ]);
    if(data.alarms?.length) summaryTable(d,data.alarms.map(a=>({label:alarmName(a.alarmType),value:[ALARM_STATUS_LABELS[a.status??""]??"Not recorded",a.location,a.notes].filter(Boolean).join(" · "),alert:a.status==="not_working"||a.status==="missing"})));
    if(!data.keys.length&&!data.meters.length&&!data.alarms?.length) d.text("No keys, meter readings or alarm checks recorded in these fields.",{size:9,gapAfter:8});
    const rows=sections.flatMap(section=>section.photos.map(photo=>({photo,sub:[section.title,photo.caption].filter(Boolean).join(" · ")})));
    drawPhotoPairs(d,await renderGroup(rows.map((row,index)=>({...row,caption:"E"+String(index+1).padStart(2,"0")}))));
  }

  const itemPhotoIds=new Set(data.photos.flatMap(p=>p.itemId?[p.itemId]:[]));
  const unassessedRegister:{room:string;refs:string[]}[]=[];
  for(const [roomIndex,room] of data.rooms.entries()) {
    const roomNumber=String(roomIndex+1).padStart(2,"0");
    const roomPhotos=data.photos.filter(p=>p.itemId?room.items.some(i=>i.id===p.itemId):p.roomId===room.id&&!p.meterId&&!p.keyId&&!p.alarmId);
    if(d.compactCheckIn){
      const title=roomNumber+" / "+room.name;
      const split=splitInventoryItems(room.items,itemPhotoIds);
      const refs=new Map(roomPhotos.map((p,i)=>[p.id,roomNumber+"-P"+String(i+1).padStart(2,"0")]));
      const itemRefs=new Map(room.items.map((item,i)=>[item.id,roomNumber+"."+String(i+1).padStart(2,"0")]));
      const media=(photos:PdfPhoto[],single=false)=>renderGroup(photos.map(photo=>({photo,caption:refs.get(photo.id)!,sub:[single?null:photo.itemId?"Item "+itemRefs.get(photo.itemId):"Room overview",photo.caption].filter(Boolean).join(" · ")})));
      const blocks:RoomBlock[]=[];
      const overview=await media(roomPhotos.filter(p=>!p.itemId));
      if(overview.length)blocks.push({draw:doc=>drawInventoryPhotos(doc,overview),firstRow:doc=>drawInventoryPhotos(doc,overview.slice(0,3))});
      if(split.unassessed.length)unassessedRegister.push({room:title,refs:split.unassessed.map(i=>itemRefs.get(i.id)+" "+i.name)});
      for(const item of split.recorded){
        const ref=itemRefs.get(item.id)!;
        const linked=roomPhotos.filter(p=>p.itemId===item.id);
        const images=await media(linked,linked.length===1);
        const writeFinding=(doc:Doc)=>itemEntry(doc,ref,item,undefined,false,linked.map(p=>refs.get(p.id)!),true);
        blocks.push({
          continuation:ref+" "+item.name,
          draw:doc=>{
            if(images.length===1&&drawCompactItem(doc,ref,item,images[0]))return;
            writeFinding(doc);
            drawInventoryPhotos(doc,images);
          },
          firstRow:doc=>{writeFinding(doc);drawInventoryPhotos(doc,images.slice(0,3));},
        });
      }
      if(!split.recorded.length&&!split.unassessed.length)blocks.push({draw:doc=>doc.text("No item entries recorded.",{size:9,gapAfter:8})});
      const roomGlossary=(target:Doc)=>{if(glossaryAnchors)drawRoomGlossary(target,glossaryAnchors);};
      drawPaginatedRoom(d,title,doc=>{
        sectionHeading(doc,title,{space:0,roomId:room.id});
        roomGlossary(doc);
        drawRatingBadges(doc,room.condition,room.cleanliness);
        if(room.notes?.trim())doc.text(room.notes,{size:10,gapAfter:8});
      },blocks,roomGlossary);
      continue;
    }
    d.y-=5;
    if(checklist){
      d.ensure(64);
      if(room.name==="Reception Rooms & Bedrooms") d.text("4. INTERIOR CONDITION",{size:13,font:d.bold,gapAfter:5});
      d.text(room.name,{size:12,font:d.bold,gapAfter:5});
    } else {
      sectionHeading(d,roomNumber+" / "+room.name,{space:inventoryLayout?(roomPhotos.some(p=>!p.itemId)?252:112):100});
      drawRatingBadges(d,room.condition,room.cleanliness);
    }
    if(room.notes?.trim()) d.text(room.notes,{size:10,gapAfter:8});
    const split=splitInventoryItems(room.items,itemPhotoIds);
    const listed=checklist?room.items:split.recorded;
    const refs=new Map(roomPhotos.map((p,i)=>[p.id,roomNumber+"-P"+String(i+1).padStart(2,"0")]));
    const itemRefs=new Map(room.items.map((item,i)=>[item.id,roomNumber+"."+String(i+1).padStart(2,"0")]));
    const renderRoomPhotos=async (photos:PdfPhoto[])=>drawInventoryPhotos(d,await renderGroup(photos.map(photo=>({photo,caption:refs.get(photo.id)!,sub:[photo.itemId?"Item "+itemRefs.get(photo.itemId):"Room overview",photo.caption].filter(Boolean).join(" · ")}))));
    if(inventoryLayout){
      const overview=roomPhotos.filter(p=>!p.itemId);
      if(overview.length)await renderRoomPhotos(overview);
      if(split.unassessed.length)unassessedRegister.push({room:roomNumber+" / "+room.name,refs:split.unassessed.map(i=>itemRefs.get(i.id)+" "+i.name)});
    }
    for(const item of listed){
      if(room.roomType===checklistRoomType){
        const answer=item.name==="Repairs Needed"?item.notes:item.description;
        d.text(item.name+": "+(answer||"Not recorded"),{size:10,gapAfter:4});
        if(item.description==="Observed"&&item.notes&&item.name!=="Repairs Needed") d.text("Details: "+item.notes,{size:9,gapAfter:4});
        continue;
      }
      const linked=roomPhotos.filter(p=>p.itemId===item.id);
      if(inventoryLayout&&linked.length) d.ensure(250);
      itemEntry(d,itemRefs.get(item.id)!,item,item.previousItemId?data.previousItems[item.previousItemId]:undefined,isCheckOut,linked.map(p=>refs.get(p.id)!),inventoryLayout);
      if(inventoryLayout&&linked.length)await renderRoomPhotos(linked);
    }
    if(!inventoryLayout&&!checklist&&split.unassessed.length){
      d.ensure(48);
      d.text("Unassessed template entries ("+split.unassessed.length+")",{size:9.5,font:d.bold,colour:INK_SOFT,gapAfter:4});
      d.text(split.unassessed.map(i=>itemRefs.get(i.id)+" "+i.name).join(" · "),{size:9,colour:INK_SOFT,gapAfter:9});
    }
    if(!listed.length&&!split.unassessed.length) d.text("No item entries recorded.",{size:9,gapAfter:8});
    if(!inventoryLayout&&roomPhotos.length){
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

  let missingTenantPhotos=0;
  if(data.tenantReview){
    const review=data.tenantReview;
    const title=inventoryLayout?"Tenant review":"Tenant feedback & review";
    const blocks:RoomBlock[]=[];
    for(const g of review.groups){
      const images=await mapPdfWork(g.photos,4,async p=>{
        const image=p.storageKey?await renderStoredPhoto({storageKey:p.storageKey}):null;
        if(!image){
          missingTenantPhotos++;
          if(data.finalReview)throw new Error("A tenant photograph is unavailable. The final report has not been issued.");
        }
        return {image,caption:"Tenant evidence",sub:p.caption||null,url:galleryImageLink(data.galleryUrl,"tenant-"+p.assetId)};
      });
      const writeObservation=(target:Doc)=>{
        target.text(g.label,{size:11,font:target.bold,colour:BRAND_900,gapAfter:5});
        for(const comment of g.comments)target.text("Tenant observation: "+comment,{size:10,gapAfter:4});
      };
      blocks.push({continuation:g.label,firstRow:target=>{
        writeObservation(target);
        drawPhotoPairs(target,images.slice(0,target.compactCheckIn?3:2));
      },draw:target=>{
        writeObservation(target);
        drawPhotoPairs(target,images);
        if(!g.history.length)target.text("Staff decision: awaiting review",{size:9,font:target.bold,gapAfter:8});
        for(const decision of g.history){
          target.text("Staff decision: "+(decision.decision==="accepted"?"Accepted":"Not accepted")+" — "+decision.reviewer+" · "+ukDateTime(new Date(decision.at)),{size:9,font:target.bold,gapAfter:4});
          if(decision.comment)target.text(decision.comment,{size:10,gapAfter:6});
        }
      }});
    }
    // Keep the snapshot identifier in the report without presenting it as a tenant observation.
    blocks.push({draw:target=>target.text("Reviewed snapshot reference (SHA-256): "+review.snapshotHash,{size:8,colour:INK_SOFT,gapAfter:10})});
    drawPaginatedRoom(d,title,target=>{
      sectionHeading(target,title,{space:0});
      target.text((inventoryLayout?"":"Tenant response: ")+(review.approval==="approved"?(inventoryLayout?"Approved without additional comments":"Approved without additional observations"):review.approval==="with_observations"?"Signed with observations":"Signed response"),{size:10,font:target.bold,gapAfter:6});
      target.text("Submitted "+ukDateTime(new Date(review.submittedAt!))+(inventoryLayout?".":". Tenant evidence and staff decisions are recorded separately from the original inspection."),{size:9,gapAfter:8});
      if(!review.groups.length&&!inventoryLayout)target.text("No additional comments or photographs submitted.",{size:10,gapAfter:9});
    },blocks);
    if(!d.compactCheckIn) d.newPage();
  }
  let missingSignatures=0;
  if(inventoryLayout){
    if(unassessedRegister.length){
      const registerHeight=75+unassessedRegister.reduce((height,row)=>height+35+d.wrap(row.refs.join("  ·  "),d.regular,9,CONTENT_W).length*13,0);
      if(d.y-M.bottom<Math.min(registerHeight,d.compactCheckIn?105:290)) d.newPage();
      sectionHeading(d,"Unassessed item register",{space:92});
      d.text("These are checklist prompts only. No item-level finding was recorded for them.",{size:9.5,gapAfter:10});
      for(const row of unassessedRegister){
        if(d.compactCheckIn){
          d.ensure(25);
          d.rich([{text:row.room+": ",font:d.bold,colour:BRAND_900},{text:row.refs.join("  ·  ")}],{size:9.5,gapAfter:7});
        }else{
          d.ensure(44);
          d.text(row.room,{size:10,font:d.bold,colour:BRAND_900,gapAfter:4});
          d.text(row.refs.join("  ·  "),{size:9,gapAfter:10});
        }
      }
    }
    // Put the factual notice, safety and review guidance immediately before
    // the declaration, so the signature is the final section of the report.
    d.ensure(300);
    drawInventoryGuidance(d,data);
    d.newPage();
    missingSignatures=await drawSignatures(d,data,doc,readObject);
  }else{
    // Check-out and mid-term also keep legal guidance before signatures.
    if(d.y!==A4.h-M.top)d.newPage();
    drawFrontMatter(d,data.report.type);
    if(!midTerm || data.signatures.length || data.tenantReview){
      if(d.y!==A4.h-M.top)d.newPage();
      missingSignatures=await drawSignatures(d,data,doc,readObject);
    }
  }
  if(contentsIndex!==undefined){
    const count=Math.max(1,Math.ceil(d.outline.length/CONTENTS_ROWS));
    for(const entry of d.outline) if(entry.page>contentsIndex) entry.page+=count;
    for(let i=0;i<count;i++){
      const page=doc.insertPage(contentsIndex+i,[A4.w,A4.h]);
      d.pages.splice(contentsIndex+i,0,page);
    }
    for(let i=0;i<count;i++){
      const page=d.pages[contentsIndex+i];
      const start=i*CONTENTS_ROWS;
      drawContentsPage(d,page,d.outline.slice(start,start+CONTENTS_ROWS),i,count);
    }
  }
  linkFindingsToRooms(d,findingLinks);
  if (midTerm) {
    d.pages.forEach((page, index) => {
      if (index === 0) return;
      if(logo){const size=logo.scaleToFit(74,16);page.drawImage(logo,{x:M.left,y:26-size.height/2,...size});}else page.drawText("In360View",{x:M.left,y:23,size:9,font:d.bold,color:BRAND});
      const label = `Page ${index + 1} of ${d.pages.length}`;
      page.drawText(label, { x: A4.w - M.right - d.regular.widthOfTextAtSize(label, 8), y: 26, size: 8, font: d.regular, color: INK_SOFT });
    });
  } else {
    drawFrames(d, data, interiorLogo);
  }
  const bytes=await doc.save();
  onEvidence?.({missingPhotos:missing.size+missingTenantPhotos,thumbnailFallbacks:recoveredFromThumbnail,missingSignatures});
  return bytes;
}
