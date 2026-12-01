import { View,Text } from "react-native";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { orpc } from "../../lib/api";
import { useColors } from "../../hooks/use-colors";
import { Screen,Panel,Line,QueryState,reportType,SectionTitle,RecordHeader,Empty,Action,Status,Progress } from "../../components/mobile-ui";
export default function Home(){const c=useColors(),router=useRouter();const q=useQuery(orpc.dashboard.summary.queryOptions());const d=q.data;
 return <Screen title={d?"Welcome, "+d.user.name.split(" ")[0]:"Your workspace"} subtitle="Manage your inspections and reports." refresh={()=>void q.refetch()} refreshing={q.isRefetching}><QueryState loading={q.isPending} error={q.isError} retry={()=>void q.refetch()}/>{d&&<>
 <View style={{backgroundColor:c.primary,borderRadius:20,padding:22,gap:16}}><Text style={{color:"#E2DDF9",fontSize:12,fontWeight:"600",letterSpacing:1}}>INSPECTION OVERVIEW</Text><View style={{flexDirection:"row",alignItems:"flex-end",gap:12}}><View style={{flex:1}}><Text style={{color:"#FFFFFF",fontSize:37,fontWeight:"700",letterSpacing:-1}}>{d.reports.drafts}</Text><Text style={{color:"#E2DDF9",fontSize:14}}>Draft reports</Text></View><View style={{flex:1,borderLeftWidth:1,borderLeftColor:"#FFFFFF33",paddingLeft:14}}><Text style={{color:"#FFFFFF",fontSize:28,fontWeight:"700"}}>{d.properties.active}</Text><Text style={{color:"#E2DDF9",fontSize:14}}>Properties</Text></View></View></View>
 <View style={{flexDirection:"row",gap:12}}>{[{label:"Completed",value:d.reports.completed},{label:"Signed",value:d.reports.signed}].map(x=><View key={x.label} style={{flex:1,padding:16,borderColor:c.border,borderWidth:1,borderRadius:16,gap:5}}><Text style={{fontSize:26,fontWeight:"700",color:c.foreground}}>{x.value}</Text><Line muted>{x.label}</Line></View>)}</View>
 <Action label="Open reports" icon="document-text-outline" onPress={()=>router.push("/(tabs)/reports")}/><SectionTitle>Upcoming inspections</SectionTitle>{d.upcoming.length?d.upcoming.map(r=><Panel key={r.id}><RecordHeader icon="calendar-outline" title={[r.addressLine1,r.postcode].filter(Boolean).join(", ")} subtitle={reportType(r.type)+" · "+new Date(r.scheduledFor).toLocaleString("en-GB")}/></Panel>):<Empty icon="calendar-outline" title="You're up to date" detail="No upcoming inspections are listed."/>}
 <SectionTitle>Recent reports</SectionTitle>{d.recentReports.length?d.recentReports.map(r=><Panel key={r.id}><RecordHeader icon="document-text-outline" title={r.addressLine1} subtitle={reportType(r.type)}/><Status status={r.status}/><Progress done={r.completedRooms} total={r.roomCount}/></Panel>):<Empty title="No recent reports" detail="Your reports will appear here."/>}</>}
 </Screen>;
}
