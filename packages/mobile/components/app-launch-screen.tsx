import {useCallback,useEffect,useRef,useState} from "react";
import {Animated,Pressable,StyleSheet,Text,View} from "react-native";
import * as SplashScreen from "expo-splash-screen";
import {useColors} from "@/hooks/use-colors";
import {useColorScheme} from "@/hooks/use-color-scheme";
import {useReducedMotion} from "@/hooks/use-reduced-motion";
import {StatusBar} from "expo-status-bar";
import {useLanguage} from "@/lib/language";
import {BrandOrbitMark} from "./brand-orbit-mark";

export function AppLaunchScreen({ready,onFinish,onRetry,onOffline,onContinue,minimumMs=450}:{ready:boolean;onFinish:()=>void;onRetry?:()=>void;onOffline?:()=>void;onContinue?:()=>void;minimumMs?:number}){
 const theme=useColors(),dark=useColorScheme()==="dark",reduced=useReducedMotion();
 const {t}=useLanguage();
 const opacity=useRef(new Animated.Value(1)).current;
 const frame=useRef<number|undefined>(undefined);
 const scheduled=useRef(false);
 const [started,setStarted]=useState<number|null>(null);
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
  if(started===null||!ready){opacity.setValue(1);return;}
  let animation:Animated.CompositeAnimation|undefined;
  const timer=setTimeout(()=>{
   if(reduced!==false){onFinish();return;}
   animation=Animated.timing(opacity,{toValue:0,duration:170,useNativeDriver:true,isInteraction:false});
   animation.start(({finished})=>{if(finished)onFinish();});
  },reduced===true?0:Math.max(0,minimumMs-(Date.now()-started)));
  return ()=>{clearTimeout(timer);animation?.stop();};
 },[onFinish,opacity,ready,reduced,started,minimumMs]);
 return <Animated.View onLayout={onLayout} testID="in360view-launch-orbits-refined" accessibilityViewIsModal accessible={!onRetry} accessibilityRole={onRetry?undefined:"progressbar"}
  accessibilityLabel="Opening In360View" style={[styles.cover,{backgroundColor:dark?"#121212":"#F7F8FA",opacity}]}>
  <StatusBar style={dark?"light":"dark"}/>
  <BrandOrbitMark variant="report" size={112} foreground={dark?"#F5F4FF":"#12065C"}/>
 {onRetry&&<View testID="in360view-launch-recovery" style={styles.recovery}>
   <Text accessibilityRole="alert" style={{color:theme.foreground,textAlign:"center",fontSize:17,fontWeight:"600"}}>{t("In360View isn’t ready yet")}</Text>
   <Pressable accessibilityRole="button" onPress={onRetry} style={[styles.button,{backgroundColor:theme.primary}]}><Text style={{color:theme.primaryForeground,fontWeight:"700"}}>{t("Try again")}</Text></Pressable>
   {onContinue&&<Pressable accessibilityRole="button" onPress={onContinue} style={styles.button}><Text style={{color:theme.primary,fontWeight:"700"}}>Continue to workspace</Text></Pressable>}
   {onOffline&&<Pressable accessibilityRole="button" onPress={onOffline} style={styles.button}><Text style={{color:theme.primary,fontWeight:"700"}}>{t("Open offline inspections")}</Text></Pressable>}
  </View>}
 </Animated.View>;
}
const styles=StyleSheet.create({cover:{...StyleSheet.absoluteFillObject,zIndex:1000,alignItems:"center",justifyContent:"center"},recovery:{width:"85%",maxWidth:300,gap:10,marginTop:20},button:{minHeight:48,alignItems:"center",justifyContent:"center",borderRadius:8}});

