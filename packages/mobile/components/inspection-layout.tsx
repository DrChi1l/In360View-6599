import {MAX_INSPECTION_PHOTO_REMOVALS} from "../../web/src/shared/inspection-photo-selection";
import {Ionicons} from "@expo/vector-icons";
import {useCallback,useEffect,useMemo,useRef,useState,type ReactNode,type RefObject} from "react";
import {Alert,Image,Modal,PanResponder,Platform,Pressable,ScrollView,Text,View,useWindowDimensions,type GestureResponderEvent,type PanResponderGestureState} from "react-native";
import {SafeAreaProvider,SafeAreaView} from "react-native-safe-area-context";
import {useColors} from "@/hooks/use-colors";
import {useColorScheme} from "@/hooks/use-color-scheme";
import {InspectionPhotoStage} from "@/components/inspection-photo-stage";
import {recordNativeInteraction} from "@/lib/native-idle";
import {Action,Line,Section} from "@/components/mobile-ui";
import {inspectionDropIndex} from "../../web/src/shared/inspection-structure";
import {PhotoOrderControl,type PhotoOrderGroup} from "@/components/inspection-photo-order";

function interacted(){if(Platform.OS!=="web")recordNativeInteraction();}
export type InspectionRow={id:string;name:string;detail:string;condition?:string|null;cleanliness?:string|null;status:string;tone:"complete"|"started"|"neutral"};
type Measure={offset:number;viewport:number;content:number};

export function InspectionFooter({children,note}:{children:ReactNode;note?:string}){
 const c=useColors();
 return <View style={{paddingHorizontal:16,paddingVertical:9,gap:6,borderTopWidth:1,borderColor:c.border,backgroundColor:c.card}}>
  {!!note&&<Line muted>{note}</Line>}
  <View style={{flexDirection:"row",alignItems:"stretch",gap:8}}>{children}</View>
 </View>;
}
export function FootAction(props:Parameters<typeof Action>[0]){
 return <View style={{flex:1,minWidth:0}}><Action {...props}/></View>;
}

function DragHandle({name,disabled,onStart,onMove,onEnd,onCancel,onStep}:{name:string;disabled:boolean;onStart:(e:GestureResponderEvent)=>void;onMove:(g:PanResponderGestureState)=>void;onEnd:(g:PanResponderGestureState)=>void;onCancel:()=>void;onStep:(delta:number)=>void}){
 const c=useColors();
 const current=useRef({disabled,onStart,onMove,onEnd,onCancel,onStep});
 current.current={disabled,onStart,onMove,onEnd,onCancel,onStep};
 const pan=useMemo(()=>PanResponder.create({
  onStartShouldSetPanResponder:()=>!current.current.disabled,
  onMoveShouldSetPanResponder:()=>!current.current.disabled,
  onPanResponderGrant:e=>{interacted();current.current.onStart(e);},
  onPanResponderMove:(_e,g)=>current.current.onMove(g),
  onPanResponderRelease:(_e,g)=>current.current.onEnd(g),
  onPanResponderTerminate:()=>current.current.onCancel(),
  onPanResponderTerminationRequest:()=>false,
  onShouldBlockNativeResponder:()=>true,
 }),[]);
 return <View {...pan.panHandlers} accessible accessibilityRole="adjustable" accessibilityState={{disabled}} accessibilityLabel={`Reorder ${name}`}
  accessibilityHint="Drag up or down, or use the accessibility actions."
  accessibilityActions={[{name:"decrement",label:"Move up"},{name:"increment",label:"Move down"}]}
  onAccessibilityAction={e=>{if(current.current.disabled)return;interacted();if(e.nativeEvent.actionName==="decrement")current.current.onStep(-1);if(e.nativeEvent.actionName==="increment")current.current.onStep(1);}}
  style={{width:44,minHeight:44,alignSelf:"stretch",alignItems:"center",justifyContent:"center",opacity:disabled?.4:1}}>
  <View style={{width:24,height:24,borderRadius:7,backgroundColor:c.accent,alignItems:"center",justifyContent:"center"}}><Ionicons name="swap-vertical-outline" size={17} color={c.primary}/></View>
 </View>;
}

