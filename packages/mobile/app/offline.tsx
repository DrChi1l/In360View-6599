import { useEffect,useRef,useState } from "react";
import { AppState,Text,View,Pressable } from "react-native";
import {FocusInput} from "@/components/keyboard-scroll";
import { useRouter,useLocalSearchParams } from "expo-router";
import { Screen,Panel,Line,Action,reportType } from "@/components/mobile-ui";
import { useColors } from "@/hooks/use-colors";
import { useSession } from "@/lib/session";
import { enableVault,unlockVault,listDrafts,downloadDraft,saveDraft,conditions,cleanliness,type Vault,type LocalDraft,type DraftRow,type LocalRoom,type LocalItem } from "@/lib/offline";

export default function Offline(){
 const c=useColors(),router=useRouter(),session=useSession();
 const {reportId}=useLocalSearchParams<{reportId?:string}>();
 const [vault,setVault]=useState<Vault|null>(null),[rows,setRows]=useState<DraftRow[]>([]),[draft,setDraft]=useState<LocalDraft|null>(null),[roomId,setRoomId]=useState<string|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState("");
 const active=useRef<Vault|null>(null),mounted=useRef(true),inFlight=useRef(false);
 const [changed,setChanged]=useState(false);
 async function refresh(v:Vault){const next=await listDrafts(v);if(mounted.current&&active.current===v)setRows(next);}
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;const v=active.current;active.current=null;if(v)void v.db.closeAsync().catch(()=>{});};},[]);
 // Do not close during the OS biometric prompt. Lock on background when not editing.
 useEffect(()=>{const sub=AppState.addEventListener("change",s=>{if(s==="background"&&active.current&&!inFlight.current&&!changed){const v=active.current;active.current=null;setVault(null);setDraft(null);setRows([]);setRoomId(null);void v.db.closeAsync().catch(()=>{});}});return()=>sub.remove();},[changed]);
 async function run(fn:()=>Promise<void>){if(inFlight.current)return;inFlight.current=true;setBusy(true);setError("");setMessage("");try{await fn();}catch(e){if(mounted.current)setError(e instanceof Error?e.message:"Offline operation failed.");}finally{inFlight.current=false;if(mounted.current)setBusy(false);}}
 async function open(){const v=session?await enableVault(session.userId):await unlockVault();if(!mounted.current){await v.db.closeAsync();return;}active.current=v;setVault(v);await refresh(v);}
 function select(row:DraftRow){if(changed)return;setDraft(JSON.parse(row.payload));setRoomId(null);setMessage(row.dirty?"Saved on this device — not uploaded.":"Downloaded from website.");}
 async function download(){if(!vault||typeof reportId!=="string")return;const d=await downloadDraft(vault,reportId);await refresh(vault);setDraft(d);setRoomId(null);setChanged(false);setMessage("Report prepared for offline use.");}
 function updateRoom(p:Partial<LocalRoom>){setDraft(d=>d?{...d,rooms:d.rooms.map(r=>r.id===roomId?{...r,...p}:r)}:d);setChanged(true);setMessage("");}
 function updateItem(id:string,p:Partial<LocalItem>){setDraft(d=>d?{...d,rooms:d.rooms.map(r=>r.id===roomId?{...r,items:r.items.map(i=>i.id===id?{...i,...p}:i)}:r)}:d);setChanged(true);setMessage("");}
 async function save(){if(!draft||!vault)return;await saveDraft(vault,draft);setChanged(false);await refresh(vault);setMessage("Saved securely on this device. Not uploaded.");}
 const room=draft?.rooms.find(r=>r.id===roomId);
 const field={color:c.foreground,borderWidth:1,borderColor:c.border,borderRadius:6,padding:12,minHeight:64,fontSize:15};
 function chips<T extends string>(title:string,values:readonly T[],selected:T|null,set:(v:T|null)=>void){return <><Line muted>{title}</Line><View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>{values.map(v=><Pressable key={v} disabled={busy} accessibilityRole="button" accessibilityState={{selected:v===selected}} onPress={()=>set(v===selected?null:v)} style={{padding:10,minHeight:44,borderRadius:6,backgroundColor:v===selected?c.primary:c.secondary}}><Text style={{color:v===selected?c.primaryForeground:c.foreground}}>{v.replaceAll("_"," ")}</Text></Pressable>)}</View></>;}
 return <Screen compact title="Offline inspections" subtitle="Encrypted device storage · development preview">
 {!vault?<><Line>Download draft reports while connected. Unlock them with your device biometrics when offline.</Line><Action label={busy?"Unlocking…":session?"Enable / unlock offline storage":"Unlock saved drafts"} disabled={busy} onPress={()=>void run(open)}/></>:<>
 {typeof reportId==="string"&&session&&<Action label="Download selected draft" disabled={busy||changed} onPress={()=>void run(download)}/>}
 <Line muted>{rows.length} downloaded · {rows.filter(r=>r.dirty).length} saved locally, not uploaded</Line>
 {!draft&&rows.map(r=>{const d:LocalDraft=JSON.parse(r.payload);return <Panel key={r.id}><Line>{d.address}</Line><Line muted>{reportType(d.type)} · {r.dirty?"Unsynchronised changes":"Downloaded"}</Line><Action label="Open draft" disabled={busy} onPress={()=>select(r)}/></Panel>;})}
 {draft&&<><Panel><Line>{draft.address}</Line><Line muted>{reportType(draft.type)} · {draft.reference}</Line><Line muted>{changed?"Unsaved edits — tap Save on device":"Local copy only"}</Line><Action label={busy?"Saving…":"Save on device"} disabled={busy||!changed} onPress={()=>void run(save)}/><Action label="Back to offline drafts" disabled={busy||changed} onPress={()=>{setDraft(null);setRoomId(null);}}/></Panel>
 {!room&&draft.rooms.map(r=><Panel key={r.id}><Line>{r.name}</Line><Line muted>{r.items.length} items · {r.completed?"Completed":"In progress"}</Line><Action label="Open room" disabled={busy} onPress={()=>setRoomId(r.id)}/></Panel>)}
 {room&&<><Panel><Line>{room.name}</Line>{chips("Room condition",conditions,room.condition,v=>updateRoom({condition:v}))}{chips("Room cleanliness",cleanliness,room.cleanliness,v=>updateRoom({cleanliness:v}))}<FocusInput accessibilityLabel="Room notes" editable={!busy} multiline maxLength={4000} style={field} placeholder="Room notes" placeholderTextColor={c.mutedForeground} value={room.notes} onChangeText={notes=>updateRoom({notes})}/><Action label={room.completed?"Mark incomplete":"Mark room complete"} disabled={busy} onPress={()=>updateRoom({completed:!room.completed})}/></Panel>
 {room.items.map(i=><Panel key={i.id}><Line>{i.name}</Line>{chips("Condition",conditions,i.condition,v=>updateItem(i.id,{condition:v}))}{chips("Cleanliness",cleanliness,i.cleanliness,v=>updateItem(i.id,{cleanliness:v}))}<FocusInput accessibilityLabel={i.name+" description"} editable={!busy} multiline maxLength={4000} style={field} placeholder="Description" placeholderTextColor={c.mutedForeground} value={i.description} onChangeText={description=>updateItem(i.id,{description})}/><FocusInput accessibilityLabel={i.name+" observations"} editable={!busy} multiline maxLength={4000} style={field} placeholder="Observations" placeholderTextColor={c.mutedForeground} value={i.notes} onChangeText={notes=>updateItem(i.id,{notes})}/></Panel>)}
 <Action label="Save on device" disabled={busy||!changed} onPress={()=>void run(save)}/><Action label="Back to rooms" disabled={busy||changed} onPress={()=>setRoomId(null)}/></>}
 </>}
 </>}
 {error&&<Text accessibilityRole="alert" style={{color:c.destructive}}>{error}</Text>}{message&&<Line>{message}</Line>}
 <Line muted>Automatic uploading, photos, signatures and new offline report creation are not enabled yet. Do not uninstall or clear app data while drafts are unsynchronised.</Line><Action label="Close offline workspace" disabled={busy||changed} onPress={()=>router.back()}/></Screen>;
}
