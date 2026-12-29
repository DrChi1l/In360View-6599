import {useState} from "react";
import {View} from "react-native";
import {Action,Line,Section} from "@/components/mobile-ui";
import {Field} from "@/components/editor-ui";
import {InspectionRatings} from "@/components/inspection-layout";
import {ObservationChecklist} from "@/components/observation-checklist";
import type {ItemAssessment} from "@/components/guru-item-assessments";
import {CONDITIONS,CLEANLINESS} from "../../web/src/api/lib/domain";
import {appendGuruNote,guruNote,observationsForItem} from "../../web/src/web/lib/guru";

export function CaptureItemAssessment({name,value,disabled,onChange}:{name:string;value:ItemAssessment;disabled:boolean;onChange:(patch:Partial<ItemAssessment>)=>void}){
 const [open,setOpen]=useState(false),[observed,setObserved]=useState<string[]>([]);
 const options=observationsForItem(name),note=guruNote(value.condition,value.cleanliness,observed.filter(o=>options.includes(o))),merged=appendGuruNote(value.notes,note);
 return <View pointerEvents={disabled?"none":"auto"} style={{gap:7}}>
  <Section title={name+" · Assessment"} detail="Applies to the item, not just this photo."/>
  <InspectionRatings label="Condition" values={CONDITIONS} value={value.condition} onChange={condition=>onChange({condition})} disabled={disabled} rectangular/>
  <InspectionRatings label="Cleanliness" values={CLEANLINESS} value={value.cleanliness} onChange={cleanliness=>onChange({cleanliness})} disabled={disabled} rectangular/>
  <Field label="Observations" value={value.notes} onChange={notes=>onChange({notes:notes.slice(0,4000)})} multiline/>
  <Action kind="quiet" icon="sparkles-outline" label={open?"Hide observation suggestions":"Guru Smart Fill"} onPress={()=>setOpen(v=>!v)} disabled={disabled}/>
  {open&&<><Line muted>Only select observations you personally verified.</Line><ObservationChecklist options={options} selected={observed} onChange={setObserved}/><Action kind="secondary" label="Add suggested note" disabled={disabled||!note||merged===value.notes||merged.length>4000} onPress={()=>{onChange({notes:merged});setObserved([]);setOpen(false);}}/></>}
 </View>;
}
