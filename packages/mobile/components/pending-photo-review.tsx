import {useMemo,useRef,useState,useEffect} from "react";
import {Image,Modal,PanResponder,Pressable,Text,View} from "react-native";
import {SafeAreaProvider,SafeAreaView} from "react-native-safe-area-context";
import {Ionicons} from "@expo/vector-icons";
import {Action,Line} from "@/components/mobile-ui";
import {useColors} from "@/hooks/use-colors";
import {FULL_CROP,moveCropCorner,pixelCrop,reviewSwipeDirection,type CropFrame} from "@/lib/photo-review";

export function PendingPhotoReview({uri,index,total,disabled,onStep,onRotate,onCrop,onUndo}:{uri:string;index:number;total:number;disabled:boolean;onStep:(d:-1|1)=>void;onRotate:()=>void;onCrop:()=>void;onUndo?:()=>void}){
 const c=useColors();
 const live=useRef({disabled,onStep});live.current={disabled,onStep};
 const gesture=useMemo(()=>PanResponder.create({
  onMoveShouldSetPanResponder:(_e,g)=>!live.current.disabled&&g.numberActiveTouches===1&&Math.abs(g.dx)>12&&Math.abs(g.dx)>Math.abs(g.dy)*1.3,
  onPanResponderRelease:(_e,g)=>{const direction=reviewSwipeDirection(g.dx,g.dy);if(!live.current.disabled&&direction)live.current.onStep(direction);}
 }),[]);
 return <View style={{gap:5}}>
  <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}>
   <Pressable accessibilityRole="button" accessibilityLabel="Previous photograph" disabled={disabled||index<=0} onPress={()=>onStep(-1)} style={{width:44,height:44,alignItems:"center",justifyContent:"center",opacity:index<=0?.35:1}}><Ionicons name="chevron-back" size={22} color={c.primary}/></Pressable>
   <Text style={{fontWeight:"700",color:c.foreground}}>Photo {index+1} of {total}</Text>
   <Pressable accessibilityRole="button" accessibilityLabel="Next photograph" disabled={disabled||index>=total-1} onPress={()=>onStep(1)} style={{width:44,height:44,alignItems:"center",justifyContent:"center",opacity:index>=total-1?.35:1}}><Ionicons name="chevron-forward" size={22} color={c.primary}/></Pressable>
  </View>
  <View {...gesture.panHandlers} style={{height:260,backgroundColor:c.background,borderRadius:8,overflow:"hidden"}}><Image source={{uri}} resizeMode="contain" accessibilityLabel={"Photograph "+(index+1)} style={{width:"100%",height:"100%"}}/></View>
  <Line muted>Swipe left or right to review photos.</Line>
  <View style={{flexDirection:"row",gap:8}}><View style={{flex:1}}><Action kind="secondary" icon="refresh-outline" label="Rotate 90°" disabled={disabled} onPress={onRotate}/></View><View style={{flex:1}}><Action kind="secondary" icon="crop-outline" label="Crop" disabled={disabled} onPress={onCrop}/></View></View>
  {!!onUndo&&<Action kind="quiet" label="Restore original photo" disabled={disabled} onPress={onUndo}/>}
 </View>;
}
export function PhotoCropDialog({uri,onCancel,onApply}:{uri:string;onCancel:()=>void;onApply:(crop:ReturnType<typeof pixelCrop>)=>void}){
 const c=useColors(),[size,setSize]=useState({width:0,height:0}),[box,setBox]=useState({width:0,height:0}),[frame,setFrame]=useState<CropFrame>(FULL_CROP);
 const ratio=Math.max(0,Math.min((box.width-48)/(size.width||1),(box.height-48)/(size.height||1)));
 const width=size.width*ratio,height=size.height*ratio;
 const start=useRef(frame),current=useRef({frame,width,height});current.current={frame,width,height};
 useEffect(()=>{let alive=true;Image.getSize(uri,(w,h)=>{if(alive)setSize({width:w,height:h});},()=>{});return()=>{alive=false;};},[uri]);
 const corner=(which:"start"|"end")=>PanResponder.create({
  onStartShouldSetPanResponder:()=>true,onMoveShouldSetPanResponder:()=>true,onPanResponderGrant:()=>{start.current=current.current.frame;},
  onPanResponderMove:(_e,g)=>{const {width:w,height:h}=current.current;if(w&&h)setFrame(moveCropCorner(start.current,which,g.dx/w,g.dy/h));}
 });
 const first=useMemo(()=>corner("start"),[]),last=useMemo(()=>corner("end"),[]);
 const handleStyle={position:"absolute" as const,width:44,height:44,backgroundColor:"#fff",borderColor:"#111",borderWidth:2,borderRadius:22,alignItems:"center" as const,justifyContent:"center" as const};
 return <Modal visible animationType="fade" onRequestClose={onCancel}><SafeAreaProvider><SafeAreaView style={{flex:1,backgroundColor:c.background,padding:16,gap:10}} accessibilityViewIsModal>
  <Text style={{fontSize:20,fontWeight:"700",color:c.foreground}}>Crop photo</Text>
  <Line muted>Drag the two corner handles to frame the evidence. The original remains unchanged.</Line>
  <View onLayout={e=>setBox(e.nativeEvent.layout)} style={{flex:1,alignItems:"center",justifyContent:"center"}}>
   {width>0&&height>0&&<View style={{width,height}}><Image source={{uri}} style={{width,height}} resizeMode="contain"/>
    <View pointerEvents="none" style={{position:"absolute",top:0,left:0,width,height:frame.top*height,backgroundColor:"#0009"}}/>
    <View pointerEvents="none" style={{position:"absolute",bottom:0,left:0,width,height:(1-frame.bottom)*height,backgroundColor:"#0009"}}/>
    <View pointerEvents="none" style={{position:"absolute",left:0,top:frame.top*height,width:frame.left*width,height:(frame.bottom-frame.top)*height,backgroundColor:"#0009"}}/>
    <View pointerEvents="none" style={{position:"absolute",right:0,top:frame.top*height,width:(1-frame.right)*width,height:(frame.bottom-frame.top)*height,backgroundColor:"#0009"}}/>
    <View pointerEvents="none" style={{position:"absolute",left:frame.left*width,top:frame.top*height,width:(frame.right-frame.left)*width,height:(frame.bottom-frame.top)*height,borderColor:"white",borderWidth:2}}/>
    <View accessible accessibilityLabel="Top left crop handle" accessibilityRole="adjustable" accessibilityActions={[{name:"increment",label:"Inset corner"},{name:"decrement",label:"Expand corner"}]} onAccessibilityAction={e=>setFrame(f=>moveCropCorner(f,"start",e.nativeEvent.actionName==="increment"?.05:-.05,e.nativeEvent.actionName==="increment"?.05:-.05))} {...first.panHandlers} style={{...handleStyle,left:frame.left*width-22,top:frame.top*height-22}}><Ionicons name="resize-outline" size={19} color="#121212"/></View>
    <View accessible accessibilityLabel="Bottom right crop handle" accessibilityRole="adjustable" accessibilityActions={[{name:"increment",label:"Expand corner"},{name:"decrement",label:"Inset corner"}]} onAccessibilityAction={e=>setFrame(f=>moveCropCorner(f,"end",e.nativeEvent.actionName==="increment"?.05:-.05,e.nativeEvent.actionName==="increment"?.05:-.05))} {...last.panHandlers} style={{...handleStyle,left:frame.right*width-22,top:frame.bottom*height-22}}><Ionicons name="resize-outline" size={19} color="#121212"/></View>
   </View>}
  </View>
  <Action kind="quiet" label="Reset crop" onPress={()=>setFrame(FULL_CROP)}/>
  <View style={{flexDirection:"row",gap:8}}><View style={{flex:1}}><Action kind="secondary" label="Cancel" onPress={onCancel}/></View><View style={{flex:1}}><Action label="Apply crop" disabled={!size.width||!size.height} onPress={()=>onApply(pixelCrop(frame,size.width,size.height))}/></View></View>
 </SafeAreaView></SafeAreaProvider></Modal>;
}
