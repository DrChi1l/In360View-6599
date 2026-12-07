import {LanguageProvider} from "@/lib/language";
import { useEffect } from "react";
import { Stack } from "expo-router";
import { AppState } from "react-native";
import {useColors} from "@/hooks/use-colors";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { QueryClient,QueryClientProvider } from "@tanstack/react-query";
import { ErrorBoundary } from "../components/__ErrorBoundary";
import { isWeb,startWebSafeArea } from "../lib/web-preview-safe-area";
import { expireSession,useSession } from "../lib/session";
import { useAccountNotificationDelivery } from "../lib/account-notifications";
const queryClient=new QueryClient({defaultOptions:{queries:{retry:false,staleTime:15000,gcTime:60000}}});
function Navigation(){
 useAccountNotificationDelivery();
 const session=useSession();const c=useColors();
 useEffect(()=>{if(!session){void queryClient.cancelQueries();queryClient.clear();}},[session]);
 return <Stack screenOptions={{headerShown:false,contentStyle:{backgroundColor:c.background}}}>
   <Stack.Protected guard={!!session}><Stack.Screen name="(tabs)"/><Stack.Screen name="property"/><Stack.Screen name="report-property"/><Stack.Screen name="inspection"/><Stack.Screen name="capture"/><Stack.Screen name="report-details"/><Stack.Screen name="delivery"/><Stack.Screen name="diary"/><Stack.Screen name="invoices"/><Stack.Screen name="clients"/><Stack.Screen name="admin-notifications"/><Stack.Screen name="my-booking-updates"/><Stack.Screen name="published-reports"/></Stack.Protected>
   <Stack.Protected guard={!session}><Stack.Screen name="sign-in"/><Stack.Screen name="auth/callback"/></Stack.Protected>
   <Stack.Screen name="offline" options={{gestureEnabled:false}}/>
 </Stack>;
}
export default function RootLayout(){
 useEffect(()=>{if(isWeb)startWebSafeArea();const sub=AppState.addEventListener("change",s=>{if(s==="active")expireSession();});return()=>sub.remove();},[]);
 return <ErrorBoundary><SafeAreaProvider><QueryClientProvider client={queryClient}><LanguageProvider><StatusBar style="auto"/><Navigation/></LanguageProvider></QueryClientProvider></SafeAreaProvider></ErrorBoundary>;
}
