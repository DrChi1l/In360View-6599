import {useEffect,useRef,useState,type PointerEvent as ReactPointerEvent} from "react";
import {ArrowDown,ArrowUp,GripVertical} from "lucide-react";
import {Button} from "./ui/button";
import {moveInspectionRow,sameInspectionOrder} from "../../shared/inspection-structure";
import {cn} from "@/lib/utils";

type Thumb={id:string;thumbUrl:string;caption?:string|null};
/** One attached scope only. The server independently validates stale/foreign IDs. */
export function PhotoOrderEditor({photos,onSave,onCancel,disabled}:{photos:Thumb[];onSave:(before:string[],ordered:string[])=>Promise<void>;onCancel:()=>void;disabled?:boolean}){
 const [before]=useState(()=>photos.map(p=>p.id));
 const [rows,setRows]=useState(()=>photos.slice());
 const [drag,setDrag]=useState<{from:number;to:number}|null>(null);
 const [saving,setSaving]=useState(false),[error,setError]=useState("");
 const pending=useRef(false),list=useRef<HTMLDivElement>(null),frame=useRef<number|undefined>(undefined);
 const active=useRef<{from:number;to:number;pointer:number;x:number;y:number}|null>(null);
 const stale=!sameInspectionOrder(photos.map(p=>p.id),before);
 const changed=!sameInspectionOrder(before,rows.map(p=>p.id));
 const blocked=saving||!!disabled||stale;
 function move(from:number,to:number){if(!blocked)setRows(old=>moveInspectionRow(old,from,to));}
 function target(a:NonNullable<typeof active.current>){
  const hit=document.elementFromPoint(a.x,a.y)?.closest("[data-photo-order-index]");
  if(hit&&list.current?.contains(hit)){const to=Number(hit.getAttribute("data-photo-order-index"));
   if(Number.isInteger(to)&&to>=0&&to<rows.length&&a.to!==to){a.to=to;setDrag({from:a.from,to});}
  }
 }
 function tick(){const a=active.current;if(!a)return;
  const edge=a.y<120?-12:a.y>window.innerHeight-112?12:0;if(edge)window.scrollBy({top:edge,behavior:"instant"});
  target(a);frame.current=requestAnimationFrame(tick);
 }
 function clear(){if(frame.current!==undefined)cancelAnimationFrame(frame.current);frame.current=undefined;active.current=null;setDrag(null);}
 useEffect(()=>()=>{if(frame.current!==undefined)cancelAnimationFrame(frame.current);},[]);
 function begin(e:ReactPointerEvent<HTMLButtonElement>,from:number){
  if(blocked||active.current||e.button!==0||!e.isPrimary)return;
  e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);
  active.current={from,to:from,pointer:e.pointerId,x:e.clientX,y:e.clientY};setDrag({from,to:from});
  frame.current=requestAnimationFrame(tick);
 }
 function moving(e:ReactPointerEvent<HTMLButtonElement>){
  const a=active.current;if(!a||a.pointer!==e.pointerId)return;
  a.x=e.clientX;a.y=e.clientY;target(a);
 }
 function end(e:ReactPointerEvent<HTMLButtonElement>,cancel=false){
  const a=active.current;if(!a||a.pointer!==e.pointerId)return;
  if(!cancel){a.x=e.clientX;a.y=e.clientY;target(a);}
  const {from,to}=a;clear();if(!cancel&&from!==to)move(from,to);
 }
 async function save(){
  if(pending.current||blocked||drag||!changed)return;
  pending.current=true;setSaving(true);setError("");
  try{await onSave(before,rows.map(row=>row.id));}
  catch(e){setError(e instanceof Error?e.message:"The order could not be saved. Try again.");}
  finally{pending.current=false;setSaving(false);}
 }
 return <div className="rounded-xl border border-ink-200 bg-white p-3 text-ink-800">
  <h3 className="text-sm font-semibold">Reorder photos</h3>
  <p className="mb-3 text-xs text-ink-600">Hold the arrows and drag. Save the new order to use it in the report and PDF.</p>
  {stale&&<p role="alert" className="mb-2 text-xs text-danger">These photos changed. Cancel and reopen to reorder the latest list.</p>}
  {error&&<p role="alert" className="mb-2 text-xs text-danger">{error}</p>}
  <div ref={list} role="list" aria-label="Photo order" className="grid gap-1">
   {rows.map((photo,i)=><div key={photo.id} role="listitem" data-photo-order-index={i} className={cn("relative flex items-center gap-2 rounded-lg border border-ink-200 px-1 py-2",drag?.from===i?"bg-brand-50":"bg-white")}>
    {drag?.to===i&&drag.from!==i&&<div aria-hidden="true" className={cn("pointer-events-none absolute inset-x-0 z-10 h-[3px] rounded-full bg-brand-600",drag.from>i?"top-0":"bottom-0")}/>}
    <button type="button" aria-label={"Drag photo "+(i+1)+" to reorder"} title="Hold and drag" disabled={blocked}
     style={{touchAction:"none"}} className="grid size-11 shrink-0 cursor-grab place-items-center rounded-md text-brand-700 hover:bg-brand-50 active:cursor-grabbing disabled:opacity-40"
     onPointerDown={e=>begin(e,i)} onPointerMove={moving} onPointerUp={e=>end(e)} onPointerCancel={e=>end(e,true)} onLostPointerCapture={e=>end(e,true)}>
     <GripVertical aria-hidden="true" className="size-5"/>
    </button>
    <img draggable={false} src={photo.thumbUrl} alt="" className="size-14 shrink-0 rounded-md object-cover"/>
    <div className="min-w-0 flex-1"><p className="text-sm font-semibold">Photo {i+1}</p>{photo.caption&&<p className="truncate text-xs text-ink-600">{photo.caption}</p>}</div>
    <button type="button" aria-label={"Move photo "+(i+1)+" up"} disabled={blocked||!!drag||i===0} className="grid size-11 shrink-0 place-items-center rounded-md text-brand-800 hover:bg-brand-50 disabled:opacity-30" onClick={()=>move(i,i-1)}><ArrowUp aria-hidden="true" className="size-4"/></button>
    <button type="button" aria-label={"Move photo "+(i+1)+" down"} disabled={blocked||!!drag||i===rows.length-1} className="grid size-11 shrink-0 place-items-center rounded-md text-brand-800 hover:bg-brand-50 disabled:opacity-30" onClick={()=>move(i,i+1)}><ArrowDown aria-hidden="true" className="size-4"/></button>
   </div>)}
  </div>
  <div className="mt-3 flex flex-wrap gap-2">
   <Button type="button" size="sm" variant="outline" disabled={saving||!!drag} onClick={onCancel}>Cancel</Button>
   <Button type="button" size="sm" disabled={blocked||!!drag||!changed} onClick={()=>void save()}>{saving?"Saving…":"Save order"}</Button>
  </div>
 </div>;
}
