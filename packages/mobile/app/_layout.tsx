import {LanguageProvider,useLanguage} from "@/lib/language";
import { useCallback,useEffect,useState } from "react";
import { Stack,usePathname,useRootNavigationState,useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useFonts } from "expo-font";
import { reloadAppAsync } from "expo";
import { StartupScreenContext } from "../lib/startup-screen";
import { launchDestination,launchState,type LaunchDestination,type LaunchScreenState } from "../lib/startup-readiness";
import { orpc } from "../lib/api";
import { AppState,View } from "react-native";
import {useColors} from "@/hooks/use-colors";
import * as SplashScreen from "expo-splash-screen";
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
if(!isWeb){void SplashScreen.preventAutoHideAsync().catch(()=>{});}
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
 const [active,setActive]=useState(isWeb||AppState.currentState==="active");
 useEffect(()=>{if(isWeb)return;let wasBackground=false;
  const update=(state:string|null)=>{
   if(state==="background")wasBackground=true;
   if(state==="active"){
    expireSession();verifyNativeResume();
    if(wasBackground&&!sessionUserId())armDeviceUnlockOnReturn();
    wasBackground=false;
   }
   setActive(state==="active");
  };
 const sub=AppState.addEventListener("change",update);update(AppState.currentState);return()=>sub.remove();},[]);
 const [launching,setLaunching]=useState(!isWeb);
 const [screens,setScreens]=useState<Partial<Record<LaunchDestination,LaunchScreenState>>>({});
 const [attempt,setAttempt]=useState(0),[overdue,setOverdue]=useState(false),[retrying,setRetrying]=useState(false);
 const router=useRouter(),path=usePathname(),navigation=!!useRootNavigationState()?.key,session=useSession();
 const {ready:language}=useLanguage(),[icons,fontError]=useFonts(Ionicons.font);
 const destination=launchDestination(path,!!session);
 const state=launchState({navigation,language,icons:icons||!!fontError,destination,screen:retrying&&screens[destination]==="unavailable"?undefined:screens[destination],overdue});
 const report=useCallback((screen:LaunchDestination,value:LaunchScreenState)=>setScreens(old=>old[screen]===value?old:{...old,[screen]:value}),[]);
 const finish=useCallback(()=>setLaunching(false),[]);
 useEffect(()=>{
  if(!launching||state==="ready")return;
  const timer=setTimeout(()=>setOverdue(true),8000);
  return ()=>clearTimeout(timer);
 },[attempt,launching,state==="ready"]);
 async function retry(){
  if(retrying){try{await reloadAppAsync("Retry app startup");}catch{setOverdue(true);}return;}
  setOverdue(false);setAttempt(n=>n+1);
  if(navigation&&destination==="dashboard"&&language){
   setRetrying(true);
   const key=orpc.dashboard.summary.queryOptions({input:{mobileWorkspace:true}}).queryKey;
   try{
    await queryClient.cancelQueries({queryKey:key,exact:true});
    await queryClient.refetchQueries({queryKey:key,exact:true,type:"active"},{cancelRefetch:true});
   }finally{setRetrying(false);}
  }else{
   try{await reloadAppAsync("Retry app startup");}catch{setOverdue(true);}
  }
 }
 function openOffline(){
  setOverdue(false);setAttempt(n=>n+1);router.replace("/offline");
 }
 const covered=launching||!active;
 return <View style={{flex:1}} onTouchStart={active&&!isWeb?recordNativeInteraction:undefined} onTouchMove={active&&!isWeb?recordNativeInteraction:undefined}>
  <View style={{flex:1}} pointerEvents={covered?"none":"auto"} accessibilityElementsHidden={covered} importantForAccessibility={covered?"no-hide-descendants":"auto"}>
   <StartupScreenContext.Provider value={launching?report:null}><StatusBar style="auto"/><Navigation/></StartupScreenContext.Provider>
  </View>
  {!active&&<View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{position:"absolute",top:0,right:0,bottom:0,left:0,backgroundColor:"#15152d",zIndex:10}}/>}
  {launching&&<AppLaunchScreen ready={state==="ready"} onFinish={finish}
   onRetry={state==="recovery"?()=>void retry():undefined} onOffline={state==="recovery"&&navigation&&destination!=="offline"?openOffline:undefined}/>}
 </View>;
}

export default function RootLayout(){
 useEffect(()=>{if(!isWeb)return;startWebSafeArea();const sub=AppState.addEventListener("change",s=>{if(s==="active")expireSession();});return()=>sub.remove();},[]);
 return <ErrorBoundary><SafeAreaProvider><QueryClientProvider client={queryClient}><LanguageProvider><Startup/></LanguageProvider></QueryClientProvider></SafeAreaProvider></ErrorBoundary>;
}
