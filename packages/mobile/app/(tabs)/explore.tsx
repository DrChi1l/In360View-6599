import {useLanguage} from "@/lib/language";
import {useLocalSearchParams,useRouter} from "expo-router";
import {useEffect,useState} from "react";
import {Text,Image,View,Pressable} from "react-native";
import {FocusInput} from "@/components/keyboard-scroll";
import {Ionicons} from "@expo/vector-icons";
import {useQuery} from "@tanstack/react-query";
import {useColors} from "@/hooks/use-colors";
import {orpc} from "@/lib/api";
import {propertiesOptions} from "@/lib/workspace-warmup";
import {Screen,Line,ListCard,QueryState} from "@/components/mobile-ui";
export default function Properties(){
 const {t}=useLanguage();const router=useRouter();const c=useColors();const [search,setSearch]=useState("");
 const params=useLocalSearchParams<{archived?:string}>();
 const archived=params.archived==="1";
 const [archiveSearch,setArchiveSearch]=useState("");
 useEffect(()=>{const timer=setTimeout(()=>setArchiveSearch(search.trim()),240);return()=>clearTimeout(timer);},[search]);
 const q=useQuery(archived?orpc.properties.list.queryOptions({input:{archivedOnly:true,includeArchived:true,limit:100,search:archiveSearch||undefined}}):propertiesOptions());
 const rows=archived?q.data:q.data?.filter(p=>[p.addressLine1,p.addressLine2,p.postcode,p.city,p.reference,p.tenantName].filter(Boolean).join(" ").toLowerCase().includes(search.toLowerCase().trim()));
 const add=()=>router.push({pathname:"/property",params:{id:"new"}});
 return <Screen title={t(archived?"Archived properties":"Properties")} subtitle={t(archived?"Open a property to see its records or restore it.":"Manage your property portfolio")} refreshing={q.isRefetching} onRefresh={()=>void q.refetch()} header={<View style={{flexDirection:"row",alignItems:"center",backgroundColor:c.background,borderWidth:1,borderColor:c.border,borderRadius:11,paddingHorizontal:12,gap:9,marginTop:4}}><Ionicons name="search-outline" color={c.mutedForeground} size={21}/><FocusInput accessibilityLabel={t("Search properties")} placeholder={t("Address, postcode, tenant")} placeholderTextColor={c.mutedForeground} value={search} onChangeText={setSearch} style={{color:c.foreground,flex:1,minHeight:44,fontSize:14}}/>{!!search&&<Pressable accessibilityLabel={t("Clear search")} onPress={()=>setSearch("")}><Ionicons name="close-circle" size={20} color={c.mutedForeground}/></Pressable>}</View>}>
 <View style={{flexDirection:"row",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:6,marginBottom:2}}>
  <Text accessibilityLiveRegion="polite" style={{color:c.mutedForeground,fontSize:12,fontWeight:"600"}}>{rows?.length??0} {t("properties")}</Text>
  <View style={{flexDirection:"row",alignItems:"center",gap:6}}>
   <Pressable accessibilityRole="button" onPress={()=>{setSearch("");setArchiveSearch("");router.setParams({archived:archived?"0":"1"});}} style={{paddingHorizontal:7,minHeight:44,justifyContent:"center"}}>
    <Text style={{color:c.primary,fontSize:13,fontWeight:"600"}}>{t(archived?"Active properties":"Archived")}</Text>
   </Pressable>
   {!archived&&<Pressable accessibilityRole="button" onPress={add} style={{backgroundColor:c.primary,borderRadius:10,paddingHorizontal:13,minHeight:44,flexDirection:"row",alignItems:"center",gap:5}}><Ionicons name="add" color={c.primaryForeground} size={21}/><Text style={{color:c.primaryForeground,fontWeight:"600"}}>{t("Add property")}</Text></Pressable>}
  </View>
 </View>
 <QueryState loading={q.isPending} error={q.isError} retry={()=>void q.refetch()}/>
 {rows?.map(p=><ListCard key={p.id} label={t("Open")+" "+p.addressLine1} onPress={()=>router.push({pathname:"/property",params:{id:p.id}})}><View style={{flexDirection:"row",alignItems:"center",gap:12}}>{p.frontPhotoThumbUrl?<Image source={{uri:p.frontPhotoThumbUrl}} style={{width:52,height:52,borderRadius:10,backgroundColor:c.accent}}/>:<View style={{width:52,height:52,borderRadius:10,backgroundColor:c.accent,alignItems:"center",justifyContent:"center"}}><Ionicons name="home-outline" size={20} color={c.primary}/></View>}<View style={{flex:1,gap:4}}><Text style={{color:c.foreground,fontSize:15,fontWeight:"700",letterSpacing:-.22}}>{p.addressLine1}</Text><Text style={{color:c.mutedForeground,fontSize:12}}>{[p.city,p.postcode].filter(v=>v&&v!=="—").join(" · ")||t("Postcode unavailable")}</Text><Text numberOfLines={2} style={{color:c.mutedForeground,fontSize:12}}>{p.reportCount} {p.reportCount===1?t("report"):t("reports")}</Text></View><Ionicons name="chevron-forward" color={c.mutedForeground} size={19}/></View></ListCard>)}
 {rows?.length===0&&<Line muted>{t("No matching properties.")}</Line>}
 </Screen>;
}
