import {useState} from "react";
import {OfflineStartAction} from "@/components/offline-start-action";
import {useRouter} from "expo-router";
import {UkPostcodePicker} from "@/components/uk-postcode-picker";
import {Action,Panel,Screen} from "@/components/mobile-ui";
import {ukPostcode} from "../../web/src/api/lib/uk-postcode";

export default function ReportProperty(){
 const router=useRouter(),[postcode,P]=useState("");
 const full=ukPostcode(postcode);
 return <Screen title="New inspection" subtitle="Choose a property first" topAction={<OfflineStartAction/>}>
  <Action kind="quiet" icon="chevron-back" label="Back to properties" onPress={()=>router.navigate("/(tabs)/explore")}/>
  <Panel>
   <UkPostcodePicker value={postcode} onChange={P}
    onSaved={row=>router.push({pathname:"/property",params:{id:row.id,startReport:"1"}})}/>
   <Action icon="add-outline" label="Add property" onPress={()=>router.push({pathname:"/property",params:{id:"new",startReport:"1",...(full?{postcode:full}:{})}})}/>
   <Action kind="secondary" label="Browse saved properties" onPress={()=>router.navigate("/(tabs)/explore")}/>
  </Panel>
 </Screen>;
}
