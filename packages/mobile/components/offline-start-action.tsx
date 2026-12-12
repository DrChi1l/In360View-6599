import {Alert} from "react-native";
import {useRouter} from "expo-router";
import {Action} from "@/components/mobile-ui";
import {confirmOfflineStart} from "@/lib/offline-start";

export function OfflineStartAction({propertyId,disabled=false}:{propertyId?:string;disabled?:boolean}){
 const router=useRouter();
 return <Action label="Offline" icon="cloud-offline-outline" kind="secondary" disabled={disabled}
  onPress={()=>confirmOfflineStart(Alert.alert,params=>router.push({pathname:"/offline",params}),propertyId)}/>;
}
