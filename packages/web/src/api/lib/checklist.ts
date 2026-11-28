/**
 * The tick-box "Property Inspection Report", shared by the server and the website.
 *
 * It is stored in the ordinary report tables: each section is a room, each line an
 * item, and the ticked answer is the item's condition. The stored type is
 * `mid_term`; the reference prefix tells the two apart.
 *
 * The inspector app has the same form in `lib/api/checklist.dart`. Answers are
 * matched to lines by section type and line name, so the two must stay the same.
 */

export const INSPECTION_TYPE = "inspection";
export const INSPECTION_STORED_TYPE = "mid_term";
export const INSPECTION_PREFIX = "IR-";
export const INSPECTION_LABEL = "Property Inspection";

export function isInspection(type: string, reference?: string | null) {
  return type === INSPECTION_STORED_TYPE && Boolean(reference?.startsWith(INSPECTION_PREFIX));
}

export type Answer = "good" | "fair" | "poor" | "damaged" | "excellent" | "na";
export type Option = { value: Answer; label: string };

const GRADE: Option[] = [
  { value: "good", label: "Good" },
  { value: "fair", label: "Satisfactory" },
  { value: "poor", label: "Needs Maintenance" },
];
const CLEAN: Option[] = [
  { value: "good", label: "Good" },
  { value: "fair", label: "Satisfactory" },
  { value: "poor", label: "Needs Attention" },
];
const ALARM: Option[] = [
  { value: "fair", label: "Satisfactory" },
  { value: "poor", label: "Needs Attention" },
];
const DAMP: Option[] = [
  { value: "fair", label: "Satisfactory" },
  { value: "poor", label: "Needs Maintenance" },
];
const OBSERVED: Option[] = [
  { value: "good", label: "None" },
  { value: "damaged", label: "Observed" },
];
const OTHER_LABELS: Record<string, string> = { excellent: "Excellent", damaged: "Damaged", na: "N/A" };

export type ChecklistLine = { name: string; options: Option[] };

export type ChecklistSection = {
  /** Stored as the room type. */
  type: string;
  /** Section number on the report. The three interior areas share number 4. */
  number: number;
  title: string;
  /** Heading printed above the first section of a group. */
  group?: string;
  lines: ChecklistLine[];
  notesLabel: string;
  lineNotesLabel: string;
};

const line = (name: string, options: Option[] = GRADE): ChecklistLine => ({ name, options });
const section = (
  type: string,
  number: number,
  title: string,
  lines: ChecklistLine[],
  extra: Partial<ChecklistSection> = {},
): ChecklistSection => ({
  type,
  number,
  title,
  lines,
  notesLabel: "Section notes",
  lineNotesLabel: "Notes",
  ...extra,
});

const interior = { group: "Interior Condition" };
const DAMP_LINE = "Signs of Damp, Mould, or Leaks";

export const CHECKLIST_SECTIONS: ChecklistSection[] = [
  section("chk_safety", 1, "Safety & Security", [
    line("Smoke Alarms Working", ALARM),
    line("CO Alarms Working", ALARM),
    line("External Doors/Locks Working"),
  ]),
  section("chk_exterior", 2, "Exterior Condition", [
    line("Roof & Guttering"),
    line("Walls & Paintwork"),
    line("Windows & Doors"),
    line("Garden/Outside Areas"),
    line("Lawn/Patio"),
    line("Fence/Walls"),
    line("Shed/Garage"),
  ]),
  section("chk_entrance", 3, "Entrance/Hallway/Stairs/Landing", [line("Condition of Carpet & Flooring")]),
  section(
    "chk_reception",
    4,
    "Reception Rooms & Bedrooms",
    [
      line("Walls & Ceilings"),
      line("Decorative Condition"),
      line("Flooring"),
      line("Windows & Doors"),
      line("Furniture (if furnished)"),
      line("General Cleanliness", CLEAN),
      line(DAMP_LINE, DAMP),
    ],
    interior,
  ),
  section(
    "chk_kitchen",
    4,
    "Kitchen",
    [
      line("Walls & Ceilings"),
      line("Decorative Condition"),
      line("Flooring"),
      line("Windows & Doors"),
      line("Cabinets & Countertops"),
      line("Sink/Taps"),
      line("Cooker/Oven/Hob"),
      line("Washing Machine/Fridge Freezer"),
      line("Extractor Fan"),
      line("General Cleanliness", CLEAN),
      line(DAMP_LINE, DAMP),
    ],
    interior,
  ),
  section(
    "chk_bathroom",
    4,
    "Bathroom",
    [
      line("Basin/Taps"),
      line("Shower/Bath"),
      line("Toilet Flushing Properly"),
      line("Extractor Fan Working"),
      line(DAMP_LINE, DAMP),
      line("General Cleanliness", ALARM),
    ],
    interior,
  ),
  section("chk_utilities", 5, "Utilities & Safety Checks", [
    line("Water Supply & Plumbing"),
    line("Visual checks of Electrical Sockets, Switches & Lighting"),
    line("Heating Systems"),
  ]),
  section(
    "chk_pest",
    6,
    "Pest Control & Damage",
    [line("Signs of Pests", OBSERVED), line("Any Tenant-Caused Damage", OBSERVED)],
    { lineNotesLabel: "Details" },
  ),
  section("chk_notes", 7, "Additional Notes & Actions", [], { notesLabel: "Repairs needed" }),
];

