import {useState} from "react";
import {useQueryClient} from "@tanstack/react-query";
import {orpc,client} from "../lib/api";
import {Card,Field,Input,SectionTitle} from "./ui/field";
import {Button} from "./ui/button";
import {ErrorNote} from "./empty-state";
import {prepareImage} from "../lib/images";
import {beginPhotoPreparation,endPhotoPreparation} from "../lib/photo-queue";
type Props={reportId:string;preparedBy:string|null;photoUrl?:string|null;locked:boolean};
export function MidTermCover({reportId,preparedBy,photoUrl,locked}:Props){
 const cache=useQueryClient();const [name,N]=useState(preparedBy??"");const [busy,B]=useState(false);const [error,E]=useState("");const [note,S]=useState("");
 const save=async(input:{preparedBy?:string;coverJpeg?:string;logoMode?:"saved"|"default"})=>{
  await client.reports.updateCover({reportId,...input});await cache.invalidateQueries({queryKey:orpc.reports.key()});await cache.invalidateQueries({queryKey:orpc.documents.key()});S("Cover saved. Generate a fresh PDF to see the changes.");
 };
 const run=async(fn:()=>Promise<void>)=>{B(true);E("");S("");try{await fn();}catch(e){E(e instanceof Error?e.message:"Unable to save cover.");}finally{B(false);}};
 return <Card className="space-y-3 p-4"><SectionTitle>Report cover</SectionTitle>
 {photoUrl?<img src={photoUrl} alt="Property front cover" className="w-full max-h-64 object-contain bg-ink-50"/>:<p className="text-sm text-ink-600">Add a photograph of the front door or property exterior. Without a photo the PDF uses a clean white cover.</p>}
 <Field label="Prepared by"><Input value={name} disabled={locked||busy} maxLength={160} onChange={e=>N(e.target.value)}/></Field>
 {!locked&&<><Button disabled={busy||!name.trim()} onClick={()=>void run(()=>save({preparedBy:name.trim()}))}>Save preparer</Button>
 <label className="block cursor-pointer text-sm font-medium">Choose cover photograph<input className="block mt-2 max-w-full" type="file" accept="image/*,.heic,.heif,.heics,.heifs" disabled={busy} onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(!file)return;void run(async()=>{if(file.size>20*1024*1024)throw Error("Choose an image up to 20 MB.");beginPhotoPreparation(reportId);try{const prepared=await prepareImage(file);if(prepared.full.size>2_200_000)throw Error("Choose a smaller cover photo.");const jpeg=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(",")[1]);reader.onerror=()=>reject(new Error("Unable to read cover photograph."));reader.readAsDataURL(prepared.full);});await save({coverJpeg:jpeg});}finally{endPhotoPreparation(reportId);}});}}/></label>
 <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={()=>void run(()=>save({logoMode:"default"}))}>Use In360View logo</Button><Button variant="outline" disabled={busy} onClick={()=>void run(()=>save({logoMode:"saved"}))}>Use saved company logo</Button></div></>}
 {busy&&<p className="text-sm">Saving…</p>}{note&&<p className="text-sm">{note}</p>}<ErrorNote error={error}/></Card>;
}
