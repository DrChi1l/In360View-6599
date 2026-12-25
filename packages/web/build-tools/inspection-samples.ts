import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { decodePDFRawStream, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream } from "pdf-lib";
import sharp from "sharp";
import { buildReportPdf, type PdfReportData } from "../src/api/lib/pdf";

const approvedAssets = new URL("./samples/", import.meta.url);

// Re-use only raster artwork from the repository's approved fictional samples.
// Do not transfer old page layouts, PDF metadata, links, signatures or text.
async function artwork(name: string) {
  const source = await PDFDocument.load(await readFile(new URL("approved-" + name + ".pdf", approvedAssets)));
  const images = new Map<number, Buffer>();
  for (const [ref, object] of source.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream)) continue;
    const dict = object.dict;
    if (dict.get(PDFName.of("Subtype"))?.toString() !== "/Image") continue;
    const w = dict.lookupMaybe(PDFName.of("Width"), PDFNumber)?.asNumber() ?? 0;
    const h = dict.lookupMaybe(PDFName.of("Height"), PDFNumber)?.asNumber() ?? 0;
    if (w < 200 || h < 200 || w / h > 3 || h / w > 3) continue;
    const filter = dict.get(PDFName.of("Filter"))?.toString();
    let image: Buffer;
    if (filter === "/DCTDecode") {
      image = Buffer.from(object.getContents());
    } else if (filter === "[ /ASCII85Decode /DCTDecode ]") {
      // The original PDFs wrap JPEG bytes in ASCII85. Decode that wrapper
      // only; leave JPEG data encoded for the shared photo renderer.
      const wrapper=object.dict.clone();
      wrapper.set(PDFName.of("Filter"),PDFName.of("ASCII85Decode"));
      image=Buffer.from(decodePDFRawStream(PDFRawStream.of(wrapper,object.getContents())).decode());
    } else continue;
    assert(image[0]===0xff && image[1]===0xd8,"Invalid approved JPEG artwork in " + name);
    images.set(ref.objectNumber, image);
  }
  assert(images.size >= 2, "Not enough approved fictional artwork for " + name);
  return images;
}

const formats = [
  {slug:"check-in", type:"check_in", prefix:"CI", title:"Check-In"},
  {slug:"check-out", type:"check_out", prefix:"CO", title:"Inventory & Check-Out"},
  {slug:"mid-term", type:"mid_term", prefix:"MT", title:"Mid-Term"},
] as const;

type Item = PdfReportData["rooms"][number]["items"][number];
type Proof = readonly [asset: number, caption: string];
type SampleType = typeof formats[number]["type"];
const context = (label: string) => "Context only: " + label;

