import {createContext,useContext,useEffect,useState} from "react";
import type {LaunchDestination,LaunchScreenState} from "./startup-readiness";

export const StartupScreenContext=createContext<((screen:LaunchDestination,state:LaunchScreenState)=>void)|null>(null);

// Only named entry screens report readiness. Settings, photos and sync are not startup work.
export function useStartupScreen(screen?:LaunchDestination,state?:LaunchScreenState){
 const report=useContext(StartupScreenContext);
 const [layout,setLayout]=useState(false);
 useEffect(()=>{
  if(screen&&state==="unavailable")report?.(screen,state);
  if(screen&&state==="ready"&&layout)report?.(screen,state);
 },[report,screen,state,layout]);
 // Track layout even when no cover is active. Cached local logo loads can
 // finish before a cover is shown and may not emit another onLoadEnd.
 return screen?{covered:!!report,onLayout:()=>setLayout(true),onLogoLoadEnd:()=>{}}:undefined;
}

