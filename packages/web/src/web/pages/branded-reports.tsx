import { useState } from "react";
import { ArrowDown, ArrowRight, Building2, Check, FileText, ImagePlus, ScanLine } from "lucide-react";
import { Link } from "wouter";
import { BookingDialog, useBookingDialog } from "../components/booking-dialog";
import { Logo } from "../components/logo";
import { PublicHeader } from "../components/public-header";
import { usePublicSeo } from "../lib/public-seo";

const samples = [
  { label: "Inventory & check-in", path: "/samples/check-in.pdf" },
  { label: "Check-out", path: "/samples/check-out.pdf" },
  { label: "Mid-term inspection", path: "/samples/mid-term.pdf" },
] as const;

const steps = [
  { icon: ImagePlus, title: "Upload your logo", body: "Open Account, then Document branding. Upload a PNG or JPEG up to 10 MB." },
  { icon: ScanLine, title: "Preview a new report", body: "Open an eligible report and generate its PDF preview. Check the logo before issuing the report." },
  { icon: FileText, title: "Share the finished PDF", body: "Download the finished report or share it using your existing delivery workflow." },
] as const;
const primary = "inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-brand-800 px-5 py-3 text-sm font-semibold text-white hover:bg-brand-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-800";
const secondary = "inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-ink-200 bg-white px-5 py-3 text-sm font-semibold text-brand-900 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-800";

function BrandingPreview() {
  const [treatment, setTreatment] = useState<"default" | "company">("company");
  return (
    <section aria-labelledby="report-preview-title" className="min-w-0 rounded-2xl border border-brand-100 bg-brand-50 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="report-preview-title" className="font-semibold text-brand-900">Report branding preview</h2>
          <p className="mt-1 text-xs text-ink-700">Illustration only · Fictional property and business</p>
        </div>
        <fieldset className="flex flex-wrap gap-1 rounded-lg border border-brand-100 bg-white p-1">
          <legend className="sr-only">Choose the logo on the example report</legend>
          {([["default", "In360View logo"], ["company", "Business logo"]] as const).map(([value, label]) => (
            <label key={value} className="cursor-pointer">
              <input className="peer sr-only" type="radio" name="branded-report-treatment" value={value} checked={treatment === value} onChange={() => setTreatment(value)} />
              <span className="inline-flex min-h-11 items-center rounded-md px-2.5 text-xs font-semibold text-brand-900 peer-checked:bg-brand-800 peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-800">{label}</span>
            </label>
          ))}
        </fieldset>
      </div>
      <div className="relative mx-auto mt-5 max-w-md rounded-sm border border-ink-200 bg-white shadow-md">
        <div className="flex min-h-20 flex-wrap items-center justify-between gap-2 border-b border-ink-100 px-4 py-3 sm:px-5">
          {treatment === "default" ? <Logo size={21} /> : (
            <div className="inline-flex items-center gap-2.5 text-[#24483e]">
              <div className="grid size-9 place-items-center rounded bg-[#e8f0ec]"><Building2 size={19} aria-hidden="true" /></div>
              <div><p className="text-sm font-extrabold tracking-tight">Ash &amp; Fern</p><p className="text-[10px] font-semibold uppercase tracking-[.12em]">Property services</p></div>
            </div>
          )}
          <p className="text-[10px] font-semibold tracking-wide text-ink-600">CI-SAMPLE</p>
        </div>
        <div className="px-4 py-5 text-ink-900 sm:px-5">
          <p className="text-[10px] font-semibold uppercase tracking-[.14em] text-ink-600">Property condition record</p>
          <p className="mt-1 text-xl font-bold leading-tight sm:text-2xl">Inventory &amp; check-in</p>
          <p className="mt-2 text-sm text-ink-700">Example Court, Flat 2</p>
          <dl className="mt-5 grid grid-cols-2 gap-2 border-y border-ink-100 py-3 text-xs">
            <div><dt className="font-semibold text-ink-700">Inspection date</dt><dd className="mt-1">10 December 2026</dd></div>
            <div><dt className="font-semibold text-ink-700">Report type</dt><dd className="mt-1">Check-in</dd></div>
          </dl>
          <p className="mt-4 text-xs font-semibold">Kitchen · Worktops</p>
          <p className="mt-1 text-xs leading-relaxed text-ink-700">Good condition. Light wear to the front edge, with no visible staining at inspection.</p>
        </div>
        <div className="border-t border-ink-100 px-4 py-2.5 font-medium text-ink-600 sm:px-5"><p className="text-[10px]">Illustrative report · Not for use as evidence</p></div>
      </div>
      <p role="status" className="mt-4 text-center text-xs font-medium text-ink-700">{treatment === "company" ? "Showing the example business logo." : "Showing the default In360View logo."} The report details stay the same.</p>
    </section>
  );
}

