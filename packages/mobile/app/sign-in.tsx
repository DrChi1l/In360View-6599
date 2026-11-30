import { useRouter } from "expo-router";
import { useState } from "react";
import { TextInput,Text,Image } from "react-native";
import { Screen,Panel,Line,Action } from "../components/mobile-ui";
import { useColors } from "../hooks/use-colors";
import { authConfigured,signIn } from "../lib/session";
export default function SignIn(){
 const router=useRouter();const c=useColors();const [email,setEmail]=useState("");const [password,setPassword]=useState("");const [busy,setBusy]=useState(false);const [error,setError]=useState("");
 async function submit(){setBusy(true);setError("");try{await signIn(email,password);}catch(e){setError(e instanceof Error?e.message:"Unable to sign in.");}finally{setPassword("");setBusy(false);}}
 const field={color:c.foreground,borderWidth:1,borderColor:c.border,borderRadius:12,padding:14,minHeight:48,fontSize:16};
 return <Screen title="In360View" subtitle="Inventory & property inspections · Mobile development preview"><Image source={require("../assets/icon.png")} style={{width:84,height:84,alignSelf:"center",resizeMode:"contain"}}/><Panel><Line>Sign in with your existing website account.</Line><TextInput accessibilityLabel="Email address" placeholder="Email address" placeholderTextColor={c.mutedForeground} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" style={field}/><TextInput accessibilityLabel="Password" placeholder="Password" placeholderTextColor={c.mutedForeground} value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" style={field}/>{error?<Text accessibilityRole="alert" style={{color:c.destructive}}>{error}</Text>:null}{!authConfigured&&<Line muted>Public mobile authentication configuration is missing.</Line>}<Action label={busy?"Signing in…":"Sign in"} disabled={busy||!authConfigured||!email.trim()||!password} onPress={()=>void submit()}/></Panel><Action label="Unlock offline inspections" onPress={()=>router.push("/offline")}/><Line muted>Sign in online to prepare drafts. Offline access requires an enrolled device.</Line></Screen>;
}
