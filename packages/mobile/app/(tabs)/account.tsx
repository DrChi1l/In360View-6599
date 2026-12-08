import {useLanguage} from "@/lib/language";
import {LanguagePicker} from "@/components/language-picker";
import Constants from "expo-constants";
import {useState} from "react";
import {Alert,Linking,Platform,Pressable,Text,View} from "react-native";
import {useRouter} from "expo-router";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {Ionicons} from "@expo/vector-icons";
import {client,orpc} from "@/lib/api";
import {disableAdminNotifications} from "@/lib/admin-notifications";
import {signOut} from "@/lib/session";
import {Screen,Panel,Line,Action,QueryState,Section,brand} from "@/components/mobile-ui";
import {legalUrls,openLegalUrl} from "@/components/legal-links";
import {Field,useWork} from "@/components/editor-ui";
import {useColors} from "@/hooks/use-colors";
type Icon=keyof typeof Ionicons.glyphMap;
function MenuRow({label,icon,onPress,detail,danger=false,external=false}:{label:string;icon:Icon;onPress:()=>void;detail?:string;danger?:boolean;external?:boolean}){
 const c=useColors();return <Pressable accessibilityRole={external?"link":"button"} accessibilityLabel={label} onPress={onPress} style={({pressed})=>({minHeight:44,flexDirection:"row",alignItems:"center",gap:12,paddingHorizontal:12,paddingVertical:9,borderBottomWidth:1,borderBottomColor:c.border,backgroundColor:pressed?c.background:c.card})}>
 <Ionicons name={icon} size={19} color={danger?c.destructive:c.primary}/><View style={{flex:1,gap:2}}><Text style={{fontSize:14,fontWeight:"500",color:danger?c.destructive:c.foreground}}>{label}</Text>{detail&&<Text style={{fontSize:12,color:c.mutedForeground}}>{detail}</Text>}</View><Ionicons name="chevron-forward" size={15} color={c.mutedForeground}/></Pressable>
}
export default function Account(){
 const {t}=useLanguage();const router=useRouter(),cache=useQueryClient(),work=useWork();const q=useQuery(orpc.account.me.queryOptions());const c=useColors();
 const [section,S]=useState<"menu"|"settings"|"sync"|"features"|"legal">("menu");const [name,N]=useState(""),[company,C]=useState(""),[phone,P]=useState("");
 const version=Constants.nativeAppVersion??Constants.expoConfig?.version??"Unknown";const build=Constants.nativeBuildVersion??"Development";
 const website=(url:string)=>void Linking.openURL(url).catch(()=>Alert.alert("Unable to open website","Please visit in360view.co.uk in your browser."));
 const back=()=>S("menu");
 return <Screen title={section==="menu"?t("Account"):section==="settings"?t("Settings"):section==="sync"?t("Sync settings"):section==="legal"?t("Legal & privacy"):t("What's new")} subtitle={section==="menu"?t("Manage your workspace"):undefined}>
 {section!=="menu"&&<Action kind="quiet" icon="chevron-back" label={t("Back to account")} onPress={back}/>}
 <QueryState loading={q.isPending} error={q.isError} retry={()=>void q.refetch()}/>
 {section==="menu"&&<>
 {q.data&&<Panel><View style={{flexDirection:"row",alignItems:"center",gap:10}}><View style={{height:36,width:36,backgroundColor:c.accent,alignItems:"center",justifyContent:"center",borderRadius:3}}><Ionicons name="person-outline" size={19} color={c.primary}/></View><View style={{flex:1}}><Line>{q.data.name}</Line><Line muted>{q.data.email}</Line><Line muted>{[q.data.companyName,q.data.role].filter(Boolean).join(" · ")}</Line></View></View></Panel>}
 <Action kind="primary" icon="cloud-offline-outline" label={t("Offline workspace")} onPress={()=>router.push("/offline")}/>
 <Section title={t("Workspace")}/>
 <View style={{backgroundColor:c.card,borderColor:c.border,borderWidth:1,borderRadius:3,overflow:"hidden"}}>
 {q.data?.role==="admin"&&Platform.OS!=="web"&&<MenuRow label={t("Notifications")} icon="notifications-outline" onPress={()=>router.push("/admin-notifications")}/>}
 <MenuRow label={t("Properties")} icon="home-outline" onPress={()=>router.push("/(tabs)/explore")}/>
 <MenuRow label={t("Invoices")} icon="receipt-outline" onPress={()=>router.push("/invoices")}/>
 <MenuRow label={t("Reports")} icon="document-text-outline" onPress={()=>router.push("/(tabs)/reports")}/>
 <MenuRow label={q.data?.role==="admin"?"Inspection diary":q.data?.role==="agency"||q.data?.role==="landlord"?"My mid-term inspections":"My inspection diary"} icon="calendar-outline" onPress={()=>router.push("/diary")}/>
 {q.data&&q.data.role!=="admin"&&<MenuRow label="My inspection requests" icon="list-outline" onPress={()=>router.push({pathname:"/diary",params:{mode:"tracking"}})}/>}
 {q.data?.role==="admin"&&<MenuRow label={t("Clients")} icon="people-outline" onPress={()=>router.push("/clients")}/>}
 {(q.data?.role==="agency"||q.data?.role==="landlord")&&<MenuRow label={t("Published reports")} icon="document-text-outline" onPress={()=>router.push("/published-reports")}/>}
 {q.data?.role==="admin"&&<MenuRow label="Website enquiries" icon="briefcase-outline" onPress={()=>router.push({pathname:"/diary",params:{mode:"bookings"}})}/>}
 </View>
 <Section title="In360View"/><LanguagePicker/>
 <View style={{backgroundColor:c.card,borderColor:c.border,borderWidth:1,borderRadius:3,overflow:"hidden"}}>
 <MenuRow label={t("Settings")} icon="settings-outline" onPress={()=>{if(!q.data)return;N(q.data.name);C(q.data.companyName??"");P(q.data.phone??"");S("settings");}}/>
 <MenuRow label={t("Sync settings")} icon="sync-outline" onPress={()=>S("sync")}/>
 <MenuRow label={t("New features")} icon="gift-outline" onPress={()=>S("features")}/>
 <MenuRow label={t("Legal & privacy")} icon="shield-checkmark-outline" onPress={()=>S("legal")}/>
 <MenuRow label={t("Support")} icon="help-buoy-outline" onPress={()=>website("https://www.in360view.co.uk/contact")}/>
 </View>
 <MenuRow label={t("Log out")} icon="log-out-outline" danger onPress={()=>Alert.alert(t("Sign out?"),t("Saved offline drafts remain on this device."),[{text:t("Cancel"),style:"cancel"},{text:t("Sign out"),style:"destructive",onPress:()=>void (async()=>{await disableAdminNotifications().catch(()=>null);await signOut();})()}])}/>
 <Text style={{textAlign:"center",fontSize:11,color:c.mutedForeground,paddingVertical:8}}>In360View {version} · Build {build}</Text>
 </>}
 {section==="settings"&&<Panel><Section title={t("Profile")}/><Field label={t("Name")} value={name} onChange={N}/><Line muted>{q.data?.email}</Line><Field label={t("Company")} value={company} onChange={C}/><Field label={t("Telephone")} value={phone} onChange={P}/>{work.error&&<Line>{work.error}</Line>}<Action label={work.busy?t("Saving…"):t("Save changes")} disabled={work.busy||!name.trim()||name.trim().length>160||company.length>160||phone.length>40} onPress={()=>work.run(async()=>{await client.account.updateProfile({name:name.trim(),companyName:company.trim()||null,phone:phone.trim()||null});await cache.invalidateQueries();back();})}/></Panel>}
 {section==="sync"&&<Panel><Section title={t("Online reports")}/><Line>Changes saved online use the same account and database as the website.</Line><Section title={t("Offline drafts")}/><Line>Download a draft before your visit. Offline photos stay encrypted on this phone until you choose Sync photos. Do not delete the app while unsynced photos remain.</Line><Action kind="secondary" label={t("Manage downloaded reports")} icon="cloud-download-outline" onPress={()=>router.push("/offline")}/></Panel>}
 {section==="legal"&&<Panel><Section title="In360View notices"/><Line muted>Opening a notice uses your browser and requires internet access.</Line>
 <MenuRow external label="Platform privacy" detail="About app accounts and report data" icon="shield-checkmark-outline" onPress={()=>openLegalUrl(legalUrls.platformPrivacy)}/>
 <MenuRow external label="Inspection booking terms" detail="Terms for booking an In360View inspection" icon="document-text-outline" onPress={()=>openLegalUrl(legalUrls.bookingTerms)}/>
 <MenuRow external label="Inspection booking privacy" detail="How In360View uses data for its inspection services" icon="lock-closed-outline" onPress={()=>openLegalUrl(legalUrls.inspectionPrivacy)}/>
 </Panel>}
 {section==="features"&&<Panel><Section title={"Version "+version}/><Line>Compact account menu, profile settings and an inspection diary with scheduling, editing and cancellation.</Line><Line muted>Native 360° tours and automatic offline synchronisation are not yet available.</Line></Panel>}
 </Screen>;
}
