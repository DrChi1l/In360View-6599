import {GuruReportWriting} from "@/components/guru-report-writing";
import {useState,type ReactNode} from "react";
import {Image,Pressable,Text,View,useWindowDimensions} from "react-native";
import {Ionicons} from "@expo/vector-icons";
import {Action,Line} from "@/components/mobile-ui";
import {FocusInput} from "@/components/keyboard-scroll";
import {useColors} from "@/hooks/use-colors";
import {destinationMatches,photoCleanliness,photoConditions,type PhotoAssessment} from "@/lib/photo-assessment";

type Destination={id:string|null;name:string};
export function PhotoPlacementCard({uri,room,position,choices,suggestions,placed,disabled,undo,onPlace,onUndo,onCompare,onRemove,children}:{
 uri:string;room:string;position:string;choices:Destination[];suggestions:Destination[];placed?:Destination;disabled:boolean;undo?:boolean;
 onPlace:(id:string|null)=>void;onUndo?:()=>void;onCompare?:()=>void;onRemove?:()=>void;children?:ReactNode;
}){
 const c=useColors(),{height}=useWindowDimensions();const [all,S]=useState(false),[more,M]=useState(false),[query,Q]=useState("");
 const row=(d:Destination,suggested=false)=><Pressable key={d.id??"overview"} accessibilityRole="button" disabled={disabled} onPress={()=>{S(false);Q("");onPlace(d.id);}} style={{paddingHorizontal:14,paddingVertical:12,minHeight:50,flexDirection:"row",gap:10,alignItems:"center",borderWidth:1,borderColor:suggested?c.primary:c.border,borderRadius:12,backgroundColor:c.card}}><Ionicons name={suggested?"sparkles-outline":"folder-outline"} size={17} color={c.primary}/><View style={{flex:1}}>{suggested&&<Text style={{color:c.mutedForeground,fontSize:11,fontWeight:"700"}}>GURU SUGGESTS</Text>}<Text style={{color:c.foreground,fontSize:15,fontWeight:"600"}}>{d.name}</Text></View><Ionicons name="chevron-forward" size={17} color={c.mutedForeground}/></Pressable>;
 return <View style={{gap:12,paddingVertical:8}}>
  <View style={{flexDirection:"row",gap:12,alignItems:"center"}}><View style={{flex:1,gap:3}}><Text style={{color:c.mutedForeground,fontSize:12,fontWeight:"700"}}>{room} · {position}</Text><Text style={{color:c.foreground,fontSize:22,fontWeight:"700"}}>Assess photo</Text></View>{(onCompare||onRemove)&&<Pressable accessibilityRole="button" accessibilityLabel="More photo actions" disabled={disabled} onPress={()=>M(v=>!v)} style={{minWidth:44,minHeight:44,alignItems:"center",justifyContent:"center"}}><Ionicons name="ellipsis-horizontal" size={23} color={c.primary}/></Pressable>}</View>
  {more&&<>{onCompare&&<Action kind="quiet" label="Compare with confirmed photos" disabled={disabled} onPress={()=>{M(false);onCompare();}}/>}{onRemove&&<Action kind="danger" label="Remove from selection" disabled={disabled} onPress={()=>{M(false);onRemove();}}/>}</>}
  <View style={{backgroundColor:c.secondary,borderRadius:14,overflow:"hidden"}}><Image accessibilityLabel="Selected inspection photo" source={{uri}} resizeMode="contain" style={{height:Math.min(210,Math.max(130,height*.25)),width:"100%"}}/></View>
  <Text accessibilityRole="header" style={{color:c.foreground,fontSize:15,fontWeight:"700"}}>Location</Text>
  {placed?<Line>Placed: {placed.name}</Line>:suggestions.slice(0,1).map(d=>row(d,true))}
  <Action kind={placed||suggestions.length?"secondary":"primary"} label={all?"Hide locations":placed?"Change location":"Choose location"} disabled={disabled} icon="search-outline" onPress={()=>{Q("");S(v=>!v);}}/>
  {all&&<View style={{gap:8}}>
    <FocusInput accessibilityLabel="Search room items" value={query} onChangeText={Q} placeholder="Search room items" placeholderTextColor={c.mutedForeground} style={{padding:12,minHeight:48,borderRadius:10,borderColor:c.border,borderWidth:1,color:c.foreground}}/>
    {choices.filter(d=>destinationMatches(d.name,query)).map(d=>row(d))}
    {!choices.some(d=>destinationMatches(d.name,query))&&<Line muted>No room item matches your search.</Line>}
   </View>}
  {undo&&onUndo&&<Action kind="quiet" label="Undo placement" disabled={disabled} onPress={onUndo}/>}
  {children}
 </View>;
}
export function PhotoAssessmentFields({name,initial,busy=false,locationSelected,onSave,onSkip,error}:{name:string;initial:PhotoAssessment;busy?:boolean;locationSelected:boolean;onSave:(value:PhotoAssessment)=>void;onSkip:()=>void;error?:string}){
 const c=useColors();const [value,V]=useState(initial);
 function chips<T extends string>(title:string,values:readonly (readonly [T,string])[],current:T|null,set:(v:T|null)=>void){
  return <View style={{gap:8}}><Text style={{color:c.foreground,fontSize:15,fontWeight:"700"}}>{title}</Text><View style={{flexDirection:"row",flexWrap:"wrap",gap:7}}>{values.map(([k,label])=><Pressable key={k} accessibilityRole="button" accessibilityLabel={title+": "+label} accessibilityState={{selected:k===current,disabled:busy||!locationSelected}} disabled={busy||!locationSelected} onPress={()=>set(k===current?null:k)} style={{paddingHorizontal:12,minHeight:42,justifyContent:"center",borderRadius:9,borderWidth:1,borderColor:k===current?c.primary:c.border,backgroundColor:k===current?c.primary:c.card}}><Text style={{fontWeight:"600",color:k===current?c.primaryForeground:c.foreground}}>{label}</Text></Pressable>)}</View></View>;
 }
 return <View style={{gap:14,paddingTop:8,borderTopWidth:1,borderColor:c.border}}>
    <Line muted>{locationSelected?"Assess the room or item, not the photograph. Leave anything you haven’t checked unselected.":"Choose a location above to assess the room or item."}</Line>
    {chips("Condition",photoConditions,value.condition,condition=>V(old=>({...old,condition})))}
    {chips("Cleanliness",photoCleanliness,value.cleanliness,cleanliness=>V(old=>({...old,cleanliness})))}
    <View style={{gap:7}}><Text style={{color:c.foreground,fontSize:15,fontWeight:"700"}}>Comments (optional)</Text><FocusInput accessibilityLabel="Assessment comments" value={value.notes} onChangeText={notes=>V(old=>({...old,notes}))} editable={locationSelected&&!busy} maxLength={4000} multiline placeholder="Add what you observed…" placeholderTextColor={c.mutedForeground} style={{padding:12,minHeight:87,textAlignVertical:"top",borderRadius:10,borderWidth:1,borderColor:c.border,color:c.foreground}}/></View>
    <GuruReportWriting name={name} value={value.notes} onApply={notes=>V(old=>({...old,notes}))} disabled={busy||!locationSelected} condition={value.condition} cleanliness={value.cleanliness} reportStyle/>
    {error&&<Line>{error}</Line>}
   <View style={{paddingTop:10,borderTopWidth:1,borderColor:c.border,gap:4}}>
    <Action icon="arrow-forward" label={busy?"Saving…":"Save & next photo"} disabled={busy||!locationSelected} onPress={()=>onSave(value)}/>
    <Action kind="quiet" label="Next without assessment changes" disabled={busy||!locationSelected} onPress={onSkip}/>
   </View>
 </View>;
}
