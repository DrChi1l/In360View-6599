import { useRouter } from "expo-router";
import { useState } from "react";
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { authConfigured, signIn } from "@/lib/session";

const navy = "#12065C";
export default function SignIn() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const disabled = busy || !authConfigured || !email.trim() || !password;
  async function submit() {
    if (disabled) return;
    setBusy(true); setError("");
    try { await signIn(email, password); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to sign in."); }
    finally { setPassword(""); setBusy(false); }
  }
  return <View style={s.root}>
    <StatusBar style="dark"/>
    <SafeAreaView edges={["top","left","right"]} style={s.safe}>
      <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.scroll} bounces={false}>
          <View style={s.hero}>
            <Image accessibilityLabel="In360View" source={require("../../web/public/images/logo-wordmark.png")} resizeMode="contain" style={s.logo}/>
            <Text style={s.strap}>INVENTORIES · INSPECTIONS · REPORTS</Text>
          </View>
          <SafeAreaView edges={["bottom"]} style={s.sheet}>
            <View style={s.handle}/>
            <Text style={s.title}>Welcome back</Text>
            <Text style={s.subtitle}>Sign in to your In360View workspace.</Text>
            <Text style={s.label}>Email address</Text>
            <View style={s.field}>
              <Ionicons name="mail-outline" size={21} color="#C5BFE1"/>
              <TextInput accessibilityLabel="Email address" placeholder="name@example.com" placeholderTextColor="#BCB6D9" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" value={email} onChangeText={setEmail} style={s.input}/>
            </View>
            <Text style={s.label}>Password</Text>
            <View style={s.field}>
              <Ionicons name="lock-closed-outline" size={21} color="#C5BFE1"/>
              <TextInput accessibilityLabel="Password" placeholder="Enter password" placeholderTextColor="#BCB6D9" secureTextEntry={!visible} autoCapitalize="none" autoCorrect={false} autoComplete="current-password" value={password} onChangeText={setPassword} style={s.input} onSubmitEditing={()=>void submit()} returnKeyType="go"/>
              <Pressable accessibilityRole="button" accessibilityLabel={visible?"Hide password":"Show password"} hitSlop={10} onPress={()=>setVisible(v=>!v)}>
                <Ionicons name={visible?"eye-off-outline":"eye-outline"} size={23} color="#DDD8F4"/>
              </Pressable>
            </View>
            {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
            {!authConfigured && <Text style={s.error}>Mobile sign-in configuration is unavailable.</Text>}
            <Pressable accessibilityRole="button" disabled={disabled} onPress={()=>void submit()} style={({pressed})=>[s.button,{opacity:disabled?.55:pressed?.86:1}]}>
              <Text style={s.buttonText}>{busy?"Signing in…":"Sign in"}</Text><Ionicons name="arrow-forward" size={20} color={navy}/>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={()=>router.push("/offline")} style={s.offline}>
              <Ionicons name="lock-closed-outline" color="#DBD6F1" size={17}/><Text style={s.offlineText}>Unlock offline inspections</Text>
            </Pressable>
            <Text style={s.footer}>Offline access requires an enrolled device.</Text>
          </SafeAreaView>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </View>;
}
const s=StyleSheet.create({
 root:{flex:1,backgroundColor:navy},safe:{flex:1,backgroundColor:"#FFFFFF"},scroll:{flexGrow:1,backgroundColor:"#FFFFFF"},
 hero:{flex:1,minHeight:210,justifyContent:"center",alignItems:"center",paddingHorizontal:28,paddingVertical:35,gap:13},
 logo:{width:"85%",maxWidth:300,height:76},strap:{color:"#716B86",fontSize:10,fontWeight:"600",letterSpacing:1.55,textAlign:"center"},
 sheet:{backgroundColor:navy,borderTopLeftRadius:32,borderTopRightRadius:32,paddingHorizontal:26,paddingTop:17,paddingBottom:22,gap:10},
 handle:{width:34,height:4,borderRadius:2,backgroundColor:"#51468E",alignSelf:"center",marginBottom:13},
 title:{fontSize:31,fontWeight:"700",letterSpacing:-.9,color:"#FFFFFF"},subtitle:{fontSize:15,color:"#D3CEE9",marginBottom:10,lineHeight:21},
 label:{color:"#ECE9F9",fontSize:13,fontWeight:"600",marginTop:3},field:{minHeight:54,borderRadius:15,borderWidth:1,borderColor:"#44387C",backgroundColor:"#281C70",flexDirection:"row",alignItems:"center",paddingHorizontal:14,gap:12},
 input:{flex:1,minHeight:52,color:"#FFFFFF",fontSize:16,paddingVertical:10},error:{color:"#FFD4D4",fontSize:13,lineHeight:19},
 button:{minHeight:54,borderRadius:15,backgroundColor:"#FFFFFF",marginTop:11,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:10},buttonText:{color:navy,fontWeight:"700",fontSize:16},
 offline:{minHeight:44,flexDirection:"row",justifyContent:"center",alignItems:"center",gap:8},offlineText:{color:"#E2DDF6",fontSize:14,fontWeight:"600"},footer:{textAlign:"center",fontSize:11,color:"#BFB8DE"}
});
