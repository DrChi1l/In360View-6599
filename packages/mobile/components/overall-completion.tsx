import {useState} from "react";
import {Action,Panel,Line,Section} from "@/components/mobile-ui";
import {InspectionRatings} from "@/components/inspection-layout";
import {CONDITIONS,CLEANLINESS,type Condition,type Cleanliness} from "../../web/src/api/lib/domain";
import {confirmedOverall,overallSuggestions,type OverallAssessment} from "../../web/src/shared/overall-assessment";

type Props={
 report:{generalCondition?:string|null;generalCleanliness?:string|null};
 rooms:readonly {condition?:string|null;cleanliness?:string|null}[];
 disabled?:boolean; pending?:boolean; onConfirm:(ratings:OverallAssessment)=>void;
};
export function OverallCompletion({report,rooms,disabled,pending,onConfirm}:Props){
 const suggestion=overallSuggestions(report,rooms);
 const [open,setOpen]=useState(false);
 const [condition,C]=useState<Condition|null>(suggestion.generalCondition);
 const [cleanliness,L]=useState<Cleanliness|null>(suggestion.generalCleanliness);
 const values=confirmedOverall(condition,cleanliness),busy=disabled||pending;
 if(!open)return <Action kind="secondary" icon="checkmark-circle-outline" label="Mark inspection complete" disabled={busy} onPress={()=>{C(suggestion.generalCondition);L(suggestion.generalCleanliness);setOpen(true);}}/>;
 return <Panel>
  <Section title="Confirm overall assessment"/>
  <Line muted>Review the suggested ratings from your room assessments. Change either if needed before confirming.</Line>
  <InspectionRatings rectangular label="Overall condition" values={CONDITIONS} value={condition} onChange={C} disabled={busy}/>
  <Line muted>{suggestion.hasSavedCondition?"Previously recorded":suggestion.condition.assessed?`Suggested from ${suggestion.condition.assessed} of ${suggestion.total} rooms`:"No room rating available; choose manually."}</Line>
  <InspectionRatings rectangular label="Overall cleanliness" values={CLEANLINESS} value={cleanliness} onChange={L} disabled={busy}/>
  <Line muted>{suggestion.hasSavedCleanliness?"Previously recorded":suggestion.cleanliness.assessed?`Suggested from ${suggestion.cleanliness.assessed} of ${suggestion.total} rooms`:"No room rating available; choose manually."}</Line>
  <Line muted>Individual room and item findings stay unchanged. Select N/A only when appropriate.</Line>
  <Action label={pending?"Completing…":"Confirm ratings & complete"} disabled={busy||!values} onPress={()=>{if(values)onConfirm(values);}}/>
  <Action kind="quiet" label="Cancel" disabled={pending} onPress={()=>setOpen(false)}/>
 </Panel>;
}
