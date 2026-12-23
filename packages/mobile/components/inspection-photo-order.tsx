import {useEffect,useMemo,useRef,useState} from "react";
import {FlatList,Image,Modal,PanResponder,Pressable,Text,View,useWindowDimensions,type GestureResponderEvent,type PanResponderGestureState,type NativeScrollEvent,type NativeSyntheticEvent} from "react-native";
import {SafeAreaProvider,SafeAreaView} from "react-native-safe-area-context";
import {Ionicons} from "@expo/vector-icons";
import {useColors} from "@/hooks/use-colors";
import {Action,Line} from "@/components/mobile-ui";
import {moveInspectionRow,inspectionDropIndex,sameInspectionOrder} from "../../web/src/shared/inspection-structure";
import {MAX_PHOTO_REORDER} from "../../web/src/shared/inspection-photo-order";

export type OrderThumb={id:string;thumbUrl?:string;caption?:string|null};
export type PhotoOrderGroup={scope:string;label:string;photos:OrderThumb[]};
type SaveOrder=(before:string[],ordered:string[])=>Promise<void>;
const ROW_HEIGHT=82;

function PhotoOrderGrip({label,disabled,start,move,end,cancel,step}:{label:string;disabled:boolean;start:(e:GestureResponderEvent)=>void;move:(g:PanResponderGestureState)=>void;end:(g:PanResponderGestureState)=>void;cancel:()=>void;step:(delta:number)=>void}){
 const c=useColors();
 const latest=useRef({disabled,start,move,end,cancel,step});latest.current={disabled,start,move,end,cancel,step};
 const pan=useMemo(()=>PanResponder.create({
  onStartShouldSetPanResponder:()=>!latest.current.disabled,
  onMoveShouldSetPanResponder:()=>!latest.current.disabled,
  onPanResponderGrant:e=>latest.current.start(e),
  onPanResponderMove:(_e,g)=>latest.current.move(g),
  onPanResponderRelease:(_e,g)=>latest.current.end(g),
  onPanResponderTerminate:()=>latest.current.cancel(),
  onPanResponderTerminationRequest:()=>false,
  onShouldBlockNativeResponder:()=>true,
 }),[]);
 return <View {...pan.panHandlers} accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityState={{disabled}}
  accessibilityHint="Hold the arrows and drag up or down."
  accessibilityActions={[{name:"decrement",label:"Move up"},{name:"increment",label:"Move down"}]}
  onAccessibilityAction={({nativeEvent})=>{if(latest.current.disabled)return;if(nativeEvent.actionName==="increment")latest.current.step(1);if(nativeEvent.actionName==="decrement")latest.current.step(-1);}}
  style={{width:48,alignSelf:"stretch",alignItems:"center",justifyContent:"center",opacity:disabled?.4:1}}>
  <Ionicons name="swap-vertical-outline" color={c.primary} size={24}/>
 </View>;
}

function OrderThumbnail({photo,loadThumb}:{photo:OrderThumb;loadThumb?:(id:string)=>Promise<string>}){
 const c=useColors(),[local,setLocal]=useState<string>();
 useEffect(()=>{let active=true;if(!photo.thumbUrl&&loadThumb){void loadThumb(photo.id).then(url=>{if(active)setLocal(url);}).catch(()=>{});}return()=>{active=false;};},[photo.id,photo.thumbUrl,loadThumb]);
 const uri=photo.thumbUrl||local;
 return <View style={{width:66,height:66,borderRadius:8,backgroundColor:c.secondary,overflow:"hidden",alignItems:"center",justifyContent:"center"}}>
  {uri?<Image source={{uri}} style={{width:66,height:66}} resizeMode="cover"/>:<Ionicons name="image-outline" size={23} color={c.mutedForeground}/>}
 </View>;
}

