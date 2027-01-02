import {useStartupScreen} from "@/lib/startup-screen";
import {useLanguage} from "@/lib/language";
import {Colors,type ThemeColors} from "@/constants/theme";
import Svg,{Defs,LinearGradient,Stop,Rect} from "react-native-svg";
import {usePathname,useRouter} from "expo-router";
import {useEffect,useState,useRef} from "react";
import {Alert,AppState,Image,Pressable,ScrollView,Text,TextInput,View,StyleSheet,Keyboard,Linking,Platform,Modal,useWindowDimensions} from "react-native";
import {SafeAreaProvider,SafeAreaView} from "react-native-safe-area-context";
import {StatusBar} from "expo-status-bar";
import {Ionicons} from "@expo/vector-icons";
import Constants from "expo-constants";
import {openBrowserAsync} from "expo-web-browser";
import {authConfigured,signIn,signInWithDevice,signUp,signInWithProvider,getSocialProviderAvailability} from "@/lib/session";
import {LegalLinks} from "@/components/legal-links";
import {FocusInput,KeyboardScroll} from "@/components/keyboard-scroll";
import {deviceSignIn} from "@/lib/device-signin";
import {claimInitialDeviceUnlock} from "@/lib/device-launch";
import {pairedPasswordSubmission,passwordSubmission} from "@/lib/password-login";
import {CredentialForm,type CredentialFormRef} from "@/components/credential-field";
import {passcodeError} from "@/lib/app-passcode";
import {roomyTabletSignIn} from "@/lib/sign-in-layout";
import {unavailableSocialProviders,type SocialProviderAvailability} from "@/lib/social-provider-availability";
// Native iOS credential fields use UIKit; other fields retain the existing layout.
const AuthField=Platform.OS==="ios"?TextInput:FocusInput;
const AuthScroll=Platform.OS==="ios"?ScrollView:KeyboardScroll;
const logo={light:require("../../web/public/images/logo-wordmark.png"),dark:require("../../web/public/images/logo-wordmark-light.png")};
const roles=[{id:"clerk",label:"Inventory clerk"},{id:"agency",label:"Estate agent"},{id:"landlord",label:"Landlord"}] as const;
type Role=typeof roles[number]["id"];
type LoginTheme={ [K in keyof ThemeColors]: string };
export default function SignIn(){
 const router=useRouter(),path=usePathname();const {t,language}=useLanguage();
 // The sign-in screen intentionally keeps a white exterior and dark navy credential panel.
 const scheme="dark",dark=true;
 const colors:LoginTheme={...Colors.dark,card:"#1C2337",border:"#39415A",primary:"#FFFFFF",primaryForeground:"#12065C",accent:"#28334F"},navy=colors.primary,ink=colors.foreground,muted=colors.mutedForeground;
 const s=styles(colors,dark);
 const launch=useStartupScreen("sign-in","ready");
 const [register,S]=useState(false),[email,E]=useState(""),[password,P]=useState(""),[name,N]=useState(""),[company,C]=useState(""),[role,R]=useState<Role>("clerk"),[visible,V]=useState(false),[busy,B]=useState(""),[error,X]=useState(""),[notice,M]=useState("");
 // Social options are absent until positively verified. Keep this lookup
 // independent from startup, password fields and device authentication.
 const [socialProviders,setSocialProviders]=useState<SocialProviderAvailability>(unavailableSocialProviders);
 useEffect(()=>{
  let alive=true;
  void getSocialProviderAvailability().then(result=>{if(alive)setSocialProviders(result);});
  return ()=>{alive=false;};
 },[]);
 const guard=useRef(false);
 const nativeForm=useRef<CredentialFormRef>(null);
 const {fontScale,width}=useWindowDimensions();
 const roomyTablet=roomyTabletSignIn(Platform.OS==="ios"&&Platform.isPad,width);
 const showFillDiagnostics=()=>{void nativeForm.current?.readFillDiagnostics().then(report=>Alert.alert("Apple Passwords diagnostic",report+"\n\nNo email or password is included.")).catch(()=>Alert.alert("Apple Passwords diagnostic","Form unavailable."));};
 const dismissCredentials=()=>{void nativeForm.current?.blur().catch(()=>{});Keyboard.dismiss();};
 const clearNativePassword=()=>void nativeForm.current?.clearPassword().catch(()=>{});
 const [hasDeviceGrant,setHasDeviceGrant]=useState(false),[hasEnrollment,setHasEnrollment]=useState(false),[hasBiometrics,setHasBiometrics]=useState(false),[passwordField,setPasswordField]=useState(0);
 const [deviceChecked,setDeviceChecked]=useState(!deviceSignIn),[active,setActive]=useState(AppState.currentState==="active");
 const manualRef=useRef(false);
 const [pinMode,setPinMode]=useState<"setup"|"unlock"|null>(null),[pin,setPin]=useState(""),[confirmation,setConfirmation]=useState(""),[pinError,setPinError]=useState("");
 const setupResult=useRef<((pin:string|null)=>void)|null>(null);
 useEffect(()=>()=>{setupResult.current?.(null);setupResult.current=null;},[]);
 useEffect(()=>{if(!deviceSignIn)return;const sub=AppState.addEventListener("change",state=>{if(Platform.OS==="ios"&&state==="inactive")return;setActive(state==="active");});setActive(AppState.currentState==="active");return ()=>sub.remove();},[]);
 useEffect(()=>{
  if(!deviceSignIn)return;
  let alive=true;
  void Promise.all([deviceSignIn.hasGrant(),deviceSignIn.hasBiometrics(),deviceSignIn.hasEnrollment()]).then(([saved,biometric,enrolled])=>{if(alive){setHasDeviceGrant(saved);setHasBiometrics(biometric);setHasEnrollment(enrolled);}}).catch(()=>{}).finally(()=>{if(alive)setDeviceChecked(true);});
  return ()=>{alive=false;};
 },[]);
 const refreshQuickAccess=async()=>{
  if(!deviceSignIn)return false;
  const [saved,biometric,enrolled]=await Promise.all([deviceSignIn.hasGrant().catch(()=>false),deviceSignIn.hasBiometrics().catch(()=>false),deviceSignIn.hasEnrollment().catch(()=>false)]);
  setHasDeviceGrant(saved);setHasBiometrics(biometric);setHasEnrollment(enrolled);return saved;
 };
 const clearPin=()=>{setPin("");setConfirmation("");setPinError("");};
 const openPIN=()=>{dismissCredentials();clearPin();X("");setPinMode("unlock");};
 const closePIN=()=>{setPinMode(null);clearPin();};
 const finishSetup=(value:string|null)=>{const settle=setupResult.current;setupResult.current=null;closePIN();settle?.(value);};
 const requestSetup=()=>new Promise<string|null>(resolve=>{
  dismissCredentials();V(false);enterPassword("");clearNativePassword();setPasswordField(n=>n+1);
  clearPin();setupResult.current=resolve;setPinMode("setup");
 });
 const biometricLogin=()=>{
  dismissCredentials();
  void run("Verifying…",async()=>{
   try{await signInWithDevice();closePIN();}
   catch(error){
    if(await refreshQuickAccess()){openPIN();setPinError("Biometric verification wasn’t completed. Enter your In360View passcode.");}
    else{closePIN();throw error;}
   }
  });
 };
 const quickLogin=()=>{manualRef.current=true;if(hasDeviceGrant)openPIN();};
 const submitPIN=()=>{
  const problem=passcodeError(pin,pinMode==="setup"?confirmation:undefined);
  if(problem){setPinError(problem);return;}
  if(pinMode==="setup"){finishSetup(pin);return;}
  if(guard.current||pinMode!=="unlock")return;
  const entered=pin;setPin("");setPinError("");
  void run("Unlocking…",async()=>{
   try{await signInWithDevice(entered);closePIN();}
   catch(error){
    if(await refreshQuickAccess()){setPinError(error instanceof Error?error.message:"Unable to unlock. Try again.");}
    else{closePIN();throw error;}
   }
  });
 };
 const forgetDeviceLogin=()=>void run("Removing saved sign-in…",async()=>{
  try{await deviceSignIn?.remove();}
  finally{setHasDeviceGrant(false);setHasBiometrics(false);setHasEnrollment(false);manualRef.current=true;enterEmail("");enterPassword("");void nativeForm.current?.clearAll().catch(()=>{});setPasswordField(n=>n+1);X("");M("");}
 });
 const credentials=useRef({email:"",password:""});
 const enterEmail=(value:string)=>{credentials.current.email=value;E(value);};
 const enterPassword=(value:string)=>{credentials.current.password=value;P(value);};
 const openingGuest=useRef(false);
 const [guestBusy,setGuestBusy]=useState(false),[guestError,setGuestError]=useState("");
 const openGuestEnquiry=async()=>{
  if(openingGuest.current||guard.current)return;
  openingGuest.current=true;
  setGuestBusy(true);
  setGuestError("");
  dismissCredentials();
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
 const launchReady=!launch?.covered;
 useEffect(()=>{
  if(!deviceSignIn||path!=="/sign-in"||!authConfigured)return;
  if(claimInitialDeviceUnlock({ready:launchReady&&deviceChecked,active,saved:hasDeviceGrant,manual:manualRef.current||guard.current})){if(hasBiometrics)biometricLogin();else openPIN();}
 },[launchReady,deviceChecked,active,hasDeviceGrant,hasBiometrics,path]);
 const completePasswordLogin=async(input:{email:string;password:string})=>{
  const result=await signIn(input.email,input.password,deviceSignIn?requestSetup:undefined);
  if(result.setupFailed)Alert.alert("You’re signed in","Quick access couldn’t be renewed securely. Sign in again to retry, or choose Forget quick access if you need to set a new passcode.");
 };
 const submit=(nativePassword?:string)=>{
  if(disabled||guard.current)return;
  manualRef.current=true;
  void run(register?"Creating account…":"Signing in…",async()=>{
   // Claim the submit guard BEFORE awaiting native input, so keyboard Go and the button cannot send twice.
   const input=CredentialForm
    ? await pairedPasswordSubmission(()=>nativeForm.current?.readCredentials()??Promise.reject(Error("Login fields are not ready. Try again.")),register?name:undefined)
    : passwordSubmission(credentials.current,nativePassword,register?name:undefined);
   if("error" in input){X(input.error);if(Platform.OS==="ios")Alert.alert("Check your sign-in details",input.error);return;}
   if(CredentialForm)dismissCredentials();
   if(register){const result=await signUp({...input,name,companyName:company,role});if(result.needsEmailConfirmation){S(false);M("Check your inbox and confirm your email address, then sign in.");}}
   else await completePasswordLogin(input);
   enterPassword("");clearNativePassword();setPasswordField(n=>n+1);dismissCredentials();
  });
 };
 const switchMode=()=>{S(v=>!v);X("");M("");enterPassword("");clearNativePassword();setPasswordField(n=>n+1);manualRef.current=true;};
 const provider=(p:"google"|"apple")=>{if(guard.current||!socialProviders[p])return;dismissCredentials();void run(p==="google"?"Connecting to Google…":"Connecting to Apple…",async()=>{await signInWithProvider(p,setSocialProviders);});};
 return <SafeAreaView onLayout={launch?.onLayout} style={s.root} edges={["top","left","right","bottom"]}><StatusBar style="dark"/>
 {roomyTablet&&<View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
  <Image source={require("../../web/public/images/hero-modern.webp")} accessibilityIgnoresInvertColors resizeMode="cover" style={s.tabletBackground}/>
  <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
   <Defs><LinearGradient id="tabletVellum" x1="0%" y1="0%" x2="0%" y2="100%"><Stop offset="0" stopColor="#FFFFFF" stopOpacity=".34"/><Stop offset=".48" stopColor="#FFFFFF" stopOpacity=".12"/><Stop offset="1" stopColor="#FFFFFF" stopOpacity=".36"/></LinearGradient></Defs>
   <Rect width="100%" height="100%" fill="url(#tabletVellum)"/>
  </Svg>
 </View>}
 <AuthScroll style={{flex:1}} contentContainerStyle={[s.scroll,roomyTablet&&s.tabletScroll]} keyboardShouldPersistTaps="always" automaticallyAdjustKeyboardInsets={Platform.OS==="ios"}>
 {roomyTablet&&<View style={s.tabletBrandRow}><Pressable accessibilityLabel="In360View" accessibilityHint={CredentialForm?"Long press to view local sign-in diagnostics":undefined} onLongPress={CredentialForm?showFillDiagnostics:undefined} delayLongPress={750}><Image onLoadEnd={launch?.onLogoLoadEnd} accessibilityLabel="In360View" source={logo.light} resizeMode="contain" style={s.tabletLogo}/></Pressable></View>}
 <View style={[s.form,roomyTablet&&s.tabletForm]}>
 <View style={[s.blueprintHeader,roomyTablet&&s.tabletHeader]}>
  {!roomyTablet&&<View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
   <Image source={require("../../web/public/images/hero-modern.webp")} accessibilityIgnoresInvertColors resizeMode="cover" style={s.headerPhoto}/>
   <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
    <Defs>
     <LinearGradient id="leftFade" x1="0%" y1="0%" x2="100%" y2="0%"><Stop offset="0" stopColor="#FFFFFF" stopOpacity="1"/><Stop offset=".42" stopColor="#FFFFFF" stopOpacity=".9"/><Stop offset="1" stopColor="#FFFFFF" stopOpacity=".08"/></LinearGradient>
     <LinearGradient id="edgeFade" x1="0%" y1="0%" x2="0%" y2="100%"><Stop offset="0" stopColor="#FFFFFF" stopOpacity=".85"/><Stop offset=".27" stopColor="#FFFFFF" stopOpacity="0"/><Stop offset=".67" stopColor="#FFFFFF" stopOpacity="0"/><Stop offset="1" stopColor="#FFFFFF" stopOpacity="1"/></LinearGradient>
    </Defs>
    <Rect width="100%" height="100%" fill="url(#leftFade)"/><Rect width="100%" height="100%" fill="url(#edgeFade)"/>
   </Svg>
  </View>}
  {!roomyTablet&&<Pressable accessibilityLabel="In360View" accessibilityHint={CredentialForm?"Long press to view local sign-in diagnostics":undefined} onLongPress={CredentialForm?showFillDiagnostics:undefined} delayLongPress={750} style={{alignSelf:"flex-start"}}><Image onLoadEnd={launch?.onLogoLoadEnd} accessibilityLabel="In360View" source={logo.light} resizeMode="contain" style={s.logo}/></Pressable>}
  <Text accessibilityRole="header" style={s.title}>{register?t("Create your account"):t("Welcome Back")}</Text>
  <View style={s.headerMeta}>
   <View style={s.brandLines} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{["#00A8B6","#EFB32B","#D84980"].map(color=><View key={color} style={[s.brandLine,{backgroundColor:color}]}/>)}</View>
   <Text style={s.eyebrow}>{t("Workspace access").toUpperCase()}</Text>
  </View>
 </View>
 <View style={s.authPanel}>
 <View style={s.toggle}>{[false,true].map(v=><Pressable key={String(v)} accessibilityRole="button" accessibilityState={{selected:register===v}} disabled={!!busy} onPress={()=>{if(register!==v)switchMode();}} style={[s.tab,register===v&&s.activeTab]}><Text style={{fontWeight:"700",color:register===v?navy:muted}}>{v?t("Sign up"):t("Sign in")}</Text></Pressable>)}</View>
 {register&&<><Text style={s.label}>{t("Full name")}</Text><AuthField accessibilityLabel={t("Full name")} autoComplete="name" value={name} onChangeText={N} maxLength={160} placeholder={t("Your name")} placeholderTextColor={muted} style={s.single} keyboardAppearance={scheme}/><Text style={s.label}>{t("Account type")}</Text><View style={{flexDirection:"row",flexWrap:"wrap",gap:5}}>{roles.map(r=><Pressable key={r.id} accessibilityRole="button" accessibilityState={{selected:role===r.id}} onPress={()=>R(r.id)} style={[s.role,role===r.id&&{borderColor:navy,backgroundColor:colors.accent}]}><Text style={{fontSize:12,fontWeight:"600",color:role===r.id?navy:ink}}>{t(r.label)}</Text></Pressable>)}</View><Text style={s.label}>{t("Company (optional)")}</Text><AuthField accessibilityLabel={t("Company")} value={company} onChangeText={C} maxLength={160} placeholder={t("Company name")} placeholderTextColor={muted} style={s.single} keyboardAppearance={scheme}/></>}
 {CredentialForm?<CredentialForm ref={nativeForm} register={register} emailLabel={t("Email address")} passwordLabel={t("Password")} emailPlaceholder="name@example.com" passwordPlaceholder={register?t("At least 8 characters"):t("Enter password")} textColor={ink} mutedColor={muted} borderColor={colors.border} cardColor={colors.card} darkKeyboard={dark} showPasswordLabel={t("Show password")} hidePasswordLabel={t("Hide password")} style={{width:"100%",height:Math.ceil(168+Math.max(0,fontScale-1)*92)}} onFieldFocus={()=>{manualRef.current=true;}} onReturn={()=>submit()}/>:<>
 <Text style={s.label}>{t("Email address")}</Text><View style={s.field}><Ionicons name="mail-outline" size={20} color={muted}/><AuthField accessibilityLabel={t("Email address")} placeholder="name@example.com" placeholderTextColor={muted} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" value={email} onChangeText={enterEmail} onFocus={()=>{manualRef.current=true;}} style={s.input} keyboardAppearance={scheme}/></View>
 <Text style={s.label}>{t("Password")}</Text><View style={s.field}><Ionicons name="lock-closed-outline" size={20} color={muted}/><AuthField key={passwordField} accessibilityLabel={t("Password")} placeholder={register?t("At least 8 characters"):t("Enter password")} placeholderTextColor={muted} secureTextEntry={!visible} autoCapitalize="none" autoCorrect={false} autoComplete={register?"new-password":"current-password"} value={password} onChangeText={enterPassword} onFocus={()=>{manualRef.current=true;}} style={s.input} returnKeyType="go" submitBehavior="submit" onSubmitEditing={e=>submit(e.nativeEvent.text)} keyboardAppearance={scheme}/><Pressable accessibilityRole="button" accessibilityLabel={visible?t("Hide password"):t("Show password")} hitSlop={10} onPress={()=>V(v=>!v)}><Ionicons name={visible?"eye-off-outline":"eye-outline"} size={22} color={muted}/></Pressable></View></>}
 {!!error&&<Text accessibilityRole="alert" style={s.error}>{error}</Text>}{!!notice&&<Text accessibilityRole="alert" style={s.notice}>{notice}</Text>}{!authConfigured&&<Text style={s.error}>Mobile sign-in configuration is unavailable.</Text>}
 <View style={s.loginActions}>
  <Pressable accessibilityRole="button" disabled={disabled} onPress={()=>submit()} style={[s.button,{flex:1,minWidth:124,opacity:disabled?.5:1}]}><Text style={s.buttonText}>{busy||(register?t("Create account"):t("Log in"))}</Text></Pressable>
  {!register&&deviceSignIn&&<Pressable accessibilityRole="button" accessibilityLabel="Biometric or In360View passcode login" disabled={disabled||!hasDeviceGrant} onPress={quickLogin} style={[s.quickButton,{opacity:(disabled||!hasDeviceGrant)?0.45:1}]}><Ionicons name="finger-print-outline" color={navy} size={19}/><Text style={[s.deviceText,{color:navy,flexShrink:1,textAlign:"center"}]}>{hasDeviceGrant&&!hasBiometrics?"Passcode":Platform.OS==="ios"?"Face ID / passcode":"Biometrics / passcode"}</Text></Pressable>}
 </View>
 {!register&&deviceSignIn&&<Text style={[s.deviceHint,{textAlign:"center"}]}>{deviceChecked?(hasDeviceGrant?"Quick access is available for your saved account.":hasEnrollment?"Sign in with email and password to renew quick access. Your existing passcode is retained.":"Sign in once to set up your In360View passcode."):"Checking quick access…"}</Text>}
 {!register&&hasEnrollment&&<Pressable accessibilityRole="button" disabled={!!busy} onPress={forgetDeviceLogin} style={s.forgetDevice}><Text style={s.deviceHint}>Forget quick access</Text></Pressable>}
 {Platform.OS!=="web"&&(socialProviders.google||socialProviders.apple)&&<>
 <Text style={s.divider}>{t("Continue with")}</Text>
 <View style={s.providers}>
 {socialProviders.google&&<Pressable accessibilityRole="button" accessibilityLabel={t("Continue with Google")} disabled={!!busy||!authConfigured} onPress={()=>provider("google")} style={s.provider}><Ionicons name="logo-google" size={18} color={dark?ink:"#2459A9"}/><Text style={s.providerText}>Google</Text></Pressable>}
 {socialProviders.apple&&<Pressable accessibilityRole="button" accessibilityLabel={t("Sign in with Apple")} disabled={!!busy||!authConfigured} onPress={()=>provider("apple")} style={s.provider}><Ionicons name="logo-apple" size={19} color={ink}/><Text style={s.providerText}>Apple</Text></Pressable>}
 </View></>}
 <Pressable accessibilityRole="button" onPress={()=>{dismissCredentials();router.push("/offline");}} disabled={!!busy} style={s.offline}><Ionicons name="lock-closed-outline" color={muted} size={17}/><Text style={s.offlineText}>{t("Unlock offline inspections")}</Text></Pressable>
  <Pressable accessibilityRole="button" accessibilityState={{disabled:guestBusy||!!busy,busy:guestBusy}} disabled={guestBusy||!!busy} onPress={()=>void openGuestEnquiry()} style={({pressed})=>[s.guestButton,{opacity:(pressed||guestBusy)?0.65:1}]}>
   <Ionicons name="calendar-outline" size={18} color={navy}/>
   <Text style={s.guestButtonText}>{guestBusy?t("Opening enquiry…"):t("Enquire as a guest")}</Text>
  </Pressable>
  {!!guestError&&<Text accessibilityRole="alert" style={s.error}>{guestError}</Text>}
 </View>
 <LegalLinks color="#12065C"/>
 {__DEV__&&<Text style={s.fine}>Version {Constants.nativeAppVersion??"development"} · Build {Constants.nativeBuildVersion??"development"}</Text>}
 </View></AuthScroll>
 <Modal visible={pinMode!==null} animationType="fade" transparent onRequestClose={()=>{if(pinMode==="setup")finishSetup(null);else if(!busy)closePIN();}}>
  <SafeAreaProvider>
  <SafeAreaView style={s.modalBackdrop} edges={["top","bottom","left","right"]}>
   <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={s.modalScroll}>
    <View accessibilityViewIsModal style={s.modalCard}>
     <Ionicons name="lock-closed-outline" color={navy} size={30} style={{alignSelf:"center"}}/>
     <Text accessibilityRole="header" style={s.unlockTitle}>{pinMode==="setup"?"Create your passcode":"Unlock your workspace"}</Text>
     <Text style={s.unlockBody}>{pinMode==="setup"?"Choose a six-digit In360View passcode for this account on this phone. Biometrics, when available, or your passcode will unlock the app for 30 days.":"Enter your six-digit In360View passcode. This is not your phone’s unlock code."}</Text>
     <Text style={s.label}>{pinMode==="setup"?"New In360View passcode":"In360View passcode"}</Text>
     <TextInput accessibilityLabel="In360View passcode" autoComplete="off" textContentType="none" secureTextEntry keyboardType="number-pad" maxLength={6} value={pin} onChangeText={value=>{setPin(value.replace(/[^0-9]/g,""));setPinError("");}} editable={pinMode==="setup"||!busy} style={s.pinInput} keyboardAppearance={scheme}/>
     {pinMode==="setup"&&<><Text style={s.label}>Confirm passcode</Text><TextInput accessibilityLabel="Confirm passcode" autoComplete="off" textContentType="none" secureTextEntry keyboardType="number-pad" maxLength={6} value={confirmation} onChangeText={value=>{setConfirmation(value.replace(/[^0-9]/g,""));setPinError("");}} style={s.pinInput} keyboardAppearance={scheme}/></>}
     {!!pinError&&<Text accessibilityRole="alert" style={s.error}>{pinError}</Text>}
     <Pressable accessibilityRole="button" disabled={pinMode!=="setup"&&!!busy} onPress={submitPIN} style={s.button}><Text style={s.buttonText}>{pinMode==="setup"?"Set passcode":busy||"Unlock"}</Text></Pressable>
     {pinMode==="unlock"&&hasBiometrics&&<Pressable accessibilityRole="button" disabled={!!busy} onPress={biometricLogin} style={s.deviceButton}><Ionicons name="finger-print-outline" color={navy} size={20}/><Text style={s.deviceText}>{Platform.OS==="ios"?"Use Face ID":"Use biometrics"}</Text></Pressable>}
     <Pressable accessibilityRole="button" disabled={pinMode!=="setup"&&!!busy} onPress={()=>{if(pinMode==="setup")finishSetup(null);else closePIN();}} style={s.forgetDevice}><Text style={[s.deviceText,{color:navy}]}>{pinMode==="setup"?"Not now":"Use email & password"}</Text></Pressable>
     {pinMode==="setup"&&<Text style={[s.deviceHint,{textAlign:"center"}]}>Only set up quick access on a phone you control.</Text>}
    </View>
   </ScrollView>
  </SafeAreaView>
  </SafeAreaProvider>
 </Modal>
 </SafeAreaView>;
}
const styles=(c:LoginTheme,dark:boolean)=>StyleSheet.create({
 unlockTitle:{fontSize:21,fontWeight:"700",textAlign:"center",color:c.foreground},
 unlockBody:{fontSize:14,lineHeight:21,textAlign:"center",color:c.mutedForeground},
 deviceButton:{borderWidth:1,borderColor:c.border,borderRadius:12,alignItems:"center",justifyContent:"center",flexDirection:"row",minHeight:46,gap:8},
 deviceText:{color:c.foreground,fontWeight:"600",fontSize:14},
 deviceHint:{color:c.mutedForeground,fontSize:12,marginTop:2},
 forgetDevice:{minHeight:44,alignItems:"center",justifyContent:"center"},
 root:{flex:1,backgroundColor:"#FFFFFF"},scroll:{flexGrow:1,paddingBottom:12},
 form:{width:"100%",maxWidth:520,alignSelf:"center",paddingHorizontal:16,paddingTop:10,gap:12},
 // The original credential panel retains its exact width, padding and spacing.
 // Roomy iPads use the full-screen faded property photo and a high corner logo.
 // Auto margins centre the form when space permits, but allow scroll for sign-up and keyboards.
 tabletScroll:{paddingTop:18,paddingBottom:28},
 tabletBrandRow:{alignSelf:"stretch",alignItems:"flex-start",paddingHorizontal:32,paddingBottom:18},
 tabletForm:{marginTop:"auto",marginBottom:"auto",paddingTop:12},
 tabletHeader:{paddingTop:12,paddingBottom:14},
 tabletBackground:{...StyleSheet.absoluteFillObject,width:"100%",height:"100%",opacity:.28},
 tabletLogo:{width:180,height:40},
 blueprintHeader:{position:"relative",overflow:"hidden",paddingHorizontal:10,paddingTop:20,paddingBottom:14,gap:12},
 headerPhoto:{...StyleSheet.absoluteFillObject,width:"100%",height:"100%",opacity:.32},
 logo:{width:144,height:32,marginBottom:10},title:{fontSize:24,fontWeight:"700",letterSpacing:-.5,color:"#12065C"},
 eyebrow:{fontSize:10,fontWeight:"700",letterSpacing:1.1,color:"#687080",flexShrink:1,textAlign:"right"},
 headerMeta:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",gap:12,marginTop:10},
 brandLines:{flexDirection:"row",gap:5,marginTop:1},
 brandLine:{width:22,height:3,borderRadius:2},
 authPanel:{backgroundColor:"#171E37",borderWidth:1,borderColor:"#354166",borderRadius:22,paddingHorizontal:18,paddingTop:12,paddingBottom:16,gap:8},
 toggle:{flexDirection:"row",borderBottomWidth:1,borderColor:c.border,marginBottom:4},
 tab:{flex:1,minHeight:46,justifyContent:"center",alignItems:"center",borderBottomWidth:3,borderBottomColor:"transparent"},
 activeTab:{borderBottomColor:c.primary},
 role:{paddingHorizontal:9,minHeight:44,justifyContent:"center",borderColor:c.border,borderWidth:1,borderRadius:8},
 label:{color:c.foreground,fontSize:13,fontWeight:"600",marginTop:4},
 field:{minHeight:48,borderRadius:10,borderWidth:1,borderColor:c.border,backgroundColor:c.card,flexDirection:"row",alignItems:"center",paddingHorizontal:12,gap:8},
 input:{flex:1,minHeight:46,color:c.foreground,fontSize:16,paddingVertical:7},
 single:{minHeight:48,color:c.foreground,borderColor:c.border,borderWidth:1,backgroundColor:c.card,padding:12,fontSize:16,borderRadius:10},
 error:{color:dark?"#FFB2B2":"#B42318",fontSize:13,lineHeight:19},
 notice:{color:dark?"#A6EBCB":"#08754D",fontSize:13,lineHeight:19},
 loginActions:{flexDirection:"row",flexWrap:"wrap",gap:8,alignItems:"stretch"},
 quickButton:{flex:1,minWidth:124,minHeight:48,marginTop:8,borderColor:c.border,backgroundColor:c.card,borderWidth:1,borderRadius:10,justifyContent:"center",alignItems:"center",flexDirection:"row",gap:5,paddingHorizontal:6},
 modalBackdrop:{flex:1,backgroundColor:"rgba(0,0,0,0.55)"},
 modalScroll:{flexGrow:1,justifyContent:"center",padding:22},
 modalCard:{alignSelf:"center",width:"100%",maxWidth:440,backgroundColor:c.card,borderWidth:1,borderColor:c.border,borderRadius:18,padding:22,gap:12},
 pinInput:{height:52,borderRadius:10,borderWidth:1,borderColor:c.border,color:c.foreground,backgroundColor:c.background,textAlign:"center",fontSize:24,letterSpacing:8},
 button:{minHeight:48,backgroundColor:c.primary,marginTop:8,justifyContent:"center",alignItems:"center",borderRadius:10},
 buttonText:{color:c.primaryForeground,fontWeight:"700",fontSize:15},
 offline:{minHeight:44,flexDirection:"row",justifyContent:"center",alignItems:"center",gap:8,marginTop:5},
 offlineText:{color:c.primary,fontSize:13,fontWeight:"600"},
 guestButton:{minHeight:44,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:8},
 guestButtonText:{color:c.primary,fontSize:13,fontWeight:"600"},
 fine:{textAlign:"center",fontSize:11,lineHeight:16,color:"#687080"},
 divider:{textAlign:"center",color:c.mutedForeground,fontSize:12,marginTop:9,marginBottom:2},
 providers:{flexDirection:"row",gap:8},
 provider:{flex:1,minHeight:46,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:8,borderRadius:9,borderWidth:1,borderColor:c.border,backgroundColor:c.card},
 providerText:{color:c.foreground,fontSize:14,fontWeight:"600"}
});


