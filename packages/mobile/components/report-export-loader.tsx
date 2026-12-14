import {StyleSheet,Text,View} from "react-native";
import {useColors} from "@/hooks/use-colors";
import {useColorScheme} from "@/hooks/use-color-scheme";
import {BrandOrbitMark} from "./brand-orbit-mark";

export function ReportExportLoader({label}:{label:string}){
 const c=useColors(),dark=useColorScheme()==="dark";
 const title=label.replace(/(?:…|\.{3})$/,"").trim();
 return <View accessibilityViewIsModal style={[styles.backdrop,{backgroundColor:dark?"#080811b3":"#11142b66"}]} onStartShouldSetResponder={()=>true}>
  <View testID="in360view-report-loader-polished" accessible accessibilityRole="progressbar" accessibilityLabel={label}
   accessibilityLiveRegion="polite" style={[styles.card,{backgroundColor:c.card,shadowOpacity:dark ? 0.40 : 0.19}]}>
   <BrandOrbitMark variant="report" size={80} foreground={dark?"#F5F4FF":"#12065C"}/>
   <Text style={[styles.title,{color:c.foreground}]}>{title}</Text>
  </View>
 </View>;
}
const styles=StyleSheet.create({
 backdrop:{...StyleSheet.absoluteFillObject,zIndex:20,justifyContent:"center",alignItems:"center",padding:24},
 card:{width:"100%",maxWidth:258,borderRadius:20,paddingHorizontal:20,paddingTop:14,paddingBottom:22,
  alignItems:"center",gap:5,shadowColor:"#100f23",shadowOffset:{width:0,height:12},shadowRadius:30,elevation:12},
 title:{fontSize:16,fontWeight:"600",lineHeight:22,textAlign:"center",letterSpacing:-0.2},
});
