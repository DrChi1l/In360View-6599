import type { ReactNode } from "react";
import { ActivityIndicator,Image,Pressable,ScrollView,RefreshControl,StyleSheet,Text,View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useColors } from "@/hooks/use-colors";
export const brand="#12065C";
export function Screen({title,subtitle,children,header,refreshing,onRefresh,topAction}:{title:string;subtitle?:string;children:ReactNode;header?:ReactNode;refreshing?:boolean;onRefresh?:()=>void;topAction?:ReactNode}){
 const c=useColors();const router=useRouter();
 return <SafeAreaView edges={["top","left","right"]} style={{flex:1,backgroundColor:brand}}><StatusBar style="light"/>
 <View style={{flex:1,backgroundColor:c.background}}>
 <ScrollView keyboardShouldPersistTaps="handled" refreshControl={onRefresh?<RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={brand}/>:undefined} contentContainerStyle={{paddingBottom:32}} showsVerticalScrollIndicator={false}>
 <View style={s.hero}><View style={s.brandRow}><Image accessibilityLabel="In360View" source={require("../../web/public/images/logo-wordmark-light.png")} style={{width:145,height:35}} resizeMode="contain"/><Pressable accessibilityRole="button" accessibilityLabel="Account" onPress={()=>router.push("/(tabs)/account")} style={s.avatar}><Ionicons name="person-outline" size={20} color="#FFFFFF"/></Pressable></View>
 <View style={{flexDirection:"row",alignItems:"center",gap:10}}><Text style={s.heading}>{title}</Text>{topAction}</View>{subtitle&&<Text style={s.subtitle}>{subtitle}</Text>}{header}</View>
 <View style={{paddingHorizontal:18,paddingTop:18,gap:12}}>{children}</View></ScrollView></View></SafeAreaView>;
}
export function Panel({children}:{children:ReactNode}){const c=useColors();return <View style={{padding:16,borderRadius:17,borderWidth:1,borderColor:c.border,backgroundColor:c.card,gap:10}}>{children}</View>;}
export function Line({children,muted=false}:{children:ReactNode;muted?:boolean}){const c=useColors();return <Text style={{color:muted?c.mutedForeground:c.foreground,fontSize:muted?13:16,lineHeight:22}}>{children}</Text>;}
export function Action({label,onPress,disabled=false}:{label:string;onPress:()=>void;disabled?:boolean}){const c=useColors();return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({pressed})=>({backgroundColor:c.primary,borderRadius:13,minHeight:48,alignItems:"center",justifyContent:"center",padding:12,opacity:disabled?.45:pressed?.8:1})}><Text style={{color:c.primaryForeground,fontWeight:"600",fontSize:15}}>{label}</Text></Pressable>;}
export function QueryState({loading,error,retry}:{loading:boolean;error:boolean;retry:()=>void}){const c=useColors();if(loading)return <ActivityIndicator color={c.primary}/>;return error?<Panel><Line>Unable to load from In360View. Check your connection and account access.</Line><Action label="Try again" onPress={retry}/></Panel>:null;}
export function ListCard({children,onPress,label}:{children:ReactNode;onPress:()=>void;label:string}){const c=useColors();return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({pressed})=>({backgroundColor:c.card,borderColor:c.border,borderWidth:1,borderRadius:18,padding:14,gap:10,opacity:pressed?.76:1})}>{children}</Pressable>;}
export function StatusChip({status}:{status:string}){const scheme=status==="signed"?{bg:"#E0F3EA",fg:"#08754D"}:status==="completed"?{bg:"#E5EFFD",fg:"#175DB2"}:{bg:"#FFF2DB",fg:"#915B0E"};return <View style={{alignSelf:"flex-start",backgroundColor:scheme.bg,borderRadius:20,paddingVertical:5,paddingHorizontal:9}}><Text style={{fontSize:11,fontWeight:"700",color:scheme.fg,textTransform:"capitalize"}}>{status}</Text></View>;}
export const reportType=(v:string)=>({check_in:"Check-in",check_out:"Check-out",mid_term:"Mid-term inspection"}[v]??v);
const s=StyleSheet.create({hero:{backgroundColor:brand,paddingHorizontal:20,paddingTop:8,paddingBottom:24,borderBottomLeftRadius:28,borderBottomRightRadius:28,gap:9},brandRow:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",marginBottom:10},avatar:{height:38,width:38,borderRadius:19,backgroundColor:"#352877",alignItems:"center",justifyContent:"center"},heading:{flex:1,fontSize:30,fontWeight:"700",letterSpacing:-.8,color:"#FFFFFF"},subtitle:{fontSize:14,lineHeight:20,color:"#D3CDE9"}});
