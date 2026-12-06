import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { Plus } from "lucide-react";
import { AppShell } from "../components/app-shell";
import { Button } from "../components/ui/button";
import { Card, Input, Label, Select, Textarea } from "../components/ui/field";
import { EmptyState, ErrorNote, Loading } from "../components/empty-state";
import {
  useCreateInvoice,
  useInvoiceCandidates,
  useInvoiceClients,
  useInvoices,
} from "../queries/invoices";
import { useMe } from "../queries/account";
import { AREA_LABELS, estimateQuote, type Area, type Service } from "../../api/lib/pricing";
import { canIssueInvoices } from "../../api/lib/domain";
import { formatDate } from "../lib/format";

type Line = { reportId?: string | null; description: string; rate: number | null; qty: number };

const money = (n: number) => `£${n.toFixed(2)}`;
const thisMonth = () => new Date().toISOString().slice(0, 7);

export default function Invoices() {
  const me = useMe();
  const list = useInvoices();
  const [creating, setCreating] = useState(false);

  const canIssue = canIssueInvoices(me.data?.role);

  return (
    <AppShell
      title="Invoices"
      subtitle={canIssue ? "Bill a client for a month of jobs, or for a single job" : "Your invoices and payment history"}
      wide
      actions={
        canIssue && (
          <Button size="sm" onClick={() => setCreating((v) => !v)}>
            <Plus className="size-4" />
            New invoice
          </Button>
        )
      }
    >
      {canIssue && creating && <CreateInvoice isClerk={me.data?.role === "clerk"} onDone={() => setCreating(false)} />}
      {list.isLoading && <Loading />}
      {list.error && <ErrorNote error={list.error} />}
      {list.data && list.data.length === 0 && !creating && <EmptyState title="No invoices yet." />}
      <div className="space-y-2">
        {list.data?.map((inv) => (
          <Link key={inv.id} href={`/invoices/${inv.id}`}>
            <Card className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <div className="font-semibold">
                  #{inv.number} · {inv.clientName}
                </div>
                <div className="text-xs text-ink-500">
                  {formatDate(inv.issueDate)} · {inv.kind === "month" ? `Month ${inv.periodMonth}` : inv.kind === "job" ? "Single job" : "Custom"} · {inv.status === "paid" ? "Paid" : inv.status === "sent" ? "Awaiting payment" : "Draft"}
                </div>
              </div>
              <div className="font-semibold">{money(inv.total)}</div>
            </Card>
          </Link>
        ))}
      </div>
    </AppShell>
  );
}