export function InspectionRows({rows,kind,editable,busy,onOpen,onMenu,onMove,onDragging,scroll,measure}:{rows:InspectionRow[];kind:"room"|"item";editable:boolean;busy:boolean;onOpen:(id:string)=>void;onMenu:(id:string)=>void;onMove:(from:number,to:number)=>void;onDragging:(active:boolean)=>void;scroll:RefObject<ScrollView|null>;measure:RefObject<Measure>}){
 const c=useColors(),dark=useColorScheme()==="dark";
 const {height,fontScale}=useWindowDimensions();
 const rowHeight=Math.ceil((kind==="item"?66:47)*Math.max(1,fontScale));
 const [drag,setDrag]=useState<{from:number;to:number}|null>(null);
 const active=useRef<{from:number;origin:number;lastY:number;delta:number}|null>(null);
 const timer=useRef<ReturnType<typeof setInterval>|null>(null);
 const clear=()=>{if(timer.current)clearInterval(timer.current);timer.current=null;active.current=null;};
 useEffect(()=>()=>clear(),[]);
 const target=()=>{const a=active.current;return a?inspectionDropIndex(a.from,a.delta+measure.current.offset-a.origin,rowHeight,rows.length):0;};
 const highlight=()=>{const a=active.current;if(!a)return;const to=target();setDrag(v=>v?.to===to&&v.from===a.from?v:{from:a.from,to});};
 const end=(g?:PanResponderGestureState)=>{const a=active.current;if(a&&g&&g.numberActiveTouches<=1)a.delta=g.dy;const to=target();clear();setDrag(null);onDragging(false);if(a&&g&&a.from!==to)onMove(a.from,to);};
 const start=(i:number,e:GestureResponderEvent)=>{
   if(!editable||busy)return;
   active.current={from:i,origin:measure.current.offset,lastY:e.nativeEvent.pageY,delta:0};
   onDragging(true);setDrag({from:i,to:i});
   timer.current=setInterval(()=>{
    const a=active.current;if(!a||!scroll.current)return;
    const step=a.lastY<123?-13:a.lastY>height-112?13:0;
    const m=measure.current, next=Math.max(0,Math.min(Math.max(0,m.content-m.viewport),m.offset+step));
    if(step&&next!==m.offset){m.offset=next;scroll.current.scrollTo({y:next,animated:false});highlight();}
   },35);
 };
 if(!rows.length)return <Line muted>{kind==="room"?"No rooms added yet.":"No items added yet."}</Line>;
 return <View style={{gap:5}}>
  {kind==="item"&&rows.some(row=>row.condition||row.cleanliness)&&<Line muted>Condition · Cleanliness · Photos</Line>}
  {editable&&rows.length>1&&<View style={{flexDirection:"row",alignItems:"center",gap:5}}><Ionicons name="swap-vertical-outline" size={15} color={c.primary}/><Line muted>Hold the arrows and drag to reorder</Line></View>}
  <View style={{borderRadius:12,borderWidth:1,borderColor:c.border,overflow:"hidden",backgroundColor:c.card}}>
   {rows.map((row,i)=>{
    const status=row.tone==="complete"?(dark?["#1b3835","#a7e8cd"]:["#e0f3ea","#097250"]):row.tone==="started"?(dark?["#3c3025","#ffdb9f"]:["#fff2db","#825116"]):[c.secondary,c.mutedForeground];
    const dropping=!!drag&&drag.to===i&&drag.from!==i;
    return <View key={row.id} style={{height:rowHeight,flexDirection:"row",alignItems:"center",borderTopWidth:i?1:0,borderColor:c.border,backgroundColor:drag?.from===i?c.accent:c.card}}>
     {dropping&&<View pointerEvents="none" style={{position:"absolute",left:8,right:8,height:2,backgroundColor:c.primary,...(drag!.from>i?{top:0}:{bottom:0}),zIndex:1}}/>}
     {editable&&rows.length>1&&<DragHandle name={row.name} disabled={busy} onStart={e=>start(i,e)} onMove={g=>{const a=active.current;if(a){a.lastY=g.moveY;a.delta=g.dy;highlight();}}} onEnd={g=>end(g)} onCancel={()=>end()} onStep={step=>onMove(i,Math.max(0,Math.min(rows.length-1,i+step)))}/>}
     <Pressable disabled={!!drag||busy} accessibilityRole="button" accessibilityLabel={[row.name,row.status,row.condition&&"Condition: "+row.condition,row.cleanliness&&"Cleanliness: "+row.cleanliness,row.detail].filter(Boolean).join(", ")} onPress={()=>{interacted();onOpen(row.id);}}
      style={({pressed})=>({paddingLeft:editable&&rows.length>1?1:11,paddingRight:editable?10:9,minWidth:0,flex:1,minHeight:44,alignSelf:"stretch",flexDirection:"row",alignItems:"center",gap:6,opacity:pressed?.65:1})}>
      <View style={{flex:1,minWidth:0,gap:2}}><Text numberOfLines={1} style={{color:c.foreground,fontSize:13,fontWeight:"700"}}>{row.name}</Text>{kind==="item"&&(row.condition||row.cleanliness)?<View style={{flexDirection:"row",gap:3,flexWrap:"wrap",alignItems:"center"}}>{row.condition&&<RatingBadge rating={row.condition} label="Condition"/>}{row.cleanliness&&<RatingBadge rating={row.cleanliness} label="Cleanliness"/>}<Text numberOfLines={1} style={{color:c.mutedForeground,fontSize:10}}>{row.detail}</Text></View>:<Text numberOfLines={1} style={{color:c.mutedForeground,fontSize:11}}>{row.detail}</Text>}</View>
      {!!row.status&&<View style={{paddingHorizontal:7,paddingVertical:4,borderRadius:7,backgroundColor:status[0],maxWidth:"48%"}}><Text numberOfLines={1} style={{color:status[1],fontSize:10,fontWeight:"700"}}>{row.status}</Text></View>}
      {!editable&&<Ionicons name="chevron-forward" size={14} color={c.mutedForeground}/>}
     </Pressable>
     {editable&&<Pressable accessibilityRole="button" accessibilityLabel={`Actions for ${row.name}`} disabled={busy||!!drag} onPress={()=>{interacted();onMenu(row.id);}} style={{width:44,minHeight:44,alignSelf:"stretch",alignItems:"center",justifyContent:"center"}}><Ionicons name="ellipsis-horizontal" size={19} color={c.primary}/></Pressable>}
    </View>;
   })}
  </View>
 </View>;
}

