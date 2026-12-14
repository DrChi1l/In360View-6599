import {useEffect,useState} from "react";
import {Animated,Easing,View} from "react-native";
import Svg,{Path} from "react-native-svg";
import {brandOrbits} from "@/lib/brand-orbit-motion";
import {orbitDigits} from "@/lib/brand-orbit-digits";
import {useReducedMotion} from "@/hooks/use-reduced-motion";

const MovingPath=Animated.createAnimatedComponent(Path);
export function BrandOrbitMark({size,foreground}:{size:number;foreground:string}){
 const reduced=useReducedMotion();
 const [positions]=useState(()=>brandOrbits.map(()=>new Animated.Value(0)));
 useEffect(()=>{
  if(reduced!==false)return;
  const loops=positions.map((position,i)=>{
   position.setValue(0);
   return Animated.loop(Animated.timing(position,{toValue:-brandOrbits[i]!.length,duration:brandOrbits[i]!.period,
    easing:Easing.linear,useNativeDriver:false,isInteraction:false}));
  });
  loops.forEach(loop=>loop.start());
  return ()=>{loops.forEach(loop=>loop.stop());positions.forEach(p=>p.setValue(0));};
 },[positions,reduced]);
 return <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
  <Svg width={size} height={size} viewBox="0 0 104 104">
   {brandOrbits.map(orbit=><Path key={orbit.name+"-track"} d={orbit.path} fill="none" stroke={orbit.color} strokeWidth={1.8} opacity={0.22}/>)}
   {brandOrbits.map((orbit,i)=><MovingPath key={orbit.name} d={orbit.path} fill="none" stroke={orbit.color}
    strokeWidth={2.8} strokeLinecap="round" strokeDasharray={[0.54*orbit.length,0.46*orbit.length]} strokeDashoffset={positions[i]!}/>)}
   <Path d={orbitDigits} fill={foreground}/>
  </Svg>
 </View>;
}
