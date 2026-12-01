import type { ReactNode } from "react";
import { ActivityIndicator,Image,Pressable,ScrollView,StyleSheet,Text,View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useColors } from "@/hooks/use-colors";
export function Screen({title,subtitle,children}:{title:string;subtitle?:string;children:ReactNode}){
 const c=useColors();return <SafeAreaView edges={["top","left","right"]} style={{flex:1,backgroundColor:c.background}}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:22,gap:16,paddingBottom:40}}><Image accessibilityLabel="In360View" source={{uri:"https://www.in360view.co.uk/images/logo-wordmark.png"}} style={{width:155,height:42}} resizeMode="contain"/><Text style={{color:c.foreground,fontSize:28,fontWeight:"700"}}>{title}</Text>{subtitle&&<Text style={{color:c.mutedForeground,fontSize:14}}>{subtitle}</Text>}{children}</ScrollView></SafeAreaView>;
}
export function Panel({children}:{children:ReactNode}){const c=useColors();return <View style={{padding:16,borderRadius:16,borderWidth:1,borderColor:c.border,backgroundColor:c.card,gap:8}}>{children}</View>;}
export function Line({children,muted=false}:{children:ReactNode;muted?:boolean}){const c=useColors();return <Text style={{color:muted?c.mutedForeground:c.foreground,fontSize:muted?13:16,lineHeight:22}}>{children}</Text>;}
export function Action({label,onPress,disabled=false}:{label:string;onPress:()=>void;disabled?:boolean}){const c=useColors();return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={{backgroundColor:c.primary,borderRadius:12,minHeight:48,alignItems:"center",justifyContent:"center",padding:12,opacity:disabled?.5:1}}><Text style={{color:c.primaryForeground,fontWeight:"600",fontSize:15}}>{label}</Text></Pressable>;}
export function QueryState({loading,error,retry}:{loading:boolean;error:boolean;retry:()=>void}){const c=useColors();if(loading)return <ActivityIndicator color={c.primary}/>;return error?<Panel><Line>Unable to load from In360View. Check your connection and account access.</Line><Action label="Try again" onPress={retry}/></Panel>:null;}
export const reportType=(v:string)=>({check_in:"Check-in",check_out:"Check-out",mid_term:"Mid-term inspection"}[v]??v);
