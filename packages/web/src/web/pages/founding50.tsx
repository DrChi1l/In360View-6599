import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, BookOpen, Camera, CheckCircle2, ClipboardList, Clock3, FileCheck2, Mail, Smartphone } from "lucide-react";
import { Link } from "wouter";
import { Logo } from "../components/logo";
import { softwarePrice, softwarePricing } from "../lib/software-pricing";
import { usePublicSeo } from "../lib/public-seo";

const roles = [["clerk","Working inventory clerk"],["aspiring","Starting out as a clerk"],["landlord","Landlord"],["agent","Letting agent"],["other","Other"]];
const devices = [["ios","iPhone"],["android","Android"],["both","Both"],["web","Web only"]];
const field = "mt-2 min-h-12 w-full rounded-xl border border-ink-200 bg-white px-3.5 py-2 text-base text-ink-900 focus-visible:outline-2 focus-visible:outline-brand-500";
const action = "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand-800 px-5 py-3 text-sm font-bold text-white hover:bg-brand-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-800 disabled:opacity-60";
const { soloMonthly: standard, foundingMonthly: founding } = softwarePricing;
const openingDate="Monday 1 February 2027";
const faq=[
 ["What is Founding 50?","It’s the first UK beta group for In360View. The first 50 people to confirm a unique email get one free month of software access, Academy access at no extra cost, and a discounted subscription for their first paid year."],
 ["When does access open?",`In360View officially opens for access on ${openingDate}. Join the waitlist now; invitations will be sent in groups starting at opening.`],
 ["Who gets a Founding 50 place?","The first 50 people to confirm a unique email address on the UK waitlist. We’ll invite them in small groups. After those 50 places are filled, everyone else can still join the standard waitlist."],
 ["When does the free month start?",`It starts when you activate your invited access, not when you join the waitlist. Founding 50 participants can choose £${founding} per month or £${softwarePrice(founding, "yearly")} paid yearly for their first paid year. The planned standard Solo price at launch is £${standard} per month.`],
 [ "How many properties are included?", `The planned Founding 50 and Solo subscriptions include up to ${softwarePricing.includedProperties} active properties. Larger portfolios can add capacity in blocks of ${softwarePricing.extraPropertyBlock} for £${softwarePricing.extraBlockMonthly} more per month per block. The limit is not enforced yet.` ],
 ["Am I signing up to pay now?","No. There’s no card or charge to join, and nothing renews automatically from the waitlist or free month. We’ll share the subscription terms before you decide whether to pay."],
 ["How much does the Academy cost?","Academy access is free for Founding 50. For later members it’s an optional, separate £250 introductory course fee, separate from the monthly software subscription."],
 ["Can landlords join?","Yes. The Academy has a shorter mid-term inspection route. Clerks are the main audience for check-in and checkout training. Role access and which devices are supported will be confirmed with your invitation."],
];
async function post(path:string,body:unknown) {
 const response=await fetch("/api/founding-50/"+path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
 const data=await response.json().catch(()=>null);
 if (!response.ok||!data?.ok) throw new Error(data?.error??"Something went wrong. Please try again.");
 return data as {ok:true;founding?:boolean};
}
export default function Founding50(){
 usePublicSeo("Property inventory software for UK clerks | Founding 50","Make check-in, check-out and mid-term reports with In360View. Join the UK beta waitlist for a free first month and practical Academy training.", "/founding-50");
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[sent,setSent]=useState(false),[token,setToken]=useState(""),[confirmed,setConfirmed]=useState<"founding"|"standard"|null>(null);
 const section=useRef<HTMLElement>(null);
 useEffect(()=>{
  const readConfirmation=()=>{
   const m=window.location.hash.match(/^#confirm=([A-Za-z0-9_-]{43})$/);
   if(m){setToken(m[1]);setError("");window.history.replaceState(window.history.state,"",location.pathname+location.search);requestAnimationFrame(()=>section.current?.scrollIntoView());}
  };
  readConfirmation();
  window.addEventListener("hashchange",readConfirmation);
  return ()=>window.removeEventListener("hashchange",readConfirmation);
 },[]);
 const submit=async(e:FormEvent<HTMLFormElement>)=>{
  e.preventDefault();if(busy)return;
  const f=new FormData(e.currentTarget);setBusy(true);setError("");
  try {await post("join",{firstName:f.get("firstName"),email:f.get("email"),role:f.get("role"),device:f.get("device")||undefined,practice:f.get("practice")==="on",website:f.get("website")});setSent(true);}
  catch(e){setError(e instanceof Error?e.message:"Please try again.");}finally{setBusy(false);}
 };
 const confirm=async()=>{
  if(busy)return;setBusy(true);setError("");
  try{const r=await post("confirm",{token});setConfirmed(r.founding?"founding":"standard");setToken("");}
  catch(e){setError(e instanceof Error?e.message:"Please try again.");}finally{setBusy(false);}
 };
 return <div className="min-h-screen bg-white">
  <header className="border-b border-ink-100"><div className="mx-auto flex min-h-[74px] max-w-6xl items-center justify-between gap-3 px-5">
   <Link href="/" aria-label="In360View home"><Logo size={26} withTagline/></Link><a className="rounded-lg border border-brand-100 bg-brand-50 px-3 py-2 text-xs font-semibold text-brand-800 sm:text-sm" href="#waitlist">UK beta waitlist</a>
  </div></header>
  <main>
   <section className="relative isolate overflow-hidden bg-brand-900 text-white">
    <img src="/images/hero-street.jpg" alt="" className="absolute inset-0 -z-20 size-full object-cover object-center" fetchPriority="high"/>
    <div className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(11,3,51,.92),rgba(18,6,92,.68)_70%,rgba(11,3,51,.56))]"/>
    <div className="mx-auto max-w-6xl px-5 py-16 sm:py-24">
     <span className="inline-flex rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white">FOUNDING 50 · UK BETA OPENS 1 FEBRUARY 2027</span>
     <h1 className="mt-5 max-w-4xl text-[2.6rem] font-extrabold leading-[1.08] sm:text-6xl">Property inventory software for independent UK clerks</h1>
     <p className="mt-5 max-w-2xl text-lg font-medium leading-relaxed text-white sm:text-2xl">Record condition, cleanliness, notes and photos room by room. Turn them into a clear PDF for a check-in, check-out or mid-term inspection.</p>
     <p className="mt-4 max-w-xl text-sm leading-relaxed text-white/90 sm:text-base">Founding 50 is the first UK beta group. Try the software for a month and learn on a practice inspection before deciding whether to switch.</p>
     <div className="mt-7 flex flex-wrap gap-3">
      <a className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-brand-800 hover:bg-brand-50" href="#waitlist">Join the Founding 50 waitlist <ArrowRight size={17}/></a>
      <Link className="inline-flex min-h-12 items-center rounded-xl border border-white/60 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10" href="/sample-reports">See sample reports</Link>
     </div>
     <p className="mt-3 text-xs text-white/85">No card. No payment. Confirm your email to save your place.</p>
    </div>
   </section>
   <section className="mx-auto max-w-6xl px-5 py-12 sm:py-16" aria-labelledby="what-is-in360view">
    <p className="text-xs font-bold uppercase tracking-[.13em] text-brand-700">What is In360View?</p>
    <h2 id="what-is-in360view" className="mt-2 text-3xl font-bold text-ink-900 sm:text-4xl">From the front door to the finished report</h2>
    <p className="mt-3 max-w-3xl text-sm leading-relaxed text-ink-700 sm:text-base">In360View is a workspace for property inventories and inspections. Use the app on site and the web workspace to manage jobs and reports. It’s built first for independent clerks, with access for agents and landlords depending on their account role.</p>
    <div className="mt-7 grid gap-4 md:grid-cols-3">
     {[
      {Icon:ClipboardList,title:"1. Set up the job",text:"Keep the booking, property and inspection in the same workspace."},
      {Icon:Camera,title:"2. Record what you see",text:"Give each room and item its own notes, condition, cleanliness and photos. Work offline on supported report flows, then sync when you’re back online."},
      {Icon:FileCheck2,title:"3. Review, sign and send",text:"Build a PDF from your inspection. For check-ins and check-outs, tenants can review, add comments or photos and sign through a private link."},
     ].map(({Icon,title,text})=><article key={title} className="rounded-2xl border border-ink-100 bg-canvas p-5"><span className="grid size-11 place-items-center rounded-xl bg-brand-100 text-brand-800"><Icon size={21} aria-hidden="true"/></span><h3 className="mt-4 font-semibold text-ink-900">{title}</h3><p className="mt-2 text-sm leading-relaxed text-ink-700">{text}</p></article>)}
    </div>
    <p className="mt-4 text-xs leading-relaxed text-ink-700">Supported workflows depend on your role and device. Guru photo suggestions are still being tested; you stay in control of what goes into the report.</p>
   </section>
   <section className="border-y border-ink-100 bg-canvas" aria-labelledby="why-in360view">
    <div className="mx-auto max-w-6xl px-5 py-12 sm:py-16">
     <p className="text-xs font-bold uppercase tracking-[.13em] text-brand-700">Why try In360View?</p>
     <h2 id="why-in360view" className="mt-2 text-3xl font-bold text-ink-900 sm:text-4xl">For clerks who run their own business</h2>
     <div className="mt-6 grid gap-4 md:grid-cols-[1fr_1fr]">
      <article className="rounded-2xl border border-ink-100 bg-white p-6">
       <BookOpen size={23} className="text-brand-800" aria-hidden="true"/><h3 className="mt-3 text-lg font-bold text-ink-900">Start with a practice job, not a franchise fee</h3>
       <p className="mt-2 text-sm leading-relaxed text-ink-700">Keep your own clients and run the inspection under your own business. Founding 50 includes the In360View Academy, where you can practise a fictional job from booking to finished report before using it with a client.</p>
      </article>
      <article className="rounded-2xl border border-ink-100 bg-white p-6">
       <h3 className="text-lg font-bold text-ink-900">Already using Inventory Hive or InventoryBase?</h3>
       <p className="mt-2 text-sm leading-relaxed text-ink-700">Both <a className="font-medium text-brand-800 underline" href="https://www.inventoryhive.co.uk/faqs">Inventory Hive</a> and <a className="font-medium text-brand-800 underline" href="https://inventorybase.co.uk/features/">InventoryBase</a> are established options with offline tools and reporting. If your team relies on specific integrations or branch workflows, check those requirements before switching.</p>
       <p className="mt-3 text-sm leading-relaxed text-ink-700">If you work independently, try the same practice inspection in In360View. Compare how long it takes you and what the finished report looks like. Tell us what would make it easier; that feedback is the point of the beta.</p>
      </article>
     </div>
    </div>
   </section>
   <section className="mx-auto max-w-6xl px-5 py-12 sm:py-16" aria-labelledby="offer">
    <p className="text-xs font-bold uppercase tracking-[.13em] text-brand-700">The offer</p><h2 id="offer" className="mt-2 text-3xl font-bold text-ink-900 sm:text-4xl">A head start for the first 50</h2>
    <div className="mt-7 grid gap-4 md:grid-cols-2">
     <div className="rounded-2xl border-2 border-brand-800 bg-brand-50 p-6 sm:p-8">
      <span className="rounded-full bg-brand-800 px-3 py-1.5 text-xs font-semibold text-white">First 50 confirmed signups</span>
      <h3 className="mt-5 text-xl font-bold text-brand-800">Founding 50</h3><p className="mt-2 text-4xl font-extrabold text-brand-900">£{founding}<span className="text-base font-semibold"> / month</span></p>
      <p className="mt-2 text-sm font-semibold text-brand-800">Discounted rate for your first year.</p>
      <ul className="mt-5 grid gap-2.5 text-sm text-ink-700">
       {["First month of software access free","In360View Academy included at no extra cost"].map(l=><li key={l} className="flex gap-2"><CheckCircle2 size={17} className="shrink-0 text-brand-800"/>{l}</li>)}
      </ul>
     </div>
     <div className="rounded-2xl border border-ink-200 bg-white p-6 sm:p-8">
      <span className="rounded-full bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-800">After the first 50</span>
      <h3 className="mt-5 text-xl font-bold text-brand-800">Standard membership</h3><p className="mt-2 text-4xl font-extrabold text-brand-900">£{standard}<span className="text-base font-semibold"> / month</span></p>
      <p className="mt-4 text-sm text-ink-700">Planned launch price for the Solo subscription. Or £{softwarePrice(standard, "yearly")} paid yearly. Includes up to {softwarePricing.includedProperties} active properties. <a href="/software-pricing#property-allowance" className="font-semibold text-brand-800 underline underline-offset-4">See pricing for larger portfolios</a>.</p>
      <p className="mt-3 text-sm text-ink-700"><strong className="text-ink-900">Academy: £250</strong> introductory price. Optional, one-off and separate from the subscription.</p>
     </div>
    </div>
    <p className="mt-4 text-xs leading-relaxed text-ink-700">Proposed UK launch pricing. We’ll confirm the total price including any applicable VAT and the terms before you decide to subscribe. The waitlist does not start a subscription.</p>
   </section>
   <section id="waitlist" ref={section} className="mx-auto grid max-w-6xl scroll-mt-6 gap-7 px-5 py-12 lg:grid-cols-[.8fr_1.2fr] lg:gap-14 sm:py-16">
    <div><span className="grid size-12 place-items-center rounded-xl bg-brand-100 text-brand-800"><Mail size={22}/></span>
     <h2 className="mt-4 text-3xl font-bold text-ink-900 sm:text-4xl">Join the waitlist</h2>
     <p className="mt-3 text-sm leading-relaxed text-ink-700">Confirm your email to save your place in signup order. Software access opens on {openingDate}, with invitations going out in groups.</p>
     <div className="mt-4 flex gap-2 text-sm text-ink-700"><Clock3 size={18} className="shrink-0 text-brand-800"/>Joining is free and doesn’t commit you to paying.</div>
    </div>
    <div className="rounded-2xl border border-ink-200 bg-white p-5 shadow-sm sm:p-7">
     {confirmed ? <div role="status" className="grid gap-3"><CheckCircle2 className="text-brand-800"/><h3 className="text-xl font-bold">{confirmed==="founding"?"Your Founding 50 place is saved":"You’re on the standard waitlist"}</h3><p className="text-sm text-ink-700">Your email is confirmed. We’ll be in touch when your group is ready.</p></div>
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
    <h2 id="faq" className="text-3xl font-bold text-ink-900">A few useful details</h2>
    <div className="mt-6 grid gap-2">{faq.map(([q,a])=><details key={q} className="rounded-xl border border-ink-100 bg-white p-4"><summary className="cursor-pointer text-sm font-semibold text-brand-800">{q}</summary><p className="mt-3 text-sm leading-relaxed text-ink-700">{a}</p></details>)}</div>
   </div></section>
  </main>
  <footer className="bg-brand-900 text-white"><div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-7 text-sm"><Link href="/">In360View home</Link><Link href="/privacy">Privacy notice</Link></div></footer>
 </div>;
}
