import {useState} from "react";
import {Pressable,Text,View} from "react-native";
import {Action,Line,Panel} from "@/components/mobile-ui";
import {useColors} from "@/hooks/use-colors";
import {addGuruObservation,draftGuruObservation,draftGuruReportComment,guruWritingOptions,rewriteGuruObservation,type GuruWritingFacts} from "@/lib/guru-report-writing";

export function GuruReportWriting({value,onApply,disabled=false,rewriteOnly=false,issuesOnly=false,reportStyle=false,...facts}: GuruWritingFacts & {
  value:string;
  onApply:(next:string)=>void;
  disabled?:boolean;
  rewriteOnly?:boolean;
  issuesOnly?:boolean;
  reportStyle?:boolean;
}) {
  const c=useColors();
  const [mode,setMode]=useState<"draft"|"rewrite"|null>(null);
  const [confirmed,setConfirmed]=useState<string[]>([]);
  const options=guruWritingOptions(facts.name);
  const draft=reportStyle?draftGuruReportComment({...facts,confirmed}):draftGuruObservation(issuesOnly?{name:facts.name,confirmed}:{...facts,confirmed});
  const rewritten=rewriteGuruObservation(value);
  const appended=addGuruObservation(value,draft);
  const next=mode==="draft"?appended:rewritten;
  function select(which:"draft"|"rewrite"){
    setMode(mode===which?null:which);
    setConfirmed([]);
  }
  return <>
    {!rewriteOnly&&<Action kind="secondary" icon="sparkles-outline" label={issuesOnly?"Draft comments from issues":"Guru Smart Fill"} disabled={disabled} onPress={()=>select("draft")}/>}
    <Action kind="quiet" label={issuesOnly||reportStyle?"Auto-edit comments":"Rewrite observations"} disabled={disabled||!value.trim()} onPress={()=>select("rewrite")}/>
    {mode&&<Panel>
      <Line muted>{mode==="draft"?(issuesOnly?"Select only issues you personally observed. Guru drafts a comment as you select them.":"Uses the ratings above and only observations you select below."):"Preview wording changes. Guru keeps your observations, numbers and uncertainty; it does not add findings."}</Line>
      {mode==="draft"&&<>
        <View style={{flexDirection:"row",flexWrap:"wrap",gap:6}}>{options.map(label=>{
          const selected=confirmed.includes(label);
          return <Pressable key={label} accessibilityRole="button" accessibilityState={{selected,disabled}} disabled={disabled} onPress={()=>setConfirmed(old=>selected?old.filter(v=>v!==label):[...old,label])} style={{padding:8,minHeight:44,justifyContent:"center",borderRadius:4,borderWidth:1,borderColor:c.border,backgroundColor:selected?c.primary:c.card}}>
            <Text style={{fontSize:12,color:selected?c.primaryForeground:c.primary}}>{label}</Text>
          </Pressable>;
        })}</View>
        <Line>{draft||"Choose a rating or a confirmed observation to draft your note."}</Line>
      </>}
      {mode==="rewrite"&&(next!==value?<><Line muted>Original</Line><Line>{value}</Line><Line muted>Preview</Line><Line>{next}</Line></>:<Line>No safe wording changes suggested.</Line>)}
      {next.length>4000&&<Line muted>The suggestion would exceed the observation field limit.</Line>}
      <Action label={mode==="draft"?(issuesOnly||reportStyle?"Add to comments":"Add to observations"):"Use rewritten text"} disabled={disabled||next===value||next.length>4000} onPress={()=>{if(next!==value&&next.length<=4000){onApply(next);setMode(null);setConfirmed([]);}}}/>
      <Action kind="quiet" label="Keep original" onPress={()=>{setMode(null);setConfirmed([]);}}/>
    </Panel>}
  </>;
}