function PhotoOrderEditor({group,onSave,onClose,loadThumb}:{group:PhotoOrderGroup;onSave:SaveOrder;onClose:()=>void;loadThumb?:(id:string)=>Promise<string>}){
 const c=useColors(),{height}=useWindowDimensions();
 const [before]=useState(()=>group.photos.map(p=>p.id));
 const [rows,setRows]=useState(()=>group.photos.slice());
 const [drag,setDrag]=useState<{from:number;to:number}|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const list=useRef<FlatList<OrderThumb>|null>(null);
 const measure=useRef({offset:0,viewport:0,content:0});
 const active=useRef<{from:number;origin:number;lastY:number;delta:number}|null>(null);
 const timer=useRef<ReturnType<typeof setInterval>|null>(null),saving=useRef(false);
 const stale=!sameInspectionOrder(before,group.photos.map(p=>p.id));
 const changed=!sameInspectionOrder(before,rows.map(p=>p.id));
 const clear=()=>{if(timer.current!==null)clearInterval(timer.current);timer.current=null;active.current=null;};
 useEffect(()=>()=>{if(timer.current!==null)clearInterval(timer.current);},[]);
 const target=()=>{const a=active.current;return a?inspectionDropIndex(a.from,a.delta+measure.current.offset-a.origin,ROW_HEIGHT,rows.length):0;};
 const highlight=()=>{const a=active.current;if(!a)return;const to=target();setDrag(prev=>prev?.from===a.from&&prev.to===to?prev:{from:a.from,to});};
 const moveRow=(from:number,to:number)=>{if(!busy&&!stale)setRows(prev=>moveInspectionRow(prev,from,to));};
 const stop=(g?:PanResponderGestureState)=>{const a=active.current;if(a&&g&&g.numberActiveTouches<=1)a.delta=g.dy;const to=target();clear();setDrag(null);if(a&&g&&a.from!==to)moveRow(a.from,to);};
 const start=(i:number,e:GestureResponderEvent)=>{
  if(busy||stale||active.current)return;
  active.current={from:i,origin:measure.current.offset,lastY:e.nativeEvent.pageY,delta:0};
  setDrag({from:i,to:i});
  timer.current=setInterval(()=>{
   const a=active.current;if(!a||!list.current)return;
   const step=a.lastY<140?-15:a.lastY>height-140?15:0;
   const m=measure.current,next=Math.max(0,Math.min(Math.max(0,m.content-m.viewport),m.offset+step));
   if(step&&next!==m.offset){m.offset=next;list.current.scrollToOffset({offset:next,animated:false});highlight();}
  },35);
 };
 const onScroll=(e:NativeSyntheticEvent<NativeScrollEvent>)=>{measure.current.offset=e.nativeEvent.contentOffset.y;};
 const save=async()=>{if(saving.current||!changed||stale||drag)return;saving.current=true;setBusy(true);setError("");try{await onSave(before,rows.map(p=>p.id));onClose();}catch(e){setError(e instanceof Error?e.message:"The new order could not be saved. Try again.");}finally{saving.current=false;setBusy(false);}};
 return <View style={{flex:1,gap:10}}>
  <Line>Reorder · {group.label}</Line>
  <Line muted>Hold the arrows to move photos. The saved order is used when viewing and generating the report.</Line>
  {stale&&<Line>These photos have changed. Cancel and reopen to reorder the latest list.</Line>}
  {!!error&&<Text accessibilityRole="alert" style={{color:c.destructive,fontSize:13}}>{error}</Text>}
  <FlatList ref={list} data={rows} keyExtractor={row=>row.id} style={{flex:1,borderRadius:10,borderWidth:1,borderColor:c.border}}
   getItemLayout={(_,index)=>({length:ROW_HEIGHT,offset:ROW_HEIGHT*index,index})} scrollEnabled={!drag&&!busy}
   onLayout={e=>{measure.current.viewport=e.nativeEvent.layout.height;}} onContentSizeChange={(_,v)=>{measure.current.content=v;}} onScroll={onScroll} scrollEventThrottle={16}
   renderItem={({item,index})=>{
    const dropping=drag?.to===index&&drag.from!==index;
    return <View style={{height:ROW_HEIGHT,flexDirection:"row",alignItems:"center",gap:8,paddingRight:7,borderBottomWidth:1,borderColor:c.border,backgroundColor:drag?.from===index?c.accent:c.card}}>
     {dropping&&<View pointerEvents="none" style={{position:"absolute",left:4,right:4,height:3,zIndex:2,backgroundColor:c.primary,...(drag!.from>index?{top:0}:{bottom:0})}}/>}
     <PhotoOrderGrip label={"Reorder photo "+(index+1)} disabled={busy||stale} start={e=>start(index,e)} move={g=>{const a=active.current;if(a){a.lastY=g.moveY;a.delta=g.dy;highlight();}}} end={stop} cancel={()=>stop()} step={delta=>moveRow(index,Math.max(0,Math.min(rows.length-1,index+delta)))}/>
     <OrderThumbnail photo={item} loadThumb={loadThumb}/>
     <View style={{flex:1,minWidth:0}}><Text style={{fontSize:14,color:c.foreground,fontWeight:"700"}}>Photo {index+1}</Text>{!!item.caption&&<Text numberOfLines={2} style={{color:c.mutedForeground,fontSize:11}}>{item.caption}</Text>}</View>
     <View style={{gap:0}}>
      <Pressable accessibilityRole="button" accessibilityLabel={"Move photo "+(index+1)+" up"} disabled={busy||stale||!!drag||index===0} onPress={()=>moveRow(index,index-1)} style={{width:44,height:39,alignItems:"center",justifyContent:"center",opacity:index===0?.3:1}}><Ionicons name="chevron-up-outline" size={19} color={c.primary}/></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={"Move photo "+(index+1)+" down"} disabled={busy||stale||!!drag||index===rows.length-1} onPress={()=>moveRow(index,index+1)} style={{width:44,height:39,alignItems:"center",justifyContent:"center",opacity:index===rows.length-1?.3:1}}><Ionicons name="chevron-down-outline" size={19} color={c.primary}/></Pressable>
     </View>
    </View>;
   }}/>
  <View style={{flexDirection:"row",gap:8}}>
   <View style={{flex:1}}><Action kind="secondary" label="Cancel" disabled={busy||!!drag} onPress={onClose}/></View>
   <View style={{flex:1}}><Action label={busy?"Saving…":"Save order"} icon="checkmark-outline" disabled={busy||!!drag||!changed||stale} onPress={()=>void save()}/></View>
  </View>
 </View>;
}

