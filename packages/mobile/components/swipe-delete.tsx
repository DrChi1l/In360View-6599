import {useRef,useState,type ReactNode} from "react";
import {Animated,PanResponder,Pressable,Text,View} from "react-native";
import {Ionicons} from "@expo/vector-icons";
export function SwipeDelete({children,onDelete,disabled=false}:{children:ReactNode;onDelete:()=>void;disabled?:boolean}){
 const x=useRef(new Animated.Value(0)).current;
 const opened=useRef(false);
 const [revealed,setRevealed]=useState(false);
 const action=useRef(onDelete);action.current=onDelete;
 const blocked=useRef(disabled);blocked.current=disabled;
 const settle=(open:boolean)=>{opened.current=open;setRevealed(open);Animated.spring(x,{toValue:open?-88:0,useNativeDriver:true,speed:24,bounciness:0}).start();};
 const pan=useRef(PanResponder.create({
  onMoveShouldSetPanResponderCapture:(_,g)=>!blocked.current&&Math.abs(g.dx)>12&&Math.abs(g.dx)>Math.abs(g.dy)*1.5&&(g.dx<0||opened.current),
  onPanResponderMove:(_,g)=>x.setValue(Math.min(0,Math.max(-88,(opened.current?-88:0)+g.dx))),
  onPanResponderRelease:(_,g)=>settle(opened.current?g.dx<35:g.dx<-35),
  onPanResponderTerminate:()=>settle(false),
 })).current;
 return <View style={{overflow:"hidden",borderRadius:3}}>
  <View style={{position:"absolute",right:0,top:0,bottom:0,width:88,backgroundColor:"#B42318"}}>
   <Pressable accessibilityRole="button" accessibilityLabel="Delete item" disabled={disabled||!revealed} onPress={()=>{settle(false);action.current();}} style={{flex:1,alignItems:"center",justifyContent:"center",gap:3}}><Ionicons name="trash-outline" size={20} color="white"/><Text style={{color:"white",fontWeight:"600",fontSize:12}}>Delete</Text></Pressable>
  </View>
  <Animated.View {...pan.panHandlers} style={{transform:[{translateX:x}],backgroundColor:"white"}}>{children}</Animated.View>
 </View>;
}
