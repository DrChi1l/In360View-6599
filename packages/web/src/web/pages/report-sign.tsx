import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { Eraser, FileDown, Lock, PenLine, ShieldCheck } from "lucide-react";
import { AppShell } from "../components/app-shell";
import { Button } from "../components/ui/button";
import { Card, Field, Input, SectionTitle, Textarea } from "../components/ui/field";
import { ReportExportLoader } from "../components/report-export-loader";
import { ErrorNote, Loading } from "../components/empty-state";
import { StatusPill, TypePill } from "../components/status-pill";
import { useReport } from "../queries/reports";
import {
  useCreateSignature,
  useFinaliseReport,
  useSignatures,
} from "../queries/signatures";
import { useGeneratePdf, useReportPdf } from "../queries/documents";
import { formatDate, formatDateTime, shortAddress } from "../lib/format";
import { localSigningRoles, finaliseProblem } from "../../api/lib/delivery-policy";

const ROLES = [
  { value: "clerk", label: "Inventory clerk", blurb: "The person who carried out this inspection." },
  { value: "tenant", label: "Tenant", blurb: "Agrees the record of condition on the date stated." },
] as const;

type Role = (typeof ROLES)[number]["value"];

const DEFAULT_STATEMENT =
  "I confirm that I have read this report and agree that it is an accurate record of the condition of the property on the date stated.";

/** Canvas signature pad — pointer events cover mouse, pen and touch. */
function SignaturePad({
  onChange,
  disabled,
}: {
  onChange: (hasInk: boolean) => void;
  disabled?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const inked = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ratio = Math.min(window.devicePixelRatio || 1,2);
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.round(rect.width * ratio);
    canvas.height = Math.round(rect.height * ratio);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#1d1b3a";
  }, []);

  function position(event: React.PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function start(event: React.PointerEvent<HTMLCanvasElement>) {
    if (disabled) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = position(event);
    drawing.current = true;
    ctx.beginPath();
    ctx.moveTo(x, y);
  }

  function move(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current || disabled) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = position(event);
    ctx.lineTo(x, y);
    ctx.stroke();
    if (!inked.current) {
      inked.current = true;
      onChange(true);
    }
  }

  function end() {
    drawing.current = false;
  }

  function clear() {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    inked.current = false;
    onChange(false);
  }

  function toDataUrl() {
    return canvasRef.current?.toDataURL("image/png") ?? null;
  }

  // Expose the two imperative bits through the DOM node so the parent form can
  // read the drawing without a ref-forwarding dance.
  useEffect(() => {
    const canvas = canvasRef.current as (HTMLCanvasElement & { __pad?: unknown }) | null;
    if (!canvas) return;
    canvas.__pad = { clear, toDataUrl };
  });

  return (
    <div className="min-w-0">
      <div className="relative overflow-hidden rounded-[12px] border border-dashed border-ink-200 bg-white">
        <canvas
          ref={canvasRef}
          aria-label="Signature pad — draw your signature here"
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
          style={{colorScheme:"only light",background:"#fff"}}
          onPointerLeave={end}
          className="block h-40 w-full touch-none"
        />
        <span className="pointer-events-none absolute inset-x-0 bottom-3 text-center text-[12px] text-ink-300">
          Sign above
        </span>
      </div>
      <div className="mt-2 flex justify-end">
        <Button type="button" variant="ghost" size="sm" onClick={clear} disabled={disabled}>
          <Eraser className="size-4" />
          Clear
        </Button>
      </div>
    </div>
  );
}

function padOf(node: HTMLElement | null) {
  const canvas = node?.querySelector("canvas") as (HTMLCanvasElement & { __pad?: { clear: () => void; toDataUrl: () => string | null } }) | null;
  return canvas?.__pad ?? null;
}

