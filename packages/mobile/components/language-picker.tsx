import {useState} from "react";
import {Pressable,Text,View} from "react-native";
import {Ionicons} from "@expo/vector-icons";
import {options,useLanguage} from "@/lib/language";
export function LanguagePicker({light=false}:{light?:boolean}){
 const {language,preference,setPreference,t}=useLanguage(),[open,O]=useState(false);
 const selected=options.find(o=>o.id===language)!;
 const foreground=light?"#12065C":undefined;
 return <View style={{alignSelf:"stretch",gap:5,paddingVertical:4}}>
  <Pressable accessibilityRole="button" accessibilityLabel={t("Language")} accessibilityState={{expanded:open}} onPress={()=>O(v=>!v)} style={{minHeight:44,borderWidth:1,borderColor:"#B8BBC4",borderRadius:4,paddingHorizontal:12,flexDirection:"row",alignItems:"center",justifyContent:"space-between",backgroundColor:"#FFFFFF"}}>
   <Text style={{color:foreground??"#171A26",fontWeight:"600"}}>{t("Language")} · {selected.flag} {language.toUpperCase()}{preference==="system"?" · "+t("System language"):""}</Text><Ionicons name={open?"chevron-up":"chevron-down"} color="#12065C" size={17}/>
  </Pressable>
  {open&&<View style={{borderWidth:1,borderColor:"#DADCE0",borderRadius:4,backgroundColor:"#FFFFFF"}}>{options.map(o=><Pressable key={o.id} accessibilityRole="button" accessibilityState={{selected:preference===o.id}} onPress={()=>{setPreference(o.id);O(false);}} style={{minHeight:44,paddingHorizontal:12,flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}><Text style={{color:"#171A26"}}>{o.flag?o.flag+" "+o.id.toUpperCase()+" — ":""}{t(o.label)}</Text>{preference===o.id&&<Ionicons name="checkmark" size={18} color="#12065C"/>}</Pressable>)}</View>}
 </View>;
}
