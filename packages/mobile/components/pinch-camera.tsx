import {useEffect,useRef,useState,type RefObject} from "react";
import {CameraView} from "expo-camera";
import {StyleSheet,View,type GestureResponderEvent} from "react-native";
import {pinchDistance,stepPinch,type Pinch} from "@/lib/camera-zoom";

type Props = {
  cameraRef: RefObject<CameraView|null>;
  height: number;
  onReady: () => void;
  onPinchChange: (active: boolean) => void;
};

export function PinchCamera({cameraRef,height,onReady,onPinchChange}:Props) {
  const [zoom,setZoom]=useState(0);
  const zoomRef=useRef(0);
  const anchor=useRef<Pinch|null>(null);
  const active=useRef(false);
  function setActive(value:boolean){
    if(active.current===value)return;
    active.current=value;
    onPinchChange(value);
  }
  function end(){
    anchor.current=null;
    setActive(false);
  }
  useEffect(()=>()=>onPinchChange(false),[onPinchChange]);

  function claim(event:GestureResponderEvent){
    return pinchDistance(event.nativeEvent.touches)!==null;
  }
  function start(event:GestureResponderEvent){
    const distance=pinchDistance(event.nativeEvent.touches);
    if(distance===null)return;
    anchor.current={distance,zoom:zoomRef.current};
    setActive(true);
  }
  function move(event:GestureResponderEvent){
    const distance=pinchDistance(event.nativeEvent.touches);
    if(distance===null){anchor.current=null;return;}
    if(!anchor.current){start(event);return;}
    const next=stepPinch(anchor.current,distance);
    anchor.current=next;
    if(next.zoom!==zoomRef.current){
      zoomRef.current=next.zoom;
      setZoom(next.zoom);
    }
  }
  function endTouch(event:GestureResponderEvent){
    if(event.nativeEvent.touches.length<2)end();
  }
  return <View style={{height,overflow:"hidden",borderRadius:6}}>
    <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
      <CameraView style={styles.camera} ref={cameraRef} facing="back" zoom={zoom} onCameraReady={onReady}/>
    </View>
    <View style={StyleSheet.absoluteFillObject} collapsable={false}
      onStartShouldSetResponder={claim} onMoveShouldSetResponder={claim}
      onTouchStart={event=>{if(claim(event))setActive(true);}}
      onTouchEnd={endTouch} onTouchCancel={end}
      onResponderGrant={start} onResponderMove={move} onResponderRelease={end}
      onResponderTerminate={end} onResponderTerminationRequest={()=>!active.current}/>
  </View>;
}
const styles=StyleSheet.create({camera:{flex:1}});
