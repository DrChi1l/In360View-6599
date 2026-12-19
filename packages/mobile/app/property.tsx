import {OfflineStartAction} from "@/components/offline-start-action";
import {TenancyForm, type SavedTenancy} from "@/components/tenancy-form";
import {withSavedTenancy} from "@/lib/tenancy-form";
import {PhotoStorageAdvice} from "@/components/photo-storage-advice";
import {PropertyReportArchive} from "@/components/property-report-archive";
import {UkAddressSearch} from "@/components/uk-address-search";
import {useState} from "react";
import {Alert,Image,Text,View} from "react-native";
import {useLocalSearchParams,useRouter} from "expo-router";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {client,orpc} from "@/lib/api";
import {assertNoPendingOfflineProperty} from "@/lib/offline";
import {Screen,Panel,Line,Action,QueryState,reportType,NavRow,Section,StatusChip} from "@/components/mobile-ui";
import {UkPostcodePicker} from "@/components/uk-postcode-picker";
import {ukPostcode} from "../../web/src/api/lib/uk-postcode";
import {Field,Choices,useWork} from "@/components/editor-ui";
import {useColors} from "@/hooks/use-colors";
import {allowedReportTypes} from "../../web/src/api/lib/domain";
type Kind="check_in"|"check_out"|"mid_term"|"inventory_only";
export default function Property(){
 const {id,postcode:prefill,startReport}=useLocalSearchParams<{id:string;postcode?:string;startReport?:string}>();const seeded=id==="new"?ukPostcode(typeof prefill==="string"?prefill:"")??"":"";const router=useRouter();const cache=useQueryClient();const work=useWork();const c=useColors();
 const me=useQuery({queryKey:["account","permissions"],queryFn:()=>client.account.me()});const permitted=allowedReportTypes(me.data?.role);
 const q=useQuery({queryKey:["property",id],queryFn:()=>client.properties.get({id,mobileWorkspace:true}),enabled:!!id&&id!=="new"});
 const [edit,setEdit]=useState(id==="new");const [address,A]=useState("");const [postcode,P]=useState(seeded);const [city,C]=useState("");const [beds,B]=useState("0");const [baths,T]=useState("0");const [base,S]=useState<string|undefined>();const [kind,K]=useState<Kind|null>(null);
 const d=q.data;const [start,Start]=useState(startReport==="1");const [present,Present]=useState<"yes"|"no"|null>(null);
 const [streetOnly,ST]=useState("");
 const [address2,A2]=useState("");const [propertyType,PT]=useState("");const [furnishing,FU]=useState("");const [landlord,L]=useState("");const [landlordEmail,LE]=useState("");const [tenant,TN]=useState("");const [tenantEmail,TE]=useState("");
 const [tenancyId,selectTenancy]=useState<string|null|undefined>();
 const [addTenancy,setAddTenancy]=useState<false|"saved"|"new">(false);
 const [tenancyMessage,setTenancyMessage]=useState("");
 const tenancies=d?.tenancies??[];
 const selected=tenancies.find(t=>t.id===tenancyId);
 const tenancyLabel=(t:{tenantName:string;startDate:string|null})=>t.tenantName+(t.startDate?" · "+t.startDate:"");
 const openTenancy=(mode:"saved"|"new")=>{setTenancyMessage("");setAddTenancy(mode);};
 const tenancySaved=(result:SavedTenancy)=>{
   // Select the server-returned tenancy immediately, including a reused one,
   // even if the background refetch is temporarily slow.
   cache.setQueryData<typeof d>(["property",id],prev=>prev?{...prev,tenancies:withSavedTenancy(prev.tenancies,result)}:prev);
   selectTenancy(result.id);S(undefined);setAddTenancy(false);
   setTenancyMessage(result.reused?"Existing tenancy selected. No duplicate was created.":"Tenancy added.");
   void cache.invalidateQueries({queryKey:["property",id]});
 };
 const reportRow=(r:NonNullable<typeof d>["reports"][number])=><NavRow key={r.id} title={reportType(r.type)} detail={new Date(r.inspectionDate).toLocaleDateString("en-GB")+" · "+(r.reference??"")} icon="document-text-outline" accessory={<StatusChip status={r.status}/>} onPress={()=>open(r.id)}/>;
 const startFor=(forTenancy?:string)=>{K(null);Present(null);S(undefined);selectTenancy(forTenancy);Start(true);};
 const open=(rid:string)=>router.push({pathname:"/inspection",params:{id:rid,from:"property"}});
 const create=()=>work.run(async()=>{if(!kind||!me.data||!permitted.includes(kind))throw Error("Choose an inspection type available to this account.");const report=await client.reports.create({propertyId:id,type:kind,tenantPresent:present==="yes",...(tenancyId!==undefined?{tenancyId}:{}),...(kind==="check_out"&&base?{baseReportId:base}:{})});await cache.invalidateQueries();K(null);Start(false);open(report.id);});
 const beginEdit=()=>{if(!d||work.busy)return;ST("");A(d.property.addressLine1);A2(d.property.addressLine2??"");P(d.property.postcode);C(d.property.city??"");PT(d.property.propertyType??"");FU(d.property.furnishing??"");L(d.property.landlordName??"");LE(d.property.landlordEmail??"");TN(d.property.tenantName??"");TE(d.property.tenantEmail??"");B(String(d.property.bedrooms));T(String(d.property.bathrooms));setEdit(true);};
 const toggleArchive=()=>{
   if(!d||work.busy)return;
   const archived=!d.property.archived;
   const label=archived?"Archive property":"Restore property";
   Alert.alert(label,archived
     ?"This moves "+d.property.addressLine1+" out of your active properties. Reports, photos and tenancies stay saved. You can restore it from Archived."
     :"This moves "+d.property.addressLine1+" back to your active properties.",[
     {text:"Cancel",style:"cancel"},
     {text:archived?"Archive":"Restore",onPress:()=>void work.run(async()=>{
       const row=await client.properties.setArchived({id,archived});
       cache.setQueryData<typeof d>(["property",id],prev=>prev?{...prev,property:{...prev.property,...row}}:prev);
       await Promise.all([
         cache.invalidateQueries({queryKey:orpc.properties.list.key()}),
         cache.invalidateQueries({queryKey:orpc.dashboard.summary.key()}),
         cache.invalidateQueries({queryKey:["property",id]}),
       ]);
     })},
   ]);
 };
 const deleteEmpty=()=>{
   if(!d||d.canDeleteEmpty!==true||work.busy)return;
   Alert.alert("Delete property","Permanently delete "+d.property.addressLine1+"? This cannot be undone. Sync any drafts on your other devices first.",[
     {text:"Cancel",style:"cancel"},
     {text:"Delete property",style:"destructive",onPress:()=>void work.run(async()=>{
       const account=await client.account.me();
       if(!account)throw Error("Sign in again before deleting this property.");
       await assertNoPendingOfflineProperty(account.id,id);
       await client.properties.deleteEmpty({id});
       router.replace("/(tabs)/explore");
       await cache.invalidateQueries({queryKey:orpc.properties.list.key()});
       cache.removeQueries({queryKey:["property",id],exact:true,type:"inactive"});
     })},
   ]);
 };
 // A separate keyboard-aware screen prevents the form opening off-screen
 // above the tapped control. Remount the scroll area instead of scrolling to
 // an estimated position; report type, attendance and previous selection live here.
 if(addTenancy&&d&&!edit&&!d.property.archived)return <TenancyForm propertyId={id} propertyLabel={d.property.addressLine1} savedTenantName={addTenancy==="saved"?d.property.tenantName:null} savedTenantEmail={addTenancy==="saved"?d.property.tenantEmail:null} onCancel={()=>setAddTenancy(false)} onSaved={tenancySaved}/>;
 return <Screen compact title={id==="new"?"New property":edit?"Edit property":d?.property.addressLine1??"Property"} subtitle={d&&!edit?[d.property.city,d.property.postcode==="—"?null:d.property.postcode].filter(Boolean).join(" · "):undefined}
 topAction={start&&!edit&&d&&!d.property.archived&&["clerk","admin"].includes(me.data?.role??"")?<OfflineStartAction propertyId={id} disabled={work.busy}/>:undefined}>
 <Action kind="quiet" icon="chevron-back" label={edit&&id!=="new"?"Cancel editing":start?"Cancel new inspection":"Back to properties"} onPress={()=>{if(edit&&id!=="new")setEdit(false);else if(start){K(null);Start(false);Present(null);setAddTenancy(false);}else router.back();}}/>
 {work.error&&<Line>{work.error}</Line>}{id!=="new"&&<QueryState loading={q.isPending} error={q.isError} retry={()=>void q.refetch()}/>}
 {edit?<Panel><Section title="Property details"/><UkAddressSearch seed={seeded} onPick={row=>{A(row.line);A2("");if(row.city)C(row.city);if(row.postcode)P(row.postcode);ST(row.kind==="street"?row.line:"");}}/>{streetOnly&&address===streetOnly&&<Line muted>Add the house or flat number to the address.</Line>}<UkPostcodePicker value={postcode} onChange={P}
 onSaved={id==="new"?row=>{setEdit(false);router.replace({pathname:"/property",params:{id:row.id,...(startReport==="1"?{startReport:"1"}:{})}});}:undefined}/><Field label="Address" value={address} onChange={A}/><Field label="Address line 2 (optional)" value={address2} onChange={A2}/><Field label="Town / city" value={city} onChange={C}/><View style={{flexDirection:"row",gap:12}}><View style={{flex:1}}><Field label="Bedrooms" value={beds} onChange={B}/></View><View style={{flex:1}}><Field label="Bathrooms" value={baths} onChange={T}/></View></View><Field label="Property type" value={propertyType} onChange={PT}/><Field label="Furnishing" value={furnishing} onChange={FU}/><Section title="Landlord / agency"/><Field label="Name" value={landlord} onChange={L}/><Field label="Email" value={landlordEmail} onChange={LE}/><Section title="Tenant"/><Field label="Name" value={tenant} onChange={TN}/><Field label="Email" value={tenantEmail} onChange={TE}/>
 <Action icon="checkmark" label="Save property" disabled={work.busy||!address.trim()||!postcode.trim()||!!streetOnly&&address.trim()===streetOnly} onPress={()=>work.run(async()=>{const values={addressLine1:address.trim(),addressLine2:address2.trim()||null,postcode:ukPostcode(postcode)??postcode.trim(),city,propertyType:propertyType.trim()||null,furnishing:furnishing.trim()||null,landlordName:landlord.trim()||null,landlordEmail:landlordEmail.trim()||null,tenantName:tenant.trim()||null,tenantEmail:tenantEmail.trim()||null,bedrooms:Number(beds),bathrooms:Number(baths),otherRooms:d?.property.otherRooms??0};if(!Number.isInteger(values.bedrooms)||!Number.isInteger(values.bathrooms)||values.bedrooms<0||values.bathrooms<0||values.bedrooms>30||values.bathrooms>30)throw Error("Enter valid room counts.");if(id==="new"){const p=await client.properties.create(values);await cache.invalidateQueries();router.replace({pathname:"/property",params:{id:p.id,...(startReport==="1"?{startReport:"1"}:{})}});setEdit(false);}else{await client.properties.update({id,...values});await cache.invalidateQueries();setEdit(false);}})}/></Panel>:d&&<>

 {tenancyMessage&&<Line muted>{tenancyMessage}</Line>}
 {start&&!d.property.archived?<Panel><Section title="Start a report" detail="Select the report type."/><PhotoStorageAdvice/>
 <Section title="Tenancy" detail={selected?"Selected: "+tenancyLabel(selected):tenancyId===null?"No tenancy selected for this report.":"Select an existing tenancy, use saved tenant details, or add a new tenancy."}/>
 {tenancies.map(t=><Action key={t.id} kind={tenancyId===t.id?"primary":"secondary"} icon={tenancyId===t.id?"checkmark-circle":"people-outline"} label={tenancyLabel(t)} onPress={()=>{selectTenancy(t.id);S(undefined);}}/>)}
 <Action kind={tenancyId===null?"primary":"secondary"} icon={tenancyId===null?"checkmark-circle":"document-outline"} label="No tenancy for this report" onPress={()=>{selectTenancy(null);S(undefined);}}/>
 {!d.property.archived&&<>{(d.property.tenantName||d.property.tenantEmail)&&<Action kind="secondary" icon="person-outline" label="Use saved tenant details" disabled={work.busy} onPress={()=>openTenancy("saved")}/>}<Action kind="quiet" icon="add" label="Add new tenancy" disabled={work.busy} onPress={()=>openTenancy("new")}/></>}
<Choices values={permitted} value={kind} onChange={v=>{K(v);S(undefined);}}/><Section title="Tenant present?"/><Choices values={["yes","no"] as const} value={present} onChange={Present}/>{kind==="check_out"&&<><Line muted>Previous inventory or check-in (optional)</Line>{d.reports.filter(r=>(r.type==="check_in"||r.type==="inventory_only")&&(!r.tenancyId||r.tenancyId===tenancyId)).map(r=><Action key={r.id} kind={base===r.id?"primary":"secondary"} icon={base===r.id?"checkmark-circle":"document-outline"} label={(r.reference??"Check-in")+" · "+new Date(r.inspectionDate).toLocaleDateString("en-GB")} onPress={()=>S(base===r.id?undefined:r.id)}/>)}</>}<Action label={work.busy?"Creating…":kind?"Create "+reportType(kind):"Create report"} kind="primary" disabled={work.busy||!me.data||!kind||!permitted.includes(kind)||!present||tenancyId===undefined||!!addTenancy} icon="arrow-forward" onPress={create}/></Panel>:<>
 <Panel>{d.property.frontPhotoUrl&&<Image source={{uri:d.property.frontPhotoUrl}} style={{height:180,width:"100%",borderRadius:4}}/>}<View style={{flexDirection:"row",alignItems:"center",gap:12}}><View style={{flex:1,gap:5}}><Text style={{fontSize:17,fontWeight:"700",color:c.foreground}}>Property overview</Text><Line muted>{d.property.bedrooms} bedrooms · {d.property.bathrooms} bathrooms</Line></View><Action kind="quiet" icon="create-outline" label="Edit property" disabled={work.busy} onPress={beginEdit}/></View><Line muted>{[d.property.propertyType,d.property.furnishing].filter(Boolean).join(" · ")}</Line>{(d.property.landlordName||d.property.landlordEmail)&&<><Section title="Landlord / agency"/><Line>{d.property.landlordName??""}</Line>{!!d.property.landlordEmail&&<Line muted>{d.property.landlordEmail}</Line>}</>}{(d.property.tenantName||d.property.tenantEmail)&&<><Section title="Tenant"/><Line>{d.property.tenantName??""}</Line>{!!d.property.tenantEmail&&<Line muted>{d.property.tenantEmail}</Line>}</>}<Action kind="quiet" icon="camera-outline" label="Cover photograph" onPress={()=>router.push({pathname:"/capture",params:{propertyId:id}})}/></Panel>
 {d.property.archived?<Panel><Section title="Archived property" detail="Your reports, photos and tenancies are still available. Restore this property to start a new report."/><Action kind="secondary" icon="arrow-undo-outline" label="Restore property" disabled={work.busy} onPress={toggleArchive}/></Panel>:<Action kind="primary" icon="add" label="Start a report" onPress={()=>startFor()}/>}
 {!d.property.archived&&<Action kind="secondary" icon="cloud-offline-outline" label="Prepare property for offline reports" onPress={()=>router.push({pathname:"/offline",params:{prepareProperty:id}})}/> }
 <Section title="Tenancies" detail="Group inspections for the same tenants under one tenancy."/>
 {!d.property.archived&&<>{(d.property.tenantName||d.property.tenantEmail)&&<Action kind="secondary" icon="person-outline" label="Use saved tenant details" disabled={work.busy} onPress={()=>openTenancy("saved")}/>}<Action kind="secondary" icon="people-outline" label="Add new tenancy" disabled={work.busy} onPress={()=>openTenancy("new")}/></>}
 {tenancies.map(t=>{const linked=d.reports.filter(r=>r.tenancyId===t.id);return <Panel key={t.id}>
   <Section title={tenancyLabel(t)} detail={linked.length+" reports"}/>
   {!d.property.archived&&<Action kind="quiet" icon="add" label="Start a report for this tenancy" onPress={()=>startFor(t.id)}/>}
   {linked.map(reportRow)}
 </Panel>;})}
 <Section title={tenancies.length?"Reports not linked to a tenancy":"Inspection history"}/>
 {d.reports.filter(r=>!r.tenancyId).map(reportRow)}
 {!d.reports.length&&<Panel><Line muted>No reports yet.</Line></Panel>}
 <PropertyReportArchive reports={d.archivedReports} open={open}/>
 <Section title="Upcoming inspections"/>{d.upcoming.map(r=><Panel key={r.id}><Line>{reportType(r.type)}</Line><Line muted>{new Date(r.scheduledFor).toLocaleString("en-GB")}</Line></Panel>)}{!d.upcoming.length&&<Line muted>No upcoming inspections.</Line>}
 {(!d.property.archived||d.canDeleteEmpty===true)&&<Panel><Section title="Manage property" detail={d.property.archived?undefined:"Archive this property without removing its history."}/>{!d.property.archived&&<Action kind="quiet" icon="archive-outline" label="Archive property" disabled={work.busy} onPress={toggleArchive}/>}
 {d.canDeleteEmpty===true&&<Action kind="danger" icon="trash-outline" label="Delete property" disabled={work.busy} onPress={deleteEmpty}/>}</Panel>}
 </>}</>}
 </Screen>;
}

