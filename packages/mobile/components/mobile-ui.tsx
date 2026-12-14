import {useStartupScreen} from "@/lib/startup-screen";
import type {LaunchDestination,LaunchScreenState} from "@/lib/startup-readiness";
import {useLanguage} from "@/lib/language";
import type { ReactNode } from "react";
import { ActivityIndicator,Image,Pressable,RefreshControl,StyleSheet,Text,View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { useColors } from "@/hooks/use-colors";
import { useColorScheme } from "@/hooks/use-color-scheme";
const workspaceLogo=require("../../web/public/images/logo-wordmark.png");
const workspaceLogoDark=require("../../web/public/images/logo-wordmark-light.png");
import {KeyboardScroll} from "@/components/keyboard-scroll";
export const brand="#12065C";
export function Screen({title,subtitle,children,header,refreshing,onRefresh,topAction,compact=false,scrollEnabled=true,startup}:{title:string;subtitle?:string;children:ReactNode;header?:ReactNode;refreshing?:boolean;onRefresh?:()=>void;topAction?:ReactNode;compact?:boolean;scrollEnabled?:boolean;startup?:{screen:LaunchDestination;state?:LaunchScreenState}}){
 const c=useColors();const {t}=useLanguage();const dark=useColorScheme()==="dark";
 const launch=useStartupScreen(startup?.screen,startup?.state);
 return <SafeAreaView onLayout={launch?.onLayout} edges={compact?["top","left","right","bottom"]:["top","left","right"]} style={{flex:1,backgroundColor:c.card}}>
 <StatusBar style={dark?"light":"dark"}/>
 <View style={{height:40,backgroundColor:c.card,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:c.border,paddingHorizontal:14,flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}>
  <Image accessibilityLabel="In360View" onLoadEnd={launch?.onLogoLoadEnd} source={dark?workspaceLogoDark:workspaceLogo} style={{width:134,height:28}} resizeMode="contain"/>
  <Text style={{fontSize:11,fontWeight:"600",color:c.mutedForeground,letterSpacing:.4}}>{t("WORKSPACE")}</Text>
 </View>
 <KeyboardScroll style={{flex:1,backgroundColor:c.background}} scrollEnabled={scrollEnabled} keyboardShouldPersistTaps="handled" refreshControl={onRefresh?<RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={c.primary}/>:undefined} contentContainerStyle={{paddingBottom:40,flexGrow:1}} showsVerticalScrollIndicator={false}>
 <View style={{backgroundColor:c.card,paddingHorizontal:14,paddingTop:compact?10:12,paddingBottom:10,gap:4,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:c.border}}>
 <View style={{flexDirection:"row",alignItems:"center",gap:10}}><Text accessibilityRole="header" style={{flex:1,color:c.foreground,fontSize:compact?20:24,fontWeight:"700",letterSpacing:-.75}}>{t(title)}</Text>{topAction}</View>
 {subtitle&&<Text style={{color:c.mutedForeground,fontSize:12,lineHeight:16}}>{t(subtitle)}</Text>}{header}
 </View>
 <View style={{paddingHorizontal:14,paddingTop:10,gap:7}}>{children}</View></KeyboardScroll></SafeAreaView>;
}
export function Panel({children}:{children:ReactNode}){const c=useColors();return <View style={{padding:10,borderRadius:3,borderWidth:1,borderColor:c.border,backgroundColor:c.card,gap:7}}>{children}</View>;}
export function Line({children,muted=false}:{children:ReactNode;muted?:boolean}){const c=useColors();return <Text style={{color:muted?c.mutedForeground:c.foreground,fontSize:muted?12:14,lineHeight:19}}>{children}</Text>;}
export type ActionKind="primary"|"secondary"|"quiet"|"danger";
export function Action({label,onPress,disabled=false,kind,icon}:{label:string;onPress:()=>void;disabled?:boolean;kind?:ActionKind;icon?:keyof typeof Ionicons.glyphMap}){
 const c=useColors();const {t}=useLanguage();const k=kind??(/^(Remove|Delete|Sign out)/i.test(label)?"danger":/^(Back|All rooms|Cancel|Clear|Retake|Open|Edit|Take|Photograph|Smart Fill|Prepare|Unlock|Add)/i.test(label)?"secondary":"primary");
 const fg=k==="primary"?c.primaryForeground:k==="danger"?c.destructive:c.primary;
 return <Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={({pressed})=>({backgroundColor:k==="primary"?c.primary:k==="secondary"?c.card:"transparent",borderWidth:k==="secondary"?1:0,borderColor:c.border,borderRadius:3,minHeight:44,alignItems:"center",justifyContent:k==="quiet"?"flex-start":"center",flexDirection:"row",gap:6,paddingHorizontal:10,paddingVertical:7,opacity:disabled?.4:pressed?.72:1})}>{icon&&<Ionicons name={icon} size={16} color={fg}/>}<Text style={{color:fg,fontWeight:"600",fontSize:14,textAlign:"center",flexShrink:1}}>{t(label)}</Text></Pressable>;
}
export function Section({title,detail,action}:{title:string;detail?:string;action?:ReactNode}){const c=useColors();const {t}=useLanguage();return <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:10,marginTop:9,marginBottom:1}}><View style={{flex:1,gap:2}}><Text style={{fontSize:16,fontWeight:"700",letterSpacing:-.25,color:c.foreground}}>{t(title)}</Text>{detail&&<Text style={{fontSize:13,color:c.mutedForeground,lineHeight:18}}>{t(detail)}</Text>}</View>{action}</View>;}
export function NavRow({title,detail,icon,onPress,accessory}:{title:string;detail?:string;icon:keyof typeof Ionicons.glyphMap;onPress:()=>void;accessory?:ReactNode}){const c=useColors();return <ListCard label={title} onPress={onPress}><View style={{flexDirection:"row",alignItems:"center",gap:12}}><View style={{height:30,width:30,borderRadius:3,backgroundColor:c.accent,alignItems:"center",justifyContent:"center"}}><Ionicons name={icon} size={18} color={c.primary}/></View><View style={{flex:1,gap:2}}><Text style={{fontSize:14,fontWeight:"600",letterSpacing:-.2,color:c.foreground}}>{title}</Text>{detail&&<Text style={{color:c.mutedForeground,fontSize:12,lineHeight:16}}>{detail}</Text>}</View>{accessory}<Ionicons name="chevron-forward" size={17} color={c.mutedForeground}/></View></ListCard>;}
export function Progress({value,total}:{value:number;total:number}){const c=useColors();const pct=total?Math.max(0,Math.min(100,100*value/total)):0;return <View style={{gap:8}}><View style={{flexDirection:"row",justifyContent:"space-between"}}><Text style={{fontSize:13,color:c.mutedForeground}}>{value} of {total} complete</Text><Text style={{fontSize:13,fontWeight:"700",color:c.primary}}>{Math.round(pct)}%</Text></View><View style={{height:7,borderRadius:4,backgroundColor:c.secondary,overflow:"hidden"}}><View style={{height:7,width:(pct+"%") as `${number}%`,borderRadius:4,backgroundColor:c.primary}}/></View></View>;}

