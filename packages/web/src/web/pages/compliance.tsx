import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { AlertTriangle, CheckCircle2, Copy, FileDown, Share2, Sparkles, Trash2, Upload } from "lucide-react";
import { AppShell } from "../components/app-shell";
import { Card, Field, Input, Select, Textarea } from "../components/ui/field";
import { Button } from "../components/ui/button";
import { EmptyState, ErrorNote, Loading } from "../components/empty-state";
import { client, orpc } from "../lib/api";

const STATUS = {
  expired: { label: "Expired", cls: "bg-red-50 text-red-700" },
  due_soon: { label: "Due soon", cls: "bg-amber-50 text-amber-800" },
  valid: { label: "Valid", cls: "bg-green-50 text-green-700" },
  no_expiry: { label: "No expiry", cls: "bg-ink-100 text-ink-500" },
} as const;

function StatusPill({ status, daysLeft }: { status: keyof typeof STATUS; daysLeft: number | null }) {
  const s = STATUS[status];
  const extra = daysLeft === null ? "" : daysLeft < 0 ? ` ${-daysLeft}d ago` : daysLeft === 0 ? " today" : ` in ${daysLeft}d`;
  return <span className={`rounded-full px-2 py-0.5 text-[12px] font-medium ${s.cls}`}>{s.label}{status === "no_expiry" || status === "valid" ? "" : extra}</span>;
}

