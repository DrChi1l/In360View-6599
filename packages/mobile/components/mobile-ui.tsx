import {recordNativeInteraction} from "@/lib/native-idle";
import {useStartupScreen} from "@/lib/startup-screen";
import type {LaunchDestination,LaunchScreenState} from "@/lib/startup-readiness";
import {useLanguage} from "@/lib/language";
import {useEffect,useState,type ReactNode,type Ref} from "react";
import {nextProgressPercent,progressTarget} from "@/lib/stepped-progress";
import { useSegments } from "expo-router";
import { AccessibilityInfo,Image,Platform,Pressable,RefreshControl,StyleSheet,Text,View,useWindowDimensions, type ScrollView, type ScrollViewProps } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { useColors } from "@/hooks/use-colors";
import {KeyboardScroll} from "@/components/keyboard-scroll";
import {useColorScheme} from "@/hooks/use-color-scheme";
import {statusColors,workspaceChrome} from "@/constants/color-tokens";
const wordmarks={
 light:require("../../web/public/images/logo-wordmark-light.png"),
 dark:require("../../web/public/images/logo-wordmark.png"),
};
export const brand="#12065C";
export function Screen({title,subtitle,children,header,refreshing,onRefresh,topAction,compact=false,scrollEnabled=true,footer,scrollViewRef,onScroll,onContentSizeChange,onScrollLayout,startup}:{title:string;subtitle?:string;children:ReactNode;header?:ReactNode;refreshing?:boolean;onRefresh?:()=>void;topAction?:ReactNode;compact?:boolean;scrollEnabled?:boolean;footer?:ReactNode;scrollViewRef?:Ref<ScrollView>;onScroll?:ScrollViewProps["onScroll"];onContentSizeChange?:ScrollViewProps["onContentSizeChange"];onScrollLayout?:ScrollViewProps["onLayout"];startup?:{screen:LaunchDestination;state?:LaunchScreenState}}){
 const c=useColors();const {t}=useLanguage();
 const chrome=workspaceChrome(useColorScheme()??"light");
 const launch=useStartupScreen(startup?.screen,startup?.state);
 const tabbed=useSegments()[0]==="(tabs)";
 const {width,fontScale}=useWindowDimensions();
 const stacked=!!topAction&&(width<=340||fontScale>=1.35);
 return <SafeAreaView onLayout={launch?.onLayout} edges={tabbed?["top","left","right"]:["top","left","right","bottom"]} style={{flex:1,backgroundColor:chrome.surface}}>
 <StatusBar style={chrome.statusBar}/>
 <View style={{minHeight:42,backgroundColor:chrome.surface,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:chrome.rule,paddingHorizontal:16,paddingVertical:7,flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:12}}>
  <Image accessibilityLabel="In360View" onLoadEnd={launch?.onLogoLoadEnd} source={wordmarks[chrome.wordmark]} style={{width:110,height:23}} resizeMode="contain"/>
  <Text style={{fontSize:10,fontWeight:"700",color:chrome.label,letterSpacing:1.15,flexShrink:1}}>{t("WORKSPACE")}</Text>
 </View>
 <KeyboardScroll footer={footer} externalScrollRef={scrollViewRef} onScroll={onScroll} onContentSizeChange={onContentSizeChange} onLayout={onScrollLayout} style={{flex:1,backgroundColor:c.background}} scrollEnabled={scrollEnabled} keyboardShouldPersistTaps="handled" refreshControl={onRefresh?<RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={c.primary}/>:undefined} contentContainerStyle={{paddingBottom:footer?20:40,flexGrow:1}} showsVerticalScrollIndicator={false}>
 <View style={{backgroundColor:c.card,paddingHorizontal:16,paddingTop:compact?12:15,paddingBottom:12,gap:6,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:c.border}}>
 <View style={{flexDirection:stacked?"column":"row",alignItems:stacked?"stretch":"center",gap:stacked?6:10}}><Text accessibilityRole="header" style={{flex:stacked?undefined:1,color:c.foreground,fontSize:compact?20:24,fontWeight:"700",letterSpacing:-.7}}>{t(title)}</Text>{topAction}</View>
 {subtitle&&<Text style={{color:c.mutedForeground,fontSize:12,lineHeight:16}}>{t(subtitle)}</Text>}{header}
 </View>
 <View style={{paddingHorizontal:16,paddingTop:14,gap:10}}>{children}</View></KeyboardScroll></SafeAreaView>;
}
export function Panel({children}:{children:ReactNode}){const c=useColors();return <View style={{padding:13,borderRadius:14,borderWidth:StyleSheet.hairlineWidth,borderColor:c.border,backgroundColor:c.card,gap:8}}>{children}</View>;}
export function Line({children,muted=false}:{children:ReactNode;muted?:boolean}){const c=useColors();return <Text style={{color:muted?c.mutedForeground:c.foreground,fontSize:muted?12:14,lineHeight:19}}>{children}</Text>;}
export type ActionKind="primary"|"secondary"|"quiet"|"danger";
export function Action({label,onPress,disabled=false,kind,icon}:{label:string;onPress:()=>void;disabled?:boolean;kind?:ActionKind;icon?:keyof typeof Ionicons.glyphMap}){
 const c=useColors();const {t}=useLanguage();const k=kind??(/^(Remove|Delete|Sign out)/i.test(label)?"danger":/^(Back|All rooms|Cancel|Clear|Retake|Open|Edit|Take|Photograph|Smart Fill|Prepare|Unlock|Add)/i.test(label)?"secondary":"primary");
 const fg=k==="primary"?c.primaryForeground:k==="danger"?c.destructive:c.primary;
 return <Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={()=>{if(Platform.OS!=="web")recordNativeInteraction();onPress();}} style={({pressed})=>({backgroundColor:k==="primary"?c.primary:k==="secondary"?c.card:"transparent",borderWidth:k==="secondary"?1:0,borderColor:c.border,borderRadius:10,minHeight:44,alignItems:"center",justifyContent:k==="quiet"?"flex-start":"center",flexDirection:"row",gap:6,paddingHorizontal:10,paddingVertical:7,opacity:disabled?.4:pressed?.72:1})}>{icon&&<Ionicons name={icon} size={16} color={fg}/>}<Text style={{color:fg,fontWeight:"600",fontSize:14,textAlign:"center",flexShrink:1}}>{t(label)}</Text></Pressable>;
}
export function Section({title,detail,action}:{title:string;detail?:string;action?:ReactNode}){const c=useColors();const {t}=useLanguage();const {width,fontScale}=useWindowDimensions();const stacked=!!action&&(width<=340||fontScale>=1.35);return <View style={{flexDirection:stacked?"column":"row",alignItems:stacked?"stretch":"center",justifyContent:"space-between",gap:stacked?6:10,marginTop:9,marginBottom:1}}><View style={{flex:stacked?undefined:1,gap:2}}><Text style={{fontSize:16,fontWeight:"700",letterSpacing:-.25,color:c.foreground}}>{t(title)}</Text>{detail&&<Text style={{fontSize:13,color:c.mutedForeground,lineHeight:18}}>{t(detail)}</Text>}</View>{action}</View>;}
export function NavRow({title,detail,icon,onPress,accessory}:{title:string;detail?:string;icon:keyof typeof Ionicons.glyphMap;onPress:()=>void;accessory?:ReactNode}){const c=useColors();return <ListCard label={title} onPress={()=>{if(Platform.OS!=="web")recordNativeInteraction();onPress();}}><View style={{flexDirection:"row",alignItems:"center",gap:12}}><View style={{height:34,width:34,borderRadius:10,backgroundColor:c.accent,alignItems:"center",justifyContent:"center"}}><Ionicons name={icon} size={18} color={c.primary}/></View><View style={{flex:1,gap:2}}><Text style={{fontSize:14,fontWeight:"600",letterSpacing:-.2,color:c.foreground}}>{title}</Text>{detail&&<Text style={{color:c.mutedForeground,fontSize:12,lineHeight:16}}>{detail}</Text>}</View>{accessory}<Ionicons name="chevron-forward" size={17} color={c.mutedForeground}/></View></ListCard>;}
export function Progress({value,total}:{value:number;total:number}){const c=useColors();const pct=total?Math.max(0,Math.min(100,100*value/total)):0;return <View style={{gap:8}}><View style={{flexDirection:"row",justifyContent:"space-between"}}><Text style={{fontSize:13,color:c.mutedForeground}}>{value} of {total} complete</Text><Text style={{fontSize:13,fontWeight:"700",color:c.primary}}>{Math.round(pct)}%</Text></View><View style={{height:7,borderRadius:4,backgroundColor:c.secondary,overflow:"hidden"}}><View style={{height:7,width:(pct+"%") as `${number}%`,borderRadius:4,backgroundColor:c.primary}}/></View></View>;}
export function SteppedProgress({value,total,startAtZero=false,onComplete,label}:{value:number;total:number;startAtZero?:boolean;onComplete?:()=>void;label:string}){
 const c=useColors();
 const target=progressTarget(value,total);
 const [reduced,setReduced]=useState<boolean|null>(null);
 const [shown,setShown]=useState(startAtZero?0:target);
 useEffect(()=>{
  if(Platform.OS==="web"){
   if(typeof matchMedia!=="function"){setReduced(false);return;}
   const matches=matchMedia("(prefers-reduced-motion: reduce)");
   const sync=()=>setReduced(matches.matches);
   sync();matches.addEventListener("change",sync);
   return()=>matches.removeEventListener("change",sync);
  }
  let active=true,receivedEvent=false;
  const listener=AccessibilityInfo.addEventListener("reduceMotionChanged",value=>{receivedEvent=true;setReduced(value);});
  void AccessibilityInfo.isReduceMotionEnabled().then(value=>{if(active&&!receivedEvent)setReduced(value);},()=>{if(active&&!receivedEvent)setReduced(true);});
  return()=>{active=false;listener.remove();};
 },[]);
 useEffect(()=>{
  if(reduced===null||shown===target)return;
  if(reduced||shown>target){setShown(target);return;}
  const tick=setTimeout(()=>setShown(current=>nextProgressPercent(current,target,false)),16);
  return()=>clearTimeout(tick);
 },[target,shown,reduced]);
 const displayed=reduced===true?target:Math.min(shown,target);
 useEffect(()=>{if(displayed===100&&target===100)onComplete?.();},[displayed,target,onComplete]);
 return <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{min:0,max:100,now:target,text:`${value} of ${total} complete`}} style={{gap:8}}>
  <View style={{flexDirection:"row",justifyContent:"space-between"}}><Text style={{fontSize:13,color:c.mutedForeground}}>{value} of {total} complete</Text><Text style={{fontSize:13,fontVariant:["tabular-nums"],fontWeight:"700",color:c.primary}}>{displayed}%</Text></View>
  <View style={{height:7,borderRadius:4,backgroundColor:c.secondary,overflow:"hidden"}}><View style={{height:7,width:`${displayed}%`,borderRadius:4,backgroundColor:c.primary}}/></View>
 </View>;
}


