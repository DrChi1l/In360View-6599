import {useStartupScreen} from "@/lib/startup-screen";
import {useLanguage} from "@/lib/language";
import {LanguagePicker} from "@/components/language-picker";
import {useRouter} from "expo-router";
import {useState,useRef,useEffect} from "react";
import {Image,Pressable,Text,View,StyleSheet,Keyboard,PanResponder,BackHandler,ScrollView,Linking,Platform} from "react-native";
import {SafeAreaView} from "react-native-safe-area-context";
import {StatusBar} from "expo-status-bar";
import {Ionicons} from "@expo/vector-icons";
import Constants from "expo-constants";
import {openBrowserAsync} from "expo-web-browser";
import {authConfigured,signIn,signUp,signInWithProvider} from "@/lib/session";
import {LegalLinks} from "@/components/legal-links";
import {FocusInput,KeyboardScroll} from "@/components/keyboard-scroll";
const navy="#12065C",ink="#171A26",muted="#626878";
const roles=[{id:"clerk",label:"Inventory clerk"},{id:"agency",label:"Estate agent"},{id:"landlord",label:"Landlord"}] as const;
type Role=typeof roles[number]["id"];
export default function SignIn(){
 const router=useRouter();const {t,language}=useLanguage();
 const launch=useStartupScreen("sign-in","ready");
 const [register,S]=useState(false),[email,E]=useState(""),[password,P]=useState(""),[name,N]=useState(""),[company,C]=useState(""),[role,R]=useState<Role>("clerk"),[visible,V]=useState(false),[busy,B]=useState(""),[error,X]=useState(""),[notice,M]=useState(""),[social,showSocial]=useState(false);
 const guard=useRef(false);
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
 const run=async(label:string,fn:()=>Promise<void>)=>{if(guard.current)return;guard.current=true;B(label);X("");M("");try{await fn();}catch(e){X(e instanceof Error?e.message:"Unable to continue. Try again.");}finally{guard.current=false;B("");}};
 const disabled=!!busy||!authConfigured||!/^\S+@\S+\.\S+$/.test(email.trim())||!password||(register&&(!name.trim()||password.length<8));
 const submit=()=>{if(disabled)return;Keyboard.dismiss();void run(register?"Creating account…":"Signing in…",async()=>{if(register){const result=await signUp({email,password,name,companyName:company,role});if(result.needsEmailConfirmation){S(false);M("Check your inbox and confirm your email address, then sign in.");}}else await signIn(email,password);P("");});};
 const switchMode=()=>{S(v=>!v);X("");M("");P("");};
 const openSocial=()=>{if(guard.current)return;Keyboard.dismiss();showSocial(true);};
 const closeSocial=()=>showSocial(false);
 const up=useRef(PanResponder.create({onMoveShouldSetPanResponder:(_,g)=>g.dy< -9&&Math.abs(g.dy)>Math.abs(g.dx),onPanResponderRelease:(_,g)=>{if(g.dy< -24||g.vy<-.4)openSocial();}})).current;
 const down=useRef(PanResponder.create({onMoveShouldSetPanResponder:(_,g)=>g.dy>9&&Math.abs(g.dy)>Math.abs(g.dx),onPanResponderRelease:(_,g)=>{if(g.dy>24||g.vy>.4)closeSocial();}})).current;
 useEffect(()=>{if(!social)return;const sub=BackHandler.addEventListener("hardwareBackPress",()=>{closeSocial();return true;});return()=>sub.remove();},[social]);
 const provider=(p:"google"|"apple")=>{closeSocial();void run(p==="google"?"Connecting to Google…":"Connecting to Apple…",async()=>{await signInWithProvider(p);});};
 return <SafeAreaView onLayout={launch?.onLayout} style={s.root} edges={["top","left","right","bottom"]}><StatusBar style="dark"/>
 <View style={{flex:1}} importantForAccessibility={social?"no-hide-descendants":"auto"} accessibilityElementsHidden={social}>
 <KeyboardScroll style={{flex:1}} contentContainerStyle={s.scroll}>
 <View style={s.hero}><Image onLoadEnd={launch?.onLogoLoadEnd} accessibilityLabel="In360View" source={require("../../web/public/images/logo-wordmark.png")} resizeMode="contain" style={s.logo}/><Text style={s.strap}>{t("INVENTORIES · INSPECTIONS · REPORTS")}</Text></View>
 <View style={s.form}><LanguagePicker light/>
 <View style={s.guestCard}>
  <Text style={s.guestHeading}>{t("Need a one-off inventory?")}</Text>
  <Text style={s.subtitle}>{t("No account needed. We’ll confirm availability by email.")}</Text>
  <Pressable accessibilityRole="button" accessibilityState={{disabled:guestBusy||!!busy,busy:guestBusy}} disabled={guestBusy||!!busy} onPress={()=>void openGuestEnquiry()} style={({pressed})=>[s.guestButton,{opacity:(pressed||guestBusy)?0.65:1}]}>
   <Ionicons name="calendar-outline" size={18} color={navy}/>
   <Text style={s.guestButtonText}>{guestBusy?t("Opening enquiry…"):t("Enquire as a guest")}</Text>
  </Pressable>
  {!!guestError&&<Text accessibilityRole="alert" style={s.error}>{guestError}</Text>}
 </View>
 <Text style={s.title}>{register?t("Create your account"):t("Welcome back")}</Text><Text style={s.subtitle}>{register?t("Start your In360View workspace."):t("Sign in to your In360View workspace.")}</Text>
 <View style={s.toggle}>{[false,true].map(v=><Pressable key={String(v)} accessibilityRole="button" accessibilityState={{selected:register===v}} disabled={!!busy} onPress={()=>{if(register!==v)switchMode();}} style={[s.tab,register===v&&s.activeTab]}><Text style={{fontWeight:"600",color:register===v?navy:muted}}>{v?t("Sign up"):t("Log in")}</Text></Pressable>)}</View>
 {register&&<><Text style={s.label}>{t("Full name")}</Text><FocusInput accessibilityLabel={t("Full name")} autoComplete="name" value={name} onChangeText={N} maxLength={160} placeholder={t("Your name")} placeholderTextColor={muted} style={s.single} keyboardAppearance="light"/><Text style={s.label}>{t("Account type")}</Text><View style={{flexDirection:"row",flexWrap:"wrap",gap:5}}>{roles.map(r=><Pressable key={r.id} accessibilityRole="button" accessibilityState={{selected:role===r.id}} onPress={()=>R(r.id)} style={[s.role,role===r.id&&{borderColor:navy,backgroundColor:"#F4F4F6"}]}><Text style={{fontSize:12,fontWeight:"600",color:role===r.id?navy:ink}}>{t(r.label)}</Text></Pressable>)}</View><Text style={s.label}>{t("Company (optional)")}</Text><FocusInput accessibilityLabel={t("Company")} value={company} onChangeText={C} maxLength={160} placeholder={t("Company name")} placeholderTextColor={muted} style={s.single} keyboardAppearance="light"/></>}
 <Text style={s.label}>{t("Email address")}</Text><View style={s.field}><Ionicons name="mail-outline" size={20} color={muted}/><FocusInput accessibilityLabel={t("Email address")} placeholder="name@example.com" placeholderTextColor={muted} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" value={email} onChangeText={E} style={s.input} keyboardAppearance="light"/></View>
 <Text style={s.label}>{t("Password")}</Text><View style={s.field}><Ionicons name="lock-closed-outline" size={20} color={muted}/><FocusInput accessibilityLabel={t("Password")} placeholder={register?t("At least 8 characters"):t("Enter password")} placeholderTextColor={muted} secureTextEntry={!visible} autoCapitalize="none" autoCorrect={false} autoComplete={register?"new-password":"current-password"} value={password} onChangeText={P} style={s.input} onSubmitEditing={submit} keyboardAppearance="light"/><Pressable accessibilityRole="button" accessibilityLabel={visible?t("Hide password"):t("Show password")} hitSlop={10} onPress={()=>V(v=>!v)}><Ionicons name={visible?"eye-off-outline":"eye-outline"} size={22} color={muted}/></Pressable></View>
 {!!error&&<Text accessibilityRole="alert" style={s.error}>{error}</Text>}{!!notice&&<Text accessibilityRole="alert" style={s.notice}>{notice}</Text>}{!authConfigured&&<Text style={s.error}>Mobile sign-in configuration is unavailable.</Text>}
 <LegalLinks color={navy}/>
 <Pressable accessibilityRole="button" disabled={disabled} onPress={submit} style={[s.button,{opacity:disabled?.5:1}]}><Text style={s.buttonText}>{busy||(register?t("Create account"):t("Log in"))}</Text></Pressable>
 <Pressable accessibilityRole="button" onPress={()=>router.push("/offline")} disabled={!!busy} style={s.offline}><Ionicons name="lock-closed-outline" color={muted} size={17}/><Text style={s.offlineText}>{t("Unlock offline inspections")}</Text></Pressable>
 </View>
 <View style={s.footer}><Text style={s.fine}>Version {Constants.nativeAppVersion??"development"} · Build {Constants.nativeBuildVersion??"development"}</Text></View>
 <View style={s.launcher} {...up.panHandlers}><Pressable accessibilityRole="button" accessibilityLabel="Other sign-in options, swipe up or tap" disabled={!!busy} onPress={openSocial} style={{alignItems:"center",paddingVertical:10,gap:5}}><View style={s.handle}/><Ionicons name="chevron-up" size={17} color={muted}/><Text style={{fontSize:13,fontWeight:"600",color:ink}}>{t("Other sign-in options")}</Text><Text style={s.fine}>{t("Swipe up or tap · Google / Apple")}</Text></Pressable></View>
 </KeyboardScroll></View>
 {social&&<View style={StyleSheet.absoluteFill} accessibilityViewIsModal><Pressable accessibilityRole="button" accessibilityLabel="Close sign-in options" onPress={closeSocial} style={[StyleSheet.absoluteFill,{backgroundColor:"rgba(0,0,0,.30)"}]}/><View style={s.socialSheet}>
 <View style={s.sheetHandle} {...down.panHandlers}><View style={s.handle}/><Text style={s.fine}>{t("Swipe down to close")}</Text></View>
 <ScrollView bounces={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:18,gap:10}}><View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}><Text style={{fontSize:20,fontWeight:"700",color:ink}}>{t("Continue with")}</Text><Pressable accessibilityRole="button" accessibilityLabel={t("Close")} onPress={closeSocial} hitSlop={12}><Ionicons name="close-outline" size={24} color={ink}/></Pressable></View><Text style={s.subtitle}>{t("Sign in or create an account using your existing account.")}</Text>
 <LegalLinks color={navy}/>
 <Pressable accessibilityRole="button" disabled={!!busy||!authConfigured} onPress={()=>provider("google")} style={s.provider}><Ionicons name="logo-google" size={20} color="#4285F4"/><Text style={{color:"#202124",fontSize:15,fontWeight:"600"}}>{t("Continue with Google")}</Text></Pressable>
 <Pressable accessibilityRole="button" disabled={!!busy||!authConfigured} onPress={()=>provider("apple")} style={[s.provider,{backgroundColor:"#000",borderColor:"#000"}]}><Ionicons name="logo-apple" size={23} color="white"/><Text style={{color:"white",fontSize:15,fontWeight:"600"}}>{t("Sign in with Apple")}</Text></Pressable></ScrollView></View></View>}
 </SafeAreaView>;
}
const s=StyleSheet.create({
 guestCard:{backgroundColor:"#F7F7FB",borderColor:"#DFDFEA",borderWidth:1,borderRadius:4,padding:12,marginTop:4,marginBottom:6,gap:4},
 guestHeading:{fontSize:15,fontWeight:"700",color:ink},
 guestButton:{minHeight:44,flexDirection:"row",alignItems:"center",gap:8,alignSelf:"stretch"},
 guestButtonText:{color:navy,fontSize:14,fontWeight:"700"},
 root:{flex:1,backgroundColor:"#FFFFFF"},scroll:{flexGrow:1,paddingBottom:6},hero:{minHeight:132,justifyContent:"center",alignItems:"center",paddingHorizontal:20,paddingVertical:20,gap:9,backgroundColor:"#FFFFFF"},logo:{width:"86%",maxWidth:245,height:62},strap:{fontSize:10,fontWeight:"600",letterSpacing:1.1,textAlign:"center",color:muted},form:{width:"100%",maxWidth:540,alignSelf:"center",paddingHorizontal:22,paddingVertical:10,gap:8},title:{fontSize:25,fontWeight:"700",letterSpacing:-.6,color:ink},subtitle:{fontSize:13,color:muted,lineHeight:19},toggle:{flexDirection:"row",borderColor:"#E0E2E6",backgroundColor:"#F5F6F7",borderWidth:1,padding:3,gap:3,marginVertical:6},tab:{flex:1,minHeight:40,justifyContent:"center",alignItems:"center"},activeTab:{backgroundColor:"white",borderColor:"#D9DBE0",borderWidth:1},role:{padding:9,minHeight:40,justifyContent:"center",borderColor:"#D9DBE0",borderWidth:1,borderRadius:3},label:{color:ink,fontSize:13,fontWeight:"600",marginTop:2},field:{minHeight:46,borderRadius:3,borderWidth:1,borderColor:"#DADDE3",backgroundColor:"#FFFFFF",flexDirection:"row",alignItems:"center",paddingHorizontal:10,gap:8},input:{flex:1,minHeight:44,color:ink,fontSize:15,paddingVertical:7},single:{minHeight:46,color:ink,borderColor:"#DADDE3",borderWidth:1,backgroundColor:"white",padding:10,fontSize:15,borderRadius:3},error:{color:"#B42318",fontSize:13,lineHeight:19},notice:{color:"#08754D",fontSize:13,lineHeight:19},button:{minHeight:48,backgroundColor:navy,marginTop:8,justifyContent:"center",alignItems:"center",borderRadius:3},buttonText:{color:"white",fontWeight:"700",fontSize:15},offline:{minHeight:44,flexDirection:"row",justifyContent:"center",alignItems:"center",gap:8},offlineText:{color:muted,fontSize:13,fontWeight:"600"},footer:{flexGrow:1,justifyContent:"flex-end",alignItems:"center",gap:5,paddingVertical:12},fine:{textAlign:"center",fontSize:11,lineHeight:16,color:muted},launcher:{borderTopWidth:1,borderTopColor:"#E3E5E9",backgroundColor:"#FAFAFA",marginTop:5},handle:{width:34,height:4,borderRadius:2,backgroundColor:"#C7C9CE"},socialSheet:{position:"absolute",bottom:0,left:0,right:0,maxHeight:"85%",backgroundColor:"white",borderTopLeftRadius:18,borderTopRightRadius:18,paddingBottom:10},sheetHandle:{alignItems:"center",paddingVertical:10,gap:5},provider:{minHeight:49,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:10,borderRadius:4,borderWidth:1,borderColor:"#DADCE0",backgroundColor:"white"}
});