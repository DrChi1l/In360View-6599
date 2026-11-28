import { expect, test } from "bun:test";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import {
  CHECKLIST_SECTIONS,
  DEFAULT_COLOUR,
  DEFAULT_HEADING,
  checklistOptions,
  isInspection,
  ownsLogoKey,
  parseBranding,
  sectionDone,
} from "../src/api/lib/checklist";
import { newReference } from "../src/api/lib/ids";
import { buildInspectionPdf } from "../src/api/lib/inspection-pdf";
import { reportLabel } from "../src/api/lib/report-label";

test("the form has the sections and lines of the paper report", () => {
  expect(CHECKLIST_SECTIONS.map((s) => s.lines.length)).toEqual([3, 7, 1, 7, 11, 6, 3, 2, 0]);
  for (const s of CHECKLIST_SECTIONS) expect(new Set(s.lines.map((l) => l.name)).size).toBe(s.lines.length);
});

const dartFile = join(import.meta.dir, "../../../../lib/api/checklist.dart");

test.skipIf(!existsSync(dartFile))("matches the inspector app's form", () => {
  const dart = readFileSync(dartFile, "utf8");
  const types = [...dart.matchAll(/type: '(chk_[a-z]+)'/g)].map((m) => m[1]);
  expect(types).toEqual(CHECKLIST_SECTIONS.map((s) => s.type));
  const damp = /const _damp|_damp\)/;
  expect(dart).toMatch(damp);
  const blocks = dart.slice(dart.indexOf("const checklistSections")).split("ChecklistSection(").slice(1);
  const kinds: Record<string, string> = { _clean: "good,fair,poor|Needs Attention", _alarm: "fair,poor|Needs Attention", _damp: "fair,poor|Needs Maintenance", _observed: "good,damaged|Observed", _grade: "good,fair,poor|Needs Maintenance" };
  CHECKLIST_SECTIONS.forEach((section, i) => {
    const lines = [...blocks[i]!.matchAll(/ChecklistLine\('([^']+)'(?:, (_\w+))?\)/g)];
    expect(lines.map((m) => m[1])).toEqual(section.lines.map((l) => l.name));
    expect(lines.map((m) => kinds[m[2] ?? "_grade"])).toEqual(
      section.lines.map((l) => `${l.options.map((o) => o.value).join()}|${l.options.at(-1)!.label}`),
    );
  });
});

test("inspections are told apart from mid-term reports", () => {
  expect(newReference("inspection")).toMatch(/^IR-[A-Z0-9]+$/);
  expect(isInspection("mid_term", "IR-ABC")).toBe(true);
  expect(isInspection("mid_term", "MT-ABC")).toBe(false);
  expect(isInspection("check_in", "IR-ABC")).toBe(false);
  expect(reportLabel("mid_term", "IR-ABC")).toBe("Property Inspection");
  expect(reportLabel("mid_term", "MT-ABC")).toBe("Mid-Term Inspection");
});

test("answers and section progress", () => {
  expect(checklistOptions("chk_safety", "CO Alarms Working").map((o) => o.value)).toEqual(["fair", "poor"]);
  expect(checklistOptions("chk_kitchen", "Flooring", "excellent").at(-1)).toEqual({ value: "excellent", label: "Excellent" });
  expect(sectionDone({ items: [{ condition: "good" }, { condition: null }] })).toBe(false);
  expect(sectionDone({ items: [], notes: " " })).toBe(false);
  expect(sectionDone({ items: [], completed: true })).toBe(true);
});

test("branding falls back to defaults, and only a person's own logo is read", () => {
  expect(parseBranding({ colour: "red", heading: " " })).toEqual({
    companyName: "",
    heading: DEFAULT_HEADING,
    footer: "",
    colour: DEFAULT_COLOUR,
    logoKey: null,
  });
  expect(parseBranding({ colour: "a32638" }).colour).toBe("#A32638");
  expect(ownsLogoKey("u1", "u1/branding/logo_1.png")).toBe(true);
  for (const key of [
    "u2/branding/logo_1.png",
    "u1/p1/r1/photo.webp",
    "u1/branding/../../u2/p/photo.webp",
    "u1/branding/a/b.png",
    "u1/branding/",
  ]) {
    expect(ownsLogoKey("u1", key)).toBe(false);
  }
});

