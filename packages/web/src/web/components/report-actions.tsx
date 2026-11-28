import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Download, FileDown, FileText, Mail, Trash2 } from "lucide-react";
import { Button } from "./ui/button";
import { Card, Field, Input, SectionTitle } from "./ui/field";
import { ErrorNote, Spinner } from "./empty-state";
import { useDeleteReport } from "../queries/reports";
import { useEmailReport, useGeneratePdf, useReportPdf } from "../queries/documents";
import { formatDate } from "../lib/format";

export function Pdf({ reportId, online = true }: { reportId: string; online?: boolean }) {
  const pdf = useReportPdf(reportId);
  const generate = useGeneratePdf(reportId);
  const email = useEmailReport();
  const [to, setTo] = useState("");
  const [showEmail, setShowEmail] = useState(false);
  const [sent, setSent] = useState(false);

  return (
    <Card className="p-4">
      <SectionTitle className="mb-3 text-[15px]">PDF report</SectionTitle>
      <div className="flex flex-col gap-2">
        {online && (
          <Link href={`/reports/${reportId}/view`}>
            <Button variant="outline" className="w-full justify-start border-ink-200">
              <FileText className="size-4" />
              View report online
            </Button>
          </Link>
        )}
        <Button
          className="justify-start"
          disabled={generate.isPending}
          onClick={() => generate.mutate({ reportId })}
        >
          {generate.isPending ? <Spinner /> : <FileDown className="size-4" />}
          {pdf.data?.url ? "Regenerate PDF" : "Generate PDF"}
        </Button>

        {pdf.data?.url && (
          <>
            <a href={pdf.data.url} target="_blank" rel="noreferrer">
              <Button variant="outline" className="w-full justify-start border-ink-200">
                <Download className="size-4" />
                View / download
              </Button>
            </a>
            <p className="text-[12px] text-ink-500">
              Last generated {formatDate(pdf.data.generatedAt)}
            </p>
            <Button
              variant="ghost"
              className="justify-start"
              onClick={() => setShowEmail((v) => !v)}
            >
              <Mail className="size-4" />
              Email report
            </Button>
          </>
        )}

        {showEmail && (
          <form
            className="flex flex-col gap-2 rounded-[10px] bg-brand-50 p-3"
            onSubmit={(e) => {
              e.preventDefault();
              setSent(false);
              const recipients = to
                .split(/[,\s]+/)
                .map((s) => s.trim())
                .filter(Boolean);
              if (!recipients.length) return;
              email.mutate({ reportId, to: recipients }, { onSuccess: () => setSent(true) });
            }}
          >
            <Field label="Recipients" hint="Separate several addresses with commas.">
              <Input
                type="text"
                value={to}
                placeholder="tenant@example.com, landlord@example.com"
                onChange={(e) => setTo(e.target.value)}
              />
            </Field>
            <ErrorNote error={email.error} />
            {sent && <p className="text-[13px] text-ok">Sent.</p>}
            <Button type="submit" size="sm" disabled={email.isPending}>
              {email.isPending ? <Spinner /> : <Mail className="size-4" />}
              Send
            </Button>
          </form>
        )}

        <ErrorNote error={generate.error} />
      </div>
    </Card>
  );
}

export function DeleteReport({ reportId, propertyId }: { reportId: string; propertyId: string }) {
  const [, navigate] = useLocation();
  const remove = useDeleteReport();
  const [confirm, setConfirm] = useState(false);

  return (
    <Card className="p-4">
      {confirm ? (
        <div className="rounded-[10px] bg-danger-soft p-3">
          <p className="text-[13px] text-danger">
            Delete this inspection and all of its photos? This cannot be undone.
          </p>
          <div className="mt-2.5 flex gap-2">
            <Button
              variant="destructive"
              size="sm"
              disabled={remove.isPending}
              onClick={() =>
                remove.mutate({ id: reportId }, { onSuccess: () => navigate(`/properties/${propertyId}`) })
              }
            >
              {remove.isPending ? <Spinner /> : <Trash2 className="size-4" />}
              Delete
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirm(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <Button
          variant="ghost"
          className="w-full justify-start text-danger hover:bg-danger-soft"
          onClick={() => setConfirm(true)}
        >
          <Trash2 className="size-4" />
          Delete inspection
        </Button>
      )}
      <ErrorNote error={remove.error} className="mt-2" />
    </Card>
  );
}
