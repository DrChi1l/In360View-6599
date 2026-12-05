import {useLanguage} from "@/lib/language";
import {useRouter} from "expo-router";
import {useState} from "react";
import {Text,Image,View,Pressable} from "react-native";
import {FocusInput} from "@/components/keyboard-scroll";
import {Ionicons} from "@expo/vector-icons";
import {useQuery} from "@tanstack/react-query";
import {useColors} from "@/hooks/use-colors";
import {orpc} from "@/lib/api";
import {Screen,Line,ListCard,QueryState,brand} from "@/components/mobile-ui";
export default function Properties(){
 const {t}=useLanguage();const router=useRouter();const c=useColors();const [search,setSearch]=useState("");
 const q=useQuery(orpc.properties.list.queryOptions({input:{includeArchived:false,limit:100}}));
 const rows=q.data?.filter(p=>[p.addressLine1,p.addressLine2,p.postcode,p.city,p.reference,p.tenantName].filter(Boolean).join(" ").toLowerCase().includes(search.toLowerCase().trim()));
 const add=()=>router.push({pathname:"/property",params:{id:"new"}});
 return <Screen title={t("Properties")} subtitle={t("Manage your property portfolio")} refreshing={q.isRefetching} onRefresh={()=>void q.refetch()} header={<View style={{flexDirection:"row",alignItems:"center",backgroundColor:c.background,borderWidth:1,borderColor:c.border,borderRadius:3,paddingHorizontal:10,gap:10,marginTop:6}}><Ionicons name="search-outline" color={c.mutedForeground} size={21}/><FocusInput accessibilityLabel={t("Search properties")} placeholder={t("Address, postcode, tenant")} placeholderTextColor={c.mutedForeground} value={search} onChangeText={setSearch} style={{color:c.foreground,flex:1,minHeight:44,fontSize:14}}/>{!!search&&<Pressable accessibilityLabel={t("Clear search")} onPress={()=>setSearch("")}><Ionicons name="close-circle" size={20} color={c.mutedForeground}/></Pressable>}</View>}>
 <View style={{flexDirection:"row",justifyContent:"space-between",alignItems:"center",marginBottom:2}}><Text style={{color:c.mutedForeground,fontSize:12,fontWeight:"600"}}>{rows?.length??0} {t("properties")}</Text><Pressable accessibilityRole="button" onPress={add} style={{backgroundColor:c.primary,borderRadius:3,paddingHorizontal:13,minHeight:42,flexDirection:"row",alignItems:"center",gap:5}}><Ionicons name="add" color={c.primaryForeground} size={21}/><Text style={{color:c.primaryForeground,fontWeight:"600"}}>{t("Add property")}</Text></Pressable></View>
 <QueryState loading={q.isPending} error={q.isError} retry={()=>void q.refetch()}/>
 {rows?.map(p=><ListCard key={p.id} label={t("Open")+" "+p.addressLine1} onPress={()=>router.push({pathname:"/property",params:{id:p.id}})}><View style={{flexDirection:"row",alignItems:"center",gap:8}}>{p.frontPhotoThumbUrl?<Image source={{uri:p.frontPhotoThumbUrl}} style={{width:48,height:50,borderRadius:3,backgroundColor:c.accent}}/>:<View style={{width:48,height:50,borderRadius:3,backgroundColor:c.accent,alignItems:"center",justifyContent:"center"}}><Ionicons name="home-outline" size={20} color={c.primary}/></View>}<View style={{flex:1,gap:4}}><Text style={{color:c.foreground,fontSize:14,fontWeight:"700",letterSpacing:-.25}}>{p.addressLine1}</Text><Text style={{color:c.mutedForeground,fontSize:12}}>{[p.city,p.postcode].filter(v=>v&&v!=="—").join(" · ")||t("Postcode unavailable")}</Text><Text numberOfLines={2} style={{color:c.mutedForeground,fontSize:12}}>{p.reportCount} {p.reportCount===1?t("report"):t("reports")}{p.tenantName?" · "+t("Tenant")+": "+p.tenantName:""}</Text></View><Ionicons name="chevron-forward" color={c.mutedForeground} size={19}/></View></ListCard>)}
 {rows?.length===0&&<Line muted>{t("No matching properties.")}</Line>}
 </Screen>;
}
