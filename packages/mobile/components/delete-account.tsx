import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Linking, View } from "react-native";
import { client } from "@/lib/api";
import { Action, Line, Panel, QueryState, Section } from "@/components/mobile-ui";
import { Field, useWork } from "@/components/editor-ui";
import { deletionNotice, deletionRetention, deletionTiming, appleDeletionNotice, appleManualRevocationUrl } from "../../web/src/shared/account-deletion";

export function DeleteAccount({userId}:{userId:string}) {
 const [confirmation,setConfirmation]=useState("");
 const query=useQuery({queryKey:["account-deletion-native",userId],queryFn:()=>client.accountDeletion.status(),retry:false,gcTime:0});
 const work=useWork();
 return <Panel>
  <Section title="Delete your In360View account"/>
  <Line>{deletionNotice}</Line><Line>{deletionRetention}</Line><Line>{deletionTiming}</Line><Line>{appleDeletionNotice}</Line>
  <QueryState loading={query.isPending} error={query.isError} retry={()=>void query.refetch()}/>
  {query.data?.request?<View accessibilityLiveRegion="polite"><Section title="Deletion requested"/><Line muted>Reference: {query.data.request.id}</Line></View>:
   query.data?.available?<><Field label="Type DELETE to confirm" value={confirmation} onChange={setConfirmation}/>
    {work.error&&<Line>{work.error}</Line>}
    <Action kind="danger" label={work.busy?"Submitting…":"Request account deletion"} disabled={work.busy||confirmation!=="DELETE"}
      onPress={()=>void work.run(async()=>{await client.accountDeletion.request({confirmation:"DELETE"});setConfirmation("");await query.refetch();})}/>
   </>:query.data&&<Line muted>Requests are temporarily unavailable. Please try again later.</Line>}
  <Action kind="quiet" label="Manage Sign in with Apple access" icon="open-outline" onPress={()=>void work.run(()=>Linking.openURL(appleManualRevocationUrl))}/>
  <Action kind="quiet" label="Open the deletion page on the web" icon="open-outline" onPress={()=>void work.run(()=>Linking.openURL("https://www.in360view.co.uk/delete-account"))}/>
 </Panel>;
}