export default function BrandedReports() {
  const booking = useBookingDialog();
  usePublicSeo("Branded inventory reports", "Put your business logo on eligible In360View inspection PDFs. Compare report branding and explore sample inventory reports.", "/branded-reports");
  return (
    <div className="min-h-screen bg-white text-ink-900">
      <BookingDialog open={booking.open} onClose={booking.hide} decemberOffer={booking.decemberOffer} />
      <PublicHeader onBook={booking.show} />
      <main>
        <section className="border-b border-ink-100 bg-canvas px-5 py-12 sm:py-16" aria-labelledby="branding-title">
          <div className="mx-auto grid max-w-6xl min-w-0 items-center gap-9 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.16fr)]">
            <div>
              <p className="text-xs font-bold uppercase tracking-[.17em] text-brand-800">In360View · Report branding</p>
              <h1 id="branding-title" className="mt-3 max-w-xl text-4xl font-extrabold leading-[1.07] tracking-tight text-brand-900 sm:text-5xl">Your logo on your inventory reports.</h1>
              <p className="mt-4 max-w-lg text-sm leading-relaxed text-ink-700 sm:text-base">Add your business logo to eligible inspection PDFs you issue from In360View. Preview the report before it goes to your client.</p>
              <div className="mt-6 flex flex-wrap gap-3">
                <a href="#branding-samples" className={primary}>See sample PDFs <ArrowDown size={16} aria-hidden="true" /></a>
                <Link href="/account" className={secondary}>Open Account <ArrowRight size={16} aria-hidden="true" /></Link>
              </div>
              <p className="mt-4 text-xs text-ink-700">Sign in to change your document branding.</p>
            </div>
            <BrandingPreview />
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-12 sm:py-16" aria-labelledby="setup-title">
          <h2 id="setup-title" className="text-2xl font-bold tracking-tight text-brand-900 sm:text-3xl">Set up your report branding</h2>
          <ol className="mt-5 grid gap-3 md:grid-cols-3">
            {steps.map(({ icon: Icon, title, body }, index) => (
              <li key={title} className="rounded-xl border border-ink-200 bg-white p-5">
                <div className="flex items-center gap-2 text-brand-800"><Icon size={19} aria-hidden="true" /><span className="text-xs font-semibold">Step {index + 1}</span></div>
                <h3 className="mt-3 font-semibold text-brand-900">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-700">{body}</p>
              </li>
            ))}
          </ol>
          <div className="mt-6 grid gap-4 rounded-xl border border-brand-100 bg-brand-50 p-5 sm:grid-cols-2 sm:p-6">
            <div>
              <h3 className="flex items-center gap-2 font-semibold text-brand-900"><Check size={17} aria-hidden="true" /> What you can brand</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-700">The business logo on eligible inspection PDFs. Availability follows your account permissions. For accounts that only create mid-term inspections, the logo applies to those reports.</p>
            </div>
            <div>
              <h3 className="font-semibold text-brand-900">What stays In360View</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-700">The platform domain, web workspace, mobile apps, sign-in and platform emails stay In360View. This is report branding, not a full white-label platform.</p>
            </div>
          </div>
        </section>

        <section id="branding-samples" className="scroll-mt-24 border-y border-ink-100 bg-canvas px-5 py-11 sm:py-14" aria-labelledby="branding-samples-title">
          <div className="mx-auto max-w-6xl">
            <h2 id="branding-samples-title" className="text-2xl font-bold tracking-tight text-brand-900 sm:text-3xl">Open the sample PDFs</h2>
            <p className="mt-2 max-w-2xl text-sm text-ink-700">See the full layouts and photographic evidence in fictional reports. The logo switch above is only a preview and does not change these PDFs.</p>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              {samples.map(({ label, path }) => (
                <a key={path} href={path} target="_blank" rel="noopener noreferrer" className="flex min-h-14 items-center gap-3 rounded-lg border border-ink-200 bg-white px-4 py-3 text-sm font-semibold text-brand-900 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-800">
                  <FileText size={18} className="shrink-0" aria-hidden="true" /><span>{label} <span className="sr-only">(PDF, opens in a new tab)</span></span><ArrowRight size={16} className="ml-auto shrink-0" aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>
        </section>
      </main>
      <footer className="px-5 py-7">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 text-sm text-ink-700">
          <Link href="/welcome" className="font-semibold text-brand-900 underline underline-offset-4">In360View</Link>
          <Link href="/software-pricing" className="underline underline-offset-4">Software pricing</Link>
          <Link href="/privacy" className="underline underline-offset-4">Privacy notice</Link>
        </div>
      </footer>
    </div>
  );
}
