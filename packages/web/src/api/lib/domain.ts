/**
 * Shared inspection vocabulary and room/item templates.
 * Imported by the API, the web frontend and the mobile app
 * (mobile via `@template/web`) so every client speaks the same language.
 */

export const REPORT_TYPES = ["check_in", "check_out", "mid_term", "inventory_only"] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export const REPORT_TYPE_LABELS: Record<ReportType, string> = {
  inventory_only: "Inventory Only",
  check_in: "Check-In",
  check_out: "Check-Out",
  mid_term: "Mid-Term Inspection",
};

export const REPORT_STATUSES = ["draft", "completed", "signed"] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const CONDITIONS = ["excellent", "good", "fair", "poor", "damaged", "na"] as const;
export type Condition = (typeof CONDITIONS)[number];

export const CONDITION_LABELS: Record<Condition, string> = {
  excellent: "Excellent",
  good: "Good",
  fair: "Fair",
  poor: "Poor",
  damaged: "Damaged",
  na: "N/A",
};

export const CLEANLINESS = ["clean", "generally_clean", "fair", "poor", "very_poor", "na"] as const;
export type Cleanliness = (typeof CLEANLINESS)[number];

export const CLEANLINESS_LABELS: Record<Cleanliness, string> = {
  clean: "Clean",
  generally_clean: "Generally clean",
  fair: "Fair",
  poor: "Poor",
  very_poor: "Very poor",
  na: "N/A",
};

export const CHANGE_STATUSES = ["unchanged", "changed", "damaged", "missing", "cleaning_required"] as const;
export type ChangeStatus = (typeof CHANGE_STATUSES)[number];

export const CHANGE_STATUS_LABELS: Record<ChangeStatus, string> = {
  unchanged: "No change",
  changed: "Changed",
  damaged: "Damage",
  missing: "Missing",
  cleaning_required: "Cleaning required",
};

export const PROPERTY_TYPES = [
  "Flat / Apartment",
  "Studio",
  "Terraced house",
  "End of terrace",
  "Semi-detached house",
  "Detached house",
  "Maisonette",
  "Bungalow",
  "HMO / Room let",
  "Commercial",
] as const;

export const FURNISHING_TYPES = ["Unfurnished", "Part furnished", "Fully furnished"] as const;

export const USER_ROLES = ["clerk", "agency", "landlord", "admin"] as const;

/** Roles a person may pick for themselves. Admin is granted only by the operator (ADMIN_EMAILS or SQL). */
export const SELF_ASSIGNABLE_ROLES = ["clerk", "agency", "landlord"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  clerk: "Inventory Clerk",
  agency: "Agency",
  landlord: "Landlord",
  admin: "Admin",
};

export const METER_TYPES = [
  { value: "electricity", label: "Electricity" },
  { value: "electricity_night", label: "Electricity (night)" },
  { value: "gas", label: "Gas" },
  { value: "water", label: "Water" },
  { value: "oil", label: "Oil" },
  { value: "other", label: "Other" },
] as const;

export const ALARM_TYPES = [
  { value: "smoke", label: "Smoke alarm" },
  { value: "co", label: "Carbon monoxide (CO) alarm" },
  { value: "heat", label: "Heat alarm" },
  { value: "gas", label: "Gas detector" },
  { value: "fire_blanket", label: "Fire blanket" },
  { value: "fire_extinguisher", label: "Fire extinguisher" },
  { value: "other", label: "Other safety item" },
] as const;

export const ALARM_STATUSES = [
  { value: "working", label: "Working" },
  { value: "not_working", label: "Not working" },
  { value: "missing", label: "Missing" },
  { value: "not_tested", label: "Not tested" },
] as const;

/** Standard fabric items present in nearly every room. */
const FABRIC = [
  "Walls",
  "Ceiling",
  "Floor / Floor covering",
  "Skirting",
  "Doors & frames",
  "Windows & sills",
  "Window coverings",
  "Lighting",
  "Electrical sockets & switches",
  "Heating / Radiators",
];

export type RoomTemplate = {
  type: string;
  name: string;
  items: string[];
};

