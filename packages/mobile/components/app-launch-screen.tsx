import {useCallback,useEffect,useRef,useState} from "react";
import {Animated,StyleSheet} from "react-native";
import * as SplashScreen from "expo-splash-screen";
import {useColors} from "@/hooks/use-colors";
import {useColorScheme} from "@/hooks/use-color-scheme";
import {useReducedMotion} from "@/hooks/use-reduced-motion";
import {BrandOrbitMark} from "./brand-orbit-mark";

export function AppLaunchScreen({ready,onFinish}:{ready:boolean;onFinish:()=>void}){
 const theme=useColors(),dark=useColorScheme()==="dark",reduced=useReducedMotion();
 const opacity=useRef(new Animated.Value(1)).current;
 const frame=useRef<number|undefined>(undefined);
 const scheduled=useRef(false);
 const [started,setStarted]=useState<number|null>(null);
 const [timeout,setTimeoutReached]=useState(false);
 const onLayout=useCallback(()=>{
  if(scheduled.current)return;
  scheduled.current=true;
  frame.current=requestAnimationFrame(()=>{
   void SplashScreen.hideAsync().catch(()=>{});
   setStarted(Date.now());
  });
 },[]);
 useEffect(()=>()=>{if(frame.current!==undefined)cancelAnimationFrame(frame.current);},[]);
 useEffect(()=>{
  if(started===null)return;
  const timer=setTimeout(()=>setTimeoutReached(true),2000);
  return ()=>clearTimeout(timer);
 },[started]);
 useEffect(()=>{
  if(started===null||(!ready&&!timeout))return;
  let animation:Animated.CompositeAnimation|undefined;
  const timer=setTimeout(()=>{
   if(reduced!==false){onFinish();return;}
   animation=Animated.timing(opacity,{toValue:0,duration:170,useNativeDriver:true,isInteraction:false});
   animation.start(({finished})=>{if(finished)onFinish();});
  },reduced===true?0:Math.max(0,450-(Date.now()-started)));
  return ()=>{clearTimeout(timer);animation?.stop();};
 },[onFinish,opacity,ready,reduced,started,timeout]);
 return <Animated.View onLayout={onLayout} testID="in360view-launch-orbits-refined" accessibilityViewIsModal accessible accessibilityRole="progressbar"
  accessibilityLabel="Opening In360View" style={[styles.cover,{backgroundColor:theme.background,opacity}]}>
  <BrandOrbitMark variant="report" size={112} foreground={dark?"#F5F4FF":"#12065C"}/>
 </Animated.View>;
}
const styles=StyleSheet.create({cover:{...StyleSheet.absoluteFillObject,zIndex:1000,alignItems:"center",justifyContent:"center"}});
