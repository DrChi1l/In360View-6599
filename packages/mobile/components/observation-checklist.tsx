import {useState} from "react";
import {View,Text,TextInput,Pressable} from "react-native";
import {Ionicons} from "@expo/vector-icons";
import {useColors} from "@/hooks/use-colors";

export function ObservationChecklist({options,selected,onChange}:{options:readonly string[];selected:readonly string[];onChange:(values:string[])=>void}){
 const c=useColors(),[search,Q]=useState("");
 const visible=options.filter(v=>v.toLowerCase().includes(search.trim().toLowerCase()));
 const count=options.filter(v=>selected.includes(v)).length;
 return <View style={{gap:8}}>
  <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}>
   <Text style={{fontSize:14,fontWeight:"700",color:c.foreground}}>Observations · A–Z</Text>
   <Text style={{fontSize:12,color:c.mutedForeground}}>{count} selected</Text>
  </View>
  <View style={{flexDirection:"row",gap:8,alignItems:"center",borderWidth:1,borderColor:c.border,borderRadius:6,paddingHorizontal:10,minHeight:44}}>
   <Ionicons name="search-outline" color={c.mutedForeground} size={17}/>
   <TextInput accessibilityLabel="Search observations" placeholder="Find an observation" placeholderTextColor={c.mutedForeground} style={{flex:1,color:c.foreground,fontSize:14,paddingVertical:8}} value={search} onChangeText={Q}/>
   {search!==""&&<Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10} onPress={()=>Q("")}><Ionicons name="close-circle-outline" size={19} color={c.primary}/></Pressable>}
  </View>
  <View style={{flexDirection:"row",flexWrap:"wrap",borderTopWidth:1,borderColor:c.border}}>
   {visible.map(o=>{const active=selected.includes(o);return <Pressable key={o} accessibilityRole="checkbox" accessibilityLabel={o} accessibilityState={{checked:active}} onPress={()=>onChange(active?selected.filter(v=>v!==o):[...selected,o])} style={{width:"50%",minHeight:44,paddingHorizontal:5,paddingVertical:6,gap:7,flexDirection:"row",alignItems:"center",borderBottomWidth:1,borderColor:c.border}}>
    <View style={{width:17,height:17,borderRadius:3,borderWidth:1,borderColor:active?c.primary:c.mutedForeground,backgroundColor:active?c.primary:"transparent",alignItems:"center",justifyContent:"center"}}>{active&&<Ionicons name="checkmark" color={c.primaryForeground} size={13}/>}</View>
    <Text style={{flex:1,fontSize:12,color:active?c.primary:c.foreground,fontWeight:active?"600":"400"}}>{o}</Text>
   </Pressable>})}
  </View>
  {visible.length===0&&<Text style={{fontSize:13,color:c.mutedForeground}}>No matching observations.</Text>}
  {!!count&&<Pressable accessibilityRole="button" onPress={()=>onChange(selected.filter(v=>!options.includes(v)))} style={{alignSelf:"flex-end",minHeight:44,justifyContent:"center"}}><Text style={{fontSize:13,color:c.primary}}>Clear selection</Text></Pressable>}
 </View>;
}
