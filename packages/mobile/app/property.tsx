import {useState} from "react";
import {Image,Text,View} from "react-native";
import {useLocalSearchParams,useRouter} from "expo-router";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {client} from "@/lib/api";
import {Screen,Panel,Line,Action,QueryState,reportType,NavRow,Section,StatusChip} from "@/components/mobile-ui";
import {Field,useWork} from "@/components/editor-ui";
import {useColors} from "@/hooks/use-colors";
type Kind="check_in"|"check_out"|"mid_term";
export default function Property(){
 const {id}=useLocalSearchParams<{id:string}>();const router=useRouter();const cache=useQueryClient();const work=useWork();const c=useColors();
 const q=useQuery({queryKey:["property",id],queryFn:()=>client.properties.get({id}),enabled:!!id&&id!=="new"});
 const [edit,setEdit]=useState(id==="new");const [address,A]=useState("");const [postcode,P]=useState("");const [city,C]=useState("");const [beds,B]=useState("0");const [baths,T]=useState("0");const [base,S]=useState<string|undefined>();const [kind,K]=useState<Kind|null>(null);
 const d=q.data;
 const open=(rid:string)=>router.push({pathname:"/inspection",params:{id:rid}});
 const create=()=>work.run(async()=>{if(!kind)return;const report=await client.reports.create({propertyId:id,type:kind,tenantPresent:false,...(kind==="check_out"&&base?{baseReportId:base}:{})});await cache.invalidateQueries();K(null);open(report.id);});
 return <Screen compact title={id==="new"?"New property":edit?"Edit property":d?.property.addressLine1??"Property"} subtitle={d&&!edit?[d.property.city,d.property.postcode==="—"?null:d.property.postcode].filter(Boolean).join(" · "):undefined}>
 <Action kind="quiet" icon="chevron-back" label={edit&&id!=="new"?"Cancel editing":kind?"Cancel new inspection":"Back to properties"} onPress={()=>{if(edit&&id!=="new")setEdit(false);else if(kind)K(null);else router.back();}}/>
 {work.error&&<Line>{work.error}</Line>}{id!=="new"&&<QueryState loading={q.isPending} error={q.isError} retry={()=>void q.refetch()}/>}
 {edit?<Panel><Section title="Property details"/><Field label="Address" value={address} onChange={A}/><Field label="Postcode" value={postcode} onChange={P}/><Field label="Town / city" value={city} onChange={C}/><View style={{flexDirection:"row",gap:12}}><View style={{flex:1}}><Field label="Bedrooms" value={beds} onChange={B}/></View><View style={{flex:1}}><Field label="Bathrooms" value={baths} onChange={T}/></View></View>
 <Action icon="checkmark" label="Save property" disabled={work.busy||!address.trim()||!postcode.trim()} onPress={()=>work.run(async()=>{const values={addressLine1:address.trim(),postcode:postcode.trim(),city,bedrooms:Number(beds),bathrooms:Number(baths),otherRooms:d?.property.otherRooms??0};if(!Number.isInteger(values.bedrooms)||!Number.isInteger(values.bathrooms)||values.bedrooms<0||values.bathrooms<0)throw Error("Enter valid room counts.");if(id==="new"){const p=await client.properties.create(values);await cache.invalidateQueries();router.replace({pathname:"/property",params:{id:p.id}});setEdit(false);}else{await client.properties.update({id,...values});await cache.invalidateQueries();setEdit(false);}})}/></Panel>:d&&<>
 {kind?<Panel><Section title={reportType(kind)} detail="Choose the inspection details before starting."}/>{kind==="check_out"&&<><Line muted>Previous check-in (optional)</Line>{d.reports.filter(r=>r.type==="check_in").map(r=><Action key={r.id} kind={base===r.id?"primary":"secondary"} icon={base===r.id?"checkmark-circle":"document-outline"} label={(r.reference??"Check-in")+" · "+new Date(r.inspectionDate).toLocaleDateString("en-GB")} onPress={()=>S(base===r.id?undefined:r.id)}/>)}</>}<Action label={work.busy?"Creating…":"Create "+reportType(kind)} kind="primary" disabled={work.busy} icon="arrow-forward" onPress={create}/></Panel>:<>
 <Panel>{d.property.frontPhotoUrl&&<Image source={{uri:d.property.frontPhotoUrl}} style={{height:180,width:"100%",borderRadius:12}}/>}<View style={{flexDirection:"row",alignItems:"center",gap:12}}><View style={{flex:1,gap:5}}><Text style={{fontSize:17,fontWeight:"700",color:c.foreground}}>Property overview</Text><Line muted>{d.property.bedrooms} bedrooms · {d.property.bathrooms} bathrooms</Line></View><Action kind="quiet" icon="create-outline" label="Edit" onPress={()=>{A(d.property.addressLine1);P(d.property.postcode);C(d.property.city??"");B(String(d.property.bedrooms));T(String(d.property.bathrooms));setEdit(true);}}/></View>{d.property.tenantName&&<Line muted>Tenant: {d.property.tenantName}</Line>}</Panel>
 <Section title="New inspection" detail="Select a report type to begin."/>
 <NavRow title="Check-in" detail="Record condition at the start of a tenancy" icon="log-in-outline" onPress={()=>{S(undefined);K("check_in");}}/>
 <NavRow title="Check-out" detail="Compare condition at the end of a tenancy" icon="log-out-outline" onPress={()=>{S(undefined);K("check_out");}}/>
 <NavRow title="Mid-term inspection" detail="Review condition during a tenancy" icon="calendar-outline" onPress={()=>{S(undefined);K("mid_term");}}/>
 <Section title="Inspection history" detail={d.reports.length+" reports"}/>
 {d.reports.map(r=><NavRow key={r.id} title={reportType(r.type)} detail={new Date(r.inspectionDate).toLocaleDateString("en-GB")+" · "+(r.reference??"")} icon="document-text-outline" accessory={<StatusChip status={r.status}/>} onPress={()=>open(r.id)}/>)}
 {!d.reports.length&&<Panel><Line muted>No reports yet.</Line></Panel>}
 <Section title="Upcoming inspections"/>{d.upcoming.map(r=><Panel key={r.id}><Line>{reportType(r.type)}</Line><Line muted>{new Date(r.scheduledFor).toLocaleString("en-GB")}</Line></Panel>)}{!d.upcoming.length&&<Line muted>No upcoming inspections.</Line>}
 </>}</>}
 </Screen>;
}