function sampleBody(type: SampleType) {
  const rooms: PdfReportData["rooms"] = [];
  const photos: PdfReportData["photos"] = [];
  const previousItems: PdfReportData["previousItems"] = {};
  const checklist = type === "mid_term";
  const room = (id: string, name: string, notes: string | null = null) => {
    const entry: PdfReportData["rooms"][number] = {
      id, name, condition:"good", cleanliness:"generally_clean", notes, items:[],
      ...(checklist ? { roomType:"mid_term_checklist" } : {}),
    };
    rooms.push(entry);
    return entry;
  };
  function proof(asset: number, caption: string, refs: {roomId?:string;itemId?:string;meterId?:string;keyId?:string;alarmId?:string} = {}) {
    photos.push({id:"illustration-"+(photos.length+1),roomId:null,itemId:null,...refs,
      caption,createdAt:null,storageKey:"sample/"+asset+".jpg",thumbKey:null});
  }
  function item(section: ReturnType<typeof room>, name: string, condition: string | null, notes: string,
    evidence: readonly Proof[] = [], before?: {description:string;change?:string}, cleanliness: string | null = null) {
    const id = section.id+"-"+(section.items.length+1);
    const checklistAnswer = checklist && name!=="Repairs Needed" ? [(condition==="satisfactory"?"Satisfactory":condition==="none"?"None seen":condition==="good"?"Good":null),notes].filter(Boolean).join(" — ") : null;
    const current: Item = {id,name,quantity:1,condition,cleanliness,description:checklistAnswer,notes,
      changeStatus:before?.change??null,previousItemId:before ? "before-"+id : null};
    section.items.push(current);
    if(before && current.previousItemId) previousItems[current.previousItemId]={condition:null,cleanliness:null,description:before.description};
    for(const [asset,caption] of evidence) proof(asset,caption,{roomId:section.id,itemId:id});
  }
  if(type==="check_in"){
    item(room("hall","Entrance / Hallway"),"Door and frame","good","Light scuff noted on the lower frame.",[[21,context("entrance overview; the scuff is a written observation")]]);
    item(room("living","Living room"),"Floor and visible finishes","good","Accessible oak-effect floor clear of loose debris.",[[23,"Living-room flooring and visible finishes"]]);
    item(room("kitchen","Kitchen"),"Worktop and sink","good","Faint mark noted beside the sink. Appliance operation was not checked.",[[26,context("worktop and sink position; the mark is recorded in writing")]]);
    item(room("bedroom","Bedroom 1"),"Carpet","good","Visible carpet vacuumed with no obvious marks recorded.",[[28,"Visible bedroom carpet"]],undefined,"clean");
    item(room("bath","Bathroom"),"Bath and basin","good","Visible surfaces clean; operation and drainage not tested.",[[31,context("bath and basin; no drainage test")]],undefined,"clean");
    item(room("exterior","Exterior / Communal"),"Communal approach","good","Accessible route clear. Bin-store interior not assessed.",[[33,context("communal approach viewed")]]);
    proof(17,context("electricity meter location; the reading is in the written entry"),{meterId:"electricity"});
    proof(18,"Illustrative flat and communal keys",{keyId:"access-keys"});
    proof(19,context("hallway smoke alarm fitting; the test response is a written observation"),{alarmId:"smoke"});
  } else if(type==="check_out"){
    const pair = (before: number, after: number, part: string): readonly Proof[] =>
      [[before,"Check-in illustration (CI-SAMPLE-001): "+part],[after,"Check-out illustration: "+part]];
    item(room("hall","Entrance / Hallway"),"Door and frame","good","Faint lower-edge rub recorded. Images do not show the same mark clearly; not comparable.",
      pair(22,15,"door and frame"),{description:"Light scuff recorded at check-in; a matching view was not available."});
    item(room("living","Living room"),"Flooring","good","No obvious defects in the accessible areas. No material difference recorded.",
      pair(23,16,"living-room floor"),{description:"Visible floor was clear of loose debris.",change:"unchanged"});
    item(room("kitchen","Kitchen"),"Sink and worktop","fair","Light deposits noted at the tap base. The written observations differ; the date deposits appeared is not established.",
      pair(25,17,"sink and worktop"),{description:"Faint mark beside the sink; no deposits identified in the earlier note.",change:"changed"});
    item(room("bedroom","Bedroom 1"),"Carpet","good","Visible carpet remained clean; comparison limited to accessible portions.",
      pair(26,18,"bedroom carpet"),{description:"Visible carpet recorded clean at check-in.",change:"unchanged"},"clean");
    item(room("bath","Bathroom"),"Bath and basin","good","Visible surfaces clean; photographs do not establish how fittings operate.",
      pair(28,19,"bath and basin"),{description:"Visible surfaces recorded clean; no functional test.",change:"unchanged"});
    item(room("exterior","Exterior / Communal"),"Communal approach","good","Accessible route remained clear. Bin-store interior excluded.",
      pair(29,20,"communal approach"),{description:"Accessible route appeared clear at check-in.",change:"unchanged"});
    proof(12,context("meter at check-out; the reading is in the written entry"),{meterId:"electricity"});
    proof(13,"Illustrative flat and communal keys returned",{keyId:"access-keys"});
  } else {
    const safety=room("safety","1. Safety & security");
    item(safety,"Smoke Alarms Working","satisfactory","Audible response recorded on pressing the test button; the still photo cannot show a sound.",[[18,context("hallway smoke alarm fitting")]]);
    item(safety,"CO Alarms Working",null,"Not assessed. No device or test result recorded.");
    item(safety,"External Doors/Locks Working","satisfactory","Front door opened and latched during access; no separate security test.",[[19,context("door viewed during access")]]);
    const exterior=room("exterior","2. Exterior condition");
    item(exterior,"Roof & Guttering",null,"Ground-level view only. Roof condition not assessed.",[[21,context("ground-level view towards roof and gutters")]]);
    item(exterior,"Walls & Paintwork","satisfactory","No obvious defects on visible brickwork from the path.",[[22,"Visible exterior wall and finish"]]);
    const hall=room("hall","3. Entrance / Hallway / Stairs / Landing");
    item(hall,"Condition of Carpet & Flooring","satisfactory","Accessible hallway floor appeared dry. Entrance mat lay flat.",[[19,"Accessible hallway floor"]]);
    const living=room("living","4. Interior condition / Living room");
    item(living,"Decorative Condition","satisfactory","Light rub on lower skirting. Monitor during routine upkeep.",[[31,"Living-room skirting illustration"]]);
    const bedroom=room("bedroom","4. Interior condition / Bedroom",null);
    item(bedroom,"Flooring","satisfactory","Visible carpet appeared clean.",[[39,"Visible bedroom carpet"]]);
    const kitchen=room("kitchen","4. Interior condition / Kitchen");
    item(kitchen,"Sink/Taps","satisfactory","Light deposits at tap base. Routine cleaning advised; report any developing drip.",[[48,"Kitchen tap-base illustration"]]);
    const bathroom=room("bath","4. Interior condition / Bathroom");
    item(bathroom,"Basin/Taps","satisfactory","Visible surfaces appeared clean; not a functional test.",[[55,"Visible basin and tap surfaces"]]);
    item(bathroom,"Toilet Flushing Properly",null,"Not assessed. The flush was not tested.");
    const utilities=room("utilities","5. Utilities & safety checks");
    item(utilities,"Water Supply & Plumbing",null,"Accessible pipes viewed only. No flow, supply or pressure test.",[[60,context("accessible plumbing viewed")]]);
    item(utilities,"Visual checks of Electrical Sockets, Switches & Lighting","satisfactory","No obvious visible damage to the fitting viewed. No electrical testing.",[[61,context("visible electrical fitting only")]]);
    const pests=room("pest","6. Pest control & damage");
    item(pests,"Signs of Pests","none","No visible signs in accessible areas. Not a specialist inspection.",[[64,context("accessible area viewed")]]);
    item(pests,"Any Tenant-Caused Damage",null,"Responsibility not determined; no inference is made from a photo.");
    const actions=room("actions","7. Additional notes & actions","Two routine follow-up observations; no urgent works recorded.");
    item(actions,"Repairs Needed",null,"Monitor the living-room skirting rub. Clean the kitchen tap base as part of routine upkeep and report any developing drip.");
  }
  const meters: PdfReportData["meters"] = checklist?[]:[{id:"electricity",meterType:"electricity",serialNumber:null,
    reading:type==="check_in"?"02481 kWh":"03108 kWh",location:"Utility cupboard (fictional recorded reading)"}];
  const keys: PdfReportData["keys"] = checklist?[]:[{id:"access-keys",description:"One flat key and one communal key",quantity:2,
    notes:(type==="check_in"?"Recorded at handover.":"Recorded as returned. Both example visits list two keys.")+" Operation not tested."}];
  const alarms: NonNullable<PdfReportData["alarms"]> = type==="check_in"?[{id:"smoke",alarmType:"smoke",location:"Hallway",status:"working",
    notes:"Audible test-button response recorded in this fictional example. The image only shows the fitting."}]:[];
  const summary = type==="check_out"?"FICTIONAL SAMPLE. Baseline: CI-SAMPLE-001 (12 Jan 2026). Comparison illustrates recorded differences only and does not establish cause, responsibility or deductions. Not an issued inspection report."
    : type==="mid_term"?"FICTIONAL SAMPLE. Routine visual visit; context photographs do not demonstrate tests. Not an issued inspection report."
    :"FICTIONAL SAMPLE. Start-of-tenancy condition and handover examples. Tenant was not present; no signature or approval is implied. Not an issued inspection report.";
  return {rooms,photos,meters,keys,alarms,previousItems,summary};
}