export function checklistSection(roomType: string) {
  return CHECKLIST_SECTIONS.find((s) => s.type === roomType);
}

/**
 * The tick boxes of one line. A line the form does not know gets the usual three;
 * an answer outside them (set elsewhere) is added so it still shows.
 */
export function checklistOptions(roomType: string, itemName: string, answer?: string | null): Option[] {
  const options = checklistSection(roomType)?.lines.find((l) => l.name === itemName)?.options ?? GRADE;
  if (!answer || options.some((o) => o.value === answer)) return options;
  return [...options, { value: answer as Answer, label: OTHER_LABELS[answer] ?? answer }];
}

/** True for an answer someone has to act on. */
export function needsAction(answer?: string | null) {
  return answer === "poor" || answer === "damaged";
}

/**
 * A section is done when every line is ticked. The notes section has no lines: it
 * is done once something is written in it, or once the inspector finishes it.
 */
export function sectionDone(room: {
  completed?: boolean;
  notes?: string | null;
  items: { condition?: string | null }[];
}) {
  if (room.items.length) return room.items.every((i) => Boolean(i.condition));
  return Boolean(room.completed) || Boolean(room.notes?.trim());
}

/* ---------------------------------------------------------------- branding */

/** Kept in the person's own Supabase account details; the app reads the same field. */
export const BRANDING_FIELD = "report_branding";
export const DEFAULT_HEADING = "Property Inspection Report";
export const DEFAULT_COLOUR = "#12065C";

export type Branding = {
  companyName: string;
  /** The title printed on the first page. */
  heading: string;
  /** Address, phone, email... printed at the bottom of every page. */
  footer: string;
  /** #RRGGBB */
  colour: string;
  /** Where the uploaded logo is stored. */
  logoKey: string | null;
};

/** "#a32638" or "A32638" as "#A32638"; null when it is not a colour code. */
export function parseColour(text: unknown): string | null {
  const hex = typeof text === "string" ? text.trim().replace(/^#/, "") : "";
  return /^[0-9a-fA-F]{6}$/.test(hex) ? `#${hex.toUpperCase()}` : null;
}

/** Reads whatever is saved on the account; anything missing or odd falls back to the default. */
export function parseBranding(raw: unknown): Branding {
  const saved = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const text = (key: string, max: number) =>
    typeof saved[key] === "string" ? (saved[key] as string).slice(0, max) : "";
  return {
    companyName: text("companyName", 120),
    heading: text("heading", 80).trim() || DEFAULT_HEADING,
    footer: text("footer", 250),
    colour: parseColour(saved.colour) ?? DEFAULT_COLOUR,
    logoKey: typeof saved.logoKey === "string" && saved.logoKey ? saved.logoKey : null,
  };
}

/**
 * The saved logo key is editable by its owner, and the server reads storage with
 * full access, so it only accepts a file in that person's own branding folder.
 */
export function ownsLogoKey(userId: string, key: string) {
  return /^[A-Za-z0-9_.-]+$/.test(key.slice(`${userId}/branding/`.length)) && key.startsWith(`${userId}/branding/`);
}
