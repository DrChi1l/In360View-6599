import {useLanguage} from "@/lib/language";
import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useColors } from "@/hooks/use-colors";
import { View } from "react-native";
type IconName = keyof typeof Ionicons.glyphMap;
function TabIcon({name,active,focused,color}:{name:IconName;active:IconName;focused:boolean;color:string}){return <View style={{height:28,width:48,borderRadius:3,alignItems:"center",justifyContent:"center",backgroundColor:"transparent",borderTopWidth:focused?2:0,borderTopColor:color}}><Ionicons name={focused?active:name} color={color} size={22}/></View>;}
export default function TabLayout(){const c=useColors();const {t}=useLanguage();return <Tabs screenOptions={{headerShown:false,tabBarActiveTintColor:c.primary,tabBarInactiveTintColor:c.mutedForeground,tabBarLabelStyle:{fontSize:11,fontWeight:"600"},tabBarStyle:{backgroundColor:c.card,borderTopColor:c.border,paddingTop:5},tabBarHideOnKeyboard:true}}>
<Tabs.Screen name="index" options={{title:t("Home"),tabBarIcon:({color,focused})=><TabIcon name="home-outline" active="home" color={color} focused={focused}/>}}/>
<Tabs.Screen name="explore" options={{title:t("Properties"),tabBarIcon:({color,focused})=><TabIcon name="business-outline" active="business" color={color} focused={focused}/>}}/>
<Tabs.Screen name="reports" options={{title:t("Reports"),tabBarIcon:({color,focused})=><TabIcon name="document-text-outline" active="document-text" color={color} focused={focused}/>}}/>
<Tabs.Screen name="bookings" options={{title:t("Bookings"),tabBarIcon:({color,focused})=><TabIcon name="calendar-outline" active="calendar" color={color} focused={focused}/>}}/>
<Tabs.Screen name="guru" options={{href:null}}/>
<Tabs.Screen name="account" options={{title:t("Account"),tabBarIcon:({color,focused})=><TabIcon name="person-outline" active="person" color={color} focused={focused}/>}}/>
</Tabs>;}
