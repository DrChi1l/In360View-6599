import { useState } from "react";
import { Link } from "wouter";
import { ArrowRight, BookOpen, Camera, CircleHelp, ClipboardCheck, Search, ShieldCheck } from "lucide-react";
import { Logo } from "../components/logo";
import { useDocumentTitle } from "../lib/i18n";
import { CONTACT_EMAIL } from "../../api/lib/booking-terms";
import { softwareGuides } from "./software-guides";

type View = "start" | "help" | "faq" | "cookies" | "terms" | "signup" | "data";
const views = {
  signup: {label:"Get started",title:"Choose how to get started.",intro:"Apply for Founding 50 early access, or open your In360View workspace. Joining the waitlist and creating a workspace account are separate."},
  data: {label:"Customer data",title:"How In360View handles inspection data",intro:"A guide for independent clerks, agencies and landlords using In360View for their own inspections."},
  start: {label:"Getting started",title:"Run your first practice inspection.",intro:"Use a fictional property first. Try the same steps you’ll use on a real visit, without uploading anyone’s details."},
  help: {label:"Help & support",title:"How can we help?",intro:"Find the next step for your account, an inspection or a tenant review."},
  faq: {label:"Software FAQ",title:"In360View software FAQ",intro:"What’s available, how the beta works and what your clients will see."},
  cookies: {label:"Cookies & browser storage",title:"Cookies & browser storage",intro:"What the In360View website saves on your device, why it’s there and how you can control it."},
  terms: {label:"Software & beta information",title:"Software access and the Founding 50 beta",intro:"Using the software is separate from booking In360View to carry out an inspection."},
} satisfies Record<View,{label:string;title:string;intro:string}>;
const link="font-semibold text-brand-800 underline underline-offset-4";
const card="rounded-2xl border border-ink-100 bg-white p-5 sm:p-7";
const heading="text-lg font-bold tracking-tight text-ink-900";
const body="mt-2 text-sm leading-relaxed text-ink-700";
const helpHref=`mailto:${CONTACT_EMAIL}?subject=In360View%20software%20support`;
const faqs = [
  ["Is joining Founding 50 the same as creating an account?", "No. Joining the waitlist registers your interest and asks you to confirm your email. It does not create a subscription or charge you. An existing workspace account uses Sign in."],
  ["Will I be charged after the free trial?", "No automatic charge or renewal follows the free trial. The waitlist does not take a card. If you choose to subscribe when paid plans open, you’ll see the final price and terms before you pay."],
  ["Can I show my own branding on a report?", "You can add your company logo in Account and preview it on supported reports. It changes report branding, not the website, sign-in screen or app. Full white labelling is not offered."],
  ["Can a tenant review and sign without an account?", "Yes. For a check-in or check-out that uses tenant review, send the private link to the intended tenant. They can add comments and photos, then sign and submit. New reviews close after seven days. A report can be issued without a tenant signature, but silence is not tenant agreement."],
  ["Can I work offline?", "The phone app supports offline capture for supported report drafts. Sign in before you go offline, check your pending uploads, and sync when connected. Tenant review, email and PDF delivery need an internet connection."],
  ["Can I book someone to carry out an inspection?", "Yes. That’s a separate service. Make an enquiry for an inspection; the visit isn’t booked until In360View confirms it."],
] as const;

