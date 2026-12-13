import {useEffect,useRef} from "react";
import {AccessibilityInfo,Animated,Easing,StyleSheet,Text,View} from "react-native";
import Svg,{Path,Text as SvgText} from "react-native-svg";
import {reportOrbits} from "../../web/src/web/lib/report-loader-mark";

export function ReportExportLoader({label}:{label:string}){
 const turn=useRef(new Animated.Value(0)).current;
 useEffect(()=>{
  let active=true;
  const orbit=Animated.loop(Animated.timing(turn,{toValue:1,duration:3200,easing:Easing.linear,useNativeDriver:true,isInteraction:false}));
  const apply=(reduced:boolean)=>{if(!active)return;orbit.stop();turn.setValue(0);if(!reduced)orbit.start();};
  AccessibilityInfo.isReduceMotionEnabled().then(apply).catch(()=>{});
  const change=AccessibilityInfo.addEventListener("reduceMotionChanged",apply);
  return ()=>{active=false;change.remove();orbit.stop();};
 },[turn]);
 return <View accessibilityViewIsModal style={styles.backdrop} onStartShouldSetResponder={()=>true}>
   <View style={styles.card} accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityLiveRegion="polite">
    <View style={styles.mark} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
     <Animated.View style={[StyleSheet.absoluteFillObject,{transform:[{rotate:turn.interpolate({inputRange:[0,1],outputRange:["0deg","360deg"]})}]}]}>
      <Svg width={104} height={104} viewBox="0 -4 104 104">{reportOrbits.map(o=><Path key={o.color} d={o.path} stroke={o.color} strokeWidth={3} fill="none" strokeLinecap="round"/>)}</Svg>
     </Animated.View>
     <Svg width={104} height={104} viewBox="0 -4 104 104"><SvgText x={52} y={55} textAnchor="middle" fill="#12065c" fontSize={20} fontWeight="bold">360°</SvgText></Svg>
    </View>
    <Text style={styles.title}>{label}</Text>
    <Text style={styles.note}>Larger reports can take a little longer.</Text>
   </View>
 </View>;
}
const styles=StyleSheet.create({
 backdrop:{...StyleSheet.absoluteFillObject,zIndex:20,backgroundColor:"#10102a99",justifyContent:"center",alignItems:"center",padding:24},
 card:{width:"100%",maxWidth:320,backgroundColor:"#fff",borderRadius:18,padding:24,alignItems:"center",gap:10},
 mark:{width:104,height:104},
 title:{color:"#17142c",fontSize:17,fontWeight:"700",textAlign:"center"},
 note:{color:"#54536a",fontSize:13,textAlign:"center"},
});
