import {createContext,useContext,useEffect,useState} from "react";
import type {LaunchDestination,LaunchScreenState} from "./startup-readiness";

export const StartupScreenContext=createContext<((screen:LaunchDestination,state:LaunchScreenState)=>void)|null>(null);

// Only named entry screens report readiness. Settings, photos and sync are not startup work.
export function useStartupScreen(screen?:LaunchDestination,state?:LaunchScreenState){
 const report=useContext(StartupScreenContext);
 const [layout,setLayout]=useState(false),[image,setImage]=useState(false);
 useEffect(()=>{
  if(screen&&state==="unavailable")report?.(screen,state);
  if(screen&&state==="ready"&&layout&&image)report?.(screen,state);
 },[report,screen,state,layout,image]);
 return report&&screen?{onLayout:()=>setLayout(true),onLogoLoadEnd:()=>setImage(true)}:undefined;
}