export default function Compliance() {
  const qc = useQueryClient();
  const properties = useQuery(orpc.compliance.properties.queryOptions());
  const [propertyId, setPropertyId] = useState("");
  const docs = useQuery(orpc.compliance.list.queryOptions({ input: { propertyId: propertyId || undefined } }));
  const due = useQuery(orpc.compliance.due.queryOptions({ input: { days: 60 } }));
  const kinds = useQuery(orpc.compliance.kinds.queryOptions());
  const shares = useQuery(orpc.compliance.shares.list.queryOptions());
  const refresh = () => void qc.invalidateQueries({ queryKey: orpc.compliance.key() });

  return (
    <AppShell title="Safety compliance certificates" subtitle="Upload, share with tenants, get expiry reminders" wide>
      {due.data && due.data.length > 0 && (
        <Card className="mb-4 border-amber-300 bg-amber-50 p-4">
          <p className="mb-2 flex items-center gap-2 text-[14px] font-semibold text-amber-900">
            <AlertTriangle className="size-4" /> Needs attention
          </p>
          <ul className="space-y-1 text-[14px] text-amber-900">
            {due.data.map((d) => (
              <li key={d.id}>
                {d.title} · {d.address} · <StatusPill status={d.status} daysLeft={d.daysLeft} />
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="mb-4 max-w-sm">
        <Field label="Property" htmlFor="prop">
          <Select id="prop" value={propertyId} onChange={(e) => setPropertyId(e.target.value)}>
            <option value="">All properties</option>
            {properties.data?.map((p) => (
              <option key={p.id} value={p.id}>{p.addressLine1}, {p.postcode}</option>
            ))}
          </Select>
        </Field>
      </div>

      {properties.data?.length === 0 && (
        <p className="mb-3 text-[14px] text-ink-700">
          No properties are linked to your account yet. <Link href="/properties/new" className="font-medium text-brand-800 underline">Add a property</Link> to upload its certificates.
        </p>
      )}

      <UploadForm propertyId={propertyId} properties={properties.data ?? []} kinds={kinds.data ?? []} onDone={refresh} />

      <h2 className="mb-2 mt-6 text-[15px] font-semibold text-ink-900">Documents</h2>
      {docs.isLoading && <Loading />}
      <ErrorNote error={docs.error} />
      {docs.data?.length === 0 && (
        <Card><EmptyState title="No certificates stored yet. Upload the gas safety certificate to start." /></Card>
      )}
      <DocList docs={docs.data ?? []} properties={properties.data ?? []} onChange={refresh} />

      <Shares shares={shares.data ?? []} onChange={refresh} />
      <Templates properties={properties.data ?? []} />
      <Assistant />
    </AppShell>
  );
}

function UploadForm({ propertyId, properties, kinds, onDone }: { propertyId: string; properties: { id: string; addressLine1: string; postcode: string }[]; kinds: { key: string; label: string }[]; onDone: () => void }) {
  const [kind, setKind] = useState("gas_safety");
  const [title, setTitle] = useState("");
  const [issue, setIssue] = useState("");
  const [expiry, setExpiry] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [target, setTarget] = useState("");
  const pid = propertyId || target;

  const save = useMutation({
    mutationFn: async () => {
      if (!file || !pid) throw new Error("Choose a property and a file.");
      const type = file.type || "application/pdf";
      const p = await client.compliance.presign({ propertyId: pid, contentType: type, size: file.size });
      const put = await fetch(p.uploadUrl, { method: "PUT", headers: { "Content-Type": type }, body: file });
      if (!put.ok) throw new Error("The upload failed. Try again.");
      return client.compliance.register({
        propertyId: pid, kind: kind as never, title: title || kinds.find((k) => k.key === kind)?.label || file.name,
        issueDate: issue || null, expiryDate: expiry || null, storageKey: p.storageKey, fileName: file.name, contentType: type, size: file.size,
      });
    },
    onSuccess: () => { setFile(null); setTitle(""); setIssue(""); setExpiry(""); onDone(); },
  });

  async function onIssue(v: string) {
    setIssue(v);
    if (v && !expiry) {
      const s = await client.compliance.suggest({ kind: kind as never, issueDate: v });
      if (s.expiryDate) setExpiry(s.expiryDate);
    }
  }

  return (
    <Card className="p-4">
      <p className="mb-3 flex items-center gap-2 text-[14px] font-semibold"><Upload className="size-4" /> Add a certificate</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {!propertyId && (
          <Field label="Property">
            <Select value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">Choose…</option>
              {properties.map((p) => <option key={p.id} value={p.id}>{p.addressLine1}, {p.postcode}</option>)}
            </Select>
          </Field>
        )}
        <Field label="Type">
          <Select value={kind} onChange={(e) => setKind(e.target.value)}>
            {kinds.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
          </Select>
        </Field>
        <Field label="Title (optional)"><Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} /></Field>
        <Field label="Issue date"><Input type="date" value={issue} onChange={(e) => void onIssue(e.target.value)} /></Field>
        <Field label="Expiry date" hint="Filled in from the type; change it if the certificate says otherwise.">
          <Input type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} />
        </Field>
        <Field label="File (PDF, JPG, PNG, up to 15 MB)">
          <Input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </Field>
      </div>
      <ErrorNote error={save.error} className="mt-2" />
      <Button className="mt-3 rounded-[10px]" disabled={save.isPending || !file || !pid} onClick={() => save.mutate()}>
        {save.isPending ? "Uploading…" : "Save certificate"}
      </Button>
    </Card>
  );
}

type Doc = Awaited<ReturnType<typeof client.compliance.list>>[number];

function DocList({ docs, properties, onChange }: { docs: Doc[]; properties: { id: string; tenantEmail: string | null }[]; onChange: () => void }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [link, setLink] = useState("");
  const [label, setLabel] = useState("");
  const [days, setDays] = useState(14);
  // null = not typed yet, so the property's tenant email can be suggested.
  const [typedEmail, setTypedEmail] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const pickedProperties = [...new Set(docs.filter((d) => picked.includes(d.id)).map((d) => d.propertyId))];
  const suggested = pickedProperties.length === 1 ? (properties.find((p) => p.id === pickedProperties[0])?.tenantEmail ?? "") : "";
  const email = typedEmail ?? suggested;
  const open = useMutation({ mutationFn: (id: string) => client.compliance.open({ id }), onSuccess: (r) => window.open(r.url, "_blank", "noopener") });
  const del = useMutation({ mutationFn: (id: string) => client.compliance.remove({ id }), onSuccess: onChange });
  const share = useMutation({
    mutationFn: () => client.compliance.shares.create({ documentIds: picked, label: label || undefined, days, recipientEmail: email.trim() || undefined }),
    onSuccess: (r) => {
      setLink(`${window.location.origin}${r.path}`);
      setSent(r.emailedTo ? `Emailed to ${r.emailedTo}.` : r.emailError);
      setPicked([]);
      setTypedEmail(null);
      onChange();
    },
  });
  if (!docs.length) return null;
  return (
    <Card className="divide-y divide-ink-100">
      {docs.map((d) => (
        <div key={d.id} className="flex flex-wrap items-center gap-3 p-3">
          <input type="checkbox" aria-label={`Select ${d.title}`} checked={picked.includes(d.id)} onChange={(e) => setPicked((p) => e.target.checked ? [...p, d.id] : p.filter((x) => x !== d.id))} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-medium text-ink-900">{d.title}</p>
            <p className="text-[12px] text-ink-500">{d.kindLabel}{d.expiryDate ? ` · expires ${d.expiryDate}` : ""}</p>
          </div>
          <StatusPill status={d.status} daysLeft={d.daysLeft} />
          <Button variant="outline" size="sm" onClick={() => open.mutate(d.id)} aria-label="Open"><FileDown className="size-4" /></Button>
          <Button variant="outline" size="sm" onClick={() => { if (confirm(`Delete "${d.title}"? This cannot be undone.`)) del.mutate(d.id); }} aria-label="Delete"><Trash2 className="size-4" /></Button>
        </div>
      ))}
      {picked.length > 0 && (
        <div className="space-y-2 bg-brand-50 p-3">
          <p className="flex items-center gap-2 text-[13px] font-medium"><Share2 className="size-4" /> Share {picked.length} selected</p>
          <div className="flex flex-wrap gap-2">
            <Input className="max-w-[220px]" placeholder="For (e.g. tenant, council)" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={120} />
            <Select className="max-w-[160px]" value={days} onChange={(e) => setDays(Number(e.target.value))}>
              {[7, 14, 30, 90].map((n) => <option key={n} value={n}>Expires in {n} days</option>)}
            </Select>
            <Input className="max-w-[240px]" type="email" placeholder="Tenant email (optional)" value={email} onChange={(e) => setTypedEmail(e.target.value)} maxLength={254} />
            <Button className="rounded-[10px]" disabled={share.isPending} onClick={() => share.mutate()}>{email.trim() ? "Send to tenant" : "Create link"}</Button>
          </div>
          <ErrorNote error={share.error} />
        </div>
      )}
      {sent && <p className="bg-brand-50 px-3 py-2 text-[13px] text-ink-700">{sent}</p>}
      {link && (
        <div className="flex items-center gap-2 bg-green-50 p-3 text-[13px]">
          <CheckCircle2 className="size-4 text-green-700" /><span className="min-w-0 flex-1 break-all">{link}</span>
          <Button size="sm" variant="outline" onClick={() => void navigator.clipboard.writeText(link)} aria-label="Copy link"><Copy className="size-4" /></Button>
          <span className="text-[12px] text-ink-500">Shown once.</span>
        </div>
      )}
    </Card>
  );
}

function Shares({ shares, onChange }: { shares: { id: string; label: string | null; expiresAt: Date | string; revokedAt: Date | string | null }[]; onChange: () => void }) {
  const revoke = useMutation({ mutationFn: (id: string) => client.compliance.shares.revoke({ id }), onSuccess: onChange });
  if (!shares.length) return null;
  return (
    <>
      <h2 className="mb-2 mt-6 text-[15px] font-semibold text-ink-900">Share links</h2>
      <Card className="divide-y divide-ink-100">
        {shares.map((s) => {
          const live = !s.revokedAt && new Date(s.expiresAt) > new Date();
          return (
            <div key={s.id} className="flex items-center gap-3 p-3 text-[14px]">
              <span className="min-w-0 flex-1 truncate">{s.label || "Untitled link"} · {live ? `until ${new Date(s.expiresAt).toLocaleDateString("en-GB")}` : s.revokedAt ? "revoked" : "expired"}</span>
              {live && <Button size="sm" variant="outline" onClick={() => revoke.mutate(s.id)}>Revoke</Button>}
            </div>
          );
        })}
      </Card>
    </>
  );
}

function Templates({ properties }: { properties: { id: string; addressLine1: string; postcode: string; landlordName: string | null; tenantName: string | null }[] }) {
  const tpls = useQuery(orpc.compliance.templates.list.queryOptions());
  const [id, setId] = useState("");
  const [vals, setVals] = useState<Record<string, string>>({});
  const t = tpls.data?.find((x) => x.id === id);
  const render = useMutation({ mutationFn: () => client.compliance.templates.render({ templateId: id, values: vals }) });
  function fill(pid: string) {
    const p = properties.find((x) => x.id === pid);
    if (p) setVals((v) => ({ ...v, propertyAddress: `${p.addressLine1}, ${p.postcode}`, landlordName: p.landlordName ?? v.landlordName ?? "", tenantNames: p.tenantName ?? v.tenantNames ?? "" }));
  }
  return (
    <>
      <h2 className="mb-2 mt-6 text-[15px] font-semibold text-ink-900">Tenancy agreement templates</h2>
      <Card className="p-4">
        <p className="mb-3 text-[13px] text-ink-500">General starting points, not legal advice. Have the result checked before anyone signs it.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Template">
            <Select value={id} onChange={(e) => { setId(e.target.value); render.reset(); }}>
              <option value="">Choose…</option>
              {tpls.data?.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </Select>
          </Field>
          <Field label="Fill from property">
            <Select onChange={(e) => fill(e.target.value)} defaultValue="">
              <option value="">Choose…</option>
              {properties.map((p) => <option key={p.id} value={p.id}>{p.addressLine1}, {p.postcode}</option>)}
            </Select>
          </Field>
          {t?.fields.map((f) => (
            <Field key={f.key} label={f.label + (f.required ? " *" : "")}>
              <Input value={vals[f.key] ?? ""} placeholder={f.example} maxLength={300} onChange={(e) => setVals((v) => ({ ...v, [f.key]: e.target.value }))} />
            </Field>
          ))}
        </div>
        {t && <Button className="mt-3 rounded-[10px]" onClick={() => render.mutate()}>Generate agreement</Button>}
        <ErrorNote error={render.error} />
        {render.data && (
          <div className="mt-3">
            {render.data.missing.length > 0 && <p className="mb-2 text-[13px] text-amber-800">Still missing: {render.data.missing.join(", ")}</p>}
            <Textarea className="min-h-[320px] font-mono text-[13px]" readOnly value={render.data.text} />
            <Button className="mt-2 rounded-[10px]" variant="outline" onClick={() => void navigator.clipboard.writeText(render.data!.text)}>Copy text</Button>
          </div>
        )}
      </Card>
    </>
  );
}

/** Talks to the local GURU model: fixes grammar, and checks the wording against the rating. */
function Assistant() {
  const [text, setText] = useState("");
  const fix = useMutation({ mutationFn: () => client.guru.fix({ text }) });
  const rate = useMutation({ mutationFn: (t: string) => client.guru.rate({ text: t }) });
  return (
    <>
      <h2 className="mb-2 mt-6 flex items-center gap-2 text-[15px] font-semibold text-ink-900"><Sparkles className="size-4" /> GURU: fix wording</h2>
      <Card className="p-4">
        <Textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} placeholder="walls in fair cond w/ scuff marks near door. generaly clean" />
        <div className="mt-2 flex gap-2">
          <Button className="rounded-[10px]" disabled={!text.trim() || fix.isPending} onClick={() => fix.mutate(undefined, { onSuccess: (r) => rate.mutate(r.text) })}>Correct text</Button>
        </div>
        <ErrorNote error={fix.error} />
        {fix.data && (
          <div className="mt-3 rounded-[10px] bg-ink-100 p-3 text-[14px]">
            <p>{fix.data.text}</p>
            {fix.data.warnings.map((w) => <p key={w} className="mt-1 text-[12px] text-amber-800">{w}</p>)}
            {rate.data && <p className="mt-2 text-[12px] text-ink-500">GURU reads this as condition: {rate.data.condition}, cleanliness: {rate.data.cleanliness}</p>}
          </div>
        )}
      </Card>
    </>
  );
}
