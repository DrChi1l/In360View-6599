import {useLanguage} from "@/lib/language";
import {useRouter} from "expo-router";
import {useQuery} from "@tanstack/react-query";
import {View,Text,Pressable} from "react-native";
import {Ionicons} from "@expo/vector-icons";
import {orpc} from "@/lib/api";
import {useColors} from "@/hooks/use-colors";
import {Screen,Panel,Line,ListCard,QueryState,StatusChip,reportType} from "@/components/mobile-ui";
export default function Home(){
 const {t,language}=useLanguage();const router=useRouter();const c=useColors();const q=useQuery(orpc.dashboard.summary.queryOptions({input:{mobileWorkspace:true}}));const d=q.data;
 return <Screen startup={{screen:"dashboard",state:q.isError?"unavailable":d?"ready":undefined}} title={t("Dashboard")} subtitle={t("Your inspections at a glance")} refreshing={q.isRefetching} onRefresh={()=>void q.refetch()}>
 <View style={{backgroundColor:c.card,borderColor:c.border,borderWidth:1,borderRadius:16,padding:15,gap:12}}>
  <Pressable accessibilityRole="button" onPress={()=>router.push("/(tabs)/explore")} style={({pressed})=>({backgroundColor:c.primary,minHeight:49,borderRadius:11,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:8,opacity:pressed?.82:1})}>
   <Ionicons name="add" color={c.primaryForeground} size={21}/><Text style={{color:c.primaryForeground,fontSize:15,fontWeight:"700"}}>{t("Start an inspection")}</Text>
  </Pressable>
  <View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>
   <Shortcut label={t("Guru assistant")} icon="sparkles-outline" onPress={()=>router.push("/(tabs)/guru")}/>
   {d?.user.role==="admin"&&<Shortcut label={t("Clients")} icon="people-outline" onPress={()=>router.push("/clients")}/>}
   {(d?.user.role==="agency"||d?.user.role==="landlord")&&<Shortcut icon="document-text-outline" label={t("Published reports")} onPress={()=>router.push("/published-reports")}/>}
  </View>
 </View>
 <QueryState loading={q.isPending} error={q.isError} retry={()=>void q.refetch()}/>
 {d&&<>
 <Text accessibilityRole="header" style={{fontSize:16,fontWeight:"700",color:c.foreground,marginTop:8}}>{t("Your workload")}</Text>
 <View style={{flexDirection:"row",flexWrap:"wrap",gap:10,backgroundColor:c.card,borderWidth:1,borderColor:c.border,borderRadius:16,padding:13}}>
  {[{label:"Draft reports",value:d.reports.drafts,icon:"document-text-outline"},{label:"Completed",value:d.reports.completed,icon:"checkmark-circle-outline"},{label:"Signed",value:d.reports.signed,icon:"shield-checkmark-outline"},{label:"Properties",value:d.properties.active,icon:"business-outline"}].map(v=><View key={v.label} style={{flexBasis:"45%",flexGrow:1,flexDirection:"row",alignItems:"center",gap:8,paddingVertical:6}}><View style={{backgroundColor:c.accent,width:30,height:30,borderRadius:9,alignItems:"center",justifyContent:"center"}}><Ionicons name={v.icon as keyof typeof Ionicons.glyphMap} size={16} color={c.primary}/></View><View style={{flex:1}}><Text style={{color:c.foreground,fontSize:19,fontWeight:"700",fontVariant:["tabular-nums"]}}>{v.value}</Text><Text style={{color:c.mutedForeground,fontSize:12,fontWeight:"500"}}>{t(v.label)}</Text></View></View>)}
 </View>
 <Text style={{fontSize:14,fontWeight:"700",color:c.foreground,marginTop:10}}>{t("Upcoming inspections")}</Text>
 {d.upcoming.length?d.upcoming.map(r=><Panel key={r.id}><View style={{flexDirection:"row",alignItems:"center",gap:12}}><View style={{width:30,height:30,backgroundColor:c.accent,borderRadius:3,alignItems:"center",justifyContent:"center"}}><Ionicons name="calendar-outline" size={18} color={c.primary}/></View><View style={{flex:1,gap:3}}><Text style={{color:c.foreground,fontSize:14,fontWeight:"600"}}>{[r.addressLine1,r.postcode==="—"?null:r.postcode].filter(Boolean).join(", ")}</Text><Line muted>{t(reportType(r.type))} · {new Date(r.scheduledFor).toLocaleString(language==="ro"?"ro-RO":language==="es"?"es-ES":"en-GB")}</Line></View></View></Panel>):<Panel><Line muted>{t("No upcoming inspections listed.")}</Line></Panel>}
 <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",marginTop:10}}><Text style={{fontSize:14,fontWeight:"700",color:c.foreground}}>{t("Recent reports")}</Text><Pressable accessibilityRole="button" onPress={()=>router.push("/(tabs)/reports")} hitSlop={8}><Text style={{color:c.primary,fontWeight:"600"}}>{t("View all")}</Text></Pressable></View>
 {d.recentReports.map(r=><ListCard key={r.id} label={t("Open report at")+" "+r.addressLine1} onPress={()=>router.push({pathname:"/inspection",params:{id:r.id}})}><View style={{flexDirection:"row",alignItems:"center",gap:8}}><View style={{flex:1,gap:5}}><Text style={{fontSize:14,fontWeight:"700",color:c.foreground}}>{r.addressLine1}</Text><Line muted>{t(reportType(r.type))} · {r.status==="signed"?r.roomCount+" "+t("rooms"):r.completedRooms+"/"+r.roomCount+" "+t("rooms")}</Line></View><StatusChip status={r.status}/><Ionicons name="chevron-forward" color={c.mutedForeground} size={17}/></View></ListCard>)}
 {d.recentReports.length===0&&<Line muted>{t("No recent reports.")}</Line>}</>}
 </Screen>;
}

function Shortcut({label,icon,onPress}:{label:string;icon:keyof typeof Ionicons.glyphMap;onPress:()=>void}) {
 const c=useColors();
 return <Pressable accessibilityRole="button" onPress={onPress} style={({pressed})=>({flex:1,minWidth:110,minHeight:44,borderRadius:10,backgroundColor:c.accent,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:7,paddingHorizontal:9,opacity:pressed?.76:1})}>
  <Ionicons name={icon} color={c.primary} size={17}/><Text style={{color:c.foreground,fontSize:13,fontWeight:"600",flexShrink:1}}>{label}</Text>
 </Pressable>;
}
