import { Link } from "wouter";
import { ArrowRight, BookOpen, Camera, CircleHelp, ClipboardCheck, ShieldCheck } from "lucide-react";
import { Logo } from "../components/logo";
import { useDocumentTitle } from "../lib/i18n";
import { CONTACT_EMAIL } from "../../api/lib/booking-terms";

type View = "start" | "help" | "faq" | "cookies" | "terms";
const views = {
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
  ["Will I be charged after the free month?", "No automatic charge or renewal follows the free month. The waitlist does not take a card. If you choose to subscribe when paid plans open, you’ll see the final price and terms before you pay."],
  ["Can I show my own branding on a report?", "You can add your company logo in Account and preview it on supported reports. It changes report branding, not the website, sign-in screen or app. Full white labelling is not offered."],
  ["Can a tenant review and sign without an account?", "Yes. For a check-in or check-out that uses tenant review, send the private link to the intended tenant. They can add comments and photos, then sign and submit. New reviews close after seven days. A report can be issued without a tenant signature, but silence is not tenant agreement."],
  ["Can I work offline?", "The phone app supports offline capture for supported report drafts. Sign in before you go offline, check your pending uploads, and sync when connected. Tenant review, email and PDF delivery need an internet connection."],
  ["Can I book someone to carry out an inspection?", "Yes. That’s a separate service. Make an enquiry for an inspection; the visit isn’t booked until In360View confirms it."],
] as const;

