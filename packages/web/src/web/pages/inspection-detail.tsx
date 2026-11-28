import { useState } from "react";
import { Link } from "wouter";
import { Camera, Check, CheckCircle2, ChevronRight, Palette, RotateCcw, Save } from "lucide-react";
import { AppShell } from "../components/app-shell";
import { Button } from "../components/ui/button";
import { Card, Field, Input, SectionTitle } from "../components/ui/field";
import { ErrorNote, Spinner } from "../components/empty-state";
import { StatusPill, TypePill } from "../components/status-pill";
import { DeleteReport, Pdf } from "../components/report-actions";
import { useCompleteReport, useReopenReport, useUpdateReport } from "../queries/reports";
import { formatDate, pluralise, shortAddress } from "../lib/format";
import { needsAction } from "../../api/lib/checklist";
import type { AppRouterClient } from "../../api";

export type ReportData = Awaited<ReturnType<AppRouterClient["reports"]["get"]>>;

/** The property inspection hub: sections, the inspector's name and the branded PDF. No signatures. */
export default function InspectionDetail({ data }: { data: ReportData }) {
  const { report, property, rooms, photos } = data;
  const locked = Boolean(report.lockedAt);
  const done = rooms.filter((r) => r.completed).length;
  const complete = useCompleteReport();
  const reopen = useReopenReport();

  return (
    <AppShell
      title={shortAddress(property)}
      subtitle={`${report.reference ?? report.id} · ${formatDate(report.inspectionDate)}`}
      back={`/properties/${property.id}`}
      wide
    >
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="flex min-w-0 flex-col gap-4">
          <Card className="p-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <TypePill type={report.type} reference={report.reference} />
              <StatusPill status={report.status} locked={locked} />
              <span className="inline-flex items-center gap-1 rounded-full bg-ink-100 px-2.5 py-1 text-[11px] font-medium text-ink-700">
                <Camera className="size-3" />
                {photos.length}
              </span>
            </div>
            <div className="mt-3 mb-1.5 flex items-center justify-between text-[12px] text-ink-500">
              <span>Sections done</span>
              <span className="tabular">
                {done}/{rooms.length}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-ink-100">
              <div
                className="h-full rounded-full bg-brand-800 transition-all"
                style={{ width: `${rooms.length ? (done / rooms.length) * 100 : 0}%` }}
              />
            </div>
          </Card>

          <section>
            <SectionTitle className="mb-2">Sections</SectionTitle>
            <div className="flex flex-col gap-2">
              {rooms.map((room, index) => {
                const answered = room.items.filter((i) => i.condition).length;
                const flagged = room.items.filter((i) => needsAction(i.condition)).length;
                return (
                  <Link key={room.id} href={`/reports/${report.id}/rooms/${room.id}`}>
                    <Card className="flex items-center gap-3 p-3.5 transition-colors hover:border-brand-500">
                      <span
                        className={
                          "grid size-9 shrink-0 place-items-center rounded-full text-[12px] font-semibold " +
                          (room.completed ? "bg-ok-soft text-ok" : "bg-ink-100 text-ink-500")
                        }
                      >
                        {room.completed ? <Check className="size-4" /> : index + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] font-medium text-ink-900">{room.name}</p>
                        <p className="text-[12px] text-ink-500">
                          {[
                            room.items.length ? `${answered}/${room.items.length} answered` : null,
                            pluralise(room.photoCount, "photo"),
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                          {flagged > 0 && <span className="font-medium text-danger"> · {flagged} flagged</span>}
                        </p>
                      </div>
                      <ChevronRight className="size-4 shrink-0 text-ink-300" />
                    </Card>
                  </Link>
                );
              })}
            </div>
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <InspectorName key={report.clerkName ?? ""} reportId={report.id} name={report.clerkName ?? ""} locked={locked} />

          <Link href="/branding">
            <Card className="flex items-center gap-3 p-4 transition-shadow hover:shadow-md">
              <Palette className="size-5 shrink-0 text-brand-800" />
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-medium text-ink-900">Report branding</p>
                <p className="text-[12px] text-ink-500">Your logo, company name, colour and footer.</p>
              </div>
              <ChevronRight className="size-4 shrink-0 text-ink-300" />
            </Card>
          </Link>

          {!locked && (
            <Card className="flex flex-col gap-2 p-4">
              {report.status === "draft" ? (
                <Button
                  disabled={complete.isPending}
                  onClick={() => complete.mutate({ id: report.id })}
                  className="justify-start"
                >
                  {complete.isPending ? <Spinner /> : <CheckCircle2 className="size-4" />}
                  Mark inspection complete
                </Button>
              ) : (
                <Button
                  variant="outline"
                  className="justify-start border-ink-200"
                  disabled={reopen.isPending}
                  onClick={() => reopen.mutate({ id: report.id })}
                >
                  {reopen.isPending ? <Spinner /> : <RotateCcw className="size-4" />}
                  Reopen as draft
                </Button>
              )}
              <ErrorNote error={complete.error ?? reopen.error} />
            </Card>
          )}

          <Pdf reportId={report.id} online={false} />

          {!locked && <DeleteReport reportId={report.id} propertyId={property.id} />}
        </div>
      </div>
    </AppShell>
  );
}

function InspectorName({ reportId, name, locked }: { reportId: string; name: string; locked: boolean }) {
  const update = useUpdateReport();
  const [value, setValue] = useState(name);

  return (
    <Card className="p-4">
      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          update.mutate({ id: reportId, clerkName: value.trim() });
        }}
      >
        <Field label="Name on the report" htmlFor="inspector-name">
          <Input
            id="inspector-name"
            value={value}
            maxLength={120}
            disabled={locked}
            onChange={(e) => setValue(e.target.value)}
          />
        </Field>
        {!locked && value.trim() !== name && (
          <Button type="submit" size="sm" disabled={update.isPending}>
            {update.isPending ? <Spinner /> : <Save className="size-4" />}
            Save name
          </Button>
        )}
        <ErrorNote error={update.error} />
      </form>
    </Card>
  );
}
