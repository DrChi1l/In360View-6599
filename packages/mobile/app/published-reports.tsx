import {useCallback} from "react";
import {Linking} from "react-native";
import {useFocusEffect,useRouter} from "expo-router";
import {useQuery} from "@tanstack/react-query";
import {File,Paths} from "expo-file-system";
import * as Sharing from "expo-sharing";
import {client,orpc} from "@/lib/api";
import {isRecipientRole} from "@/lib/client-delivery";
import {Action,Line,Panel,QueryState,Screen,reportType} from "@/components/mobile-ui";
import {useWork} from "@/components/editor-ui";
export default function PublishedReports(){
 const router=useRouter(),work=useWork();
 const me=useQuery(orpc.account.me.queryOptions());const allowed=isRecipientRole(me.data?.role);
 const q=useQuery(orpc.documents.sharedReports.queryOptions({enabled:allowed,staleTime:0}));
 const refetch=q.refetch;useFocusEffect(useCallback(()=>{if(allowed)void refetch();},[allowed,refetch]));
 const open=(id:string)=>void work.run(async()=>{const {url}=await client.documents.sharedDownload({reportId:id});await Linking.openURL(url);});
 const share=(id:string)=>void work.run(async()=>{if(!await Sharing.isAvailableAsync())throw Error("File sharing is unavailable. Open the PDF instead.");const {url}=await client.documents.sharedDownload({reportId:id});const file=new File(Paths.cache,"In360View-"+Date.now()+".pdf");try{const downloaded=await File.downloadFileAsync(url,file);await Sharing.shareAsync(downloaded.uri,{mimeType:"application/pdf",UTI:"com.adobe.pdf",dialogTitle:"Save or share final report"});}finally{try{if(file.exists)file.delete();}catch{}}});
 return <Screen title="Published reports" subtitle="Finalised inspection documents" refreshing={q.isRefetching} onRefresh={()=>{if(allowed)void refetch();}}><Action kind="quiet" icon="chevron-back" label="Back" onPress={()=>router.back()}/><QueryState loading={me.isPending} error={me.isError} retry={()=>void me.refetch()}/>{me.isSuccess&&!allowed&&<Line>Published reports are available to agency and landlord accounts.</Line>}{allowed&&<><QueryState loading={q.isPending} error={q.isError} retry={()=>void refetch()}/>{work.error&&<Line>{work.error}</Line>}{q.data?.length===0&&<Panel><Line muted>No reports have been published to your account yet.</Line></Panel>}{q.data?.map(r=><Panel key={r.id}><Line>{r.addressLine1}, {r.postcode}</Line><Line muted>{reportType(r.type)} · {new Date(r.inspectionDate).toLocaleDateString("en-GB")} · {r.reference??""}</Line><Line muted>Published {new Date(r.publishedAt).toLocaleDateString("en-GB")}</Line><Action icon="document-outline" label="Open final PDF" disabled={work.busy} onPress={()=>open(r.id)}/><Action kind="secondary" icon="share-outline" label="Save / share final PDF" disabled={work.busy} onPress={()=>share(r.id)}/></Panel>)}</>}</Screen>;
}
