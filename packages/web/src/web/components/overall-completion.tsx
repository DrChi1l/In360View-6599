import {useState} from "react";
import {CheckCircle2} from "lucide-react";
import {ConditionPicker,CleanlinessPicker} from "./chip-picker";
import {Button} from "./ui/button";
import {confirmedOverall,overallSuggestions,type OverallAssessment} from "../../shared/overall-assessment";

type Props={
 report:{generalCondition?:string|null;generalCleanliness?:string|null};
 rooms:readonly {condition?:string|null;cleanliness?:string|null}[];
 disabled?:boolean; pending?:boolean; onConfirm:(ratings:OverallAssessment)=>void;
};
export function OverallCompletion({report,rooms,disabled,pending,onConfirm}:Props){
 const suggestion=overallSuggestions(report,rooms);
 const [open,setOpen]=useState(false);
 const [condition,C]=useState<string|null>(suggestion.generalCondition);
 const [cleanliness,L]=useState<string|null>(suggestion.generalCleanliness);
 const values=confirmedOverall(condition,cleanliness);
 const busy=disabled||pending;
 if(!open)return <Button className="justify-start" disabled={busy} onClick={()=>{C(suggestion.generalCondition);L(suggestion.generalCleanliness);setOpen(true);}}><CheckCircle2 className="size-4"/>Mark inspection complete</Button>;
 return <div className="space-y-3 rounded-lg border border-ink-200 p-3">
  <div className="font-semibold">Confirm overall assessment</div>
  <p className="text-xs text-ink-600">Review the suggested ratings based on your recorded room assessments. Change either rating if needed. They are not automatically confirmed.</p>
  <ConditionPicker label="Overall condition" rectangular value={condition} onChange={C} disabled={busy}/>
  <p className="text-xs text-ink-600">{suggestion.hasSavedCondition?"Previously recorded":suggestion.condition.assessed?`Suggested from ${suggestion.condition.assessed} of ${suggestion.total} rooms`:"No room rating available; choose manually."}</p>
  <CleanlinessPicker label="Overall cleanliness" rectangular value={cleanliness} onChange={L} disabled={busy}/>
  <p className="text-xs text-ink-600">{suggestion.hasSavedCleanliness?"Previously recorded":suggestion.cleanliness.assessed?`Suggested from ${suggestion.cleanliness.assessed} of ${suggestion.total} rooms`:"No room rating available; choose manually."}</p>
  <p className="text-xs text-ink-600">Individual room and item findings remain unchanged. Select N/A only when appropriate.</p>
  <Button className="w-full" disabled={busy||!values} onClick={()=>{if(values)onConfirm(values);}}>{pending?"Completing…":"Confirm ratings & complete"}</Button>
  <Button variant="ghost" disabled={pending} onClick={()=>setOpen(false)}>Cancel</Button>
 </div>;
}
