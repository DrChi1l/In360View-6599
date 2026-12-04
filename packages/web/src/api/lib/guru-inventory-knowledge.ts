/** Original, generalised guidance derived from review of ten supplied UK inventory reports.
 * No report text, images, addresses, identities, account details or meter readings are retained here.
 * These are expert instructions and aliases, not a fine-tuned model or verified accuracy result.
 */
export const INVENTORY_KNOWLEDGE_VERSION="2026-12-04-v1";
export const INVENTORY_VISION_GUIDANCE=[
 "Determine the intended subject by its central placement, scale, focus, framing and the surface being documented, not by the mere presence of a recognisable object.",
 "A wide view showing several fixtures without one dominant subject is Room overview. A close-up of a scuff on a wall is Walls; a close-up of a mark on a floorboard is Flooring.",
 "Distinguish door leaf or panel from its surrounding fixed lining, lever or knob, lock cylinder, latch and hinge. A close-up of the strike plate belongs to Door lock, not the whole door. Skirting is the narrow trim along the wall-floor junction.",
 "Identify a window sash or glazing separately from its surrounding frame, horizontal sill and handle. Distinguish glazing marks from frame marks; use Other / uncertain where a close-up has insufficient context.",
 "Distinguish a wall-mounted socket outlet from a switch, and a light fitting from the ceiling surrounding it. Identify a radiator panel or valve rather than the wall behind it.",
 "Worktop is the horizontal preparation surface; Kitchen units are cabinet carcasses, fronts and shelves. Drawer is the pull-out compartment. Cupboard handle is the focused cabinet pull. Sink is the bowl, Tap is the water outlet or controls.",
 "Hob is the cooking surface and rings; Oven is the cavity, door, racks or controls of the oven; Extractor is the hood or ventilation unit. Do not mistake an oven door handle for a room door handle.",
 "Distinguish washer drum, rubber door seal and detergent drawer as parts of Washing machine when their appliance context is clear. A fridge shelf or freezer compartment belongs to its appliance rather than a room shelf.",
 "Basin is a bathroom washbasin; Toilet includes cistern, pan and seat; Shower screen is its enclosure or glazing; Shower includes head, hose and controls; Bath is the bath body. Grout is between tiles, sealant is a flexible joint at an edge.",
 "Distinguish bed base, mattress and upholstery; for unrecognisable or unsupported fixtures, choose Other / uncertain. A room name is context, not proof of the subject.",
 "Only describe visible evidence. No assumption of operation, odour, cause, safety, compliance, age, absence, tenant responsibility or whether a mark is new from one photo. Human review is required."
].join("\n");
export const INVENTORY_ITEM_ALIASES:Record<string,readonly string[]>={
 "door":["door internal","door front","front door","internal door","doors"],
 "door frame":["door frame skirting","door frame and skirting","door frame","door frame and architrave","door frame architrave"],
 "skirting":["door frame skirting","door frame and skirting","door frame and architrave and skirting","door frame and skirting boards","walls and skirting","skirting board"],
 "door handle":["door internal","internal door","door front","front door","door","doors","door furniture"],
 "door hinge":["door internal","internal door","door front","front door","door","doors","door furniture"],
 "door lock":["door internal","internal door","door front","front door","door","doors","door furniture"],
 "window":["windows and sills","windows sills","window and sill"],
 "window frame":["windows and sills","windows sills","window and sill","window frames","window","windows"],
 "window sill":["windows and sills","windows sills","window and sill","window sills","window","windows"],
 "window handle":["windows and sills","windows sills","window and sill","window handles","window","windows"],
 "socket":["sockets switches","sockets and switches","electrical sockets"],
 "switch":["sockets switches","sockets and switches","switches cord","switches and cord"],
 "worktop":["kitchen worksurfaces","kitchen work surfaces","work surfaces","worktops"],
 "kitchen units":["kitchen cupboards units","kitchen cupboards","kitchen units","kitchen cabinets"],
 "cupboard handle":["kitchen cupboards units","kitchen cupboards","kitchen units","kitchen cabinets"],
 "drawer":["kitchen drawers","drawers"],
 "wardrobe":["storage cupboard wardrobe","storage cupboard","wardrobe"],
 "sink":["kitchen sink","sink basin","sink and basin"],
 "basin":["sink basin","sink and basin","wash basin","washbasin"],
 "extractor":["extractor cooker hood","extractor fan","cooker hood"],
 "fridge":["fridge freezer","refrigerator"],
 "freezer":["fridge freezer"],
 "shower screen":["shower cubicle screen tray","shower cubicle","shower enclosure"],
 "shower":["shower cubicle screen tray","shower cubicle","shower enclosure"],
 "smoke alarm":["smoke detector","fire alarm"],
 "co alarm":["carbon monoxide alarm","carbon monoxide detector"],
 "external area":["overview external","front external","overview parking space","external overview"],
 "bed":["bed base","bed frame"],
 "sofa":["sofa bed"]
};