export async function writePublicInspectionSamples(out: URL, logo: Uint8Array) {
  for (const {slug,type,prefix,title} of formats) {
    const images = await artwork(slug);
    const cover=images.get(3);
    assert(cover, "Missing approved cover illustration for "+slug);
    // The old illustrative artwork has a baked white fade. Extract the original
    // elevation from it for the cover without touching any of the evidence photos.
    const {width,height}=await sharp(cover).metadata();
    assert(width&&height,"Missing cover dimensions for "+slug);
    const top=type==="mid_term"?0:Math.round(height*.065);
    const bottom=Math.round(height*(type==="mid_term"?.59:.56));
    images.set(3,await sharp(cover).extract({left:0,top,width,height:bottom-top}).jpeg({quality:92}).toBuffer());
    const inspectionDate=new Date(type==="check_in"?"2026-01-12T10:00:00Z":type==="mid_term"?"2026-06-16T10:00:00Z":"2026-12-11T10:00:00Z");
    const {summary,...body}=sampleBody(type);
    const objectMap=new Map([...images].map(([id,image])=>["sample/"+id+".jpg",image]));
    for(const photo of body.photos) assert(objectMap.has(photo.storageKey), slug+" missing approved illustration "+photo.storageKey);
    const data: PdfReportData = {
      illustratedSample:true,
      report:{id:"example-" + slug,type,status:"draft",reference:prefix+"-SAMPLE-001",inspectionDate,
        clerkName:"Example Inventories",clerkEmail:null,tenantPresent:false,weather:null,
        generalCondition:"good",generalCleanliness:"generally_clean",maintenanceIssues:type==="mid_term"?"Monitor the living-room skirting rub and kitchen tap base.":type==="check_in"?"Existing light scuff to the lower entrance frame.":null,
        tenantObservations:null,summaryNotes:summary,completedAt:null,lockedAt:null},
      property:{addressLine1:"Flat 2, Example Court",addressLine2:null,postcode:"",city:null,reference:null,propertyType:"Flat",furnishing:"Unfurnished",bedrooms:1,bathrooms:1,frontPhotoKey:"sample/3.jpg",landlordName:null,landlordEmail:null,tenantName:null,tenantEmail:null,notes:null},
      ...body, signatures:[],
      logoBytes:logo,brandLogoBytes:logo,galleryUrl:null,
      keyFindings:type==="check_in"?[{roomId:"hall",text:"Existing light scuff to the lower entrance door frame."},{roomId:"kitchen",text:"Faint mark beside the sink noted at check-in."}]:undefined,
    };
    const bytes=await buildReportPdf(data,async(key)=>objectMap.get(key)??null);
    const report=await PDFDocument.load(bytes);
    assert(report.getPageCount()>=7, slug + " has missing pages");
    assert(report.getTitle()?.toLowerCase().includes(title.toLowerCase()), slug + " has the wrong template title");
    for (const page of report.getPages()) {
      for (const ref of page.node.Annots()?.asArray()??[]) {
        const action=report.context.lookup(ref,PDFDict).lookupMaybe(PDFName.of("A"), PDFDict);
        assert.notEqual(action?.get(PDFName.of("S"))?.toString(),"/URI",slug+" has an external link");
      }
    }
    assert(bytes.length<3_500_000,slug+" exceeds the 3.5 MB sample budget");
    await writeFile(new URL(slug+".pdf",out),bytes);
    console.log("Shared renderer public sample:",slug,report.getPageCount(),"pages",bytes.length,"bytes");
  }
}