export const ROOM_TEMPLATES: RoomTemplate[] = [
  {
    type: "entrance",
    name: "Entrance / Hallway",
    items: [...FABRIC, "Front door & security", "Entry phone", "Smoke alarm", "Meter cupboard", "Storage"],
  },
  {
    type: "living_room",
    name: "Living Room",
    items: [...FABRIC, "Sofas & chairs", "Tables", "Shelving & storage", "Fireplace", "TV point", "Decorative items"],
  },
  {
    type: "kitchen",
    name: "Kitchen",
    items: [
      ...FABRIC,
      "Worktops",
      "Units & cupboards",
      "Sink & taps",
      "Splashback / Tiling",
      "Oven & hob",
      "Extractor",
      "Fridge / Freezer",
      "Washing machine",
      "Dishwasher",
      "Microwave",
      "Boiler",
      "Crockery & utensils",
    ],
  },
  {
    type: "dining_room",
    name: "Dining Room",
    items: [...FABRIC, "Dining table", "Dining chairs", "Sideboard / Storage"],
  },
  {
    type: "bedroom",
    name: "Bedroom",
    items: [...FABRIC, "Bed frame", "Mattress", "Wardrobe", "Chest of drawers", "Bedside tables", "Mirror"],
  },
  {
    type: "bathroom",
    name: "Bathroom",
    items: [
      ...FABRIC,
      "Bath",
      "Shower & screen",
      "Shower head & hose",
      "Basin & taps",
      "WC & cistern",
      "Tiling & grout",
      "Sealant",
      "Extractor fan",
      "Towel rail",
      "Mirror / Cabinet",
    ],
  },
  {
    type: "ensuite",
    name: "Ensuite",
    items: [...FABRIC, "Shower & screen", "Basin & taps", "WC & cistern", "Tiling & grout", "Sealant", "Extractor fan"],
  },
  {
    type: "wc",
    name: "Cloakroom / WC",
    items: [...FABRIC, "Basin & taps", "WC & cistern", "Extractor fan"],
  },
  {
    type: "utility",
    name: "Utility Room",
    items: [...FABRIC, "Worktops", "Units", "Sink & taps", "Washing machine", "Tumble dryer", "Boiler"],
  },
  {
    type: "stairs",
    name: "Stairs & Landing",
    items: [...FABRIC, "Bannister & spindles", "Stair covering", "Loft hatch", "Airing cupboard"],
  },
  {
    type: "garden",
    name: "Garden",
    items: [
      "Lawn",
      "Borders & planting",
      "Patio / Decking",
      "Fencing & gates",
      "Shed / Outbuilding",
      "Outside tap",
      "Bins",
      "Garden furniture",
    ],
  },
  {
    type: "garage",
    name: "Garage",
    items: ["Walls", "Ceiling", "Floor", "Garage door", "Lighting", "Electrical sockets", "Storage"],
  },
  {
    type: "parking",
    name: "Parking / Driveway",
    items: ["Surface", "Markings", "Gates / Barrier", "Lighting"],
  },
  {
    type: "exterior",
    name: "Exterior & Communal",
    items: [
      "Front elevation",
      "Rear elevation",
      "Roof (visible)",
      "Guttering & downpipes",
      "External doors",
      "External windows",
      "Communal areas",
    ],
  },
  { type: "custom", name: "Other room", items: [...FABRIC] },
];

export function templateFor(type: string): RoomTemplate | undefined {
  return ROOM_TEMPLATES.find((t) => t.type === type);
}

/** Room set proposed for a property, based on its bedroom/bathroom counts. */
export function suggestedRooms(input: { bedrooms: number; bathrooms: number; otherRooms?: number }) {
  const rooms: { type: string; name: string }[] = [
    { type: "entrance", name: "Entrance / Hallway" },
    { type: "living_room", name: "Living Room" },
    { type: "kitchen", name: "Kitchen" },
  ];
  for (let i = 1; i <= Math.max(0, input.bedrooms); i++) {
    rooms.push({ type: "bedroom", name: `Bedroom ${i}` });
  }
  for (let i = 1; i <= Math.max(0, input.bathrooms); i++) {
    rooms.push({ type: "bathroom", name: input.bathrooms > 1 ? `Bathroom ${i}` : "Bathroom" });
  }
  rooms.push({ type: "exterior", name: "Exterior & Communal" });
  return rooms;
}

/** Pre-written description used when the clerk sets a condition but types nothing. */
export function describeItem(name: string, condition?: string | null, cleanliness?: string | null) {
  const parts: string[] = [];
  if (condition && condition !== "na") {
    parts.push(`${CONDITION_LABELS[condition as Condition] ?? condition} condition`);
  }
  if (cleanliness && cleanliness !== "na") {
    parts.push((CLEANLINESS_LABELS[cleanliness as Cleanliness] ?? cleanliness).toLowerCase());
  }
  if (!parts.length) return "";
  return `${name} — ${parts.join(", ")}.`;
}

/** Admin and inventory clerks may create all inspection types. */
export function midTermOnlyRole(role: string | null | undefined) {
  return role !== "admin" && role !== "clerk";
}

/** Existing restricted accounts cannot grant themselves clerk access. */
export function canSelfChangeRole(current: string | null | undefined, next: string) {
  if (next === current) return true;
  return current !== "admin" && (next === "agency" || next === "landlord");
}

/** An explicit default logo is a snapshot, not a storage object key. */
export const DEFAULT_REPORT_LOGO = "in360view:default";
export function customReportLogoKey(value: string | null | undefined) {
  return value && value !== DEFAULT_REPORT_LOGO ? value : null;
}
export function chooseReportLogo(mode: "saved" | "default" | "custom", saved: string | null | undefined, uploaded?: string) {
  if (mode === "default") return DEFAULT_REPORT_LOGO;
  if (mode === "custom") {
    if (!uploaded) throw new Error("Custom logo required");
    return uploaded;
  }
  return saved || DEFAULT_REPORT_LOGO;
}

