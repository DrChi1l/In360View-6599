import {useRouter} from "expo-router";
import {useQuery} from "@tanstack/react-query";
import {View,Text,Pressable} from "react-native";
import {Ionicons} from "@expo/vector-icons";
import {orpc} from "@/lib/api";
import {useColors} from "@/hooks/use-colors";
import {Screen,Panel,Line,ListCard,QueryState,StatusChip,reportType,brand} from "@/components/mobile-ui";
export default function Home(){
 const router=useRouter();const c=useColors();const q=useQuery(orpc.dashboard.summary.queryOptions());const d=q.data;
 return <Screen title="Dashboard" subtitle="Your inspections at a glance" refreshing={q.isRefetching} onRefresh={()=>void q.refetch()}>
 <Pressable accessibilityRole="button" onPress={()=>router.push("/(tabs)/explore")} style={{backgroundColor:c.primary,minHeight:44,borderRadius:3,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:10}}><Ionicons name="add-outline" color={c.primaryForeground} size={19}/><Text style={{color:c.primaryForeground,fontSize:14,fontWeight:"700"}}>Start an inspection</Text></Pressable>

 <Pressable accessibilityRole="button" onPress={()=>router.push("/(tabs)/guru")} style={{backgroundColor:c.card,borderColor:c.border,borderWidth:1,minHeight:54,borderRadius:5,flexDirection:"row",alignItems:"center",padding:12,gap:10}}><Ionicons name="sparkles" color={c.primary} size={23}/><View style={{flex:1}}><Text style={{color:c.primary,fontSize:15,fontWeight:"700"}}>Open Guru assistant</Text><Text style={{color:c.mutedForeground,fontSize:12}}>Sort room photos, review reports and get help</Text></View><Ionicons name="chevron-forward" size={18} color={c.primary}/></Pressable>
 <QueryState loading={q.isPending} error={q.isError} retry={()=>void q.refetch()}/>
 {d&&<><Text style={{fontSize:14,fontWeight:"700",color:c.foreground,letterSpacing:-.4}}>Your workload</Text>
 <View style={{flexDirection:"row",flexWrap:"wrap",gap:10}}>{[{label:"Draft reports",value:d.reports.drafts,icon:"document-text-outline"},{label:"Completed",value:d.reports.completed,icon:"checkmark-circle-outline"},{label:"Signed",value:d.reports.signed,icon:"shield-checkmark-outline"},{label:"Properties",value:d.properties.active,icon:"business-outline"}].map(v=><View key={v.label} style={{flexBasis:"46%",flexGrow:1,backgroundColor:c.card,borderWidth:1,borderColor:c.border,borderRadius:3,padding:8,gap:4}}><View style={{backgroundColor:c.accent,width:24,height:24,borderRadius:3,alignItems:"center",justifyContent:"center"}}><Ionicons name={v.icon as keyof typeof Ionicons.glyphMap} size={19} color={c.primary}/></View><Text style={{color:c.foreground,fontSize:21,fontWeight:"700"}}>{v.value}</Text><Text style={{color:c.mutedForeground,fontSize:12,fontWeight:"500"}}>{v.label}</Text></View>)}</View>
 <Text style={{fontSize:14,fontWeight:"700",color:c.foreground,marginTop:10}}>Upcoming inspections</Text>
 {d.upcoming.length?d.upcoming.map(r=><Panel key={r.id}><View style={{flexDirection:"row",alignItems:"center",gap:12}}><View style={{width:30,height:30,backgroundColor:c.accent,borderRadius:3,alignItems:"center",justifyContent:"center"}}><Ionicons name="calendar-outline" size={18} color={c.primary}/></View><View style={{flex:1,gap:3}}><Text style={{color:c.foreground,fontSize:14,fontWeight:"600"}}>{[r.addressLine1,r.postcode==="—"?null:r.postcode].filter(Boolean).join(", ")}</Text><Line muted>{reportType(r.type)} · {new Date(r.scheduledFor).toLocaleString("en-GB")}</Line></View></View></Panel>):<Panel><Line muted>No upcoming inspections listed.</Line></Panel>}
 <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",marginTop:10}}><Text style={{fontSize:14,fontWeight:"700",color:c.foreground}}>Recent reports</Text><Pressable accessibilityRole="button" onPress={()=>router.push("/(tabs)/reports")} hitSlop={8}><Text style={{color:c.primary,fontWeight:"600"}}>View all</Text></Pressable></View>
 {d.recentReports.map(r=><ListCard key={r.id} label={"Open report at "+r.addressLine1} onPress={()=>router.push({pathname:"/inspection",params:{id:r.id}})}><View style={{flexDirection:"row",alignItems:"center",gap:8}}><View style={{flex:1,gap:5}}><Text style={{fontSize:14,fontWeight:"700",color:c.foreground}}>{r.addressLine1}</Text><Line muted>{reportType(r.type)} · {r.completedRooms}/{r.roomCount} rooms</Line></View><StatusChip status={r.status}/><Ionicons name="chevron-forward" color={c.mutedForeground} size={17}/></View></ListCard>)}
 {d.recentReports.length===0&&<Line muted>No recent reports.</Line>}</>}
 </Screen>;
}
