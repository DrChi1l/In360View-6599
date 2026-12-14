import {StyleSheet,Text,View} from "react-native";
import {useColors} from "@/hooks/use-colors";
import {useColorScheme} from "@/hooks/use-color-scheme";
import {BrandOrbitMark} from "./brand-orbit-mark";

export function ReportExportLoader({label}:{label:string}){
 const c=useColors();
 const dark=useColorScheme()==="dark";
 return <View accessibilityViewIsModal style={[styles.backdrop,{backgroundColor:dark?"#080811ad":"#10102a99"}]} onStartShouldSetResponder={()=>true}>
   <View style={[styles.card,{backgroundColor:c.card,borderColor:c.border}]} accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityLiveRegion="polite">
    <BrandOrbitMark size={104} foreground={dark?"#F5F4FF":"#12065C"}/>
    <Text style={[styles.title,{color:c.foreground}]}>{label}</Text>
    <Text style={[styles.note,{color:c.mutedForeground}]}>Larger reports can take a little longer.</Text>
   </View>
 </View>;
}
const styles=StyleSheet.create({
 backdrop:{...StyleSheet.absoluteFillObject,zIndex:20,justifyContent:"center",alignItems:"center",padding:24},
 card:{width:"100%",maxWidth:320,borderRadius:18,borderWidth:1,padding:24,alignItems:"center",gap:10},
 title:{fontSize:17,fontWeight:"700",textAlign:"center"},
 note:{fontSize:13,textAlign:"center"},
});