export function canIssueInvoices(role: string | null | undefined) {
  return role === "admin" || role === "clerk";
}
export function canManageInvoice(role: string | null | undefined, userId: string, createdBy: string | null | undefined) {
  return (role === "admin" || role === "clerk") && createdBy === userId;
}
/** Finalized invoices may only return to draft through the archive/reopen operation. */
export function canSetInvoiceStatus(current:string,next:string){return next!=="draft" || current==="draft";}
/** Separate series so independent clerk invoices never inherit operator payment instructions. */
export function isClerkInvoice(number: string) {
  return /^CL-\d+$/.test(number);
}

/** Standard unsigned inventories use their owner's current account logo; mid-term and signed reports keep their choice. */
export function resolveReportBranding(report: { type: string; reportLogo: string | null; lockedAt: unknown }, accountLogo: string | null | undefined) {
  if (report.lockedAt) return report.reportLogo ?? DEFAULT_REPORT_LOGO;
  if (report.type === "check_in" || report.type === "check_out" || report.type === "inventory_only") return accountLogo || report.reportLogo || DEFAULT_REPORT_LOGO;
  return report.reportLogo ?? accountLogo ?? DEFAULT_REPORT_LOGO;
}
export const COMPLETE_MID_TERM_PDF_FOLDER = "mid-term-fade/branding-v10/complete-evidence-v1/";
export const LEGACY_MID_TERM_SIGNATURE_WHITE_PDF_FOLDER = "mid-term-inspection-v2/branding-v10/complete-evidence-v1/";
export const PREVIOUS_MID_TERM_SIGNATURE_WHITE_PDF_FOLDER = "mid-term-inspection-v3/branding-v10/complete-evidence-v1/";
export const MID_TERM_SIGNATURE_WHITE_PDF_FOLDER = "mid-term-inspection-v4/branding-v10/complete-evidence-v1/";
export const CHECK_IN_PDF_FOLDER = "check-in-signature-white-v4/";
export const CHECK_OUT_PDF_FOLDER = "check-out-signature-white-v1/";
export const INVENTORY_ONLY_PDF_FOLDER = "inventory-signature-white-v2/";
export function reportPdfLayoutFolder(type:string | undefined) {
  if(type==="check_in")return CHECK_IN_PDF_FOLDER;
  if(type==="check_out")return CHECK_OUT_PDF_FOLDER;
  if(type==="inventory_only")return INVENTORY_ONLY_PDF_FOLDER;
  if(type==="mid_term")return MID_TERM_SIGNATURE_WHITE_PDF_FOLDER;
  return "branding-v10/";
}
export function reportPdfBrandingCurrent(report: { type?:string;reportLogo: string | null; lockedAt: unknown; pdfKey: string | null }, resolved: string) {
  if (!report.pdfKey) return false;
  // Mid-term snapshots can be re-rendered from unchanged locked observations without
  // replacing the old PDF or altering an existing publication or signature.
  if (report.type==="mid_term") {
    // A verified issued PDF is immutable even after the visual template changes.
    if(report.lockedAt)return [COMPLETE_MID_TERM_PDF_FOLDER,LEGACY_MID_TERM_SIGNATURE_WHITE_PDF_FOLDER,PREVIOUS_MID_TERM_SIGNATURE_WHITE_PDF_FOLDER,MID_TERM_SIGNATURE_WHITE_PDF_FOLDER].some(folder=>report.pdfKey!.includes("/"+folder));
    return report.pdfKey.includes("/"+MID_TERM_SIGNATURE_WHITE_PDF_FOLDER)&&report.reportLogo===resolved;
  }
  return Boolean(report.lockedAt || (report.reportLogo===resolved && report.pdfKey.includes("/"+reportPdfLayoutFolder(report.type))));
}

/** One ownership rule for report and property access; clients never choose their own admin status. */
export function ownsRecord(user:{id:string;role?:string|null},ownerId:string|null|undefined){return Boolean(ownerId&&user.id===ownerId);}
export function allowedReportTypes(role:string|null|undefined):ReportType[]{return midTermOnlyRole(role)?["mid_term"]:[...REPORT_TYPES];}
export function validPhotoObjectKey(key:string,ownerId:string,propertyId:string,reportId?:string){const prefix=reportId?`${ownerId}/properties/${propertyId}/reports/${reportId}/`:`${ownerId}/properties/${propertyId}/front/`;return key.startsWith(prefix)&&(reportId?/^ph_[a-z0-9]+(?:_thumb)?\.(?:jpg|png|webp)$/i:/^fr_[a-z0-9]+(?:_thumb)?\.(?:jpg|png|webp)$/i).test(key.slice(prefix.length));}
