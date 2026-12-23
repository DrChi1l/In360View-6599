import {useState} from "react";
import {Pressable,Text,View} from "react-native";
import {FocusInput} from "@/components/keyboard-scroll";
import {InspectionRatings} from "@/components/inspection-layout";
import {useColors} from "@/hooks/use-colors";
import {CONDITIONS,CLEANLINESS,type Condition,type Cleanliness} from "../../web/src/api/lib/domain";
import {alphabeticAssessmentItems,itemAssessmentStatus} from "../../web/src/shared/guru-assessments";

export type ItemAssessment={condition:Condition|null;cleanliness:Cleanliness|null;notes:string};
export type ItemAssessmentEdits=Record<string,Partial<ItemAssessment>>;
type Item={id:string;name:string;condition:string|null;cleanliness:string|null;notes:string|null};
type Props={roomName:string;items:readonly Item[];edits:ItemAssessmentEdits;savedCount:(id:string)=>number;selectedCount:(id:string)=>number;disabled?:boolean;onEdit:(id:string,patch:Partial<ItemAssessment>)=>void;};
export function GuruItemAssessments({roomName,items,edits,savedCount,selectedCount,disabled,onEdit}:Props){
 const c=useColors();const [expanded,setExpanded]=useState<string|null>(null);
 return <View style={{gap:8}}>
 <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:8}}><Text style={{flex:1,fontWeight:"700",fontSize:16,color:c.foreground}}>{roomName} · Items</Text><Text style={{fontSize:12,color:c.mutedForeground}}>{items.length} item{items.length===1?"":"s"}</Text></View>
 <Text style={{fontSize:12,color:c.mutedForeground,lineHeight:18}}>Open an item to record condition, cleanliness and comments. Guru does not set ratings or make damage claims.</Text>
 <View style={{borderWidth:1,borderColor:c.border,borderRadius:7,overflow:"hidden"}}>
 {alphabeticAssessmentItems(items).map((item,index)=>{
  const base:ItemAssessment={condition:CONDITIONS.find(v=>v===item.condition)??null,cleanliness:CLEANLINESS.find(v=>v===item.cleanliness)??null,notes:item.notes??""};
  const draft={...base,...edits[item.id]};
  const saved=savedCount(item.id),selected=selectedCount(item.id);
  const status=itemAssessmentStatus(draft,saved,selected);const open=expanded===item.id;
  return <View key={item.id} style={{borderTopWidth:index?1:0,borderColor:c.border}}>
   <Pressable accessibilityRole="button" accessibilityLabel={item.name+", "+status+", "+saved+" saved, "+selected+" new photos"} accessibilityState={{expanded:open}} disabled={disabled} onPress={()=>{setExpanded(open?null:item.id);}} style={{minHeight:62,flexDirection:"row",alignItems:"center",gap:10,paddingHorizontal:12,paddingVertical:8,backgroundColor:c.card}}>
    <View style={{flex:1,gap:3}}><Text style={{fontWeight:"600",fontSize:14,color:c.foreground}}>{item.name}</Text><Text style={{fontSize:12,color:c.mutedForeground}}>{saved} saved · {selected} new</Text></View>
    <Text style={{fontSize:12,fontWeight:"600",color:status==="Assessed"?c.primary:c.mutedForeground}}>{status}</Text><Text style={{fontSize:19,color:c.mutedForeground}}>{open?"−":"+"}</Text>
   </Pressable>
   {open&&<View style={{gap:10,padding:12,borderTopWidth:1,borderColor:c.border}}>
    <InspectionRatings label="Condition" values={CONDITIONS} value={draft.condition} rectangular disabled={disabled} onChange={condition=>onEdit(item.id,{condition})}/>
    <InspectionRatings label="Cleanliness" values={CLEANLINESS} value={draft.cleanliness} rectangular disabled={disabled} onChange={cleanliness=>onEdit(item.id,{cleanliness})}/>
    <View style={{gap:4}}><Text style={{fontWeight:"600",fontSize:12,color:c.mutedForeground}}>Inspection comments</Text><FocusInput accessibilityLabel={item.name+" inspection comments"} multiline editable={!disabled} value={draft.notes} maxLength={4000} onChangeText={notes=>onEdit(item.id,{notes})} placeholder="Record observations you verified…" placeholderTextColor={c.mutedForeground} style={{minHeight:82,textAlignVertical:"top",color:c.foreground,backgroundColor:c.card,borderWidth:1,borderColor:c.border,borderRadius:5,padding:9,fontSize:14}}/></View>
   </View>}
  </View>;
 })}
 {!items.length&&<Text style={{padding:12,fontSize:12,color:c.mutedForeground}}>No items in this room.</Text>}
 </View></View>;
}
