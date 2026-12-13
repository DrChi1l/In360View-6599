import {useState} from "react";
import {KeyboardAvoidingView,Modal,Platform,Pressable,Text,View} from "react-native";
import {Ionicons} from "@expo/vector-icons";
import {Action,Line} from "@/components/mobile-ui";
import {FocusInput} from "@/components/keyboard-scroll";
import {useColors} from "@/hooks/use-colors";
import {cleanRoomName} from "@/lib/room-quick-actions";

type Props={
 name:string;completed:boolean;disabled?:boolean;deleteWarning?:string;deleteSummary:string;
 onRename?:(name:string)=>Promise<void>;
 onToggle:()=>Promise<void>;onSort?:()=>void;onDelete:()=>Promise<void>;
};
export function RoomQuickMenu({name,completed,disabled,deleteWarning,deleteSummary,onRename,onToggle,onSort,onDelete}:Props){
 const c=useColors();
 const [panel,setPanel]=useState<"menu"|"rename"|"delete"|null>(null);
 const [value,V]=useState(name),[busy,B]=useState(false),[error,E]=useState("");
 const trimmed=cleanRoomName(value);
 const blocked=busy||!!disabled;
 function close(){if(!busy){setPanel(null);E("");}}
 async function run(task:()=>Promise<void>){
  if(blocked)return;
  B(true);E("");
  try{await task();setPanel(null);}
  catch(e){const text=e instanceof Error?e.message:"Could not update the room."; E(text);}
  finally{B(false);}
 }
 const row=(label:string,icon:keyof typeof Ionicons.glyphMap,go:()=>void,danger=false,disabledRow=false)=><Pressable accessibilityRole="button" accessibilityState={{disabled:blocked||disabledRow}} disabled={blocked||disabledRow} onPress={go} style={{minHeight:46,paddingVertical:10,paddingHorizontal:10,borderRadius:8,flexDirection:"row",alignItems:"center",gap:11,opacity:disabledRow?.45:1}}>
  <Ionicons name={icon} size={18} color={danger?c.destructive:c.primary}/><Text style={{color:danger?c.destructive:c.foreground,fontSize:15,fontWeight:"600",flex:1}}>{label}</Text>
 </Pressable>;
 return <>
  <Pressable accessibilityRole="button" accessibilityLabel={"Room options for "+name} accessibilityState={{disabled:blocked}} disabled={blocked} onPress={()=>{E("");setPanel("menu");}} style={{width:46,height:46,alignItems:"center",justifyContent:"center",opacity:blocked?.42:1}}><Ionicons name="ellipsis-horizontal" size={22} color={c.primary}/></Pressable>
  <Modal transparent visible={panel!==null} animationType="fade" onRequestClose={close}>
   <KeyboardAvoidingView behavior={Platform.OS==="ios"?"padding":undefined} style={{flex:1,justifyContent:"center",alignItems:"center",padding:18}}>
    <Pressable accessibilityRole="button" accessibilityLabel="Close room options" onPress={close} style={{position:"absolute",top:0,bottom:0,left:0,right:0,backgroundColor:"rgba(15,16,28,.28)"}}/>
    <View accessibilityViewIsModal style={{width:"100%",maxWidth:350,padding:15,borderRadius:16,borderWidth:1,borderColor:c.border,backgroundColor:c.card,gap:5}}>
     <Text accessibilityRole="header" style={{color:c.foreground,fontWeight:"700",fontSize:19,padding:8}} numberOfLines={2}>{panel==="rename"?"Rename room":panel==="delete"?"Delete "+name+"?":name}</Text>
     {panel==="menu"&&<>
       {onRename&&row("Rename room","create-outline",()=>{V(name);E("");setPanel("rename");})}
       {onSort&&row("Sort & assess photos","images-outline",()=>{close();onSort();})}
       {row(completed?"Reopen room":"Mark room complete",completed?"refresh-outline":"checkmark-circle-outline",()=>void run(onToggle))}
       <View style={{height:1,backgroundColor:c.border,marginVertical:4}}/>
       {row("Delete room","trash-outline",()=>{E("");setPanel("delete");},true,!!deleteWarning)}
       {!!deleteWarning&&<View style={{paddingHorizontal:10}}><Line muted>{deleteWarning}</Line></View>}
       {busy&&<Line muted>Saving…</Line>}
       <Action kind="quiet" label="Close" disabled={busy} onPress={close}/>
     </>}
     {panel==="rename"&&<>
       <FocusInput accessibilityLabel="New room name" value={value} onChangeText={V} editable={!blocked} maxLength={120} selectTextOnFocus autoCapitalize="sentences" style={{padding:12,minHeight:47,borderRadius:8,borderWidth:1,borderColor:c.border,color:c.foreground}}/>
       <Action label={busy?"Saving…":"Save room name"} disabled={blocked||!trimmed||trimmed===name} onPress={()=>{if(trimmed&&onRename)void run(()=>onRename(trimmed));}}/>
       <Action kind="quiet" label="Cancel" disabled={busy} onPress={close}/>
     </>}
     {panel==="delete"&&<>
       <View style={{padding:8}}><Line>{deleteSummary}</Line><Line muted>This cannot be undone.</Line></View>
       <Action kind="danger" label={busy?"Deleting…":"Delete room"} disabled={blocked||!!deleteWarning} onPress={()=>void run(onDelete)}/>
       <Action kind="quiet" label="Keep room" disabled={busy} onPress={close}/>
     </>}
     {!!error&&<Line>{error}</Line>}
    </View>
   </KeyboardAvoidingView>
  </Modal>
 </>;
}