function Action({ href, children, primary = false }: {href:string;children:React.ReactNode;primary?:boolean}){
 return <Link href={href} className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 ${primary?"border-brand-800 bg-brand-800 text-white":"border-ink-200 bg-white text-brand-800"}`}>{children}<ArrowRight aria-hidden="true" className="size-4"/></Link>;
}

export default function SoftwareHelp({view}:{view:View}){
 const meta=views[view];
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
   {view==="start"&&<>
    <ol className="grid gap-4 md:grid-cols-3">
     <li className={card}><BookOpen aria-hidden="true" className="mb-3 size-5 text-brand-800"/><h2 className={heading}>1. Add an example property</h2><p className={body}>In the workspace, open Properties, add a fictional address and start a check-in, check-out or mid-term report that your account supports.</p></li>
     <li className={card}><Camera aria-hidden="true" className="mb-3 size-5 text-brand-800"/><h2 className={heading}>2. Record the inspection</h2><p className={body}>Work room by room. Record condition, cleanliness and observations, and attach a few example photos to the right rooms or items.</p></li>
     <li className={card}><ClipboardCheck aria-hidden="true" className="mb-3 size-5 text-brand-800"/><h2 className={heading}>3. Check the finished report</h2><p className={body}>Review the details and preview the PDF. Test tenant review with your own email and fictional evidence before using it on a real job.</p></li>
    </ol>
    <div className="flex flex-wrap gap-3"><Action href="/sign-in">Open your workspace</Action><Action href="/founding-50#waitlist">Join the Founding 50 waitlist</Action></div>
   </>}
   {view==="help"&&<>
    <div className="grid gap-4 sm:grid-cols-2">
     <section className={card}><BookOpen aria-hidden="true" className="mb-3 size-5 text-brand-800"/><h2 className={heading}>New to In360View?</h2><p className={body}>Follow a short walkthrough or try the software demo with example data.</p><div className="mt-4"><Action href="/getting-started">Getting started</Action></div></section>
     <section className={card}><CircleHelp aria-hidden="true" className="mb-3 size-5 text-brand-800"/><h2 className={heading}>Questions about the software</h2><p className={body}>Find answers on accounts, the beta, tenant links and report branding.</p><div className="mt-4"><Action href="/faq">Read the FAQ</Action></div></section>
    </div>
    <section className={card}><h2 className={heading}>Contact software support</h2><p className={body}>If sign-in, a photo upload or a PDF fails, tell us what you were trying to do, which device you’re using and what the error said. Don’t include passwords, private links, tenant details or unredacted report photos.</p><a href={helpHref} className={`mt-4 inline-flex min-h-11 items-center ${link}`}>Email software support</a></section>
    <section className={card}><h2 className={heading}>Received a tenant review link?</h2><p className={body}>For a correction to the report or a replacement link, contact the inspector or agency who sent it. For a technical issue, use software support above.</p></section>
   </>}
   {view==="faq"&&<div className="grid gap-3">{faqs.map(([question,answer])=><details className={card} key={question}><summary className="cursor-pointer rounded text-base font-bold focus-visible:outline-2 focus-visible:outline-offset-4">{question}</summary><p className={body}>{answer}</p></details>)}<div className="mt-2 flex flex-wrap gap-3"><Action href="/getting-started">Getting started</Action><Action href="/help">Get help</Action></div></div>}
   {view==="cookies"&&<>
    <section className={card}><ShieldCheck aria-hidden="true" className="mb-3 size-5 text-brand-800"/><h2 className={heading}>What the website saves</h2>
     <dl className="mt-3 divide-y divide-ink-100 text-sm">
      <div className="py-3"><dt className="font-semibold">Sign-in session · browser storage</dt><dd className="mt-1 leading-relaxed text-ink-700">Keeps your account signed in on this browser and lets it authenticate workspace requests. Signing out removes the saved session from the browser.</dd></div>
      <div className="py-3"><dt className="font-semibold">Pending photo uploads · IndexedDB</dt><dd className="mt-1 leading-relaxed text-ink-700">Keeps photos you selected for an inspection in a local upload queue so they can retry after a connection problem. Check that uploads are complete before clearing site data or switching devices.</dd></div>
     </dl>
    </section>
    <section className={card}><h2 className={heading}>Your choices</h2><p className={body}>The public website does not use advertising or optional analytics trackers. This is why there’s no marketing-cookie consent pop-up. You can sign out and clear site data in your browser settings. Clearing it may remove your session and any photos that haven’t uploaded.</p><p className={body}>This page covers the website. For app storage and how we handle personal data, see our <Link href="/privacy" className={link}>privacy notice</Link>.</p></section>
   </>}
   {view==="terms"&&<>
    <section className={card}><h2 className={heading}>Founding 50 and paid plans</h2><p className={body}>Joining the waitlist is not a purchase. When invited, you can try the software for one month from activation. There’s no card to join and no automatic conversion to a paid plan. Public pricing is indicative until we offer a subscription. If you choose to buy when plans open, the price and applicable subscription terms will be shown before payment.</p><p className={body}><Link href="/founding-50" className={link}>Founding 50 details</Link> · <Link href="/software-pricing" className={link}>Planned software pricing</Link></p></section>
    <section className={card}><h2 className={heading}>Accounts, reports and personal data</h2><p className={body}>Keep sign-in details to yourself and only upload information you’re entitled to use. Check reports before sharing them and send private review links only to the intended person. When you’re learning the workflow, practise with fictional data.</p><p className={body}><Link href="/privacy" className={link}>Privacy notice</Link> · <Link href="/help" className={link}>Software support</Link></p></section>
    <section className={card}><h2 className={heading}>Booking an inspection service</h2><p className={body}>If you ask In360View to carry out an inspection rather than using the software yourself, see the separate <Link href="/terms" className={link}>inspection booking terms</Link>.</p></section>
   </>}
  </main>
  <footer className="border-t border-ink-100 bg-white"><nav aria-label="Website information" className="mx-auto flex max-w-5xl flex-wrap gap-x-6 gap-y-3 px-5 py-6 text-sm font-medium text-brand-800">
   <Link href="/privacy">Privacy notice</Link><Link href="/cookies">Cookies & browser storage</Link><Link href="/software-terms">Software & beta information</Link><Link href="/terms">Inspection booking terms</Link><Link href="/help">Help & support</Link>
  </nav></footer>
 </div>;
}
