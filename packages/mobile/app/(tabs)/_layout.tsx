import {useLanguage} from "@/lib/language";
import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { workspaceChrome } from "@/constants/color-tokens";
import { StyleSheet, View } from "react-native";
type IconName = keyof typeof Ionicons.glyphMap;
function TabIcon({name,active,focused,color}:{name:IconName;active:IconName;focused:boolean;color:string}){
 const c=workspaceChrome(useColorScheme()??"light");
 return <View style={{height:28,width:44,borderRadius:14,alignItems:"center",justifyContent:"center",backgroundColor:focused?c.activeSurface:"transparent"}}>
  <Ionicons name={focused?active:name} color={color} size={20}/>
 </View>;
}
export default function TabLayout(){
 const c=workspaceChrome(useColorScheme()??"light");const {t}=useLanguage();
 return <Tabs screenOptions={{headerShown:false,tabBarActiveTintColor:c.active,tabBarInactiveTintColor:c.label,tabBarLabelStyle:{fontSize:10,fontWeight:"600"},tabBarStyle:{backgroundColor:c.surface,borderTopColor:c.rule,borderTopWidth:StyleSheet.hairlineWidth,paddingTop:3},tabBarHideOnKeyboard:true}}>
<Tabs.Screen name="index" options={{title:t("Home"),tabBarIcon:({color,focused})=><TabIcon name="home-outline" active="home" color={color} focused={focused}/>}}/>
<Tabs.Screen name="explore" options={{title:t("Properties"),tabBarIcon:({color,focused})=><TabIcon name="business-outline" active="business" color={color} focused={focused}/>}}/>
<Tabs.Screen name="diary-management" options={{title:t("Diary"),tabBarAccessibilityLabel:t("Diary management"),tabBarIcon:({color,focused})=><TabIcon name="calendar-outline" active="calendar" color={color} focused={focused}/>}}/>
<Tabs.Screen name="reports" options={{href:null}}/>
<Tabs.Screen name="guru" options={{title:"Guru",tabBarIcon:({color,focused})=><TabIcon name="sparkles-outline" active="sparkles" color={color} focused={focused}/>}}/>
<Tabs.Screen name="account" options={{title:t("Account"),tabBarIcon:({color,focused})=><TabIcon name="person-outline" active="person" color={color} focused={focused}/>}}/>
</Tabs>;}