export function QueryState({loading,error,retry}:{loading:boolean;error:boolean;retry:()=>void}){const c=useColors();const {t}=useLanguage();if(loading)return <View accessibilityRole="progressbar" accessibilityLabel={t("Loading")} style={{backgroundColor:c.card,borderColor:c.border,borderWidth:StyleSheet.hairlineWidth,borderRadius:14,padding:14,gap:10}}><Text style={{color:c.mutedForeground,fontSize:12,fontWeight:"600"}}>{t("Loading")}…</Text>{[0.75,0.95,0.55].map((width,i)=><View key={i} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{height:10,width:(width*100+"%") as `${number}%`,backgroundColor:c.secondary,borderRadius:5}}/>)}</View>;return error?<Panel><Line>{t("Unable to load from In360View. Check your connection and account access.")}</Line><Action label={t("Try again")} onPress={retry}/></Panel>:null;}
export function ListCard({children,onPress,label}:{children:ReactNode;onPress:()=>void;label:string}){const c=useColors();return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={()=>{if(Platform.OS!=="web")recordNativeInteraction();onPress();}} style={({pressed})=>({backgroundColor:c.card,borderColor:c.border,borderWidth:StyleSheet.hairlineWidth,borderRadius:13,padding:12,gap:6,minHeight:44,opacity:pressed?.76:1})}>{children}</Pressable>;}
export function StatusChip({status}:{status:string}){const {t}=useLanguage();const scheme=statusColors(useColorScheme()??"light",status);return <View style={{alignSelf:"flex-start",backgroundColor:scheme.bg,borderRadius:20,paddingVertical:4,paddingHorizontal:8}}><Text style={{fontSize:11,fontWeight:"700",color:scheme.fg,textTransform:"capitalize"}}>{t(status)}</Text></View>;}
export const reportType=(v:string)=>({inventory_only:"Inventory Only",check_in:"Check-in",check_out:"Check-out",mid_term:"Mid-term inspection"}[v]??v);
