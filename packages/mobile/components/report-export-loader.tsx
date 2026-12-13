import {useEffect,useState} from "react";
import {AccessibilityInfo,Animated,Easing,StyleSheet,Text,View} from "react-native";
import Svg,{Circle} from "react-native-svg";
import {useColors} from "@/hooks/use-colors";
import {useColorScheme} from "@/hooks/use-color-scheme";
import {reportOrbits} from "../../web/src/web/lib/report-loader-mark";

export function ReportExportLoader({label}:{label:string}){
 const c=useColors();
 const dark=useColorScheme()==="dark";
 const [turns]=useState(()=>reportOrbits.map(()=>new Animated.Value(0)));
 useEffect(()=>{
  let active=true;
  const loops=turns.map((turn,i)=>Animated.loop(Animated.timing(turn,{
   toValue:1,duration:reportOrbits[i]!.duration,easing:Easing.linear,useNativeDriver:true,isInteraction:false,
  })));
  const apply=(reduced:boolean)=>{
   if(!active)return;
   loops.forEach((loop,i)=>{loop.stop();turns[i]!.setValue(0);if(!reduced)loop.start();});
  };
  AccessibilityInfo.isReduceMotionEnabled().then(apply).catch(()=>{});
  const change=AccessibilityInfo.addEventListener("reduceMotionChanged",apply);
  return ()=>{active=false;change.remove();loops.forEach(loop=>loop.stop());};
 },[turns]);
 return <View accessibilityViewIsModal style={[styles.backdrop,{backgroundColor:dark?"#080811ad":"#10102a99"}]} onStartShouldSetResponder={()=>true}>
   <View style={[styles.card,{backgroundColor:c.card,borderColor:c.border}]} accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityLiveRegion="polite">
    <View style={styles.mark} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
     {reportOrbits.map((orbit,i)=><Animated.View key={orbit.color} style={[StyleSheet.absoluteFillObject,{
      transform:[{perspective:190},{rotateZ:orbit.azimuth+"deg"},{rotateX:turns[i]!.interpolate({
       inputRange:[0,1],outputRange:[orbit.phase+"deg",(orbit.phase+orbit.direction*360)+"deg"],
      })}],
     }]}>
      <Svg width={104} height={104} viewBox="0 0 104 104">
       <Circle cx={52} cy={52} r={39} fill="none" stroke={orbit.color} strokeWidth={2.5} opacity={.28}/>
       <Circle cx={52} cy={52} r={39} fill="none" stroke={orbit.color} strokeWidth={3.5} strokeDasharray={[181,64.1]} strokeLinecap="round" rotation={-74} originX={52} originY={52}/>
      </Svg>
     </Animated.View>)}
     <View pointerEvents="none" style={[StyleSheet.absoluteFillObject,styles.wordmark]}><Text style={[styles.digits,{color:c.foreground}]}>360°</Text></View>
    </View>
    <Text style={[styles.title,{color:c.foreground}]}>{label}</Text>
    <Text style={[styles.note,{color:c.mutedForeground}]}>Larger reports can take a little longer.</Text>
   </View>
 </View>;
}
const styles=StyleSheet.create({
 backdrop:{...StyleSheet.absoluteFillObject,zIndex:20,justifyContent:"center",alignItems:"center",padding:24},
 card:{width:"100%",maxWidth:320,borderRadius:18,borderWidth:1,padding:24,alignItems:"center",gap:10},
 mark:{width:104,height:104},
 wordmark:{alignItems:"center",justifyContent:"center"},
 digits:{fontSize:20,fontWeight:"700"},
 title:{fontSize:17,fontWeight:"700",textAlign:"center"},
 note:{fontSize:13,textAlign:"center"},
});