function Action({ href, children, primary = false }: {href:string;children:React.ReactNode;primary?:boolean}){
 return <Link href={href} className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 ${primary?"border-brand-800 bg-brand-800 text-white":"border-ink-200 bg-white text-brand-800"}`}>{children}<ArrowRight aria-hidden="true" className="size-4"/></Link>;
}

const practiceSteps=["Add a fictional property","Create a practice inspection","Record a room and add evidence","Preview the finished PDF"] as const;
function PracticeChecklist(){
 const [checked,setChecked]=useState<string[]>([]);
 return <section className={card}><h2 className={heading}>Your practice checklist</h2>
  <p className={body}>Tick each step as you go. This checklist resets when you leave the page.</p>
  <p role="status" className="mt-3 text-sm font-semibold text-brand-800">{checked.length} of {practiceSteps.length} complete</p>
  <fieldset aria-label="Practice steps" className="mt-3 grid gap-2 sm:grid-cols-2">{practiceSteps.map(step=><label key={step} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-ink-100 px-3 text-sm font-medium"><input type="checkbox" className="size-4 accent-brand-800" checked={checked.includes(step)} onChange={e=>setChecked(e.target.checked?[...checked,step]:checked.filter(x=>x!==step))}/>{step}</label>)}</fieldset>
 </section>;
}

function HelpSearch(){
 const [query,setQuery]=useState("");
 const [category,setCategory]=useState("All topics");
 const categories=["All topics",...new Set(softwareGuides.map(guide=>guide.category))];
 const words=query.trim().toLocaleLowerCase("en-GB").split(/\s+/).filter(Boolean);
 const results=softwareGuides.filter(guide=>{
   const text=[guide.category,guide.title,guide.summary,guide.keywords,...guide.steps.flat()].join(" ").toLocaleLowerCase("en-GB");
   return (category==="All topics"||guide.category===category)&&words.every(word=>text.includes(word));
 });
 return <section className={card} aria-labelledby="help-topics">
  <h2 className={heading} id="help-topics">Search the help centre</h2>
  <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_12rem]">
   <label className="relative"><span className="sr-only">Search help articles</span><Search className="pointer-events-none absolute left-3 top-3 size-5 text-ink-500" aria-hidden="true"/><input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Try “tenant signature” or “PDF”" className="h-11 w-full rounded-xl border border-ink-200 bg-white pl-10 pr-3 text-base"/></label>
   <label><span className="sr-only">Filter by topic</span><select value={category} onChange={e=>setCategory(e.target.value)} className="h-11 w-full rounded-xl border border-ink-200 bg-white px-3 text-sm">{categories.map(topic=><option key={topic}>{topic}</option>)}</select></label>
  </div>
  <p role="status" className="my-3 text-xs font-medium text-ink-600">{results.length} {results.length===1?"article":"articles"}</p>
  {results.length?<ul className="grid gap-3 sm:grid-cols-2">{results.map(guide=><li key={guide.slug}><Link href={"/help/"+guide.slug} className="group block h-full rounded-xl border border-ink-100 p-4 focus-visible:outline-2 focus-visible:outline-offset-2 hover:border-brand-300"><span className="text-xs font-semibold text-brand-800">{guide.category}</span><span className="mt-1 block font-bold group-hover:underline">{guide.title}</span><span className="mt-1 block text-sm leading-relaxed text-ink-700">{guide.summary}</span></Link></li>)}</ul>
  :<p className={body}>No matches. Try a shorter search or choose another topic. You can still email support below.</p>}
 </section>;
}

export default function SoftwareHelp({view,article}:{view:View;article?:string}){
 const guide=article?softwareGuides.find(x=>x.slug===article):undefined;
 const meta=guide?{label:guide.category,title:guide.title,intro:guide.summary}:article?{label:"Help article",title:"This help article wasn’t found.",intro:"Go back to the help centre to find a current guide."}:views[view];
 useDocumentTitle(meta.label+" · In360View");
 return <div className="min-h-screen bg-canvas text-ink-900">
  <header className="border-b border-ink-100 bg-white">
   <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4">
    <Link href="/welcome" aria-label="In360View home"><Logo size={26} withTagline/></Link>
    <nav aria-label="Software navigation" className="flex flex-wrap items-center gap-x-5 gap-y-3 text-sm font-semibold text-brand-800">
     <Link href="/getting-started">Getting started</Link><Link href="/help">Help</Link><Link href="/sign-in">Sign in</Link>
    </nav>
   </div>
  </header>
  <main className="mx-auto grid max-w-5xl gap-7 px-5 py-10 sm:py-14">
   <div className="rounded-3xl border border-ink-100 bg-white p-6 sm:p-10">
    <p className="text-xs font-bold uppercase tracking-widest text-brand-800">{meta.label}</p>
    <h1 className="mt-3 max-w-3xl text-3xl font-bold leading-tight tracking-tight sm:text-5xl">{meta.title}</h1>
    <p className="mt-3 max-w-2xl leading-relaxed text-ink-700">{meta.intro}</p>
    {view==="start"&&<div className="mt-6 flex flex-wrap gap-3"><Action href="/welcome#software" primary>Try the website demo</Action><Action href="/sample-reports">View sample reports</Action></div>}
   </div>
   {view==="signup"&&<div className="grid gap-4 md:grid-cols-2">
    <section className={card}><p className="text-xs font-bold uppercase tracking-widest text-brand-800">Early access</p><h2 className={`mt-2 ${heading}`}>Join Founding 50</h2><p className={body}>Join the UK waitlist and confirm your email. The first 50 confirmed signups qualify for the offer. No card and no automatic paid subscription.</p><div className="mt-4"><Action href="/founding-50#waitlist" primary>Join the waitlist</Action></div></section>
    <section className={card}><p className="text-xs font-bold uppercase tracking-widest text-brand-800">Workspace</p><h2 className={`mt-2 ${heading}`}>Create a workspace account</h2><p className={body}>Choose the account role that fits you, then confirm your email. Creating an account does not reserve a Founding 50 place. If you already have one, sign in instead.</p><div className="mt-4 flex flex-wrap gap-3"><Action href="/workspace-sign-up">Create account</Action><Action href="/sign-in">Sign in</Action></div></section>
   </div>}
   {view==="data"&&<>
    <section className={card}><h2 className={heading}>Who is responsible for the inspection data?</h2><p className={body}>If your business decides why and how to use an inspection record, it is usually the controller for that record. When In360View hosts reports and handles evidence on your instructions, it normally acts as a processor for that work. In360View separately handles website accounts, security and support as described in its privacy notice.</p></section>
    <section className={card}><h2 className={heading}>Before you add real tenant information</h2><p className={body}>Make sure your organisation has given people the relevant privacy information and has a written data-processing agreement in place where required. Contact us about the applicable terms, providers, safeguards and retention before onboarding real records. This summary is not a data-processing agreement.</p><a href={helpHref} className={`mt-4 inline-flex min-h-11 items-center ${link}`}>Contact In360View about data processing</a></section>
    <section className={card}><h2 className={heading}>When someone asks about a report</h2><p className={body}>Direct questions about the contents, recipients and retention of an independent inspection report to the agency, landlord or clerk that issued it. Contact In360View for platform privacy or security questions. Practise with fictional data until the appropriate arrangements are in place.</p><p className={body}><Link href="/privacy" className={link}>Platform privacy notice</Link> · <Link href="/help/privacy-and-report-links" className={link}>Private links and sharing</Link></p></section>
   </>}
   {view==="start"&&<>
    <PracticeChecklist/>
    <ol className="grid gap-4 md:grid-cols-3">
     <li className={card}><BookOpen aria-hidden="true" className="mb-3 size-5 text-brand-800"/><h2 className={heading}>1. Add an example property</h2><p className={body}>In the workspace, open Properties, add a fictional address and start a check-in, check-out or mid-term report that your account supports.</p></li>
     <li className={card}><Camera aria-hidden="true" className="mb-3 size-5 text-brand-800"/><h2 className={heading}>2. Record the inspection</h2><p className={body}>Work room by room. Record condition, cleanliness and observations, and attach a few example photos to the right rooms or items.</p></li>
     <li className={card}><ClipboardCheck aria-hidden="true" className="mb-3 size-5 text-brand-800"/><h2 className={heading}>3. Check the finished report</h2><p className={body}>Review the details and preview the PDF. Test tenant review with your own email and fictional evidence before using it on a real job.</p></li>
    </ol>
    <div className="flex flex-wrap gap-3"><Action href="/sign-in">Open your workspace</Action><Action href="/founding-50#waitlist">Join the Founding 50 waitlist</Action></div>
   </>}
   {guide&&<><article className={card}><ol className="grid gap-5">{guide.steps.map(([title,text],i)=><li key={title}><h2 className={heading}>{i+1}. {title}</h2><p className={body}>{text}</p></li>)}</ol></article><div className="flex flex-wrap gap-3">{guide.next&&<Action href={guide.next.href} primary>{guide.next.label}</Action>}<Action href="/help">All help articles</Action></div></>}
   {article&&!guide&&<div><Action href="/help" primary>Back to the help centre</Action></div>}
   {view==="help"&&!article&&<>
    <HelpSearch/>
    <div className="grid gap-4 sm:grid-cols-2">
     <section className={card}><BookOpen aria-hidden="true" className="mb-3 size-5 text-brand-800"/><h2 className={heading}>New to In360View?</h2><p className={body}>Follow a short walkthrough or try the software demo with example data.</p><div className="mt-4"><Action href="/getting-started">Getting started</Action></div></section>
     <section className={card}><CircleHelp aria-hidden="true" className="mb-3 size-5 text-brand-800"/><h2 className={heading}>Questions about the software</h2><p className={body}>Find answers on accounts, the beta, tenant links and report branding.</p><div className="mt-4"><Action href="/faq">Read the FAQ</Action></div></section>
    </div>
    <section className={card}><h2 className={heading}>Contact software support</h2><p className={body}>If sign-in, a photo upload or a PDF fails, tell us what you were trying to do, which device you’re using and what the error said. Don’t include passwords, private links, tenant details or unredacted report photos.</p><a href={helpHref} className={`mt-4 inline-flex min-h-11 items-center ${link}`}>Email software support</a></section>
    <section className={card}><h2 className={heading}>Received a tenant review link?</h2><p className={body}>For a correction to the report or a replacement link, contact the inspector or agency who sent it. For a technical issue, use software support above.</p></section>
   </>}
   {view==="faq"&&<div className="grid gap-3">{faqs.map(([question,answer])=><details className={card} key={question}><summary className="cursor-pointer rounded text-base font-bold focus-visible:outline-2 focus-visible:outline-offset-4">{question}</summary><p className={body}>{answer}</p></details>)}<div className="mt-2 flex flex-wrap gap-3"><Action href="/getting-started">Getting started</Action><Action href="/help">Get help</Action><Action href="/branded-reports">Report branding</Action></div></div>}
   {view==="cookies"&&<>
    <section className={card}><ShieldCheck aria-hidden="true" className="mb-3 size-5 text-brand-800"/><h2 className={heading}>What the website saves</h2>
     <dl className="mt-3 divide-y divide-ink-100 text-sm">
      <div className="py-3"><dt className="font-semibold">Sign-in session · browser storage</dt><dd className="mt-1 leading-relaxed text-ink-700">Keeps your account signed in on this browser and lets it authenticate workspace requests. Signing out removes the saved session from the browser.</dd></div>
      {import.meta.env.VITE_ENABLE_PASSWORD_RECOVERY === "1"&&<div className="py-3"><dt className="font-semibold">Password reset · temporary browser storage</dt><dd className="mt-1 leading-relaxed text-ink-700">When you request a reset, this browser stores a temporary check so it can verify the email link securely. Open the link in the same browser where you requested it.</dd></div>}
      <div className="py-3"><dt className="font-semibold">Pending photo uploads · IndexedDB</dt><dd className="mt-1 leading-relaxed text-ink-700">Keeps photos you selected for an inspection in a local upload queue so they can retry after a connection problem. Check that uploads are complete before clearing site data or switching devices.</dd></div>
     </dl>
    </section>
    <section className={card}><h2 className={heading}>Your choices</h2><p className={body}>The public website does not use advertising or optional analytics trackers. This is why there’s no marketing-cookie consent pop-up. You can sign out and clear site data in your browser settings. Clearing it may remove your session and any photos that haven’t uploaded.</p><p className={body}>This page covers the website. For app storage and how we handle personal data, see our <Link href="/privacy" className={link}>privacy notice</Link>.</p></section>
   </>}
   {view==="terms"&&<>
    <section className={card}><h2 className={heading}>Founding 50 and paid plans</h2><p className={body}>Joining the waitlist is not a purchase. When invited, new sign-ups can try the software free for 14 days from activation. If you choose a monthly subscription, the first paid month is £19 and subsequent months are £29 each. Existing Founding 50 sign-ups keep their original offer. There’s no card to join and no automatic conversion to a paid plan. Public pricing is indicative until we offer a subscription. If you choose to buy when plans open, the price and applicable subscription terms will be shown before payment.</p><p className={body}><Link href="/founding-50" className={link}>Founding 50 details</Link> · <Link href="/software-pricing" className={link}>Planned software pricing</Link></p></section>
    <section className={card}><h2 className={heading}>Accounts, reports and personal data</h2><p className={body}>Keep sign-in details to yourself and only upload information you’re entitled to use. Check reports before sharing them and send private review links only to the intended person. When you’re learning the workflow, practise with fictional data.</p><p className={body}><Link href="/privacy" className={link}>Privacy notice</Link> · <Link href="/data-processing" className={link}>Customer data</Link> · <Link href="/help" className={link}>Software support</Link></p></section>
    <section className={card}><h2 className={heading}>Booking an inspection service</h2><p className={body}>If you ask In360View to carry out an inspection rather than using the software yourself, see the separate <Link href="/terms" className={link}>inspection booking terms</Link>.</p></section>
   </>}
  </main>
  <footer className="border-t border-ink-100 bg-white"><nav aria-label="Website information" className="mx-auto flex max-w-5xl flex-wrap gap-x-6 gap-y-3 px-5 py-6 text-sm font-medium text-brand-800">
   <Link href="/privacy">Privacy notice</Link><Link href="/cookies">Cookies & browser storage</Link><Link href="/software-terms">Software & beta information</Link><Link href="/terms">Inspection booking terms</Link><Link href="/help">Help & support</Link>
  </nav></footer>
 </div>;
}
