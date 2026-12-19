import {useEffect,useState} from "react";
import {View} from "react-native";
import Svg,{Defs,G,LinearGradient,Path,Stop} from "react-native-svg";
import {brandOrbits,startOrbitMotion} from "@/lib/brand-orbit-motion";
import {orbitDigits} from "@/lib/brand-orbit-digits";
import {useReducedMotion} from "@/hooks/use-reduced-motion";

export function BrandOrbitMark({size,foreground,variant="launch",animate=true}:{size:number;foreground:string;variant?:"launch"|"report";animate?:boolean}){
 const reduced=useReducedMotion();
 const report=variant==="report";
 const [offsets,setOffsets]=useState<number[]>([0,0,0]);
 // Keep ordinary SVG prop updates in this small isolated component, so
 // both native renderers receive the new offsets on every frame. This
 // decorative clock never controls startup, navigation or input readiness.
 useEffect(()=>{
  if(reduced===true)setOffsets([0,0,0]);
  if(!animate||reduced!==false)return;
  return startOrbitMotion(setOffsets);
 },[animate,reduced]);
 return <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
  <Svg width={size} height={size} viewBox="0 0 104 104">
   {report&&<Defs>{brandOrbits.map(orbit=>{
    const normal=(orbit.tilt+90)*Math.PI/180;
    const dx=orbit.depth*Math.cos(normal),dy=orbit.depth*Math.sin(normal);
    return <LinearGradient key={orbit.name} id={"report-orbit-"+orbit.name} gradientUnits="userSpaceOnUse"
     x1={52-dx} y1={52-dy} x2={52+dx} y2={52+dy}>
     <Stop offset="0" stopColor={orbit.color} stopOpacity={0.48}/>
     <Stop offset="1" stopColor={orbit.color} stopOpacity={1}/>
    </LinearGradient>;
   })}</Defs>}
   {!report&&brandOrbits.map(orbit=><Path key={orbit.name+"-track"} d={orbit.path} fill="none" stroke={orbit.color} strokeWidth={1.8} opacity={0.22}/>)}
   {brandOrbits.map((orbit,i)=>{
    const props={d:orbit.path,fill:"none",stroke:report?"url(#report-orbit-"+orbit.name+")":orbit.color,
     strokeWidth:report?2.15:2.8,strokeLinecap:"round" as const,strokeDasharray:[(report?0.48:0.54)*orbit.length,(report?0.52:0.46)*orbit.length]};
    return <Path key={orbit.name} {...props} strokeDashoffset={reduced===true?0:offsets[i]??0}/>;
   })}
   <G transform={report?"translate(52 52) scale(.86) translate(-52 -52)":undefined}><Path d={orbitDigits} fill={foreground}/></G>
  </Svg>
 </View>;
}

