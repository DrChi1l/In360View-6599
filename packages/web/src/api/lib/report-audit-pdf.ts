import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export type AuditEvent = { at: Date; label: string; detail?: string | null };
export type AuditExport = { reference:string; address:string; status:string; events:AuditEvent[]; exportedAt:Date; incomplete?:boolean };

const clean = (value:string) => [...value.replace(/[\r\n\t]/g," ").trim()].map(c => {
  const ch=c.codePointAt(0)!;
  return /[\x20-\x7E\xA0-\xFF]/.test(c) ? c : "[U+"+ch.toString(16).toUpperCase()+"]";
}).join("");

export async function buildReportAuditPDF(audit:AuditExport) {
  const pdf=await PDFDocument.create();
  pdf.setTitle("In360View - Inspection Audit Trail");
  pdf.setCreator("In360View");
  pdf.setCreationDate(audit.exportedAt);
  const plain=await pdf.embedFont(StandardFonts.Helvetica), bold=await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink=rgb(.09,.10,.23),navy=rgb(.10,.05,.34),muted=rgb(.34,.38,.45);
  let page=pdf.addPage([595.28,841.89]),y=0;
  const head=()=>{page.drawRectangle({x:0,y:747,width:596,height:95,color:navy});
    page.drawText("In360View",{x:42,y:804,size:11,font:bold,color:rgb(1,1,1)});
    page.drawText("Inspection audit trail",{x:42,y:770,size:25,font:bold,color:rgb(1,1,1)});
    page.drawText("PRIVATE RECORD   |   All times UTC",{x:42,y:728,size:9,font:bold,color:muted});
    y=704;
  };
  const ensure=(height:number)=>{if(y-height<51){page=pdf.addPage([595.28,841.89]);head();}};
  const line=(str:string,font=plain,size=10,color=ink)=>{
    let row="";
    const draw=()=>{if(row.trim()){ensure(size+5);page.drawText(row.trim(),{x:42,y,size,font,color});y-=size+5;}row="";};
    for(const word of clean(str).split(/\s+/)){
      const text=row?row+" "+word:word;
      if(font.widthOfTextAtSize(text,size)<=505){row=text;continue;}
      draw();
      for(const ch of word){if(row&&font.widthOfTextAtSize(row+ch,size)>505)draw();row+=ch;}
    }
    draw();
  };
  head();
  line("Report reference: "+audit.reference,bold,13);
  line(audit.address);
  line("Current status: "+audit.status);
  line("Exported: "+audit.exportedAt.toISOString().replace("T"," ").replace(/\.\d+Z$/," UTC"),plain,9,muted);
  line("This is a separate summary of recorded activity. Email acceptance does not prove delivery.",plain,9,muted);
  if(audit.incomplete)line("Only the first 1,000 events are shown. This export is not a complete history.",bold,9);
  y-=18;
  const events=[...audit.events].sort((a,b)=>+a.at-+b.at).slice(0,1000);
  for(const event of events){
    const stamp=event.at.toISOString().replace("T"," ").replace(/\.\d+Z$/," UTC");
    ensure(46);
    line(stamp,plain,9,muted);
    line(event.label,bold,11);
    if(event.detail)line(event.detail);
    y-=12;
  }
  if(!events.length)line("No events have been recorded for this inspection.");
  for(const [i,p] of pdf.getPages().entries()){
    p.drawLine({start:{x:42,y:40},end:{x:553,y:40},thickness:.6,color:rgb(.85,.87,.9)});
    p.drawText("In360View | Inspection audit trail",{x:42,y:24,size:8,font:plain,color:muted});
    p.drawText("Page "+(i+1)+" of "+pdf.getPageCount(),{x:485,y:24,size:8,font:plain,color:muted});
  }
  return pdf.save();
}
