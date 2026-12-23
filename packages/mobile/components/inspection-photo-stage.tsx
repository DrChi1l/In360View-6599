import {Ionicons} from "@expo/vector-icons";
import {useMemo,useRef,useState} from "react";
import {Image,PanResponder,Platform,Pressable,Text,View,type GestureResponderEvent} from "react-native";
import {useColors} from "@/hooks/use-colors";
import {recordNativeInteraction} from "@/lib/native-idle";
import {PHOTO_ZOOM_MAX, PhotoZoomSession, type PhotoZoomAction, type PhotoZoomGeometry} from "../../web/src/shared/photo-zoom";

/** A keyed stage resets the zoom when the user steps to another photo. */
export function InspectionPhotoStage({uri,label,onError,enabled,onSwipe}:{uri:string;label:string;onError:()=>void;enabled:boolean;onSwipe:(action:PhotoZoomAction)=>void}){
 const c=useColors();
 const [session]=useState(()=>new PhotoZoomSession());
 const [transform,setTransform]=useState(()=>session.transform);
 const geometry=useRef<PhotoZoomGeometry>({width:0,height:0,imageWidth:0,imageHeight:0});
 const current=useRef({enabled,onSwipe});
 current.current={enabled,onSwipe};
 const update=(event:GestureResponderEvent)=>{
  const points=event.nativeEvent.touches.map(t=>({x:t.locationX,y:t.locationY}));
  if(points.length)setTransform(session.update(points));
 };
 const pan=useMemo(()=>PanResponder.create({
  onStartShouldSetPanResponderCapture:(_e,g)=>current.current.enabled&&g.numberActiveTouches>=1,
  onMoveShouldSetPanResponderCapture:(_e,g)=>current.current.enabled&&g.numberActiveTouches>=1,
  onPanResponderGrant:e=>{if(Platform.OS!=="web")recordNativeInteraction();session.cancel();update(e);},
  onPanResponderStart:e=>{if(current.current.enabled)update(e);},
  onPanResponderMove:e=>{if(current.current.enabled)update(e);},
  onPanResponderEnd:e=>{if(current.current.enabled&&e.nativeEvent.touches.length)update(e);},
  onPanResponderTerminate:()=>session.cancel(),
  onPanResponderTerminationRequest:()=>false,
  onShouldBlockNativeResponder:()=>true,
  onPanResponderRelease:(_e,g)=>{
   const action=session.finish(48,{dx:g.dx,dy:g.dy});
   if(current.current.enabled&&action)current.current.onSwipe(action);
  },
 }),[session]);
 const step=(delta:number)=>{
  if(!enabled)return;
  if(Platform.OS!=="web")recordNativeInteraction();
  setTransform(session.setScale(session.transform.scale+delta));
 };
 const zoomButton=(delta:number,disabled:boolean)=>(
  <Pressable accessibilityRole="button" accessibilityLabel={delta>0?"Zoom in":"Zoom out"}
   accessibilityState={{disabled}} disabled={disabled} onPress={()=>step(delta)}
   style={({pressed})=>({width:44,height:44,alignItems:"center",justifyContent:"center",opacity:disabled?.35:pressed?.6:1})}>
   <Ionicons name={delta>0?"add-outline":"remove-outline"} size={22} color={c.foreground}/>
  </Pressable>
 );
 return <View style={{flex:1,minHeight:0}}>
  <View collapsable={false} {...pan.panHandlers} style={{flex:1,overflow:"hidden"}} onLayout={e=>{
    const {width,height}=e.nativeEvent.layout;
    geometry.current={...geometry.current,width,height};
    setTransform(session.setGeometry(geometry.current));
   }}>
   <View pointerEvents="none" style={{flex:1,transform:[{translateX:transform.x},{translateY:transform.y},{scale:transform.scale}]}}>
    <Image accessibilityLabel={label} source={{uri}} resizeMode="contain" style={{flex:1,width:"100%",borderRadius:8}}
     onError={onError} onLoad={e=>{
      const {width:imageWidth,height:imageHeight}=e.nativeEvent.source;
      geometry.current={...geometry.current,imageWidth,imageHeight};
      setTransform(session.setGeometry(geometry.current));
     }}/>
   </View>
  </View>
  <View style={{position:"absolute",right:4,top:4,flexDirection:"row",alignItems:"center",borderRadius:10,backgroundColor:c.card,borderColor:c.border,borderWidth:1}}>
   {zoomButton(-.5,!enabled||transform.scale<=1)}
   <Pressable accessibilityRole="button" accessibilityLabel={`Fit to screen (current zoom ${Math.round(transform.scale*100)} percent)`} accessibilityState={{disabled:!enabled||transform.scale<=1}} disabled={!enabled||transform.scale<=1} onPress={()=>{if(Platform.OS!=="web")recordNativeInteraction();setTransform(session.reset());}} style={{minWidth:47,height:44,alignItems:"center",justifyContent:"center"}}>
    <Text style={{textAlign:"center",fontSize:11,fontWeight:"700",color:c.foreground}}>{Math.round(transform.scale*100)}%</Text>
   </Pressable>
   {zoomButton(.5,!enabled||transform.scale>=PHOTO_ZOOM_MAX)}
  </View>
 </View>;
}
