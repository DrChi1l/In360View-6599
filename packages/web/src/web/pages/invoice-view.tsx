import { useState } from "react";
import { Download, Printer, Trash2, Pencil, History, Plus } from "lucide-react";
import { useLocation } from "wouter";
import { AppShell } from "../components/app-shell";
import { Button } from "../components/ui/button";
import { ErrorNote, Loading } from "../components/empty-state";
import { Card, Input, Label, Textarea } from "../components/ui/field";
import { useDownloadInvoicePdf, useInvoice, useRemoveInvoice, useSetInvoiceStatus, useUpdateInvoice, useReopenInvoice, useInvoiceHistory, useDownloadInvoiceRevision } from "../queries/invoices";

const money = (n: number) => `£${n.toFixed(2)}`;
const dmy = (d: Date | string) => {
  const x = new Date(d);
  return `${String(x.getDate()).padStart(2, "0")}.${String(x.getMonth() + 1).padStart(2, "0")}.${x.getFullYear()}`;
};
const MIN_ROWS = 8;

/** The printed invoice. "Print / Save as PDF" prints only the sheet (see @media print). */
export default function InvoiceView({ id }: { id: string }) {
  const [, navigate] = useLocation();
  const q = useInvoice(id);
  const status = useSetInvoiceStatus();
  const remove = useRemoveInvoice();
  const download = useDownloadInvoicePdf();
  const inv = q.data;
  const canManage = inv?.canManage === true;
  const [editing, setEditing] = useState(false);
  const reopen=useReopenInvoice();
  const history=useInvoiceHistory(id,canManage);
  const archive=useDownloadInvoiceRevision();
  const startEdit=async()=>{
    if(!inv)return;
    if(inv.status==="draft"){setEditing(true);return;}
    const message=inv.status==="paid"?"This paid invoice will be archived, reopened as a draft and its payment status must be reconfirmed. Continue?":"Save a permanent original copy and reopen this invoice for editing?";
    if(!confirm(message))return;
    reopen.mutate({id},{onSuccess:async()=>{await q.refetch();await history.refetch();setEditing(true);}});
  };

  return (
    <AppShell
      title={inv ? `Invoice ${inv.number}` : "Invoice"}
      back="/invoices"
      wide
      actions={
        inv && (
          <div className="flex flex-wrap gap-2 print:hidden">
            {canManage && !editing && <Button size="sm" onClick={()=>void startEdit()} disabled={reopen.isPending}><Pencil className="size-4"/>{reopen.isPending?"Saving original…":inv.status==="draft"?"Edit invoice":"Reopen & edit"}</Button>}
            {canManage && !editing && <select
              aria-label="Status"
              className="rounded-lg border border-ink-200 px-2 text-sm"
              value={inv.status}
              onChange={(e) => status.mutate({ id, status: e.target.value as "draft" | "sent" | "paid" })}
            >
              {inv.status==="draft"&&<option value="draft">Draft</option>}
              <option value="sent">Sent</option>
              <option value="paid">Paid</option>
            </select>}
            <Button size="sm" disabled={download.isPending} onClick={() => download.mutate(id)}>
              <Download className="size-4" /> {download.isPending ? "Preparing…" : "Download PDF"}
            </Button>
            <Button size="sm" variant="outline" onClick={() => window.print()}>
              <Printer className="size-4" /> Print
            </Button>
            {canManage && !editing && inv.status === "draft" && history.isSuccess && history.data.length===0 && <Button
              size="sm"
              variant="outline"
              onClick={() => {
                if (confirm("Delete this invoice permanently?")) remove.mutate({ id }, { onSuccess: () => navigate("/invoices") });
              }}
            >
              <Trash2 className="size-4" />
            </Button>}
          </div>
        )
      }
    >
      <style>{`@media print{body *{visibility:hidden}#invoice-sheet,#invoice-sheet *{visibility:visible}#invoice-sheet{position:absolute;inset:0;margin:0;box-shadow:none}@page{size:A4;margin:0}}`}</style>
      {q.isLoading && <Loading />}
      {q.error && <ErrorNote error={q.error} />}
      {download.error && <ErrorNote error={download.error} />}
      <ErrorNote error={status.error ?? remove.error ?? reopen.error ?? archive.error ?? history.error} />
      {inv&&editing&&canManage&&inv.status==="draft"&&<InvoiceEditor key={inv.id+String(inv.updatedAt)} invoice={inv} onCancel={()=>setEditing(false)} onSaved={()=>{setEditing(false);void q.refetch();}}/>}
      {canManage&&!!history.data?.length&&<Card className="mb-4 space-y-3 p-4 print:hidden"><h2 className="flex items-center gap-2 font-semibold"><History className="size-4"/> Previous versions</h2><p className="text-xs text-ink-600">Read-only copies saved before reopening. They are not additional invoices.</p>{history.data.map(v=><div key={v.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 pt-2"><div className="text-sm">Original · {v.status} · {money(v.total)}<div className="text-xs text-ink-500">{new Date(v.archivedAt).toLocaleString("en-GB")} · {v.clientName}</div></div><Button variant="outline" size="sm" disabled={archive.isPending} onClick={()=>archive.mutate({id,revisionId:v.id})}><Download className="size-4"/> Original PDF</Button></div>)}</Card>}
      {inv && !editing && (
        <div
          id="invoice-sheet"
          className="mx-auto w-full max-w-[794px] bg-white p-10 text-[#3a3a3a] shadow-md"
          style={{ fontFamily: "Helvetica, Arial, sans-serif" }}
        >
          <img src={inv.logoUrl ?? "/images/logo-wordmark.png"} alt={inv.logoUrl ? "Issuer logo" : "In360View"} className="h-36 w-full max-w-[528px] object-contain object-left" onError={e => { if (!e.currentTarget.src.endsWith("/images/logo-wordmark.png")) e.currentTarget.src = "/images/logo-wordmark.png"; }} />
          <h1 className="mb-7 mt-4 text-center text-4xl font-bold tracking-[0.2em]">INVOICE</h1>

          <div className="flex flex-wrap justify-between gap-5 text-sm">
            <div className="min-w-0 max-w-[55%] break-words">
              <div className="font-bold tracking-[0.15em]">ISSUED TO:</div>
              <div className="mt-1 whitespace-pre-wrap break-words tracking-wider">
                {inv.clientName}
                {inv.clientAddress ? `\n${inv.clientAddress}` : ""}
              </div>
            </div>
            <div className="ml-auto shrink-0 text-right">
              <div>
                <span className="font-bold tracking-[0.15em]">INVOICE NO:</span>
                <span className="ml-6 font-bold">{inv.number}</span>
              </div>
              <div className="mt-6 tracking-wider">DATE: &nbsp; {dmy(inv.issueDate)}</div>
            </div>
          </div>

          <table className="mt-8 w-full border-collapse text-sm">
            <thead>
              <tr className="bg-[#12065C] text-left text-lg font-normal text-white">
                <th className="w-10 p-3" />
                <th className="p-3 font-normal">Description</th>
                <th className="p-3 font-normal">Rate</th>
                <th className="p-3 text-center font-normal">Qty</th>
                <th className="p-3 font-normal">Total</th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: Math.max(MIN_ROWS, inv.lines.length) }, (_, i) => {
                const l = inv.lines[i];
                return (
                  <tr key={i} className="h-12 border border-ink-200">
                    <td className="border border-ink-200 px-2 text-xs">{i + 1}.</td>
                    <td className="border border-ink-200 px-3">{l?.description}</td>
                    <td className="border border-ink-200 px-3">{l && money(l.rate)}</td>
                    <td className="border border-ink-200 px-3 text-center">{l?.qty}</td>
                    <td className="border border-ink-200 px-3">{l && money(l.rate * l.qty)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="mt-2 flex justify-end gap-8 border-t border-ink-300 pt-4 pr-3 text-sm font-bold tracking-widest">
            <span>TOTAL</span>
            <span>{money(inv.total)}</span>
          </div>

          <div className="mt-10 text-sm">
            <div className="font-bold tracking-[0.15em]">PAYMENT INFO:</div>
            <div className="mt-1 tracking-wider">
              {inv.paymentInfo.map((line) => (
                <div key={line}>{line}</div>
              ))}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

type EditableInvoice=NonNullable<ReturnType<typeof useInvoice>["data"]>;
function InvoiceEditor({invoice,onCancel,onSaved}:{invoice:EditableInvoice;onCancel:()=>void;onSaved:()=>void}){
  const update=useUpdateInvoice();
  const [name,N]=useState(invoice.clientName),[address,A]=useState(invoice.clientAddress??""),[date,D]=useState(new Date(invoice.issueDate).toISOString().slice(0,10));
  const [lines,L]=useState(invoice.lines.map(l=>({...l,rate:String(l.rate),qty:String(l.qty)})));
  const patch=(i:number,p:Partial<(typeof lines)[number]>)=>L(old=>old.map((l,j)=>i===j?{...l,...p}:l));
  const valid=!!name.trim()&&!!date&&lines.length>0&&lines.length<=200&&lines.every(l=>!!l.description.trim()&&l.rate.trim()!==""&&Number.isFinite(Number(l.rate))&&Number(l.rate)>=0&&Number(l.rate)<=100000&&Number.isInteger(Number(l.qty))&&Number(l.qty)>=1&&Number(l.qty)<=1000);
  const total=lines.reduce((sum,l)=>sum+(Number(l.rate)||0)*(Number(l.qty)||0),0);
  return <Card className="space-y-4 p-4 print:hidden"><h2 className="text-lg font-semibold">Edit invoice {invoice.number}</h2><p className="text-xs text-ink-600">Changes are saved to the draft. The invoice number and linked client account remain unchanged.</p><div className="grid gap-3 sm:grid-cols-2"><div><Label htmlFor="edit-name">Issued to</Label><Input id="edit-name" value={name} maxLength={200} onChange={e=>N(e.target.value)}/></div><div><Label htmlFor="edit-date">Invoice date</Label><Input id="edit-date" type="date" value={date} onChange={e=>D(e.target.value)}/></div><div className="sm:col-span-2"><Label htmlFor="edit-address">Billing address</Label><Textarea id="edit-address" value={address} maxLength={500} onChange={e=>A(e.target.value)}/></div></div><div className="space-y-3">{lines.map((l,i)=><div key={i} className="grid gap-2 sm:grid-cols-[1fr_100px_80px_auto]"><Input aria-label={"Description "+(i+1)} value={l.description} maxLength={300} onChange={e=>patch(i,{description:e.target.value})}/><Input aria-label="Rate" type="number" min={0} step="0.01" value={l.rate} onChange={e=>patch(i,{rate:e.target.value})}/><Input aria-label="Quantity" type="number" min={1} step={1} value={l.qty} onChange={e=>patch(i,{qty:e.target.value})}/><Button variant="outline" onClick={()=>L(old=>old.filter((_,j)=>i!==j))}>Remove</Button></div>)}</div><Button variant="outline" disabled={lines.length>=200} onClick={()=>L(old=>[...old,{description:"",rate:"",qty:"1"}])}><Plus className="size-4"/> Add line</Button><div className="flex flex-wrap items-center justify-between gap-3"><strong>Total {money(total)}</strong><div className="flex gap-2"><Button variant="outline" onClick={onCancel}>Cancel</Button><Button disabled={!valid||update.isPending} onClick={()=>update.mutate({id:invoice.id,expectedUpdatedAt:new Date(invoice.updatedAt),clientName:name.trim(),clientAddress:address.trim()||null,issueDate:new Date(date+"T12:00:00Z"),lines:lines.map(l=>({...l,rate:Number(l.rate),qty:Number(l.qty)}))},{onSuccess:onSaved})}>{update.isPending?"Saving…":"Save changes"}</Button></div></div><ErrorNote error={update.error}/></Card>;
}
