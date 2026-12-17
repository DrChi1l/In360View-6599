import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle2, Mail, Smartphone } from "lucide-react";
import { Link } from "wouter";
import { PublicHomeLink } from "../components/public-home-link";
import { Logo } from "../components/logo";
import { softwarePricing } from "../lib/software-pricing";
import { usePublicSeo } from "../lib/public-seo";

const roles = [["clerk","Working inventory clerk"],["aspiring","Starting out as a clerk"],["landlord","Landlord"],["agent","Letting agent"],["other","Other"]];
const devices = [["ios","iPhone"],["android","Android"],["both","Both"],["web","Web only"]];
const field = "mt-2 min-h-12 w-full rounded-xl border border-ink-200 bg-white px-3.5 py-2 text-base text-ink-900 focus-visible:outline-2 focus-visible:outline-brand-500";
const action = "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand-800 px-5 py-3 text-sm font-bold text-white hover:bg-brand-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-800 disabled:opacity-60";
const { soloMonthly: standard, foundingMonthly: founding } = softwarePricing;
const openingDate="Monday 1 February 2027";
const faq=[
 ["How do Founding 50 places work?",`The first 50 people to confirm their email on the waitlist qualify for the UK beta offer. Invitations go out in groups from ${openingDate}. Everyone else can join the standard waitlist.`],
 ["When do my 14 free days start?","When you activate your invitation. There’s no card to join and no automatic charge at the end of the trial."],
 ["Can I try it before using it with a client?","Yes. The included Academy takes you through a fictional practice inspection, from booking to finished report."],
 ["What does Solo cost?",`The planned Solo price is £${standard}/month or £${softwarePricing.soloAnnual}/year for up to ${softwarePricing.includedProperties} active properties. We’ll confirm any applicable VAT and terms before you pay.`],
 ["Can landlords and agents join?","Yes. Available report types depend on your role. The Academy includes a shorter mid-term inspection route for landlords."],
 ...(import.meta.env.VITE_REPORT_TEMPLATE_STUDIO==="1"?[["Is the Report Template Studio included?","Yes. Activated Founding 50 clerks can choose from five covers or customise the title, font, colour and photo layout. There’s no separate Template Studio charge."]]:[]),
 ["Is the Academy available outside Founding 50?","Standalone Academy access is planned but not on sale yet. It’s included for Founding 50 members."],
];
async function post(path:string,body:unknown) {
 const response=await fetch("/api/founding-50/"+path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
 const data=await response.json().catch(()=>null);
 if (!response.ok||!data?.ok) throw new Error(data?.error??"Something went wrong. Please try again.");
 return data as {ok:true;founding?:boolean;offerVersion?:string};
}
export default function Founding50(){
 usePublicSeo("Property inventory software for UK clerks | Founding 50","Make check-in, check-out and mid-term reports with In360View. Join the UK beta waitlist for 14 days free from activation and practical Academy training.", "/founding-50");
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[sent,setSent]=useState(false),[token,setToken]=useState(""),[confirmed,setConfirmed]=useState<"founding"|"standard"|null>(null);
 const [originalOffer,setOriginalOffer]=useState(false);
 const section=useRef<HTMLElement>(null);
 useEffect(()=>{
  let frame=0;
  const scrollToWaitlist=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>section.current?.scrollIntoView());};
  const readConfirmation=()=>{
   const m=window.location.hash.match(/^#confirm=([A-Za-z0-9_-]{43})$/);
   if(m){setToken(m[1]);setError("");window.history.replaceState(window.history.state,"",location.pathname+location.search);scrollToWaitlist();}
   else if(window.location.hash==="#waitlist")scrollToWaitlist();
  };
  readConfirmation();
  window.addEventListener("hashchange",readConfirmation);
  return ()=>{cancelAnimationFrame(frame);window.removeEventListener("hashchange",readConfirmation);};
 },[]);
 const submit=async(e:FormEvent<HTMLFormElement>)=>{
  e.preventDefault();if(busy)return;
  const f=new FormData(e.currentTarget);setBusy(true);setError("");
  try {await post("join",{firstName:f.get("firstName"),email:f.get("email"),role:f.get("role"),device:f.get("device")||undefined,practice:f.get("practice")==="on",website:f.get("website")});setSent(true);}
  catch(e){setError(e instanceof Error?e.message:"Please try again.");}finally{setBusy(false);}
 };
 const confirm=async()=>{
  if(busy)return;setBusy(true);setError("");
  try{const r=await post("confirm",{token});setOriginalOffer(r.founding===true && r.offerVersion==="founding-original-v1");setConfirmed(r.founding?"founding":"standard");setToken("");}
  catch(e){setError(e instanceof Error?e.message:"Please try again.");}finally{setBusy(false);}
 };
 return <div className="min-h-screen bg-white">
  <header className="border-b border-ink-100"><div className="mx-auto flex min-h-[74px] max-w-6xl items-center justify-between gap-3 px-5">
   <PublicHomeLink><Logo size={26} withTagline/></PublicHomeLink><a className="rounded-lg border border-brand-100 bg-brand-50 px-3 py-2 text-xs font-semibold text-brand-800 sm:text-sm" href="#waitlist">UK beta waitlist</a>
  </div></header>
  <main>
   <section className="border-b border-slate-200 bg-[#f6f7fa]">
    <div className="mx-auto grid max-w-6xl items-center gap-7 px-5 py-9 sm:px-8 sm:py-14 lg:grid-cols-[1.25fr_1fr] lg:gap-14 lg:py-16">
     <div>
      <p className="text-xs font-bold uppercase tracking-[.15em] text-brand-800">Founding 50 · UK early access</p>
      <h1 className="mt-3 max-w-[15ch] text-[2.35rem] font-extrabold leading-[1.08] tracking-tight text-brand-900 sm:text-5xl lg:text-[3.5rem]">Inventory software for UK clerks.</h1>
      <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-700 sm:text-lg">Create check-in, check-out and mid-term reports on your phone. Review and send branded PDFs from the web.</p>
      <p className="mt-3 text-sm font-semibold text-brand-900">Keep your clients, your brand and what you earn.</p>
      <div className="mt-5 flex flex-wrap gap-2.5">
       <a className={action} href="#waitlist">Join the waitlist <ArrowRight size={16} aria-hidden="true"/></a>
       <Link className="inline-flex min-h-12 items-center rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-brand-900 hover:bg-brand-50" href="/sample-reports">See sample reports</Link>
      </div>
     </div>
     <aside aria-labelledby="founding-offer" className="rounded-2xl bg-[#16132b] p-5 text-white sm:p-7">
      <p className="text-xs font-semibold tracking-wide text-[#cbd0f5]">First 50 confirmed signups</p>
      <h2 id="founding-offer" className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">14 days free from activation.</h2>
      <p className="mt-2 text-sm leading-relaxed text-slate-200">Then £{founding} for your first paid month and £{standard}/month from your second paid month, if you choose to subscribe.</p>
      <ul className="mt-4 space-y-2 border-t border-white/15 pt-4 text-sm text-slate-100">
       <li className="flex items-start gap-2"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[#9ce2d0]" aria-hidden="true"/>Academy training included</li>
       <li className="flex items-start gap-2"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[#9ce2d0]" aria-hidden="true"/>No card or automatic charge after the trial</li>
      </ul>
      <p className="mt-4 text-xs text-slate-300">Invitations start 1 February 2027.</p>
     </aside>
    </div>
   </section>
   <section id="waitlist" ref={section} className="mx-auto grid max-w-6xl scroll-mt-6 gap-6 px-5 py-9 lg:grid-cols-[.8fr_1.2fr] lg:gap-14 sm:px-8 sm:py-12">
    <div>
     <h2 className="text-3xl font-bold tracking-tight text-ink-900">Join the waitlist</h2>
     <p className="mt-2 max-w-sm text-sm leading-relaxed text-ink-700">Confirm your email to save your place. We’ll invite people in email-confirmation order.</p>
     <a href="/#software" className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-800 underline underline-offset-4">See how the software works <ArrowRight size={15} aria-hidden="true"/></a>
    </div>
    <div className="rounded-2xl border border-ink-200 bg-white p-5 shadow-sm sm:p-7">
     {confirmed ? <div role="status" className="grid gap-3"><CheckCircle2 className="text-brand-800"/><h3 className="text-xl font-bold">{confirmed==="founding"?"Your Founding 50 place is saved":"You’re on the standard waitlist"}</h3><p className="text-sm text-ink-700">Your email is confirmed. We’ll be in touch when your group is ready.</p>{originalOffer && <p className="text-sm text-ink-700">Your original Founding 50 offer is unchanged: one month free, then £19 per month or £190 upfront for the first paid year if you subscribe.</p>}</div>
      :token ? <div className="grid gap-3"><h3 className="text-xl font-bold">Confirm your email</h3><p className="text-sm text-ink-700">Select the button to complete your waitlist signup.</p><div><button type="button" disabled={busy} className={action} onClick={()=>void confirm()}>{busy?"Confirming…":"Confirm my email"}</button></div><button type="button" className="w-fit text-left text-sm text-brand-800 underline" onClick={()=>{setToken("");setError("");}}>Request a new link</button></div>
      :sent ? <div role="status" className="grid gap-3"><Mail className="text-brand-800"/><h3 className="text-xl font-bold">Check your inbox</h3><p className="text-sm text-ink-700">If this address hasn’t already confirmed, look for a confirmation email. Check your junk folder too. Your place isn’t saved until you confirm.</p><button type="button" className="w-fit text-left text-sm text-brand-800 underline" onClick={()=>setSent(false)}>Back to the form</button></div>
      :<form className="grid gap-4" onSubmit={submit}>
        <label className="text-sm font-semibold">First name<input className={field} name="firstName" autoComplete="given-name" maxLength={80} required/></label>
        <label className="text-sm font-semibold">Email<input className={field} name="email" type="email" autoComplete="email" maxLength={254} required/></label>
        <label className="text-sm font-semibold">What best describes you?<select className={field} name="role" defaultValue="" required><option value="" disabled>Select your role</option>{roles.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
        <label className="text-sm font-semibold"><span className="inline-flex items-center gap-1"><Smartphone size={15}/> What will you use? <span className="font-normal text-ink-500">(optional)</span></span><select className={field} name="device" defaultValue=""><option value="">Choose a device</option>{devices.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
        <label className="flex items-start gap-2.5 text-sm text-ink-700"><input className="mt-0.5 size-4 accent-brand-800" name="practice" type="checkbox"/>Email me about a guided Academy practice session (optional).</label>
        <div hidden><label>Leave blank<input name="website" type="text" tabIndex={-1} autoComplete="off"/></label></div>
        <p className="text-xs leading-relaxed text-ink-700">We use these details to confirm your signup and send Founding 50 updates. <Link href="/privacy#founding-50" className="font-medium text-brand-800 underline">Privacy notice</Link>.</p>
        <button type="submit" className={action} disabled={busy}>{busy?"Sending…":"Join the Founding 50 waitlist"}<ArrowRight size={17}/></button>
      </form>}
      {error&&<p role="alert" className="mt-3 text-sm font-medium text-red-700">{error}</p>}
    </div>
   </section>
   <section aria-labelledby="faq" className="border-y border-ink-100 bg-brand-50"><div className="mx-auto max-w-4xl px-5 py-12">
    <h2 id="faq" className="text-3xl font-bold text-ink-900">Common questions</h2>
    <div className="mt-6 grid gap-2">{faq.map(([q,a])=><details key={q} className="rounded-xl border border-ink-100 bg-white p-4"><summary className="cursor-pointer text-sm font-semibold text-brand-800">{q}</summary><p className="mt-3 text-sm leading-relaxed text-ink-700">{a}</p></details>)}</div>
   </div></section>
  </main>
  <footer className="bg-brand-900 text-white"><div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-7 text-sm"><Link href="/">In360View home</Link><Link href="/getting-started">Getting started</Link><Link href="/help">Help &amp; support</Link><Link href="/privacy">Privacy notice</Link><Link href="/software-terms">Software &amp; beta information</Link></div></footer>
 </div>;
}
