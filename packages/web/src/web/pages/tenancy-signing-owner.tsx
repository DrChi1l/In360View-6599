import {useEffect,useState} from "react";
import {client} from "../lib/api";
import {SigningDocument} from "./tenancy-signing-document";
type Record = Awaited<ReturnType<typeof client.tenancySigning.detail>>;
type Index = Awaited<ReturnType<typeof client.tenancySigning.list>>;
import type {TenancyDraft} from "../lib/tenancy-draft";
const btn = "min-h-11 rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm font-semibold text-brand-900";
const primary = "min-h-11 rounded-xl bg-brand-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50";
const card = "space-y-4 rounded-2xl border border-ink-100 bg-white p-5";
export default function TenancySigningOwner({draft}:{draft:TenancyDraft|null}) {
  const [enabled,setEnabled]=useState(false);
  const [index,setIndex]=useState<Index|null>(null);
  const [record,setRecord]=useState<Record|null>(null);
  const [offset,setOffset]=useState(0);
  const [approved,setApproved]=useState(false);
  const [confirmCancel,setConfirmCancel]=useState(false);
  const [consent,setConsent]=useState(false);
  const [name,setName]=useState("");
  const [invite,setInvite]=useState<{name:string;link:string;code:string;expiresAt:Date}|null>(null);
  const [status,setStatus]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    let active=true;
    client.tenancySigning.available().then(r=>{if(active)setEnabled(r.enabled);}).catch(()=>{});
    return ()=>{active=false;};
  },[]);
  useEffect(()=>{setApproved(false);},[draft]);
  async function run(work:()=>Promise<void>) {
    setBusy(true); setError(""); setStatus("");
    try {await work();} catch(e) {setError(e instanceof Error ? e.message : "Could not complete this step. Try again.");}
    finally {setBusy(false);}
  }
  async function list(n:number) {const data=await client.tenancySigning.list({offset:n});setIndex(data);setOffset(n);}
  function show(r:Record) {setRecord(r);setInvite(null);setName("");setConsent(false);setConfirmCancel(false);}
  async function copy(v:string) {
    try {await navigator.clipboard.writeText(v);setStatus("Copied.");}
    catch {setStatus("Select and copy the value manually.");}
  }
  if(!enabled)return null;
  return <section aria-label="Signing requests" className={card}>
    <div className="iv-no-print space-y-4">
      <h2 className="text-xl font-bold text-brand-900">Tenant signing requests</h2>
      <p className="text-sm text-ink-700">Create a fixed copy, privately share a separate link and access code with each tenant, then countersign. This sends no messages for you. Anyone with both values can use that invitation. Confirm the recipient independently and send the code through a different channel.</p>
      <p className="text-sm text-ink-700">Freezing stores a copy and signature records in your account. <a className="underline" href="/privacy#tenancy-signing" target="_blank" rel="noreferrer">Signing privacy notice</a></p>
      {draft&&<div className="space-y-2 rounded-xl bg-brand-50 p-3">
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={approved} onChange={e=>setApproved(e.target.checked)}/>I confirm the details are correct, I have authority to let this home, and I will give each tenant the written terms before agreeing the tenancy.</label>
        <button className={primary} type="button" disabled={busy||!approved} onClick={()=>void run(async()=>{show(await client.tenancySigning.create({draft:{...draft,eligible:true},approved:true}));setApproved(false);await list(0);})}>Freeze draft for signing</button>
      </div>}
      <button type="button" className={btn} disabled={busy} onClick={()=>void run(()=>list(offset))}>{index?"Refresh requests":"Show saved requests"}</button>
      {index&&<div className="space-y-2">
        {index.items.length===0&&<p>No signing requests on this page.</p>}
        {index.items.map(a=><div key={a.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 pb-2">
          <span className="max-w-full break-words text-sm">{a.property} · {a.cancelledAt?"Cancelled":a.completedAt?"Signed":"Awaiting signatures"}</span>
          <button className={btn} type="button" disabled={busy} onClick={()=>void run(async()=>show(await client.tenancySigning.detail({id:a.id})))}>Open</button>
        </div>)}
        {offset>0&&<button className={btn} type="button" disabled={busy} onClick={()=>void run(()=>list(Math.max(0,offset-25)))}>Previous</button>}
        {index.more&&<button className={btn} type="button" disabled={busy} onClick={()=>void run(()=>list(offset+25))}>Next</button>}
      </div>}
      {record&&<div className="space-y-3 border-t border-ink-100 pt-3">
        <h3 className="font-semibold">{record.property}</h3>
        <p className="text-sm">{record.cancelledAt?"Cancelled. Any partial signatures remain in the record, but the agreement was never completed.":record.completedAt?"Completed. You can print or save the signed copy below.":"Awaiting signatures. Changes need a new request."}</p>
        <button type="button" className={btn} disabled={busy} onClick={()=>void run(async()=>show(await client.tenancySigning.detail({id:record.id})))}>Refresh this agreement</button>
        <ul className="space-y-2">{record.signers.map(s=><li key={s.id} className="flex flex-wrap items-center gap-2 text-sm">
          <strong>{s.name}</strong><span>{s.signedAt?"Signed":s.openedAt?"Opened":s.expiresAt?"Invitation created, delivery unverified":"No invitation yet"}</span>
          {!record.cancelledAt&&<button type="button" className={btn} disabled={busy} onClick={()=>void run(async()=>{
            const i=await client.tenancySigning.issue({id:record.id,signerId:s.id});
            setInvite({name:s.name,link:window.location.origin+"/tenancy-onboarding/sign#"+i.token,code:i.code,expiresAt:i.expiresAt});
            setRecord(await client.tenancySigning.detail({id:record.id}));
          })}>{s.expiresAt?"Replace link and code":record.completedAt?"Create access to signed copy":"Create tenant invitation"}</button>}
        </li>)}</ul>
        {invite&&<div className="space-y-2 rounded-xl bg-brand-50 p-3">
          <p className="text-sm font-semibold">For {invite.name} only. Expires {new Date(invite.expiresAt).toLocaleDateString("en-GB")}.</p>
          <label className="block text-sm">Private link<input readOnly value={invite.link} className="block w-full rounded border p-2" /></label>
          <button type="button" className={btn} onClick={()=>void copy(invite.link)}>Copy private link</button>{" "}
          <a className={btn+" inline-flex items-center"} href={"mailto:?subject="+encodeURIComponent("Review your tenancy agreement")+"&body="+encodeURIComponent("Please open your private tenancy agreement invitation below. I’ll send your access code separately. Please do not forward this link.\n\n"+invite.link)}>Open email draft with link</a>
          <label className="block text-sm">Separate access code<input readOnly value={invite.code} className="block w-full rounded border p-2" /></label>
          <button type="button" className={btn} onClick={()=>void copy(invite.code)}>Copy access code</button>
          <p className="text-xs">Copy these now. They cannot be recovered from the server. Replacing them disables the old invitation.</p>
        </div>}
        {!record.cancelledAt&&!record.completedAt&&record.signers.every(s=>s.signedAt)&&<div className="space-y-2">
          <label className="block text-sm">Landlord’s full name<input value={name} onChange={e=>setName(e.target.value)} maxLength={120} className="block w-full rounded border p-2" /></label>
          <label className="flex gap-2 text-sm"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>{record.snapshot.consent}</label>
          <button type="button" className={primary} disabled={busy||!name.trim()||!consent} onClick={()=>void run(async()=>{show(await client.tenancySigning.sign({id:record.id,name,accepted:true,hash:record.hash}));await list(offset);})}>Countersign agreement</button>
        </div>}
        {!record.cancelledAt&&!record.completedAt&&<div className="space-y-2">
          {confirmCancel ? <><p className="text-sm">Cancel this signing request and disable every invitation? This cannot be undone.</p><button type="button" className={btn} disabled={busy} onClick={()=>void run(async()=>{await client.tenancySigning.cancel({id:record.id});show(await client.tenancySigning.detail({id:record.id}));await list(offset);})}>Confirm cancellation</button> <button type="button" className={btn} onClick={()=>setConfirmCancel(false)}>Keep request</button></> : <button type="button" className={btn} disabled={busy} onClick={()=>setConfirmCancel(true)}>Cancel signing request</button>}
        </div>}
        {!record.cancelledAt&&<button type="button" className={btn} onClick={()=>window.print()}>{record.completedAt?"Print / save signed PDF":"Print / save agreement for review"}</button>}
      </div>}
      {status&&<p role="status" className="text-sm">{status}</p>}
      {error&&<p role="alert" className="text-sm text-red-800">{error}</p>}
    </div>
    {record&&!record.cancelledAt&&<div className="iv-signing-print">
      <SigningDocument snapshot={record.snapshot} hash={record.hash} completedAt={record.completedAt} ownerSignature={record.ownerSignature} signatures={record.signers.map(p=>({name:p.signature,signedAt:p.signedAt}))}/>
    </div>}
  </section>;
}
