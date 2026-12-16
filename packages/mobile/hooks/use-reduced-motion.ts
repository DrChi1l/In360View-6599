import {useEffect,useState} from "react";
import {AccessibilityInfo} from "react-native";

export function useReducedMotion(){
 const [reduced,setReduced]=useState<boolean|null>(null);
 useEffect(()=>{
  let live=true,changed=false;
  const sub=AccessibilityInfo.addEventListener("reduceMotionChanged",value=>{changed=true;if(live)setReduced(value);});
  AccessibilityInfo.isReduceMotionEnabled().then(value=>{if(live&&!changed)setReduced(value);})
   .catch(()=>{if(live&&!changed)setReduced(true);});
  return ()=>{live=false;sub.remove();};
 },[]);
 return reduced;
}
