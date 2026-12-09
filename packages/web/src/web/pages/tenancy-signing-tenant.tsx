import {useEffect,useState,type FormEvent} from "react";
import type { AgreementSnapshot } from "../../shared/tenancy-signing";
import {SigningDocument} from "./tenancy-signing-document";
import "./tenancy-agreement-workspace.css";
type View = {
  snapshot:AgreementSnapshot; hash:string; name:string; signedAt:string|null; canSign:boolean;
  completedAt:string|null; ownerSignature:string|null; signatures:{name:string|null;signedAt:string|null}[];
};
const card="space-y-4 rounded-2xl border border-ink-100 bg-white p-5";
const button="min-h-11 rounded-xl bg-brand-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50";
export default function TenancySigningTenant() {
  const [token]=useState(()=>window.location.hash.slice(1));
  const [code,setCode]=useState("");
  const [name,setName]=useState("");
  const [consent,setConsent]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [view,setView]=useState<View|null>(null);
  useEffect(()=>{
    // The fragment never travels with the page request or a Referer. Remove it from browser history.
    if(window.location.hash)window.history.replaceState(window.history.state,"",window.location.pathname);
    const tags=[["robots","noindex, nofollow"],["referrer","no-referrer"]].map(([k,v])=>{const m=document.createElement("meta");m.name=k;m.content=v;document.head.append(m);return m;});
    const title=document.title;document.title="Private tenancy agreement | In360View";
    return ()=>{tags.forEach(t=>t.remove());document.title=title;};
  },[]);
  async function send(sign:boolean,e?:FormEvent) {
    e?.preventDefault(); if(busy) return;
    setBusy(true);setMessage("");
    try {
      const response=await fetch("/api/tenancy-signing/"+(sign?"sign":"open"),{
        method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",
        body:JSON.stringify(sign?{token,code:code.trim(),name,accepted:consent,hash:view?.hash}:{token,code:code.trim()}),
      });
      const d=await response.json();
      if(!response.ok){if(response.status===404)setView(null);throw new Error(d.message??"This invitation is not available.");}
      setView(d as View);setMessage(sign?"Your signature has been recorded.":d.completedAt?"The signed agreement is ready.":"Agreement loaded.");
    } catch(e){setMessage(e instanceof Error?e.message:"Please try again.");}
    finally {setBusy(false);}
  }
  const hasToken=/^[A-Za-z0-9_-]{43}$/.test(token);
  return <main className="iv-tenancy min-h-screen bg-canvas">
    <div className="mx-auto max-w-4xl space-y-5 p-5 sm:p-8">
      <header className="iv-no-print"><p className="text-sm font-semibold text-brand-800">In360View · Private invitation</p><h1 className="text-3xl font-bold text-brand-900">Review your tenancy agreement</h1></header>
      {!hasToken?<p className={card}>Open the original private invitation from your landlord. If it has expired or you no longer have it, ask for a new one.</p>
        :!view&&<form onSubmit={e=>void send(false,e)} className={card+" iv-no-print"}>
          <p>Enter the access code the landlord gave you separately. You do not need an account.</p>
          <label className="block text-sm font-semibold">Access code<input required maxLength={24} spellCheck={false} autoComplete="off" className="mt-1 block w-full rounded-lg border border-ink-200 p-2" value={code} onChange={e=>setCode(e.target.value)} /></label>
          <button type="submit" disabled={busy} className={button}>Open agreement</button>
        </form>}
      {message&&<p className="iv-no-print text-sm text-brand-900" role="status">{message}</p>}
      {view&&<>
        <div className={card+" iv-no-print"}>
          <p>Invitation for <strong>{view.name}</strong>. Only use it if you are that person. Do not forward your invitation or access code.</p>
          {view.signedAt&&!view.completedAt&&<p>Your signature is recorded. Reopen the original link or check below for the completed copy after all parties sign.</p>}
          <button type="button" className={button} onClick={()=>window.print()}>{view.completedAt?"Print / save signed PDF":"Print / save agreement to read"}</button>{" "}
          <button type="button" className={button} disabled={busy} onClick={()=>void send(false)}>Refresh status</button>
          <a href="/privacy#tenancy-signing" className="ml-3 text-sm text-brand-800 underline" target="_blank" rel="noreferrer">Privacy notice</a>
        </div>
        <div className={card+" iv-signing-print"}>
          <SigningDocument snapshot={view.snapshot} hash={view.hash} completedAt={view.completedAt} ownerSignature={view.ownerSignature} signatures={view.signatures}/>
        </div>
        {view.canSign&&!view.signedAt&&<form className={card+" iv-no-print"} onSubmit={e=>void send(true,e)}>
          <h2 className="text-xl font-bold">Sign this copy</h2>
          <label className="block text-sm">Type your full name <input className="block w-full rounded-lg border border-ink-200 p-2" required maxLength={120} value={name} onChange={e=>setName(e.target.value)} /></label>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" required checked={consent} onChange={e=>setConsent(e.target.checked)}/>{view.snapshot.consent}</label>
          <button type="submit" disabled={busy||!consent} className={button}>Sign agreement</button>
        </form>}
      </>}
    </div>
  </main>;
}