const ratingTone=(rating:string)=>["excellent","good","clean","generally_clean"].includes(rating)?"positive":rating==="fair"?"caution":rating==="na"?"neutral":"negative";
export function RatingBadge({rating,label}:{rating:string;label:string}){
 const c=useColors(),dark=useColorScheme()==="dark";
 const colours=dark?{positive:["#234038","#baeed1"],caution:["#473625","#ffdb9f"],negative:["#422b37","#ffc1c9"],neutral:[c.secondary,c.mutedForeground]}:{positive:["#e2f4e9","#185844"],caution:["#fff0ce","#764600"],negative:["#fae8ec","#912840"],neutral:[c.secondary,c.mutedForeground]};
 const [bg,fg]=colours[ratingTone(rating)];
 const words=rating.replaceAll("_"," "),name=rating==="na"?"N/A":words.charAt(0).toUpperCase()+words.slice(1);
 return <View accessibilityLabel={label+": "+name} style={{backgroundColor:bg,borderRadius:4,paddingHorizontal:5,paddingVertical:2}}><Text numberOfLines={1} style={{color:fg,fontSize:10,fontWeight:"600"}}>{name}</Text></View>;
}
export function InspectionRatings<T extends string>({values,value,onChange,label,rectangular=false,disabled=false}:{values:readonly T[];value:T|null;onChange:(value:T|null)=>void;label:string;rectangular?:boolean;disabled?:boolean}){
 const c=useColors(),dark=useColorScheme()==="dark";
 const tints=dark?{positive:["#234038","#baeed1"],caution:["#473625","#ffdb9f"],negative:["#422b37","#ffc1c9"],neutral:[c.secondary,c.mutedForeground]}:{positive:["#e2f4e9","#185844"],caution:["#fff0ce","#764600"],negative:["#fae8ec","#912840"],neutral:[c.secondary,c.mutedForeground]};
 return <View style={{gap:4}}><Text style={{fontSize:13,fontWeight:"700",color:c.foreground}}>{label}</Text><View style={{flexDirection:"row",flexWrap:"wrap",gap:4}}>{values.map(v=>{
   const words=v.replaceAll("_"," ");const name=v==="na"?"N/A":words.charAt(0).toUpperCase()+words.slice(1);const selected=value===v;
   const [bg,fg]=tints[ratingTone(v)];
   return <Pressable key={v} accessibilityRole="button" accessibilityLabel={name} accessibilityState={{selected,disabled}} disabled={disabled} onPress={()=>{interacted();onChange(selected?null:v);}} style={{minHeight:44,paddingHorizontal:2,justifyContent:"center",opacity:disabled?.55:1}}>
    <View style={{flexDirection:"row",alignItems:"center",gap:3,paddingHorizontal:6,paddingVertical:6,backgroundColor:bg,borderRadius:rectangular?4:7,borderWidth:1,borderColor:selected?fg:c.border}}>
      {selected&&<Ionicons name="checkmark" size={12} color={fg}/>}<Text style={{fontSize:11,fontWeight:selected?"700":"400",color:fg}}>{name}</Text>
    </View>
   </Pressable>;
 })}</View></View>;
}

