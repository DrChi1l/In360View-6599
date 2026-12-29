import {Ionicons} from "@expo/vector-icons";
import {Platform,Pressable,Text,View,useWindowDimensions} from "react-native";
import {useColors} from "@/hooks/use-colors";
import {recordNativeInteraction} from "@/lib/native-idle";
import {Action,Line} from "@/components/mobile-ui";

function DestinationButton({label,destination,primary=false,disabled,onPress,stacked,wideHeading}:{label:string;destination?:string;primary?:boolean;disabled:boolean;onPress:()=>void;stacked:boolean;wideHeading:boolean}){
 const c=useColors();const {fontScale}=useWindowDimensions();
 const color=primary?c.primaryForeground:c.primary;
 return <Pressable accessibilityRole="button" accessibilityLabel={destination?label+" ("+destination+")":label}
  accessibilityState={{disabled}} disabled={disabled} onPress={()=>{if(Platform.OS!=="web")recordNativeInteraction();onPress();}}
  style={({pressed})=>({flex:stacked?undefined:1,minWidth:0,minHeight:52,alignSelf:"stretch",paddingHorizontal:8,paddingVertical:5,justifyContent:"flex-start",alignItems:"center",gap:1,borderRadius:10,borderWidth:1,borderColor:primary?c.primary:c.border,backgroundColor:primary?c.primary:c.card,opacity:disabled?.45:pressed?.72:1})}>
   <View style={{flexDirection:"row",alignItems:"center",justifyContent:"center",gap:3,minHeight:(stacked||wideHeading?16:32)*fontScale}}>
    {!primary&&<Ionicons name="arrow-back" size={16} color={color}/>}
    <Text style={{color,fontSize:13,fontWeight:"600",lineHeight:16,textAlign:"center",flexShrink:1}}>{label}</Text>
    {primary&&<Ionicons name="arrow-forward" size={16} color={color}/>}
   </View>
   {!!destination&&<Text numberOfLines={3} style={{color,fontSize:12,lineHeight:14,textAlign:"center"}}>({destination})</Text>}
 </Pressable>;
}

export function InspectionItemNavigation({previousName,nextName,roomName,disabled,busy,note,onSave,onPrevious,onNext}:{previousName?:string;nextName?:string;roomName:string;disabled:boolean;busy:boolean;note?:string;onSave:()=>void;onPrevious:()=>void;onNext:()=>void}){
 const c=useColors();const {fontScale,width}=useWindowDimensions();
 const stacked=fontScale>=1.5||width<320;
 const wideHeading=width>=320&&fontScale<=1.1;
 return <View style={{paddingHorizontal:16,paddingVertical:6,gap:4,borderTopWidth:1,borderColor:c.border,backgroundColor:c.card}}>
  {!!note&&<Line muted>{note}</Line>}
  <Action kind="secondary" label={busy?"Saving…":"Save here"} icon="checkmark-outline" disabled={disabled} onPress={onSave}/>
  <View style={{flexDirection:stacked?"column":"row",alignItems:"stretch",gap:8}}>
   <DestinationButton label="Save & previous" stacked={stacked} wideHeading={wideHeading} destination={previousName??"First item"} disabled={disabled||!previousName} onPress={onPrevious}/>
   <DestinationButton label={nextName?"Save & next":"Save & review room"} stacked={stacked} wideHeading={wideHeading} destination={nextName??roomName} primary disabled={disabled} onPress={onNext}/>
  </View>
 </View>;
}
