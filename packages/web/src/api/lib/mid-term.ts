const condition = ["Good", "Satisfactory", "Needs Maintenance"];
const attention = ["Satisfactory", "Needs Attention"];
const cleanliness = ["Good", ...attention];
const damp = ["Satisfactory", "Needs Maintenance"];
const observed = ["None", "Observed"];
const row = (name: string, options = condition) => ({ name, options });
const sharedInterior = ["Walls & Ceilings", "Decorative Condition", "Flooring", "Windows & Doors"];
const signs = row("Signs of Damp, Mold, or Leaks", damp);
const clean = row("General Cleanliness", cleanliness);

export const midTermSections = [
  {
    name: "1. SAFETY & SECURITY",
    rows: [
      row("Smoke Alarms Working", attention),
      row("CO Alarms Working", attention),
      row("External Doors/Locks Working"),
    ],
  },
  {
    name: "2. EXTERIOR CONDITION",
    rows: [
      "Roof & Guttering",
      "Walls & Paintwork",
      "Windows & Doors",
      "Garden/Outside Areas",
      "Lawn/Patio",
      "Fence/Walls",
      "Shed/Garage",
    ].map((name) => row(name)),
  },
  { name: "3. ENTRANCE/HALLWAY/STAIRS/LANDING", rows: [row("Condition of Carpet & Flooring")] },
  {
    name: "Reception Rooms & Bedrooms",
    rows: [...sharedInterior, "Furniture (if furnished)"]
      .map((name) => row(name))
      .concat(clean, signs),
  },
  {
    name: "Kitchen",
    rows: [
      ...sharedInterior,
      "Cabinets & Countertops",
      "Sink/Taps",
      "Cooker/Oven/Hob",
      "Washing Machine/Fridge Freezer",
      "Extractor Fan",
    ]
      .map((name) => row(name))
      .concat(clean, signs),
  },
  {
    name: "Bathroom",
    rows: ["Basin/Taps", "Shower/Bath", "Toilet Flushing Properly", "Extractor Fan Working"]
      .map((name) => row(name))
      .concat(signs, row("General Cleanliness", attention)),
  },
  {
    name: "5. UTILITIES & SAFETY CHECKS",
    rows: [
      "Water Supply & Plumbing",
      "Visual checks of Electrical Sockets, Switches & Lighting",
      "Heating Systems",
    ].map((name) => row(name)),
  },
  {
    name: "6. PEST CONTROL & DAMAGE",
    rows: [row("Signs of Pests", observed), row("Any Tenant-Caused Damage", observed)],
  },
  { name: "7. ADDITIONAL NOTES & ACTIONS", rows: [row("Repairs Needed", [])] },
];

export const checklistRoomType = "mid_term_checklist";