function CreateInvoice({ onDone, isClerk }: { onDone: () => void; isClerk: boolean }) {
  const [, navigate] = useLocation();
  const clients = useInvoiceClients();
  const create = useCreateInvoice();
  const [clientId, setClientId] = useState("");
  const [mode, setMode] = useState<"month" | "job" | "custom">(isClerk ? "custom" : "month");
  const [month, setMonth] = useState(thisMonth());
  const [clientName, setClientName] = useState("");
  const [clientAddress, setClientAddress] = useState("");
  const [issueDate, setIssueDate] = useState(new Date().toISOString().slice(0, 10));
  const [lines, setLines] = useState<Line[]>([]);

  // "Per job": list the client's jobs for the month and keep ticked only the ones to bill.
  const candidates = useInvoiceCandidates(mode !== "custom" ? { clientUserId: clientId, month } : null);
  useEffect(() => {
    if (mode !== "custom" && candidates.data) setLines(mode === "month" && clientId ? candidates.data.map(({ reportId, description, rate, qty }) => ({ reportId, description, rate, qty })) : []);
  }, [candidates.data, mode, clientId]);

  const selectClient = (id: string) => {
    const picked = clients.data?.find(c => c.id === id);
    setClientId(id);
    setClientName(picked ? (picked.companyName || picked.name || picked.email) : "");
    setClientAddress("");
    setLines([]);
  };

  const total = lines.reduce((s, l) => s + (l.rate ?? 0) * l.qty, 0);
  const setLine = (i: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));

  return (
    <Card className="mb-4 space-y-4 p-4">
      <div className="rounded-xl border border-ink-200 bg-brand-50/30 p-4 space-y-3">
        <h2 className="font-semibold text-brand-900">Issued to / Billing details</h2>
        <p className="text-sm text-ink-600">Enter the name of the person or company receiving this invoice. A registered account is not required.</p>
        <div>
          <Label htmlFor="invoice-client-account">Link an existing client account (optional)</Label>
          <Select id="invoice-client-account" value={clientId} onChange={e => selectClient(e.target.value)}>
            <option value="">No linked account / manual client</option>
            {clients.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.companyName ? `${c.companyName} (${c.name})` : c.name || c.email}
              </option>
            ))}
          </Select>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="invoice-recipient">Issued to — full name or company *</Label>
            <Input id="invoice-recipient" required maxLength={200} value={clientName} onChange={e => setClientName(e.target.value)} placeholder="e.g. ABC Lettings Ltd or Jane Smith" />
          </div>
          <div>
            <Label htmlFor="invoice-recipient-address">Billing address (optional)</Label>
            <Textarea id="invoice-recipient-address" rows={3} maxLength={500} value={clientAddress} onChange={e => setClientAddress(e.target.value)} placeholder="Street address, town and postcode" />
          </div>
        </div>
        <div className="text-xs text-ink-600">These details will appear under ISSUED TO on the invoice and PDF.</div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label>Invoice type</Label>
          <Select value={mode} onChange={(e) => { setMode(e.target.value as "month" | "job" | "custom"); setLines([]); }}>
            <option value="custom">Custom invoice (manual lines)</option>
            <option value="month">Per month (all jobs)</option>
            <option value="job">Per job (pick jobs)</option>
          </Select>
        </div>
        <div>
          <Label>Month of the jobs</Label>
          <Input type="month" disabled={mode === "custom"} value={month} onChange={(e) => { setMonth(e.target.value); setLines([]); }} />
        </div>
        <div>
          <Label>Invoice date</Label>
          <Input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
        </div>
      </div>

      {(mode === "job" || (mode === "month" && !clientId)) && candidates.data && (
        <div>
          <Label>Jobs this month — tick the ones to bill</Label>
          <div className="space-y-1">
            {candidates.data.length === 0 && <p className="text-sm text-ink-500">No completed jobs this month.</p>}
            {candidates.data.map((c) => {
              const on = lines.some((l) => l.reportId === c.reportId);
              return (
                <label key={c.reportId} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={(e) =>
                      setLines((ls) =>
                        e.target.checked
                          ? [...ls, { reportId: c.reportId, description: c.description, rate: c.rate, qty: 1 }]
                          : ls.filter((l) => l.reportId !== c.reportId),
                      )
                    }
                  />
                  {c.description}
                </label>
              );
            })}
          </div>
        </div>
      )}
      {candidates.isLoading && <Loading />}
      <ErrorNote error={clients.error ?? candidates.error} />
      {isClerk && <p className="rounded-lg bg-brand-50 p-3 text-xs text-ink-700">Your invoice uses your account logo (or In360View by default). Operator bank details are not included; provide your own payment instructions separately.</p>}

      <div>
        <Label>Lines</Label><p className="text-xs text-ink-500">Rates are suggested using the property area and bedroom count. Verify the rate before issuing; blank rates require a bespoke quote. You can edit any rate.</p>
        <div className="space-y-2">
          {lines.map((l, i) => (
            <div key={i} className="grid grid-cols-[1fr_90px_60px_auto] gap-2">
              <Input value={l.description} onChange={(e) => setLine(i, { description: e.target.value })} />
              <Input aria-label="Rate in GBP" type="number" min={0} step="0.01" placeholder="Set rate" value={l.rate ?? ""} onChange={(e) => setLine(i, { rate: e.target.value === "" ? null : Number(e.target.value) })} />
              <Input type="number" min={1} value={l.qty} onChange={(e) => setLine(i, { qty: Math.max(1, Number(e.target.value) || 1) })} />
              <Button size="sm" variant="outline" onClick={() => setLines((ls) => ls.filter((_, idx) => idx !== i))}>
                ✕
              </Button>
            </div>
          ))}
        </div>
        {lines.filter(l=>l.reportId).map(l=>{const job=candidates.data?.find(c=>c.reportId===l.reportId);if(!job)return null;return <div key={l.reportId} className="flex flex-wrap items-center gap-2 text-xs"><span>{job.description} · {job.bedrooms} bedrooms · {job.area?AREA_LABELS[job.area]:"Area not recognised"}</span><Select aria-label="Confirm pricing area" value="" onChange={e=>{const area=e.target.value as Area;if(!area)return;setLines(ls=>ls.map(line=>line.reportId===l.reportId?{...line,rate:estimateQuote({area,bedrooms:job.bedrooms,service:job.type as Service})}:line));}}><option value="">Apply area rate</option>{Object.entries(AREA_LABELS).map(([a,label])=><option value={a} key={a}>{label}</option>)}</Select></div>})}
        <Button size="sm" variant="outline" className="mt-2" onClick={() => setLines((ls) => [...ls, { description: "", rate: null, qty: 1 }])}>
          <Plus className="size-3" /> Add line
        </Button>
      </div>

      <div className="flex items-center justify-between">
        <div className="font-semibold">Total {money(total)}</div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={onDone}>
            Cancel
          </Button>
          <Button
            disabled={create.isPending || !clientName.trim() || lines.length === 0 || lines.some((l) => !l.description.trim() || l.rate === null || !Number.isFinite(l.rate) || l.rate < 0 || !Number.isInteger(l.qty) || l.qty < 1)}
            onClick={() =>
              create.mutate(
                {
                  clientUserId: clientId || null,
                  clientName: clientName.trim(),
                  clientAddress: clientAddress.trim() || null,
                  issueDate: new Date(`${issueDate}T12:00:00Z`),
                  kind: mode,
                  periodMonth: mode === "custom" ? null : month,
                  lines: lines.map(l=>({...l,rate:l.rate!})),
                },
                { onSuccess: (inv) => navigate(`/invoices/${inv.id}`) },
              )
            }
          >
            {create.isPending ? "Creating…" : "Create invoice"}
          </Button>
        </div>
      </div>
      {create.error && <ErrorNote error={create.error} />}
    </Card>
  );
}