export function QueryState({loading,error,retry}:{loading:boolean;error:boolean;retry:()=>void}){const c=useColors();const {t}=useLanguage();if(loading)return <ActivityIndicator color={c.primary}/>;return error?<Panel><Line>{t("Unable to load from In360View. Check your connection and account access.")}</Line><Action label={t("Try again")} onPress={retry}/></Panel>:null;}
export function ListCard({children,onPress,label}:{children:ReactNode;onPress:()=>void;label:string}){const c=useColors();return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({pressed})=>({backgroundColor:c.card,borderColor:c.border,borderWidth:1,borderRadius:3,padding:10,gap:5,minHeight:44,opacity:pressed?.76:1})}>{children}</Pressable>;}
export function StatusChip({status}:{status:string}){const {t}=useLanguage();const scheme=status==="signed"?{bg:"#E0F3EA",fg:"#08754D"}:status==="completed"?{bg:"#E5EFFD",fg:"#175DB2"}:{bg:"#FFF2DB",fg:"#915B0E"};return <View style={{alignSelf:"flex-start",backgroundColor:scheme.bg,borderRadius:2,paddingVertical:3,paddingHorizontal:6}}><Text style={{fontSize:11,fontWeight:"700",color:scheme.fg,textTransform:"capitalize"}}>{t(status)}</Text></View>;}
export const reportType=(v:string)=>({inventory_only:"Inventory Only",check_in:"Check-in",check_out:"Check-out",mid_term:"Mid-term inspection"}[v]??v);