function formData(photoCount: number) {
  let n = 0;
  const rooms = CHECKLIST_SECTIONS.map((s) => ({
    id: s.type,
    name: s.title,
    roomType: s.type,
    condition: null,
    cleanliness: null,
    notes: s.type === "chk_notes" ? `Replace the kitchen extractor fan.\n${"Repaint the hallway. ".repeat(photoCount > 3 ? 200 : 1)}` : null,
    items: s.lines.map((l) => ({
      id: `i${++n}`,
      name: l.name,
      quantity: 1,
      condition: l.options[n % l.options.length]!.value,
      cleanliness: null,
      description: null,
      notes: n % 9 === 0 ? "Needs a closer look — see “photo”. ✓ Ștefan" : null,
      changeStatus: null,
      previousItemId: null,
    })),
  }));
  const photo = (id: string, roomId: string | null, itemId: string | null, storageKey: string) => ({
    id,
    roomId,
    itemId,
    caption: null,
    storageKey,
    thumbKey: null,
  });
  const photos = rooms
    .flatMap((r) => r.items.flatMap((i) => Array.from({ length: photoCount }, (_, k) => photo(`${i.id}_${k}`, r.id, i.id, ["a.jpg", "b.webp", "c.png"][k % 3]!))))
    .slice(0, photoCount > 3 ? undefined : 2)
    .concat(photo("loose", null, null, "a.jpg"), photo("gone", null, null, "missing.jpg"));
  return {
    report: {
      id: "r1",
      type: "mid_term",
      status: "draft",
      reference: "IR-ABC123",
      inspectionDate: new Date("2026-11-28T10:00:00Z"),
      clerkName: "Sam Carter",
      clerkEmail: null,
      tenantPresent: true,
      weather: null,
      generalCondition: null,
      generalCleanliness: null,
      maintenanceIssues: null,
      tenantObservations: null,
      summaryNotes: null,
      completedAt: null,
      lockedAt: null,
    },
    property: {
      addressLine1: "130 Long Lane",
      addressLine2: null,
      city: "London",
      postcode: "UB10 0EH",
      reference: null,
      propertyType: null,
      furnishing: null,
      bedrooms: 2,
      bathrooms: 1,
      landlordName: null,
      landlordEmail: null,
      tenantName: "J. Okafor",
      tenantEmail: null,
      notes: null,
    },
    rooms,
    photos,
  };
}

test("builds the branded PDF, also when it runs to many pages of photos", async () => {
  const picture = sharp({ create: { width: 800, height: 600, channels: 3, background: "#788ca0" } });
  const files: Record<string, Uint8Array> = {
    "a.jpg": await picture.clone().jpeg().toBuffer(),
    "b.webp": await picture.clone().webp().toBuffer(),
    "c.png": await picture.clone().png().toBuffer(),
  };
  const loadPhoto = async (key: string) => files[key] ?? null;
  const logo = new Uint8Array(readFileSync(join(import.meta.dir, "../public/images/logo-wordmark.png")));
  const brand = parseBranding({
    companyName: "Example Estates",
    footer: "1 High Street, London  |  020 0000 0000",
    colour: "#A32638",
  });

  for (const [image, branding] of [
    [null, brand],
    [logo, parseBranding({ colour: "#F8C354", heading: "Inspection — “Ground floor”" })],
  ] as const) {
    const bytes = await buildInspectionPdf({ data: formData(4), branding, logo: image, loadPhoto });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThan(10);
  }

  const short = await buildInspectionPdf({ data: formData(2), branding: brand, logo: null, loadPhoto });
  expect((await PDFDocument.load(short)).getPageCount()).toBeLessThan(6);
  // A short one, to look at by hand: PDF_OUT=/some/file.pdf bun test tests/inspection.test.ts
  if (process.env.PDF_OUT) writeFileSync(process.env.PDF_OUT, short);
}, 60_000);
