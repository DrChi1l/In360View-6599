import {useState} from "react";
import {Action,Panel,Line,Section} from "@/components/mobile-ui";
import type {GuruOfflineReadiness} from "@/lib/guru-offline-review";

export function GuruOfflineReview({review,disabled,onRoom}:{review:GuruOfflineReadiness;disabled:boolean;onRoom:(id:string)=>void}){
 const [open,setOpen]=useState(false);
 const n=review.rooms.length;
 return <Panel>
  <Section title="Before you leave" detail="Guru checks this offline draft for gaps. You decide what needs attention."/>
  <Action kind="secondary" icon="clipboard-outline" label={open?"Hide draft checks":n?"Review "+n+(n===1?" room":" rooms"):"Review draft"} onPress={()=>setOpen(!open)}/>
  {open&&<>
   {review.empty&&<Line>Add a room to start the inspection.</Line>}
   {review.savePending&&<Line>Some changes are still waiting to save on this phone.</Line>}
   {review.invalidPropertyChecks&&<Line>Check the incomplete meter, key or alarm entries below.</Line>}
   {review.unlinkedPhotos>0&&<Line>{review.unlinkedPhotos} photo(s) no longer have a matching room or item. Review that evidence before finishing.</Line>}
   {review.reportPhotos>0&&<Line muted>{review.reportPhotos} photo(s) are attached to the report, not a room.</Line>}
   {review.pendingPhotos>0&&<Line muted>{review.pendingPhotos} photo(s) are saved on this phone. Upload only when you choose to sync.</Line>}
   {review.rooms.map(r=><Panel key={r.id}><Line>{r.name}</Line><Line muted>{r.reasons.join(" · ")}</Line><Action kind="quiet" label={"Open "+r.name} disabled={disabled} onPress={()=>onRoom(r.id)}/></Panel>)}
   {!review.empty&&!n&&!review.savePending&&!review.invalidPropertyChecks&&!review.unlinkedPhotos&&<Line>No gaps found by these checks. Still review your observations and evidence.</Line>}
   <Line muted>Advisory only. Guru does not check safety, compliance or whether a photo proves an observation.</Line>
  </>}
 </Panel>;
}
