import {useLanguage} from "@/lib/language";
import {useRef,useState} from "react";
import {Alert,Linking,View,PanResponder,Image,Share} from "react-native";
import Svg,{Path} from "react-native-svg";
import {captureRef} from "react-native-view-shot";
import {useLocalSearchParams,useRouter} from "expo-router";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {File,Paths} from "expo-file-system";
import * as Sharing from "expo-sharing";
import {client,orpc} from "@/lib/api";
import {hasLocalReportPreview,openLocalReportPreview} from "@/lib/report-preview";
import {ReportExportLoader} from "@/components/report-export-loader";
import {ClientDirectory} from "@/components/client-directory";
import {mayPublish,recipientEmails,type Recipient} from "@/lib/client-delivery";
import {Screen,Panel,Line,Action,QueryState,Section,StatusChip} from "@/components/mobile-ui";
import {Field,Choices,useWork} from "@/components/editor-ui";
const roles=["clerk","tenant"] as const;type Role=typeof roles[number];
const declaration="I confirm that I have reviewed this inspection and am signing it in my stated capacity.";
export default function Delivery(){
 const {t,language}=useLanguage();
 const {id,tenant}=useLocalSearchParams<{id:string;tenant?:string}>();const router=useRouter(),cache=useQueryClient();
 const q=useQuery({queryKey:["inspection",id],queryFn:()=>client.reports.get({id}),staleTime:0});const d=q.data;
 const me=useQuery(orpc.account.me.queryOptions());const canPublish=mayPublish(me.data,d?.report.userId);
 const publications=useQuery(orpc.documents.publications.queryOptions({input:{reportId:id},enabled:canPublish,staleTime:0}));
 const history=useQuery(orpc.documents.deliveryHistory.queryOptions({input:{reportId:id},enabled:canPublish,staleTime:0}));
 const directory=useQuery(orpc.documents.clients.queryOptions({enabled:canPublish,staleTime:0}));
 const review=useQuery({queryKey:["mobile-tenant-review",id],queryFn:()=>client.tenantReport.staffReview({reportId:id}),enabled:!!d&&d.report.type!=="mid_term"&&d.report.type!=="inventory_only",staleTime:0});
 const work=useWork();const [exportLabel,setExportLabel]=useState("");const [name,N]=useState("");const [role,R]=useState<Role|null>(tenant==="1"?"tenant":"clerk");const [email,E]=useState("");
 const [recipient,T]=useState("");const [message,M]=useState("");const [subject,S]=useState("");const [selected,select]=useState<Recipient|null>(null);const [choose,showChoose]=useState(false);const [paths,P]=useState<string[]>([]);const strokes=useRef<string[]>([]);const pad=useRef<View>(null);
 const [accepted,A]=useState(false);const [drawing,Draw]=useState(false);const [notice,B]=useState("");const [invite,I]=useState("");const [link,L]=useState("");const [comments,C]=useState<Record<string,string>>({});
 const clear=()=>{strokes.current=[];P([]);A(false);};
 const refresh=async()=>{await q.refetch();if(d?.report.type!=="inventory_only"&&d?.report.type!=="mid_term")await review.refetch();void cache.invalidateQueries({refetchType:"none"});};
 const pan=useRef(PanResponder.create({onStartShouldSetPanResponder:()=>true,onMoveShouldSetPanResponder:()=>true,onPanResponderGrant:e=>{Draw(true);const {locationX:x,locationY:y}=e.nativeEvent;strokes.current=[...strokes.current,"M "+x+" "+y+" l 0.1 0"];P([...strokes.current]);},onPanResponderMove:e=>{const {locationX:x,locationY:y}=e.nativeEvent;const a=[...strokes.current];a[a.length-1]+=" L "+x+" "+y;strokes.current=a;P(a);},onPanResponderRelease:()=>Draw(false),onPanResponderTerminate:()=>Draw(false),onPanResponderTerminationRequest:()=>false})).current;
 const standalone=d?.report.type==="inventory_only";
 const mid=d?.report.type==="mid_term",locked=!!d?.report.lockedAt,complete=d?.report.status!=="draft",hasClerk=!!d?.signatures.some(s=>s.signerRole==="clerk"),hasTenant=!!d?.signatures.some(s=>s.signerRole==="tenant");
 const rv=review.data,submitted=rv?.status==="submitted"?rv:null;
 const remote=!mid&&!standalone&&!!rv,reviewReady=!!submitted&&submitted.groups.every(g=>g.history.length>0);
 const effectiveRole=standalone?"clerk":mid?"tenant":role;
 const canSign=!!d&&!locked&&(mid?d.report.tenantPresent:complete)&&(!remote||effectiveRole!=="tenant");
 const finalReady=!!d&&complete&&(mid?true:locked&&hasClerk&&(standalone||hasTenant))&&(!remote||!!submitted?.finalisedAt);
 const copyReady=!!d&&!mid&&!standalone&&complete&&hasClerk&&!hasTenant&&!submitted;
 const reviewKnown=!!mid||standalone||review.isSuccess;
 const pdfUrl=async(download=false)=>{
  const result=submitted&&!submitted.finalisedAt?await client.tenantReport.reviewedPdf({reportId:id}):await client.documents.generate({reportId:id});
  return download?result.downloadUrl??result.url:result.url;
 };
 const preparePdf=async<T,>(label:string,run:()=>Promise<T>)=>{
  setExportLabel(label);B("");
  try{return await run();}
  catch(e){if(e instanceof Error&&/504|timed? ?out|network request failed|unexpected error|failed to fetch/i.test(e.message))throw Error("The PDF could not be prepared. Reopen the report to check its status, then try again. You do not need to sign again.");throw e;}
  finally{setExportLabel("");}
 };
 const saveAudit=()=>void work.run(async()=>{
  if(!await Sharing.isAvailableAsync())throw Error("File sharing is not available on this device.");
  const {filename,base64}=await client.reportAudit.download({reportId:id});
  const file=new File(Paths.cache,Date.now()+"-"+filename);
  try{file.create();file.write(base64,{encoding:"base64"});await Sharing.shareAsync(file.uri,{mimeType:"application/pdf",UTI:"com.adobe.pdf",dialogTitle:"Save inspection audit trail"});}
  finally{try{if(file.exists)file.delete();}catch{}}
 });
 const preview=()=>void work.run(async()=>{
  const file=hasLocalReportPreview?new File(Paths.cache,"In360View-preview-"+Date.now()+".pdf"):null;
  try{
   if(file){
    const downloaded=await preparePdf("Preparing PDF preview…",async()=>File.downloadFileAsync(await pdfUrl(),file));
    await openLocalReportPreview(downloaded.uri);
   } else {
    const url=await preparePdf("Preparing PDF preview…",()=>pdfUrl());
    await Linking.openURL(url);
   }
   B("PDF ready.");
  }catch(error){
   const message=error instanceof Error?error.message:"Try Download / share PDF instead.";
   const safeMessage=/https?:\/\//i.test(message)?"The PDF did not open. Try Download / share PDF instead.":message;
   Alert.alert("PDF preview didn’t open",safeMessage);
   throw Error(safeMessage);
  }finally{
   if(file)try{if(file.exists)file.delete();}catch{}
  }
 });
 const sharePdf=()=>void work.run(async()=>{
  if(!await Sharing.isAvailableAsync())throw Error("File sharing is unavailable. Use Preview PDF instead.");
  const file=new File(Paths.cache,"In360View-"+Date.now()+".pdf");
  try{
   const downloaded=await preparePdf("Preparing PDF download…",async()=>File.downloadFileAsync(await pdfUrl(true),file));
   await Sharing.shareAsync(downloaded.uri,{mimeType:"application/pdf",UTI:"com.adobe.pdf",dialogTitle:"Share inspection PDF"});
   B("PDF ready to share.");
  }finally{try{if(file.exists)file.delete();}catch{}}
 });
 const refreshDistribution=async()=>{if(canPublish)await Promise.all([publications.refetch(),history.refetch()]);};
 const publish=()=>{if(!selected||!locked||!canPublish)return;Alert.alert("Publish final PDF?","Make the final report available in "+(selected.companyName||selected.name)+"’s account?",[{text:"Cancel",style:"cancel"},{text:"Publish",onPress:()=>void work.run(async()=>{B("");await client.documents.publish({reportId:id,clientId:selected.id});B("Report published to "+(selected.companyName||selected.name)+".");await refreshDistribution();})}]);};
 const revoke=(clientId:string)=>Alert.alert("Revoke publication?","Remove portal access to this report. Previously downloaded or emailed copies cannot be recalled.",[{text:"Cancel",style:"cancel"},{text:"Revoke",style:"destructive",onPress:()=>void work.run(async()=>{await client.documents.revokePublication({reportId:id,clientId});B("Publication revoked.");await refreshDistribution();})}]);
 const send=(mode:"final"|"clerk_copy")=>{const to=recipientEmails(recipient);if(!to){Alert.alert("Recipient required","Enter one to five valid email addresses.");return;}Alert.alert(mode==="clerk_copy"?"Send clerk-signed copy?":"Send report?",mode==="clerk_copy"?"The tenant has not signed. The copy will explicitly state that no tenant agreement is recorded. Send to "+to.join(", ")+"?":"Send PDF to "+to.join(", ")+"?",[{text:"Cancel",style:"cancel"},{text:"Send",onPress:()=>void work.run(async()=>{B("");const r=await client.documents.email({reportId:id,to,message,subject:subject.trim()||undefined,mode});B("Email accepted by the server for delivery"+(r.providerId?". Reference: "+r.providerId:".") );await q.refetch();await refreshDistribution();})}]);};
 const redraft=()=>Alert.alert("Re-draft report?","Create a separate editable copy with no signatures. The original stays on record. Nothing will be sent.",[
  {text:"Cancel",style:"cancel"},
  {text:"Create unsigned draft",onPress:()=>void work.run(async()=>{
   setExportLabel("Creating unsigned draft…");B("");let revision;
   try{revision=await client.reports.redraft({id});}
   catch(error){B("");Alert.alert("Re-draft didn’t finish",error instanceof Error?error.message:"The original remains unchanged. Try again.");throw error;}finally{setExportLabel("");}
   void cache.invalidateQueries({refetchType:"none"});
   router.replace({pathname:"/inspection",params:{id:revision.id}});
  })},
 ]);
 const lock=()=>Alert.alert(mid?"Lock completed inspection?":standalone?"Finalise inventory only?":"Finalise signed inventory?",mid?"No signature is required. This makes the inspection read-only.":standalone?"The clerk has signed. This locks the standalone inventory without implying tenant agreement.":"Both parties have signed. This makes the inspection read-only.",[{text:"Cancel",style:"cancel"},{text:"Finalise",onPress:()=>void work.run(async()=>{await preparePdf("Finalising report…",async()=>{if(submitted&&!mid)await client.tenantReport.finaliseReview({reportId:id,shareId:submitted.shareId});else await client.signatures.finalise({reportId:id});await refresh();});B("Report finalised.");})}]);
 return <View style={{flex:1}}><View style={{flex:1}} accessibilityElementsHidden={!!exportLabel} importantForAccessibility={exportLabel?"no-hide-descendants":"auto"}><Screen compact scrollEnabled={!drawing&&!exportLabel} title={mid?"Preview & delivery":"Signatures & delivery"}><Action kind="quiet" icon="chevron-back" label="Back to inspection" onPress={()=>router.back()}/><QueryState loading={q.isPending} error={q.isError} retry={()=>void q.refetch()}/>{work.error&&<Line>{work.error}</Line>}{notice&&<Line>{notice}</Line>}{d&&<>
 <Panel><StatusChip status={d.report.status}/><Line>{standalone?"Inventory only — no tenant check-in or tenant signature required. "+(hasClerk?"Clerk signed.":"Clerk signature outstanding."):mid?"Mid-term inspection — signatures are optional.":(hasClerk?"Clerk signed":"Clerk signature outstanding")+" · "+(hasTenant?"Tenant signed":"Tenant signature outstanding")}</Line>{mid&&<Line muted>{d.report.tenantPresent?"Tenant present — optional signature below.":"Tenant not present — no signature required."}</Line>}{!complete&&<><Line muted>Complete the inspection before sending. PDF preview is available at any stage.</Line><Action label="Mark inspection complete" disabled={work.busy} onPress={()=>Alert.alert("Complete inspection?","Confirm that all inspection observations have been saved.",[{text:"Cancel",style:"cancel"},{text:"Complete",onPress:()=>void work.run(async()=>{await client.reports.complete({id});await refresh();})}])}/></>}</Panel>
 {(!mid||d.report.tenantPresent||d.signatures.length>0)&&<><Section title={mid?"Optional tenant signature":"01   Signatures"}/>{d.signatures.map(s=><Panel key={s.id}><Line>{s.signerName} · {s.signerRole}</Line><Image source={{uri:s.url}} style={{height:55,width:"100%",backgroundColor:"white"}} resizeMode="contain"/><Line muted>{new Date(s.signedAt).toLocaleString(language==="ro"?"ro-RO":language==="es"?"es-ES":"en-GB")}</Line></Panel>)}{!mid&&!standalone&&!locked&&complete&&<Choices values={roles} value={role} onChange={v=>{R(v);N("");E("");clear();}}/>}{canSign&&<Panel><Line>{mid?"Optional signature from the tenant present at the inspection.":effectiveRole==="tenant"?"Tenant signature":"Clerk signature"}</Line><Field label="Signer's full name" value={name} onChange={N}/><Field label="Signer email (optional)" value={email} onChange={E}/><Line>{mid?"I confirm I was present at this inspection. This does not constitute agreement with all observations.":declaration}</Line><Action label={accepted?"Declaration accepted ✓":"Accept declaration"} onPress={()=>A(!accepted)}/><View ref={pad} collapsable={false} style={{height:190,backgroundColor:"white",borderColor:"#aaa",borderWidth:1}} {...pan.panHandlers}><Svg width="100%" height="100%" pointerEvents="none">{paths.map((p,i)=><Path key={i} d={p} fill="none" stroke="#101820" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"/>)}</Svg></View><Action kind="quiet" label="Clear signature" onPress={clear}/><Action label="Save signature" disabled={work.busy||!accepted||!name.trim()||!effectiveRole||!paths.some(p=>p.includes(" L "))} onPress={()=>void work.run(async()=>{if(!pad.current||!effectiveRole)return;const imageBase64=await captureRef(pad.current,{format:"png",result:"base64"});await client.signatures.create({reportId:id,signerName:name.trim(),signerRole:effectiveRole,signerEmail:email.trim()||null,statement:mid?"I confirm I was present at this inspection. This does not constitute agreement with all observations.":declaration,imageBase64});clear();N("");E("");await refresh();})}/>{mid&&<Line muted>{t("Skip this section if the tenant does not wish to sign.")}</Line>}</Panel>}</>}
 {!mid&&!standalone&&<><Section title="Tenant review link"/>{review.isError&&<Action label="Retry tenant review status" onPress={()=>void review.refetch()}/>} {!locked&&complete&&!hasTenant&&reviewKnown&&<Panel><Field label="Tenant email" value={invite} onChange={I}/>{rv?.status==="open"&&<Line muted>{t("Tenant review awaiting response.")}</Line>}<Action label="Send tenant signing link" disabled={work.busy||!invite.trim()} onPress={()=>void work.run(async()=>{const r=await client.tenantReport.publish({reportId:id,email:invite.trim()});L(r.url);B(r.emailed?"Signing link accepted for delivery.":r.emailError??"Signing link created.");await review.refetch();})}/>{!!link&&<Action label="Share private signing link" onPress={()=>void Share.share({message:link})}/>}</Panel>}
 {submitted&&<Panel><Line>Tenant response submitted: {submitted.name}</Line>{submitted.groups.map(g=><Panel key={g.key}><Line>{g.label}</Line>{g.comments.map((c,i)=><Line key={i}>{c}</Line>)}{g.photos.map(p=>p.url?<Image key={p.assetId} source={{uri:p.url}} style={{height:120,width:"100%"}} resizeMode="contain"/>:null)}{g.history.map((h,i)=><Line key={i} muted>{h.decision} · {h.comment}</Line>)}{!submitted.finalisedAt&&<><Field label="Review comment" value={comments[g.key]??""} onChange={v=>C(old=>({...old,[g.key]:v}))} multiline/><Action label="Accept observation" disabled={work.busy} onPress={()=>void work.run(async()=>{await client.tenantReport.decide({reportId:id,shareId:submitted.shareId,key:g.key,decision:"accepted",comment:comments[g.key]??""});await review.refetch();})}/><Action kind="secondary" label="Do not accept" disabled={work.busy||!comments[g.key]?.trim()} onPress={()=>void work.run(async()=>{await client.tenantReport.decide({reportId:id,shareId:submitted.shareId,key:g.key,decision:"not_accepted",comment:comments[g.key]??""});await review.refetch();})}/></>}</Panel>)}</Panel>}</>}
 {d.revisionOf&&<Panel><Line muted>Revision of {d.revisionOf.reference??"the previous inspection"}. Its signatures do not carry over.</Line><Action kind="quiet" label="Open previous inspection" onPress={()=>router.push({pathname:"/inspection",params:{id:d.revisionOf!.id}})}/></Panel>}
 {d.canRedraft&&<Panel><Action kind="secondary" icon="copy-outline" label="Re-draft report" disabled={work.busy} onPress={redraft}/><Line muted>Edit a new unsigned copy. Send it again only when it’s ready.</Line></Panel>}
 <Section title="Report document"/><Panel><Action kind="primary" icon="document-outline" label="Generate & preview PDF" disabled={work.busy||!reviewKnown} onPress={preview}/><Action kind="secondary" icon="share-outline" label="Download / share PDF" disabled={work.busy||!reviewKnown} onPress={sharePdf}/><Line muted>{t("Preview is available before finalisation, including with only the clerk signature. Original photographs remain unchanged.")}</Line></Panel>
 {!locked&&complete&&reviewKnown&&(mid||hasClerk&&(standalone||hasTenant)&&(!remote||reviewReady))&&<Action icon="lock-closed-outline" label={mid?"Lock completed inspection (optional)":standalone?"Finalise inventory only":"Finalise both signatures"} disabled={work.busy} onPress={lock}/>}
 {canPublish&&<><Section title="Client distribution"/><Panel><Line muted>Publish a locked final report to an agency or landlord account. Email delivery below is independent.</Line><Action kind="secondary" icon="people-outline" label={selected?"Change client":"Choose designated client"} disabled={work.busy} onPress={()=>showChoose(v=>!v)}/>{selected&&<><Line>{selected.companyName||selected.name}</Line><Line muted>{selected.email}</Line></>}{choose&&<ClientDirectory selected={selected?.id} onSelect={c=>{select(c);T(c.email);showChoose(false);}}/>}<Action label={publications.data?.some(p=>p.clientId===selected?.id)?"Published to this client":"Publish final PDF"} disabled={work.busy||!locked||!reviewKnown||!selected||!publications.isSuccess||!!publications.data?.some(p=>p.clientId===selected?.id)} onPress={publish}/>{!locked&&<Line muted>{t("Finalise and lock the report before publishing.")}</Line>}<QueryState loading={publications.isPending} error={publications.isError} retry={()=>void publications.refetch()}/>{publications.data?.map(p=>{const c=directory.data?.find(x=>x.id===p.clientId);return <Panel key={p.clientId??"unknown"}><Line>Published to {c?.companyName||c?.name||"client account"}</Line><Line muted>{new Date(p.at).toLocaleString(language==="ro"?"ro-RO":language==="es"?"es-ES":"en-GB")}</Line>{p.clientId&&<Action kind="secondary" label="Revoke publication" disabled={work.busy} onPress={()=>revoke(p.clientId!)}/>}</Panel>})}</Panel></>}
 {me.data?.id===d.report.userId&&<><Section title="Audit trail"/><Panel><Line muted>Download a separate record of booking, signatures and sending activity. This does not change the inspection report.</Line><Action kind="secondary" icon="time-outline" label="Download audit trail" disabled={work.busy} onPress={saveAudit}/></Panel></>}
 <Section title="Email delivery"/><Panel><Field label="Recipient email(s)" value={recipient} onChange={T}/><Field label="Subject (optional)" value={subject} onChange={S}/><Field label="Message (optional)" value={message} onChange={M} multiline/>{d.property.landlordEmail&&<Action kind="quiet" label="Use landlord email" onPress={()=>T(d.property.landlordEmail!)}/>} {d.property.tenantEmail&&<Action kind="quiet" label="Use tenant email" onPress={()=>T(d.property.tenantEmail!)}/>}<Action label={mid?"Send inspection report":standalone?"Send final inventory report":"Send final signed report"} disabled={work.busy||!reviewKnown||!finalReady||!recipient.trim()} onPress={()=>send("final")}/>{!mid&&!standalone&&<Action kind="secondary" label="Send clerk-signed copy (tenant unsigned)" disabled={work.busy||!reviewKnown||!copyReady||!recipient.trim()} onPress={()=>send("clerk_copy")}/>}<Line muted>{standalone?"Complete, sign as the clerk and finalise before sending. No tenant agreement is required.":mid?"No signature is required to email a completed mid-term inspection.":copyReady?"You can serve the clerk-signed copy without locking the report or implying tenant agreement.":!finalReady?"Final delivery requires both signatures and finalisation.":"Both signatures recorded and report finalised."}</Line></Panel>
 {canPublish&&<><Section title="Delivery history"/><QueryState loading={history.isPending} error={history.isError} retry={()=>void history.refetch()}/>{history.data?.length===0&&<Line muted>{t("No deliveries recorded.")}</Line>}{history.data?.map(h=><Panel key={h.id}><Line>{h.action.replaceAll("_"," ")}</Line><Line muted>{directory.data?.find(c=>c.id===h.detail)?.name||h.detail}</Line><Line muted>{new Date(h.at).toLocaleString(language==="ro"?"ro-RO":language==="es"?"es-ES":"en-GB")}</Line></Panel>)}</>}
 </>}</Screen></View>{!!exportLabel&&<ReportExportLoader label={exportLabel}/>}</View>;
}
