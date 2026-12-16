import {useState} from "react";
import {Pressable,Text,View} from "react-native";
import {Ionicons} from "@expo/vector-icons";
import Svg,{Path} from "react-native-svg";
import {MOBILE_LANGUAGE_SWITCHING,options,useLanguage,type Language} from "@/lib/language";
function Flag({language}:{language:Language}){
 return <View style={{width:27,height:17,borderRadius:2,overflow:"hidden",borderWidth:0.5,borderColor:"#B8BBC4"}}><Svg width="100%" height="100%" viewBox="0 0 60 36">
 {language==="ro"?<><Path fill="#002B7F" d="M0 0h20v36H0z"/><Path fill="#FCD116" d="M20 0h20v36H20z"/><Path fill="#CE1126" d="M40 0h20v36H40z"/></>:language==="es"?<><Path fill="#AA151B" d="M0 0h60v36H0z"/><Path fill="#F1BF00" d="M0 9h60v18H0z"/></>:<><Path fill="#012169" d="M0 0h60v36H0z"/><Path stroke="#fff" strokeWidth={7} d="M0 0l60 36M60 0L0 36"/><Path stroke="#C8102E" strokeWidth={3} d="M0 0l60 36M60 0L0 36"/><Path stroke="#fff" strokeWidth={12} d="M30 0v36M0 18h60"/><Path stroke="#C8102E" strokeWidth={7} d="M30 0v36M0 18h60"/></>}
 </Svg></View>;
}
export function LanguagePicker({light=false}:{light?:boolean}){
 const {language,preference,setPreference,t}=useLanguage(),[open,O]=useState(false);
 if(!MOBILE_LANGUAGE_SWITCHING)return null;
 return <View style={{alignSelf:"stretch",gap:5,paddingVertical:4}}>
 <Pressable accessibilityRole="button" accessibilityLabel={t("Language")} accessibilityState={{expanded:open}} onPress={()=>O(v=>!v)} style={{minHeight:44,borderWidth:1,borderColor:"#B8BBC4",borderRadius:4,paddingHorizontal:12,flexDirection:"row",alignItems:"center",justifyContent:"space-between",backgroundColor:"#FFFFFF"}}>
 <View style={{flex:1,flexDirection:"row",alignItems:"center",gap:7}}><Flag language={language}/><Text style={{color:light?"#12065C":"#171A26",fontWeight:"600",flexShrink:1}}>{language.toUpperCase()} · {t("Language")}{preference==="system"?" · "+t("System language"):""}</Text></View><Ionicons name={open?"chevron-up":"chevron-down"} color="#12065C" size={17}/>
 </Pressable>
 {open&&<View style={{borderWidth:1,borderColor:"#DADCE0",borderRadius:4,backgroundColor:"#FFFFFF"}}>{options.map(o=><Pressable key={o.id} accessibilityRole="button" accessibilityState={{selected:preference===o.id}} onPress={()=>{setPreference(o.id);O(false);}} style={{minHeight:44,paddingHorizontal:12,flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}><View style={{flexDirection:"row",alignItems:"center",gap:9,flex:1}}>{o.id==="system"?<Ionicons name="phone-portrait-outline" color="#12065C" size={23}/>:<Flag language={o.id}/>}<Text style={{color:"#171A26",flexShrink:1}}>{o.id==="system"?t(o.label):o.id.toUpperCase()+" — "+o.label}</Text></View>{preference===o.id&&<Ionicons name="checkmark" size={18} color="#12065C"/>}</Pressable>)}</View>}
 </View>;
}