type GalleryPhoto={id:string;caption?:string|null;thumbUrl:string;fullUrl?:string|null};
export function InspectionGallery({photos,limit,inline=false,actions,onDelete,deleting=false,reorderGroups,onReorder}:{photos:GalleryPhoto[];limit?:number;inline?:boolean;actions?:ReactNode;onDelete?:(ids:string[])=>void;deleting?:boolean;reorderGroups?:PhotoOrderGroup[];onReorder?:(before:string[],ordered:string[])=>Promise<void>}){
 const c=useColors();
 const [expanded,expand]=useState(!inline);
 const [visible,setVisible]=useState(18);
 const [photoId,setPhotoId]=useState<string|null>(null);
 const [fallback,setFallback]=useState(false);const [confirmDelete,setConfirmDelete]=useState(false);
 const index=photos.findIndex(v=>v.id===photoId);
 const current=photos[index];
 const pick=useCallback((id:string)=>{interacted();setPhotoId(id);setFallback(false);setConfirmDelete(false);},[]);
 const close=useCallback(()=>{interacted();setPhotoId(null);setConfirmDelete(false);},[]);
 const swipesEnabled=!!current&&!confirmDelete&&!deleting;

 const [selecting,setSelecting]=useState(false);
 const [selected,setSelected]=useState<string[]>([]);
 const canSelect=!!onDelete&&selecting;
 const narrow=inline&&!expanded&&!canSelect&&photos.length>3;
 const selectedIds=photos.filter(photo=>selected.includes(photo.id)).map(photo=>photo.id);
 const selectMode=()=>{setSelected([]);setSelecting(v=>!v);};
 const confirmRemoval=(ids:string[],i?:number)=>{
  if(!ids.length||!onDelete||deleting)return;
  interacted();
  const many=ids.length>1;
  const title=many?`Remove ${ids.length} photos?`:i===undefined?"Remove selected photo?":`Remove photo ${i+1}?`;
  Alert.alert(title,many?"This removes the selected photos from the draft.":"This removes the photograph from the draft.",[{text:many?"Keep photos":"Keep photo",style:"cancel"},{text:many?"Remove photos":"Remove photo",style:"destructive",onPress:()=>onDelete(ids)}]);
 };
 const tile=({id,thumbUrl,caption}:GalleryPhoto,i:number)=>{
  const chosen=canSelect&&selected.includes(id);
  const atLimit=canSelect&&!chosen&&selectedIds.length>=MAX_INSPECTION_PHOTO_REMOVALS;
  return <View key={id} style={{width:narrow?"23.5%":"31.5%",aspectRatio:1,borderRadius:8,overflow:"hidden",backgroundColor:c.secondary,borderWidth:chosen?2:0,borderColor:c.primary}}>
   <Pressable accessibilityRole={canSelect?"checkbox":"button"} accessibilityState={canSelect?{checked:chosen,disabled:deleting||atLimit}:{disabled:deleting}} disabled={deleting||atLimit} accessibilityLabel={`${canSelect?"Select":"Open"} photo ${i+1}${caption?": "+caption:""}`}
    onPress={()=>{if(canSelect){interacted();setSelected(prev=>{const live=prev.filter(key=>photos.some(photo=>photo.id===key));return live.includes(id)?live.filter(key=>key!==id):live.length<MAX_INSPECTION_PHOTO_REMOVALS?[...live,id]:live;});}else pick(id);}} style={{flex:1}}>
    <Image source={{uri:thumbUrl}} resizeMode="cover" style={{width:"100%",height:"100%"}}/>
    <View pointerEvents="none" style={{position:"absolute",left:4,bottom:4,borderRadius:4,paddingHorizontal:4,paddingVertical:2,backgroundColor:"#111522"}}><Text style={{color:"white",fontSize:10,fontWeight:"700"}}>{String(i+1).padStart(2,"0")}</Text></View>
   </Pressable>
   {chosen&&<Pressable accessibilityRole="button" accessibilityLabel={`Remove selected photo ${i+1}`} disabled={deleting} onPress={()=>confirmRemoval([id],i)} style={{position:"absolute",top:0,right:0,width:44,height:44,alignItems:"center",justifyContent:"center"}}>
    <View style={{backgroundColor:"#1b101a",borderRadius:8,padding:4}}><Ionicons name="trash-outline" size={16} color="#ffb9bc"/></View>
   </Pressable>}
  </View>;
 };
 const shown=photos.slice(0,expanded||canSelect?visible:3);
 return <View style={{gap:7}}>
  <Section title={inline?"Photos":"Evidence gallery"} detail={`${photos.length}${limit?" of "+limit:""} ${photos.length===1?"photo":"photos"} saved`} action={photos.length>(inline?3:0)&&!canSelect?<Action kind="quiet" label={expanded?"Show less":`View all ${photos.length}`} onPress={()=>{expand(v=>!v);setVisible(18);}}/>:undefined}/>
  {!canSelect&&onReorder&&reorderGroups&&<PhotoOrderControl groups={reorderGroups} onSave={onReorder} disabled={deleting}/>}
  {(!!photos.length||canSelect)&&onDelete&&<Action kind="quiet" icon={canSelect?"checkmark-outline":"checkbox-outline"} label={canSelect?"Done selecting":"Select photos"} disabled={deleting} onPress={selectMode}/>}
  {canSelect&&<Line muted>{deleting?"Removing photos…":selectedIds.length===MAX_INSPECTION_PHOTO_REMOVALS?`${selectedIds.length} selected · Limit reached`:selectedIds.length?`${selectedIds.length} selected`:"Tap photos to select them."}</Line>}
  {canSelect&&!!selectedIds.length&&<Action kind="danger" icon="trash-outline" label={selectedIds.length===1?"Remove selected photo":`Remove ${selectedIds.length} selected photos`} disabled={deleting} onPress={()=>confirmRemoval(selectedIds)}/>}
  {!!photos.length&&<View style={{flexDirection:"row",flexWrap:"wrap",gap:6}}>{shown.map(tile)}{narrow&&<Pressable accessibilityRole="button" accessibilityLabel={`Show all ${photos.length} photos`} onPress={()=>expand(true)} style={{width:"23.5%",aspectRatio:1,borderRadius:8,backgroundColor:c.accent,alignItems:"center",justifyContent:"center"}}><Text style={{fontSize:12,fontWeight:"700",color:c.primary}}>+{photos.length-3} more</Text></Pressable>}</View>}
  {(expanded||canSelect)&&photos.length>visible&&<Action kind="secondary" label={`Show more photos (${photos.length-visible} left)`} onPress={()=>setVisible(n=>n+18)}/>}
  {!canSelect&&actions}
  <Modal visible={!!current} animationType="fade" onRequestClose={()=>confirmDelete?setConfirmDelete(false):close()}>
   <SafeAreaProvider style={{flex:1,backgroundColor:c.background}}>
   <SafeAreaView accessibilityViewIsModal edges={["top","right","bottom","left"]} style={{flex:1,padding:16,gap:10,backgroundColor:c.background}}>
    <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:8}}><Line>Photo {index+1} of {photos.length}</Line><Action kind="secondary" icon="close-outline" label="Close" onPress={close}/></View>
    {!!current&&<InspectionPhotoStage key={current.id} uri={(!fallback&&current.fullUrl)||current.thumbUrl} label={current.caption||"Inspection photograph"} onError={()=>setFallback(true)} enabled={swipesEnabled}
     onSwipe={action=>{
      if(action==="close"){close();return;}
      const next=photos[index+(action==="next"?1:-1)];
      if(next)pick(next.id);
     }}/>}
    {!!current?.caption&&<Line>{current.caption}</Line>}
    <View style={{flexDirection:"row",gap:8}}><FootAction kind="secondary" label="Previous" disabled={index<=0} onPress={()=>pick(photos[index-1]!.id)}/><FootAction kind="secondary" label="Next" disabled={index<0||index>=photos.length-1} onPress={()=>pick(photos[index+1]!.id)}/></View>
    {!!current&&onDelete&&(confirmDelete?<><Line>Remove this photograph from the draft? This cannot be undone.</Line><View style={{flexDirection:"row",gap:8}}><FootAction kind="secondary" label="Keep photo" onPress={()=>setConfirmDelete(false)}/><FootAction kind="danger" icon="trash-outline" label="Remove photo" disabled={deleting} onPress={()=>{setConfirmDelete(false);setPhotoId(null);onDelete([current.id]);}}/></View></>:<Action kind="danger" icon="trash-outline" label="Remove photograph" onPress={()=>setConfirmDelete(true)}/>)}
   </SafeAreaView>
   </SafeAreaProvider>
  </Modal>
 </View>;
}
