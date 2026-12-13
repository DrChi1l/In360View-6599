import {useState} from "react";
import {FocusInput} from "@/components/keyboard-scroll";
import {Action,Line,Panel,Section} from "@/components/mobile-ui";
import {useColors} from "@/hooks/use-colors";
import {previewGuruRoomNotes,type GuruRoomNotesPreview} from "@/lib/guru-room-notes";

type Props={
 items:readonly {id:string;name:string;notes?:string|null}[];
 disabled:boolean;
 onApply:(preview:GuruRoomNotesPreview)=>boolean;
};
export function GuruRoomNotes({items,disabled,onApply}:Props){
 const c=useColors();
 const [open,setOpen]=useState(false),[input,setInput]=useState(""),[notice,setNotice]=useState("");
 const [preview,setPreview]=useState<GuruRoomNotesPreview|null>(null);
 if(!items.length)return null;
 return <Panel>
  <Section title="Guru room notes" detail="Add observations to several items in one go."/>
  {!open?<Action icon="sparkles-outline" kind="secondary" label="Enter room observations" disabled={disabled} onPress={()=>{setOpen(true);setNotice("");}}/>:<>
   <Line muted>Type one observation per line. If your keyboard has a microphone, you can use it to dictate. Use the exact item name, then a colon.</Line>
   <Line muted>For example: {items[0].name}: Small mark on the left edge.</Line>
   <FocusInput accessibilityLabel="Room observations for Guru" multiline maxLength={4000} editable={!disabled}
    placeholder={items[0].name+": Your observation"} value={input}
    style={{color:c.foreground,backgroundColor:c.card,borderColor:c.border,borderWidth:1,borderRadius:6,padding:10,minHeight:92}}
    onChangeText={v=>{setInput(v);setNotice("");setPreview(null);}}/>
   <Action kind="secondary" label="Preview item notes" disabled={disabled||!input.trim()} onPress={()=>{setNotice("");setPreview(previewGuruRoomNotes(input,items));}}/>
   {preview?.errors.map((e,i)=><Line key={i}>{e.line?"Line "+e.line+": ":""}{e.message}</Line>)}
   {preview?.unchanged? <Line muted>{preview.unchanged} existing observation(s) won’t be added again.</Line>:null}
   {preview?.patches.map(p=><Line key={p.id}>{p.name}: {p.added.join(" · ")}</Line>)}
   {preview&&!preview.errors.length&&!preview.patches.length&&<Line>No new notes to add.</Line>}
   {preview&&preview.patches.length>0&&<Action label="Add these notes to draft" disabled={disabled||preview.errors.length>0} onPress={()=>{
    if(!onApply(preview)){setPreview(null);setNotice("Something changed. Preview your notes again.");return;}
    setInput("");setPreview(null);setOpen(false);setNotice("Notes added. The offline draft will save them on this phone.");
   }}/>}
   <Action kind="quiet" label="Hide note box" onPress={()=>setOpen(false)}/>
  </>}
  {notice&&<Line muted>{notice}</Line>}
 </Panel>;
}
