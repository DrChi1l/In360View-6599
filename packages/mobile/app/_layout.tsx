import {LanguageProvider,useLanguage} from "@/lib/language";
import { useCallback,useEffect,useMemo,useRef,useState } from "react";
import { Stack,usePathname,useRootNavigationState,useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useFonts } from "expo-font";
import { reloadAppAsync } from "expo";
import { StartupScreenContext } from "../lib/startup-screen";
import { launchDestination,launchState,launchForegroundState,launchPrivacyCover,skipTransientSignInState,type LaunchDestination,type LaunchScreenState } from "../lib/startup-readiness";
import { accountOptions,dashboardOptions,propertiesOptions,warmWorkspace } from "../lib/workspace-warmup";
import { workspaceOpeningState } from "../lib/workspace-opening";
import { AppState,Platform,View } from "react-native";
import {useColors} from "@/hooks/use-colors";
import {AppLaunchScreen} from "../components/app-launch-screen";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { QueryClient,QueryClientProvider } from "@tanstack/react-query";
import { ErrorBoundary } from "../components/__ErrorBoundary";
import { isWeb,startWebSafeArea } from "../lib/web-preview-safe-area";
import { expireSession,sessionUserId,useSession } from "../lib/session";
import {armDeviceUnlockOnReturn} from "../lib/device-launch";
import {recordNativeInteraction,verifyNativeResume} from "../lib/native-idle";
import { useAdminNotificationDelivery } from "../lib/admin-notifications";
// The native launch screen auto-hides when the React root mounts.
// The React cover owns workspace readiness; never hold a second native cover.
const queryClient=new QueryClient({defaultOptions:{queries:{retry:false,staleTime:15000,gcTime:60000}}});
function Navigation(){
 useAdminNotificationDelivery();
 const session=useSession();const c=useColors();
 useEffect(()=>{if(!session){void queryClient.cancelQueries();queryClient.clear();}},[session]);
 return <Stack screenOptions={{headerShown:false,contentStyle:{backgroundColor:c.background}}}>
   <Stack.Protected guard={!!session}><Stack.Screen name="(tabs)"/><Stack.Screen name="property"/><Stack.Screen name="report-property"/><Stack.Screen name="inspection"/><Stack.Screen name="capture"/><Stack.Screen name="report-details"/><Stack.Screen name="delivery"/><Stack.Screen name="diary"/><Stack.Screen name="invoices"/><Stack.Screen name="clients"/><Stack.Screen name="admin-notifications"/><Stack.Screen name="published-reports"/></Stack.Protected>
   <Stack.Protected guard={!session}><Stack.Screen name="sign-in"/><Stack.Screen name="auth/callback"/></Stack.Protected>
   <Stack.Screen name="offline" options={{gestureEnabled:false}}/>
 </Stack>;
}
function Startup(){
 const [appState,setAppState]=useState<string|null>(isWeb?"active":AppState.currentState);
 const visibleSignedOutSignIn=useRef(false);
 // A brief iOS inactive transition (Face ID, system UI) is not a new workspace.
 const {active,foregroundWork}=launchForegroundState(appState);
 useEffect(()=>{if(isWeb)return;let wasBackground=false;
  const update=(state:string|null)=>{
   if(skipTransientSignInState(state,Platform.OS==="ios",visibleSignedOutSignIn.current))return;
   if(state==="background")wasBackground=true;
   if(state==="active"){
    expireSession();verifyNativeResume();
    if(wasBackground&&!sessionUserId())armDeviceUnlockOnReturn();
    wasBackground=false;
   }
   setAppState(state);
  };
 const sub=AppState.addEventListener("change",update);update(AppState.currentState);return()=>sub.remove();},[]);
 const [launching,setLaunching]=useState(!isWeb);
 const [attempt,setAttempt]=useState(0),[retrying,setRetrying]=useState(false);
 const router=useRouter(),path=usePathname(),navigation=!!useRootNavigationState()?.key,session=useSession();
 const {ready:language}=useLanguage(),[icons,fontError]=useFonts(Ionicons.font);
 const opening=useMemo(()=>({}),[session]); // Opaque identity; never retain a previous access token in UI state.
 const [screens,setScreens]=useState<Partial<Record<LaunchDestination,{opening:object;value:LaunchScreenState}>>>({});
 const [revealed,setRevealed]=useState<object|null>(null);
 const [warm,setWarm]=useState<{opening:object;attempt:number;status:"ready"|"unavailable"}|null>(null);
 const [overdue,setOverdue]=useState<{opening:object;attempt:number}|null>(null);
 // A password, provider or device unlock all start a new workspace opening.
 // Native offline entry and the web preview retain their existing behaviour.
 const warming=!isWeb&&!!session&&revealed!==opening&&path!=="/offline";
 const showing=launching||warming;
 visibleSignedOutSignIn.current=!showing&&!session&&path==="/sign-in"&&appState==="active";
 const destination=launchDestination(path,!!session);
 const report=useCallback((screen:LaunchDestination,value:LaunchScreenState)=>setScreens(old=>old[screen]?.opening===opening&&old[screen]?.value===value?old:{...old,[screen]:{opening,value}}),[opening]);
 const screen=screens[destination]?.opening===opening?screens[destination]?.value:undefined;
 const timedOut=overdue?.opening===opening&&overdue.attempt===attempt;
 const warmStatus=warm?.opening===opening&&warm.attempt===attempt?warm.status:undefined;
 const waitingForRoute=warming&&(destination==="sign-in"||path==="/auth/callback");
 const entryState=launchState({navigation,language,icons:icons||!!fontError,destination,screen:retrying&&screen==="unavailable"?undefined:screen,overdue:timedOut});
 const state=warming?workspaceOpeningState({entry:entryState,warm:warmStatus,routeReady:!waitingForRoute,timedOut,retrying}):entryState;
 const finish=useCallback(()=>{setLaunching(false);setRevealed(opening);},[opening]);
 useEffect(()=>{
  if(!warming||!session||retrying||!foregroundWork)return;
  let cancelled=false;
  const current=()=>!cancelled&&sessionUserId()===session.userId;
  void warmWorkspace(queryClient,session.userId,current).then(
   ()=>{if(current())setWarm({opening,attempt,status:"ready"});},
   ()=>{if(current())setWarm({opening,attempt,status:"unavailable"});},
  );
  return()=>{cancelled=true;};
 },[session,opening,attempt,warming,retrying,foregroundWork]);
 useEffect(()=>{
  if(!showing)return;
  // One wall-clock deadline per opening/explicit retry, not per animation or
  // AppState change. A suspend/resume cannot restart the recovery clock.
  const timer=setTimeout(()=>setOverdue({opening,attempt}),8000);
  return ()=>clearTimeout(timer);
 },[opening,attempt,showing]);
 async function retry(){
  if(retrying)return;
  setOverdue(null);setAttempt(n=>n+1);
  if(navigation&&session&&language){
   setRetrying(true);
   try{
    await Promise.race([Promise.all([
     queryClient.cancelQueries({queryKey:dashboardOptions().queryKey,exact:true}),
     queryClient.cancelQueries({queryKey:accountOptions().queryKey,exact:true}),
     queryClient.cancelQueries({queryKey:propertiesOptions().queryKey,exact:true}),
     queryClient.cancelQueries({queryKey:["diary",session.userId]}),
    ]),new Promise<void>(resolve=>setTimeout(resolve,1500))]);
   }finally{setRetrying(false);}
  }else{
   try{await reloadAppAsync("Retry app startup");}catch{setOverdue({opening,attempt:attempt+1});}
  }
 }
 function openOffline(){
  setOverdue(null);setAttempt(n=>n+1);setRevealed(opening);router.replace("/offline");
 }
 const privacyCovered=launchPrivacyCover(appState,Platform.OS==="ios",!!session,path);
 const covered=showing||privacyCovered;
 return <View style={{flex:1}} onTouchStart={active&&!isWeb?recordNativeInteraction:undefined} onTouchMove={active&&!isWeb?recordNativeInteraction:undefined}>
  <View style={{flex:1}} pointerEvents={covered?"none":"auto"} accessibilityElementsHidden={covered} importantForAccessibility={covered?"no-hide-descendants":"auto"}>
   <StartupScreenContext.Provider value={showing?report:null}><StatusBar style="auto"/><Navigation/></StartupScreenContext.Provider>
  </View>
  {privacyCovered&&<View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{position:"absolute",top:0,right:0,bottom:0,left:0,backgroundColor:"#15152d",zIndex:10}}/>}
  {showing&&<AppLaunchScreen key={warming?"workspace-opening":"cold-opening"} ready={active&&state==="ready"} active={active} minimumMs={warming?0:450} onFinish={finish}
   onRetry={state==="recovery"&&!retrying?()=>void retry():undefined} onOffline={state==="recovery"&&navigation&&destination!=="offline"?openOffline:undefined}
   onContinue={warming&&state==="recovery"&&navigation&&!waitingForRoute?finish:undefined}/>}
 </View>;
}

export default function RootLayout(){
 useEffect(()=>{if(!isWeb)return;startWebSafeArea();const sub=AppState.addEventListener("change",s=>{if(s==="active")expireSession();});return()=>sub.remove();},[]);
 return <ErrorBoundary><SafeAreaProvider><QueryClientProvider client={queryClient}><LanguageProvider><Startup/></LanguageProvider></QueryClientProvider></SafeAreaProvider></ErrorBoundary>;
}


