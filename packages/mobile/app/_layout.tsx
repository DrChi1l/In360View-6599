import {LanguageProvider} from "@/lib/language";
import { useCallback,useEffect,useState } from "react";
import { Stack,useRootNavigationState } from "expo-router";
import { AppState,View } from "react-native";
import {useColors} from "@/hooks/use-colors";
import * as SplashScreen from "expo-splash-screen";
import {AppLaunchScreen} from "../components/app-launch-screen";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { QueryClient,QueryClientProvider } from "@tanstack/react-query";
import { ErrorBoundary } from "../components/__ErrorBoundary";
import { isWeb,startWebSafeArea } from "../lib/web-preview-safe-area";
import { expireSession,useSession } from "../lib/session";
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
export default function RootLayout(){
 const [launching,setLaunching]=useState(!isWeb);
 const ready=!!useRootNavigationState()?.key;
 const finishLaunch=useCallback(()=>setLaunching(false),[]);
 useEffect(()=>{if(isWeb)startWebSafeArea();const sub=AppState.addEventListener("change",s=>{if(s==="active")expireSession();});return()=>sub.remove();},[]);
 return <View style={{flex:1}}>
  <ErrorBoundary><SafeAreaProvider><QueryClientProvider client={queryClient}><LanguageProvider><StatusBar style="auto"/><Navigation/></LanguageProvider></QueryClientProvider></SafeAreaProvider></ErrorBoundary>
  {launching&&<AppLaunchScreen ready={ready} onFinish={finishLaunch}/>}
 </View>;
}
