import {useStartupScreen} from "@/lib/startup-screen";
import {useLanguage} from "@/lib/language";
import {Colors,type ThemeColors} from "@/constants/theme";
import {useColorScheme} from "@/hooks/use-color-scheme";
import {usePathname,useRouter} from "expo-router";
import {useEffect,useState,useRef} from "react";
import {Alert,AppState,Image,Pressable,ScrollView,Text,TextInput,View,StyleSheet,Keyboard,Linking,Platform} from "react-native";
import {SafeAreaView} from "react-native-safe-area-context";
import {StatusBar} from "expo-status-bar";
import {Ionicons} from "@expo/vector-icons";
import Constants from "expo-constants";
import {openBrowserAsync} from "expo-web-browser";
import {authConfigured,signIn,signInWithDevice,signUp,signInWithProvider} from "@/lib/session";
import {LegalLinks} from "@/components/legal-links";
import {FocusInput,KeyboardScroll} from "@/components/keyboard-scroll";
import {deviceSignIn} from "@/lib/device-signin";
import {claimInitialDeviceUnlock} from "@/lib/device-launch";
import {passwordSubmission} from "@/lib/password-login";
// Keep the iOS credential fields uncontrolled: JS rerenders must not write old text
// back into UIKit while Password AutoFill fills both fields.
const AuthField=Platform.OS==="ios"?TextInput:FocusInput;
const AuthScroll=Platform.OS==="ios"?ScrollView:KeyboardScroll;
const logo={light:require("../../web/public/images/logo-wordmark.png"),dark:require("../../web/public/images/logo-wordmark-light.png")};
const roles=[{id:"clerk",label:"Inventory clerk"},{id:"agency",label:"Estate agent"},{id:"landlord",label:"Landlord"}] as const;
type Role=typeof roles[number]["id"];
export default function SignIn(){
 const router=useRouter(),path=usePathname();const {t,language}=useLanguage();
 const scheme=useColorScheme()==="dark"?"dark":"light",dark=scheme==="dark";
 const colors=Colors[scheme],navy=colors.primary,ink=colors.foreground,muted=colors.mutedForeground;
 const s=styles(colors,dark);
 const launch=useStartupScreen("sign-in","ready");
 const [register,S]=useState(false),[email,E]=useState(""),[password,P]=useState(""),[name,N]=useState(""),[company,C]=useState(""),[role,R]=useState<Role>("clerk"),[visible,V]=useState(false),[busy,B]=useState(""),[error,X]=useState(""),[notice,M]=useState("");
 const guard=useRef(false),registerMode=useRef(false);
 const [canEnroll,setCanEnroll]=useState(false),[hasDeviceGrant,setHasDeviceGrant]=useState(false),[enroll,setEnroll]=useState(false),[passwordField,setPasswordField]=useState(0);
 const [deviceChecked,setDeviceChecked]=useState(!deviceSignIn),[manual,setManual]=useState(false),[active,setActive]=useState(AppState.currentState==="active");
 const manualRef=useRef(false);
 useEffect(()=>{if(!deviceSignIn)return;const sub=AppState.addEventListener("change",state=>setActive(state==="active"));setActive(AppState.currentState==="active");return ()=>sub.remove();},[]);
 useEffect(()=>{
  if(!deviceSignIn)return;
  let alive=true;
  void Promise.all([deviceSignIn.canEnroll(),deviceSignIn.hasGrant()]).then(([eligible,saved])=>{if(alive){setCanEnroll(eligible);setHasDeviceGrant(saved);}}).catch(()=>{}).finally(()=>{if(alive)setDeviceChecked(true);});
  return ()=>{alive=false;};
 },[]);
 const deviceLogin=()=>{
  Keyboard.dismiss();
  void run("Verifying iPhone…",async()=>{
   try{await signInWithDevice();}
   finally{if(deviceSignIn)setHasDeviceGrant(await deviceSignIn.hasGrant().catch(()=>false));}
  });
 };
 const usePassword=()=>{manualRef.current=true;setManual(true);enterEmail("");enterPassword("");setPasswordField(n=>n+1);X("");M("");};
 const forgetDeviceLogin=()=>void run("Removing saved sign-in…",async()=>{
  try{await deviceSignIn?.remove();}
  finally{setHasDeviceGrant(false);setEnroll(false);usePassword();}
 });
 const credentials=useRef({email:"",password:""});
 const enterEmail=(value:string)=>{credentials.current.email=value;if(Platform.OS!=="ios")E(value);};
 const enterPassword=(value:string)=>{credentials.current.password=value;if(Platform.OS!=="ios")P(value);};
 const openingGuest=useRef(false);
 const [guestBusy,setGuestBusy]=useState(false),[guestError,setGuestError]=useState("");
 const openGuestEnquiry=async()=>{
  if(openingGuest.current||guard.current)return;
  openingGuest.current=true;
  setGuestBusy(true);
  setGuestError("");
  Keyboard.dismiss();
  try{
   // Use the live public form for terms, address lookup and the enquiry receipt.
   // This link includes language only, never a session, address or email.
   const url="https://www.in360view.co.uk/prices?book=1&lang="+encodeURIComponent(language);
   if(Platform.OS==="web")await Linking.openURL(url);
   else await openBrowserAsync(url);
  }catch{
   setGuestError(t("Couldn’t open the enquiry form. Check your connection and try again."));
  }finally{
   openingGuest.current=false;
   setGuestBusy(false);
  }
 };
 const run=async(label:string,fn:()=>Promise<void>)=>{if(guard.current)return;guard.current=true;B(label);X("");M("");try{await fn();}catch(e){const message=e instanceof Error?e.message:"Unable to continue. Try again.";X(message);if(label==="Signing in…"&&Platform.OS!=="web")Alert.alert("Couldn’t sign in",message);}finally{guard.current=false;B("");}};
 const disabled=!!busy||!authConfigured;
 const launchReady=!launch;
 useEffect(()=>{
  if(!deviceSignIn||path!=="/sign-in"||!authConfigured)return;
  if(claimInitialDeviceUnlock({ready:launchReady&&deviceChecked,active,saved:hasDeviceGrant,manual:manualRef.current||guard.current}))deviceLogin();
 },[launchReady,deviceChecked,active,hasDeviceGrant,path]);
 const quick=hasDeviceGrant&&!manual&&!register;
 const checking=!deviceChecked&&!manual;
 const submit=(nativePassword?:string)=>{
  if(disabled||guard.current)return;
  const input=passwordSubmission(credentials.current,nativePassword,register?name:undefined);
  if("error" in input){X(input.error);return;}
  void run(register?"Creating account…":"Signing in…",async()=>{
   if(register){const result=await signUp({...input,name,companyName:company,role});if(result.needsEmailConfirmation){registerMode.current=false;S(false);M("Check your inbox and confirm your email address, then sign in.");}}
   else {
    const enabled=await signIn(input.email,input.password,enroll);
    if(enroll&&!enabled)Alert.alert("You’re signed in","Device sign-in couldn’t be enabled. Set an iPhone passcode and try again next time you sign in.");
   }
   enterPassword("");setPasswordField(n=>n+1);Keyboard.dismiss();
  });
 };
 const switchMode=()=>{registerMode.current=!register;S(v=>!v);X("");M("");enterPassword("");setPasswordField(n=>n+1);setEnroll(false);};
 const provider=(p:"google"|"apple")=>{if(guard.current)return;Keyboard.dismiss();void run(p==="google"?"Connecting to Google…":"Connecting to Apple…",async()=>{await signInWithProvider(p);});};
 return <SafeAreaView onLayout={launch?.onLayout} style={s.root} edges={["top","left","right","bottom"]}><StatusBar style={dark?"light":"dark"}/>
 <AuthScroll style={{flex:1}} contentContainerStyle={s.scroll} keyboardShouldPersistTaps="always" automaticallyAdjustKeyboardInsets={Platform.OS==="ios"}>
 <View style={s.form}><Image onLoadEnd={launch?.onLogoLoadEnd} accessibilityLabel="In360View" source={logo[scheme]} resizeMode="contain" style={s.logo}/>
 {dark&&<Text style={s.eyebrow}>{t("Workspace access").toUpperCase()}</Text>}
 <Text accessibilityRole="header" style={s.title}>{register?t("Create your account"):t("Welcome back")}</Text><Text style={s.subtitle}>{register?t("Start your In360View workspace."):quick?"Unlock your saved workspace securely.":t("Sign in to your In360View workspace.")}</Text>
 {checking?<Text accessibilityLiveRegion="polite" style={s.subtitle}>Checking saved sign-in…</Text>:quick?<View style={s.unlockCard}>
 <View style={s.unlockIcon}><Ionicons name="finger-print-outline" color={navy} size={38}/></View>
 <Text style={s.unlockTitle}>Your saved account</Text>
 <Text style={s.unlockBody}>Use Face ID or your iPhone passcode. Only the account you previously verified on this phone can be opened.</Text>
 {!!error&&<Text accessibilityRole="alert" style={s.error}>{error}</Text>}
 <Pressable accessibilityRole="button" disabled={disabled} onPress={deviceLogin} style={[s.button,{opacity:disabled?.5:1}]}><Text style={s.buttonText}>{busy||"Unlock workspace"}</Text></Pressable>
 <Pressable accessibilityRole="button" disabled={!!busy} onPress={usePassword} style={s.deviceButton}><Text style={s.deviceText}>Use email & password / switch account</Text></Pressable>
 <Pressable accessibilityRole="button" disabled={!!busy} onPress={forgetDeviceLogin} style={s.forgetDevice}><Text style={s.deviceHint}>Forget saved sign-in on this iPhone</Text></Pressable>
 </View>:<>
 <View style={s.toggle}>{[false,true].map(v=><Pressable key={String(v)} accessibilityRole="button" accessibilityState={{selected:register===v}} disabled={!!busy} onPress={()=>{if(register!==v)switchMode();}} style={[s.tab,register===v&&s.activeTab]}><Text style={{fontWeight:"600",color:register===v?(dark?colors.primaryForeground:ink):muted}}>{v?t("Sign up"):t("Log in")}</Text></Pressable>)}</View>
 {register&&<><Text style={s.label}>{t("Full name")}</Text><AuthField accessibilityLabel={t("Full name")} autoComplete="name" value={name} onChangeText={N} maxLength={160} placeholder={t("Your name")} placeholderTextColor={muted} style={s.single} keyboardAppearance={scheme}/><Text style={s.label}>{t("Account type")}</Text><View style={{flexDirection:"row",flexWrap:"wrap",gap:5}}>{roles.map(r=><Pressable key={r.id} accessibilityRole="button" accessibilityState={{selected:role===r.id}} onPress={()=>R(r.id)} style={[s.role,role===r.id&&{borderColor:navy,backgroundColor:colors.accent}]}><Text style={{fontSize:12,fontWeight:"600",color:role===r.id?navy:ink}}>{t(r.label)}</Text></Pressable>)}</View><Text style={s.label}>{t("Company (optional)")}</Text><AuthField accessibilityLabel={t("Company")} value={company} onChangeText={C} maxLength={160} placeholder={t("Company name")} placeholderTextColor={muted} style={s.single} keyboardAppearance={scheme}/></>}
 <Text style={s.label}>{t("Email address")}</Text><View style={s.field}><Ionicons name="mail-outline" size={20} color={muted}/><AuthField accessibilityLabel={t("Email address")} placeholder="name@example.com" placeholderTextColor={muted} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete={Platform.OS==="ios"?undefined:"email"} textContentType={Platform.OS==="ios"?"username":undefined} value={Platform.OS==="ios"?undefined:email} onChangeText={enterEmail} onEndEditing={e=>{if(Platform.OS==="ios")enterEmail(e.nativeEvent.text);}} style={s.input} keyboardAppearance={scheme}/></View>
 <Text style={s.label}>{t("Password")}</Text><View style={s.field}><Ionicons name="lock-closed-outline" size={20} color={muted}/><AuthField key={passwordField} accessibilityLabel={t("Password")} placeholder={register?t("At least 8 characters"):t("Enter password")} placeholderTextColor={muted} secureTextEntry={!visible} autoCapitalize="none" autoCorrect={false} autoComplete={Platform.OS==="ios"?undefined:register?"new-password":"current-password"} textContentType={Platform.OS==="ios"?(register?"newPassword":"password"):undefined} value={Platform.OS==="ios"?undefined:password} onChangeText={enterPassword} onEndEditing={e=>{if(Platform.OS==="ios"&&register===registerMode.current)enterPassword(e.nativeEvent.text);}} style={s.input} returnKeyType="go" submitBehavior="submit" onSubmitEditing={e=>submit(e.nativeEvent.text)} keyboardAppearance={scheme}/><Pressable accessibilityRole="button" accessibilityLabel={visible?t("Hide password"):t("Show password")} hitSlop={10} onPress={()=>V(v=>!v)}><Ionicons name={visible?"eye-off-outline":"eye-outline"} size={22} color={muted}/></Pressable></View>
 {!register&&canEnroll&&<Pressable accessibilityRole="checkbox" accessibilityState={{checked:enroll,disabled}} disabled={disabled} onPress={()=>setEnroll(v=>!v)} style={s.deviceOption}>
  <Ionicons name={enroll?"checkbox":"square-outline"} size={21} color={navy}/>
  <View style={{flex:1}}><Text style={s.deviceText}>Enable Face ID or iPhone passcode</Text><Text style={s.deviceHint}>Only on a phone you control. Unlock when you open the app or after 5 minutes idle. Sign in with your password every 30 days.</Text></View>
 </Pressable>}
 {!!error&&<Text accessibilityRole="alert" style={s.error}>{error}</Text>}{!!notice&&<Text accessibilityRole="alert" style={s.notice}>{notice}</Text>}{!authConfigured&&<Text style={s.error}>Mobile sign-in configuration is unavailable.</Text>}
 <Pressable accessibilityRole="button" disabled={disabled} onPress={()=>submit()} style={[s.button,{opacity:disabled?.5:1}]}><Text style={s.buttonText}>{busy||(register?t("Create account"):t("Log in"))}</Text></Pressable>
 {!register&&hasDeviceGrant&&<Pressable accessibilityRole="button" disabled={!!busy} onPress={()=>{Keyboard.dismiss();enterEmail("");enterPassword("");setPasswordField(n=>n+1);setManual(false);X("");M("");}} style={s.deviceButton}><Ionicons name="finger-print-outline" size={20} color={navy}/><Text style={s.deviceText}>Return to saved account</Text></Pressable>}
 {Platform.OS!=="web"&&<>
 <Text style={s.divider}>{t("Continue with")}</Text>
 <View style={s.providers}>
 <Pressable accessibilityRole="button" accessibilityLabel={t("Continue with Google")} disabled={!!busy||!authConfigured} onPress={()=>provider("google")} style={s.provider}><Ionicons name="logo-google" size={18} color={dark?ink:"#2459A9"}/><Text style={s.providerText}>Google</Text></Pressable>
 <Pressable accessibilityRole="button" accessibilityLabel={t("Sign in with Apple")} disabled={!!busy||!authConfigured} onPress={()=>provider("apple")} style={s.provider}><Ionicons name="logo-apple" size={19} color={ink}/><Text style={s.providerText}>Apple</Text></Pressable>
 </View></>}
 </>}
 <Pressable accessibilityRole="button" onPress={()=>router.push("/offline")} disabled={!!busy} style={s.offline}><Ionicons name="lock-closed-outline" color={muted} size={17}/><Text style={s.offlineText}>{t("Unlock offline inspections")}</Text></Pressable>
  <Pressable accessibilityRole="button" accessibilityState={{disabled:guestBusy||!!busy,busy:guestBusy}} disabled={guestBusy||!!busy} onPress={()=>void openGuestEnquiry()} style={({pressed})=>[s.guestButton,{opacity:(pressed||guestBusy)?0.65:1}]}>
   <Ionicons name="calendar-outline" size={18} color={navy}/>
   <Text style={s.guestButtonText}>{guestBusy?t("Opening enquiry…"):t("Enquire as a guest")}</Text>
  </Pressable>
  {!!guestError&&<Text accessibilityRole="alert" style={s.error}>{guestError}</Text>}
 <LegalLinks color={navy}/>
 {__DEV__&&<Text style={s.fine}>Version {Constants.nativeAppVersion??"development"} · Build {Constants.nativeBuildVersion??"development"}</Text>}
 </View></AuthScroll></SafeAreaView>;
}
const styles=(c:ThemeColors,dark:boolean)=>StyleSheet.create({
 unlockCard:{borderWidth:1,borderColor:c.border,backgroundColor:c.card,borderRadius:16,padding:18,gap:12,marginTop:14},
 unlockIcon:{alignSelf:"center",width:76,height:76,borderRadius:24,backgroundColor:c.accent,alignItems:"center",justifyContent:"center"},
 unlockTitle:{fontSize:21,fontWeight:"700",textAlign:"center",color:c.foreground},
 unlockBody:{fontSize:14,lineHeight:21,textAlign:"center",color:c.mutedForeground},
 deviceOption:{flexDirection:"row",alignItems:"center",gap:9,minHeight:44,paddingVertical:5},
 deviceButton:{borderWidth:1,borderColor:c.border,borderRadius:12,alignItems:"center",justifyContent:"center",flexDirection:"row",minHeight:46,gap:8},
 deviceText:{color:c.foreground,fontWeight:"600",fontSize:14},
 deviceHint:{color:c.mutedForeground,fontSize:12,marginTop:2},
 forgetDevice:{minHeight:44,alignItems:"center",justifyContent:"center"},
 root:{flex:1,backgroundColor:dark?c.background:c.card},scroll:{flexGrow:1,paddingBottom:22},
 form:{width:"100%",maxWidth:520,alignSelf:"center",paddingHorizontal:24,paddingTop:18,gap:8},
 logo:{width:116,height:24,marginBottom:24},title:{fontSize:28,fontWeight:"700",letterSpacing:-.7,color:c.foreground},
 eyebrow:{fontSize:10,fontWeight:"700",letterSpacing:1.1,color:c.mutedForeground},
 subtitle:{fontSize:14,color:c.mutedForeground,lineHeight:21},
 toggle:{flexDirection:"row",borderColor:c.border,backgroundColor:c.accent,borderWidth:1,borderRadius:12,padding:3,gap:4,marginVertical:8},
 tab:{flex:1,minHeight:44,justifyContent:"center",alignItems:"center",borderRadius:8},
 activeTab:{backgroundColor:dark?c.primary:c.card,borderColor:dark?c.primary:c.border,borderWidth:1},
 role:{paddingHorizontal:9,minHeight:44,justifyContent:"center",borderColor:c.border,borderWidth:1,borderRadius:8},
 label:{color:c.foreground,fontSize:13,fontWeight:"600",marginTop:4},
 field:{minHeight:48,borderRadius:10,borderWidth:1,borderColor:c.border,backgroundColor:c.card,flexDirection:"row",alignItems:"center",paddingHorizontal:12,gap:8},
 input:{flex:1,minHeight:46,color:c.foreground,fontSize:16,paddingVertical:7},
 single:{minHeight:48,color:c.foreground,borderColor:c.border,borderWidth:1,backgroundColor:c.card,padding:12,fontSize:16,borderRadius:10},
 error:{color:dark?"#FFB2B2":"#B42318",fontSize:13,lineHeight:19},
 notice:{color:dark?"#A6EBCB":"#08754D",fontSize:13,lineHeight:19},
 button:{minHeight:48,backgroundColor:c.primary,marginTop:8,justifyContent:"center",alignItems:"center",borderRadius:10},
 buttonText:{color:c.primaryForeground,fontWeight:"700",fontSize:15},
 offline:{minHeight:44,flexDirection:"row",justifyContent:"center",alignItems:"center",gap:8,marginTop:5},
 offlineText:{color:c.foreground,fontSize:13,fontWeight:"600"},
 guestButton:{minHeight:44,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:8},
 guestButtonText:{color:c.primary,fontSize:13,fontWeight:"600"},
 fine:{textAlign:"center",fontSize:11,lineHeight:16,color:c.mutedForeground},
 divider:{textAlign:"center",color:c.mutedForeground,fontSize:12,marginTop:9,marginBottom:2},
 providers:{flexDirection:"row",gap:8},
 provider:{flex:1,minHeight:46,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:8,borderRadius:9,borderWidth:1,borderColor:c.border,backgroundColor:c.card},
 providerText:{color:c.foreground,fontSize:14,fontWeight:"600"}
});
