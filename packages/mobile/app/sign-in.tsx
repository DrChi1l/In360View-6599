import { useRouter } from "expo-router";
import { useState } from "react";
import { TextInput,Text,View,Pressable,KeyboardAvoidingView,Platform,ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Brand,Line,Action } from "../components/mobile-ui";
import { useColors } from "../hooks/use-colors";
import { authConfigured,signIn } from "../lib/session";
export default function SignIn(){
 const router=useRouter();const c=useColors();const [email,setEmail]=useState("");const [password,setPassword]=useState("");const [show,setShow]=useState(false);const [busy,setBusy]=useState(false);const [error,setError]=useState("");
 async function submit(){if(busy||!authConfigured||!email.trim()||!password)return;setBusy(true);setError("");try{await signIn(email,password);}catch(e){setError(e instanceof Error?e.message:"Unable to sign in.");}finally{setPassword("");setBusy(false);}}
 const field={color:c.foreground,padding:14,minHeight:52,fontSize:16,flex:1};
 const frame={flexDirection:"row" as const,alignItems:"center" as const,borderWidth:1,borderColor:c.border,borderRadius:12,paddingLeft:14,backgroundColor:c.background};
 const label={color:c.foreground,fontWeight:"600" as const,fontSize:13};
 return <SafeAreaView style={{flex:1,backgroundColor:c.background}}><KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==="ios"?"padding":undefined}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{flexGrow:1,justifyContent:"center",padding:28,gap:25,maxWidth:480,width:"100%",alignSelf:"center"}}>
 <View style={{alignItems:"center",gap:12,marginBottom:12}}><Brand large/><Text style={{fontSize:11,color:c.mutedForeground,fontWeight:"600",letterSpacing:2}}>PROPERTY INSPECTIONS</Text></View>
 <View style={{gap:7}}><Text accessibilityRole="header" style={{fontSize:32,fontWeight:"700",letterSpacing:-1,color:c.foreground}}>Welcome back.</Text><Line muted>Sign in to your In360View workspace.</Line></View>
 <View style={{gap:18}}><View style={{gap:8}}><Text style={label}>Email address</Text><View style={frame}><Ionicons name="mail-outline" color={c.mutedForeground} size={19}/><TextInput accessibilityLabel="Email address" placeholder="you@example.com" placeholderTextColor={c.mutedForeground} value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" style={field}/></View></View>
 <View style={{gap:8}}><Text style={label}>Password</Text><View style={frame}><Ionicons name="lock-closed-outline" size={19} color={c.mutedForeground}/><TextInput accessibilityLabel="Password" placeholder="Enter password" placeholderTextColor={c.mutedForeground} value={password} onChangeText={setPassword} secureTextEntry={!show} autoComplete="current-password" style={field} onSubmitEditing={()=>void submit()}/><Pressable accessibilityRole="button" accessibilityLabel={show?"Hide password":"Show password"} onPress={()=>setShow(v=>!v)} style={{padding:14}}><Ionicons name={show?"eye-off-outline":"eye-outline"} size={20} color={c.mutedForeground}/></Pressable></View></View>
 {error?<Text accessibilityRole="alert" style={{color:c.destructive}}>{error}</Text>:null}{!authConfigured&&<Line muted>Mobile sign-in is not configured. Contact support.</Line>}
 <Action label={busy?"Signing in…":"Sign in"} disabled={busy||!authConfigured||!email.trim()||!password} onPress={()=>void submit()} icon="arrow-forward"/>
 </View><View style={{height:1,backgroundColor:c.border}}/><Action secondary icon="cloud-offline-outline" label="Unlock offline inspections" onPress={()=>router.push("/offline")}/><Text style={{textAlign:"center",fontSize:12,lineHeight:19,color:c.mutedForeground}}>Use your existing website account. Offline drafts require a previously enabled device.</Text>
 </ScrollView></KeyboardAvoidingView></SafeAreaView>;
}