export default function ReportSign({ id }: { id?: string }) {
  const [, navigate] = useLocation();
  const report = useReport(id);
  const signatures = useSignatures(id);
  const create = useCreateSignature(id);
  const finalise = useFinaliseReport(id);
  const pdf = useReportPdf(id);
  const generatePdf = useGeneratePdf();

  const [role, setRole] = useState<Role>("clerk");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [statement, setStatement] = useState(DEFAULT_STATEMENT);
  const [hasInk, setHasInk] = useState(false);
  const [confirmLock, setConfirmLock] = useState(false);
  const [openedPdf, setOpenedPdf] = useState<string | null>(null);
  const [captured, setCaptured] = useState<{reportId:string;roles:Role[]}|null>(null);
  const [padError, setPadError] = useState<string | null>(null);
  const padHost = useRef<HTMLDivElement>(null);

  if (report.isLoading) {
    return (
      <AppShell title="Sign off" back={id ? `/reports/${id}` : "/reports"}>
        <Loading />
      </AppShell>
    );
  }
  if (report.error || !report.data) {
    return (
      <AppShell title="Sign off" back={id ? `/reports/${id}` : "/reports"}>
        <ErrorNote error={report.error ?? new Error("Report not found.")} />
      </AppShell>
    );
  }

  const { report: row, property, tenantReviewStatus } = report.data;
  const locked = Boolean(row.lockedAt);
  const existing = signatures.data ?? [];
  const locallySaved = captured?.reportId===row.id?captured.roles:[];
  const rolesOnFile = [...new Set([...existing.map(s=>s.signerRole),...locallySaved])].map(signerRole=>({signerRole}));
  const remoteReview=Boolean(tenantReviewStatus)||existing.some(s=>s.remote);
  const mid=row.type==="mid_term";
  const standalone=row.type==="inventory_only";
  const available=signatures.isSuccess?localSigningRoles(row,rolesOnFile,remoteReview):[];
  const effectiveRole=available.includes(role)?role:available[0];
  const canLock=signatures.isSuccess&&!remoteReview&&!finaliseProblem(row,rolesOnFile);
  const reviewedKey=pdf.data?.url ? [row.id,row.updatedAt.toString(),rolesOnFile.map(s=>s.signerRole).sort().join(","),pdf.data.url].join("|") : null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPadError(null);
    if(!effectiveRole||create.isPending)return;
    const pad = padOf(padHost.current);
    const dataUrl = pad?.toDataUrl();
    if (!dataUrl || !hasInk) {
      setPadError("Please sign in the box above before saving.");
      return;
    }
    if (!name.trim()) {
      setPadError("Please enter the signer's full name.");
      return;
    }
    try {
      await create.mutateAsync({reportId:row.id,signerRole:effectiveRole,signerName:name.trim(),
        signerEmail:email.trim()||null,statement:statement.trim()||DEFAULT_STATEMENT,imageBase64:dataUrl});
      setCaptured(previous=>({reportId:row.id,roles:[...(previous?.reportId===row.id?previous.roles:[]),effectiveRole]}));
      pad?.clear();
      setHasInk(false);
      setName("");
      setEmail("");
      setOpenedPdf(null);
    }catch{/* keep ink and form fields intact so the signer can retry */}

  }

  return (
    <AppShell
      title="Sign off"
      subtitle={`${shortAddress(property)} · ${row.reference ?? row.id}`}
      back={`/reports/${row.id}`}
      wide
    >
      {(finalise.isPending||generatePdf.isPending)&&<ReportExportLoader label={finalise.isPending?"Finalising report…":"Preparing report PDF…"}/>}
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="flex min-w-0 flex-col gap-4">
          <Card className="p-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <TypePill type={row.type} />
              <StatusPill status={row.status} locked={locked} />
            </div>
            <p className="mt-2 text-[13px] text-ink-500">
              Inspection dated {formatDate(row.inspectionDate)}. Each party signs once per version. To collect replacement signatures, create a redraft from the inspection page.
            </p>
            {locked && (
              <p className="mt-3 flex items-start gap-2 rounded-[10px] bg-ok-soft px-3 py-2 text-[13px] text-ok">
                <Lock className="mt-0.5 size-4 shrink-0" />
                Locked on {formatDateTime(row.lockedAt)}. This report is now immutable — no rooms, items,
                photos or signatures can be changed.
              </p>
            )}
          </Card>

          {(!locked&&!standalone&&!mid&&(!row.tenantPresent||remoteReview))&&(
            <Card className="space-y-2 p-4">
              <SectionTitle>Tenant review</SectionTitle>
              <p className="text-sm text-ink-500">{tenantReviewStatus==="submitted"?"Tenant signature received. Review and approve the PDF without signing again.":tenantReviewStatus==="open"?"The tenant signs through their emailed review link.":tenantReviewStatus==="deadline_passed"?"The tenant review period has ended.":"The tenant was not present. Send their private signing link by email from the inspection page."}</p>
              <a href={`/reports/${row.id}#tenant-review`} className="inline-block text-sm font-medium text-brand-800 underline">Open tenant review</a>
            </Card>
          )}
          {effectiveRole && (
            <Card className="flex flex-col gap-4 p-4">
              <div>
                <SectionTitle>{effectiveRole==="clerk"?"Clerk signature":"Tenant signature in person"}</SectionTitle>
                <p className="mt-0.5 text-[13px] text-ink-500">
                  Sign with a finger, stylus or mouse.
                </p>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                {available.length>1&&ROLES.filter(option=>available.includes(option.value)).map((option) => {
                  const active = effectiveRole === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      disabled={create.isPending}
                      onClick={() => {setRole(option.value);setHasInk(false);setName("");setEmail("");setPadError(null);}}
                      className={
                        active
                          ? "rounded-[12px] border border-brand-800 bg-brand-50 px-3 py-2.5 text-left ring-1 ring-brand-800"
                          : "rounded-[12px] border border-ink-200 bg-white px-3 py-2.5 text-left hover:border-brand-500"
                      }
                    >
                      <span className="flex items-center gap-1.5 text-[14px] font-medium text-ink-900">
                        {option.label}
                      </span>
                      <span className="mt-0.5 block text-[12px] text-ink-500">{option.blurb}</span>
                    </button>
                  );
                })}
              </div>

              <form className="flex flex-col gap-4" onSubmit={submit}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Full name">
                    <Input
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      aria-label="Full name"
                      placeholder="e.g. Jane Okafor"
                      autoComplete="off"
                    />
                  </Field>
                  <Field label="Email (optional)" hint="Used when emailing the signed report.">
                    <Input
                      type="email"
                      aria-label="Email (optional)"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="name@example.com"
                      autoComplete="off"
                    />
                  </Field>
                </div>

                <Field label="Declaration">
                  <Textarea
                    aria-label="Declaration"
                    value={statement}
                    onChange={(event) => setStatement(event.target.value)}
                    className="min-h-[70px]"
                  />
                </Field>

                <div ref={padHost}>
                  <SignaturePad key={effectiveRole} onChange={setHasInk} disabled={create.isPending} />
                </div>

                {padError && <ErrorNote error={new Error(padError)} />}
                <ErrorNote error={create.error} />

                <Button type="submit" disabled={create.isPending||!hasInk}>
                  <PenLine className="size-4" />
                  {create.isPending?"Saving signature…":"Save signature"}
                </Button>
              </form>
            </Card>
          )}

          <section>
            <SectionTitle className="mb-2">Signatures on file</SectionTitle>
            {existing.length === 0 ? (
              <Card className="px-4 py-8 text-center text-[13px] text-ink-500">
                {standalone?"No signatures recorded. Only the clerk needs to sign this inventory-only report.":mid?"No signatures recorded. Mid-term signatures are optional.":"No signatures recorded. Check-in and check-out require clerk and tenant signatures for finalisation."}
              </Card>
            ) : (
              <div className="flex flex-col gap-2">
                {existing.map((signature) => (
                  <Card key={signature.id} className="flex items-center gap-3 p-3">
                    <img
                      src={signature.url ?? ""}
                      alt={`${signature.signerName} signature`}
                      className="h-14 w-32 shrink-0 rounded-[8px] border border-ink-100 bg-white object-contain"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-medium text-ink-900">{signature.signerName}</p>
                      <p className="text-[12px] text-ink-500">
                        {ROLES.find((r) => r.value === signature.signerRole)?.label ?? signature.signerRole}
                        {" · "}
                        {formatDateTime(signature.signedAt)}
                      </p>
                      {signature.signerEmail && (
                        <p className="truncate text-[12px] text-ink-500">{signature.signerEmail}</p>
                      )}
                    </div>
                  </Card>
                ))}
              </div>
            )}
            <ErrorNote error={signatures.error} className="mt-2" />
            {locallySaved.length>0&&<p role="status" className="mt-2 text-sm text-ok">{locallySaved[locallySaved.length-1]==="clerk"?"Clerk signature saved.":"Tenant signature saved."}</p>}
          </section>
        </div>

        <div className="flex flex-col gap-4">
          {!remoteReview&&<Card className="flex flex-col gap-3 p-4">
            <SectionTitle className="text-[15px]">Report PDF</SectionTitle>
            <p className="text-[13px] text-ink-500">
              Open the PDF to check the report before approval.
            </p>
            <Button
              variant="outline"
              disabled={generatePdf.isPending}
              onClick={() => generatePdf.mutate({ reportId: row.id })}
            >
              <FileDown className="size-4" />
              {generatePdf.isPending ? "Generating…" : pdf.data?.url ? "Regenerate PDF" : "Generate PDF"}
            </Button>
            {pdf.data?.url && (
              <a
                href={pdf.data.url}
                onClick={()=>setOpenedPdf(reviewedKey)}
                target="_blank"
                rel="noreferrer"
                className="text-center text-[13px] font-medium text-brand-800 hover:underline"
              >
                Open current PDF
              </a>
            )}
            <ErrorNote error={generatePdf.error} />
          </Card>}

          {!locked&&!remoteReview ? (
            <Card className="flex flex-col gap-3 p-4">
              <SectionTitle className="text-[15px]">Approve report</SectionTitle>
              <p className="text-[13px] text-ink-500">
                Approval makes this version read-only. {mid?"Mid-term inspections do not require signatures.":standalone?"No tenant agreement is implied.":"The recorded signatures are kept; nobody signs again."}
              </p>
              {confirmLock ? (
                <div className="flex flex-col gap-2">
                  <Button
                    disabled={finalise.isPending || !canLock || !reviewedKey || openedPdf!==reviewedKey}
                    onClick={async () => {
                      await finalise.mutateAsync({ reportId: row.id });
                      setConfirmLock(false);
                      navigate(`/reports/${row.id}`);
                    }}
                  >
                    <ShieldCheck className="size-4" />
                    {finalise.isPending ? "Locking…" : "Approve and finalise"}
                  </Button>
                  <Button variant="ghost" onClick={() => setConfirmLock(false)}>
                    Cancel
                  </Button>
                </div>
              ) : (
                <Button
                  variant="outline"
                  disabled={!canLock || !reviewedKey || openedPdf!==reviewedKey}
                  onClick={() => setConfirmLock(true)}
                >
                  <Lock className="size-4" />
                  Approve report
                </Button>
              )}
              {canLock&&(!reviewedKey||openedPdf!==reviewedKey)&&<p className="text-xs text-ink-500">Open the current PDF before approving it.</p>}
              {!canLock && (
                <p className="text-[12px] text-ink-500">{standalone?"Complete the inventory and obtain the clerk signature before finalising.":mid?"Complete the inspection before locking.":"Complete the inspection and obtain both signatures for finalisation, or issue a clerk-signed copy."}</p>
              )}
              <ErrorNote error={finalise.error} />
            </Card>
          ) : locked ? (
            <Card className="flex flex-col gap-3 p-4">
              <SectionTitle className="text-[15px]">Locked</SectionTitle>
              <p className="text-[13px] text-ink-500">
                This report is a final, immutable record. Create a new inspection if circumstances change.
              </p>
              <Link
                href={`/properties/${property.id}`}
                className="text-[13px] font-medium text-brand-800 hover:underline"
              >
                Back to property
              </Link>
            </Card>
          ) : null}
        </div>
      </div>
    </AppShell>
  );
}