export function PhotoOrderControl({groups,onSave,disabled,loadThumb}:{groups:PhotoOrderGroup[];onSave:SaveOrder;disabled?:boolean;loadThumb?:(id:string)=>Promise<string>}){
 const c=useColors(),[open,setOpen]=useState(false),[scope,setScope]=useState<string|null>(null);
 const eligible=groups.filter(g=>g.photos.length>1&&g.photos.length<=MAX_PHOTO_REORDER);
 const selected=eligible.find(g=>g.scope===scope);
 const close=()=>{setOpen(false);setScope(null);};
 if(!open&&!eligible.length)return null;
 return <>
  <Action kind="quiet" icon="swap-vertical-outline" label="Reorder photos" disabled={disabled||open} onPress={()=>{setScope(eligible.length===1?eligible[0]!.scope:null);setOpen(true);}}/>
  <Modal visible={open} animationType="slide" onRequestClose={()=>{if(!selected)close();}}>
   <SafeAreaProvider style={{flex:1,backgroundColor:c.background}}>
    <SafeAreaView style={{flex:1,padding:16,backgroundColor:c.background}} edges={["top","right","bottom","left"]}>
     {selected?<PhotoOrderEditor key={selected.scope} group={selected} onSave={onSave} onClose={close} loadThumb={loadThumb}/>:<View style={{flex:1,gap:10}}>
      <Line>Choose the item or room to reorder.</Line><Line muted>Photos stay attached to their original item or room.</Line>
      <FlatList data={eligible} keyExtractor={g=>g.scope} renderItem={({item})=><Action kind="secondary" label={item.label+" · "+item.photos.length+" photos"} onPress={()=>setScope(item.scope)}/>}/>
      <Action kind="secondary" label="Cancel" onPress={close}/>
     </View>}
    </SafeAreaView>
   </SafeAreaProvider>
  </Modal>
 </>;
}
