import {useCallback,useEffect,useRef} from "react";
import {Animated,Easing,Pressable,StyleSheet,Text,View} from "react-native";
import * as SplashScreen from "expo-splash-screen";
import {useColors} from "@/hooks/use-colors";
import {useColorScheme} from "@/hooks/use-color-scheme";
import {useReducedMotion} from "@/hooks/use-reduced-motion";
import {StatusBar} from "expo-status-bar";
import {useLanguage} from "@/lib/language";
import {BrandOrbitMark} from "./brand-orbit-mark";
import {launchExitDelay,scheduleLaunchExit} from "../lib/startup-readiness";

export function AppLaunchScreen({ready,active,onFinish,onRetry,onOffline,onContinue,minimumMs=450}:{ready:boolean;active:boolean;onFinish:()=>void;onRetry?:()=>void;onOffline?:()=>void;onContinue?:()=>void;minimumMs?:number}){
 const theme=useColors(),dark=useColorScheme()==="dark",reduced=useReducedMotion();
 const {t}=useLanguage();
 const opacity=useRef(new Animated.Value(1)).current;
 const pulse=useRef(new Animated.Value(1)).current;
 const started=useRef(Date.now()).current;
 const recovering=!!onRetry;
 // Native splash normally auto-hides. Also hide it on the first React layout
 // and every foreground re-entry, without waiting for a JS animation frame.
 const hideNative=useCallback(()=>{try{SplashScreen.hide();}catch{/* Web/unsupported native shell. */}},[]);
 useEffect(()=>{if(active)hideNative();},[active,hideNative]);
 useEffect(()=>{
  if(!active||ready||recovering||reduced!==false)return;
  const loop=Animated.loop(Animated.sequence([
   Animated.timing(pulse,{toValue:0.72,duration:750,easing:Easing.inOut(Easing.ease),useNativeDriver:true,isInteraction:false}),
   Animated.timing(pulse,{toValue:1,duration:750,easing:Easing.inOut(Easing.ease),useNativeDriver:true,isInteraction:false})
  ]));
  loop.start();
  return()=>{loop.stop();pulse.setValue(1);};
 },[active,ready,recovering,reduced,pulse]);
 useEffect(()=>{
  opacity.setValue(1);
  if(!active||!ready)return;
  // Navigation owns completion. The native fade is decorative only: iOS
  // can interrupt its callback when the app resigns active or is suspended.
  const delay=launchExitDelay(started,Date.now(),minimumMs,reduced===true);
  let animation:Animated.CompositeAnimation|undefined;
  const cancel=scheduleLaunchExit({delay,fade:reduced===false,onFinish,onFade:()=>{
   animation=Animated.timing(opacity,{toValue:0,duration:170,useNativeDriver:true,isInteraction:false});
   animation.start();
  }});
  return()=>{cancel();animation?.stop();};
 },[onFinish,opacity,ready,active,reduced,started,minimumMs]);
 return <Animated.View onLayout={hideNative} testID="in360view-launch-orbits-refined" accessibilityViewIsModal accessible={!onRetry} accessibilityRole={onRetry?undefined:"progressbar"}
  accessibilityLabel="Opening In360View" style={[styles.cover,{backgroundColor:dark?"#121212":"#F7F8FA",opacity}]}>
  <StatusBar style={dark?"light":"dark"}/>
  <Animated.View style={{opacity:pulse}}><BrandOrbitMark variant="report" animate={false} size={112} foreground={dark?"#F5F4FF":"#12065C"}/></Animated.View>
 {onRetry&&<View testID="in360view-launch-recovery" style={styles.recovery}>
   <Text accessibilityRole="alert" style={{color:theme.foreground,textAlign:"center",fontSize:17,fontWeight:"600"}}>{t("In360View isn’t ready yet")}</Text>
   <Pressable accessibilityRole="button" onPress={onRetry} style={[styles.button,{backgroundColor:theme.primary}]}><Text style={{color:theme.primaryForeground,fontWeight:"700"}}>{t("Try again")}</Text></Pressable>
   {onContinue&&<Pressable accessibilityRole="button" onPress={onContinue} style={styles.button}><Text style={{color:theme.primary,fontWeight:"700"}}>Continue to workspace</Text></Pressable>}
   {onOffline&&<Pressable accessibilityRole="button" onPress={onOffline} style={styles.button}><Text style={{color:theme.primary,fontWeight:"700"}}>{t("Open offline inspections")}</Text></Pressable>}
  </View>}
 </Animated.View>;
}
const styles=StyleSheet.create({cover:{...StyleSheet.absoluteFillObject,zIndex:1000,alignItems:"center",justifyContent:"center"},recovery:{width:"85%",maxWidth:300,gap:10,marginTop:20},button:{minHeight:48,alignItems:"center",justifyContent:"center",borderRadius:8}});


