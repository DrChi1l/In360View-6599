import {useEffect,useState} from "react";
import {BackHandler} from "react-native";
import {client} from "@/lib/api";
import {savedTenantFields,tenancyInput} from "@/lib/tenancy-form";
import {Field,useWork} from "@/components/editor-ui";
import {Action,Line,Panel,Screen,Section} from "@/components/mobile-ui";

export type SavedTenancy=Awaited<ReturnType<typeof client.properties.createTenancy>>;
export function TenancyForm({propertyId,propertyLabel,savedTenantName,savedTenantEmail,onCancel,onSaved}:{propertyId:string;propertyLabel:string;savedTenantName:string|null;savedTenantEmail:string|null;onCancel:()=>void;onSaved:(result:SavedTenancy)=>void}){
 const initial=savedTenantFields(savedTenantName,savedTenantEmail);
 const [names,setNames]=useState(initial.names),[email,setEmail]=useState(initial.email),[date,setDate]=useState("");
 const work=useWork();
 useEffect(()=>{
  const subscription=BackHandler.addEventListener("hardwareBackPress",()=>{if(!work.busy)onCancel();return true;});
  return ()=>subscription.remove();
 },[onCancel,work.busy]);
 const save=()=>work.run(async()=>{
  const result=await client.properties.createTenancy(tenancyInput(propertyId,names,email,date));
  onSaved(result);
 });
 return <Screen compact title="Add tenancy" subtitle={propertyLabel}>
  <Action kind="quiet" icon="chevron-back" label="Back" onPress={onCancel} disabled={work.busy}/>
  <Panel>
   <Section title="Tenant details" detail="Enter one full name per line. We reuse matching tenancies at this property unless a different start date is supplied."/>
   {(initial.names||initial.email)&&<Line muted>Tenant details are filled from this property. Review or change them for a different tenancy.</Line>}
   <Field label="Tenant names" value={names} onChange={setNames} multiline clearable/>
   <Field label="Tenant email (optional)" value={email} onChange={setEmail} clearable/>
   <Field label="Start date (optional, DD/MM/YYYY)" value={date} onChange={setDate}/>
   {work.error&&<Line>{work.error}</Line>}
   <Action label={work.busy?"Saving…":"Save tenancy"} icon="checkmark" disabled={work.busy||!names.trim()} onPress={save}/>
   <Action label="Cancel" kind="quiet" disabled={work.busy} onPress={onCancel}/>
  </Panel>
 </Screen>;
}
