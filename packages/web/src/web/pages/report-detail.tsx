import {mergeEvidenceRows} from "../../shared/evidence-rows";
import {OverallCompletion} from "../components/overall-completion";
import { canManageReportTemplates } from "../../shared/report-template";
import { ReportTemplatePicker } from "../components/report-template-picker";
import { CircularReportLogo } from "../components/circular-report-logo";
import { GuruReview } from "../components/guru-review";
import { useMe } from "../queries/account";
import { pendingExportCount, retryFailed, drain } from "../lib/photo-queue";
import { ReportLogo } from "../components/report-logo";
import { MidTermCover } from "../components/mid-term-cover";
import { MidTermSection } from "../components/mid-term-section";
import { checklistRoomType } from "../../api/lib/mid-term";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { orpc, client } from "../lib/api";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  Camera,
  Check,
  ChevronRight,
  Download,
  FileDown,
  FileText,
  BellRing,
  Gauge,
  KeyRound,
  Lock,
  Mail,
  PenLine,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "../components/app-shell";
import { Button } from "../components/ui/button";
import { Card, Field, Input, Select, SectionTitle, Textarea } from "../components/ui/field";
import { EmptyState, ErrorNote, Loading, Spinner } from "../components/empty-state";
import { CleanlinessPill, ConditionPill, StatusPill, TypePill } from "../components/status-pill";
import { CleanlinessPicker, ConditionPicker } from "../components/chip-picker";
import { PhotoGrid } from "../components/photo-grid";
import { SwipeRow } from "../components/swipe-row";
import {
  useCompleteReport,
  useDeleteReport,
  useReopenReport,
  useReport,
  useSaveAlarms,
  useSaveKeys,
  useSaveMeters,
  useUpdateReport,
} from "../queries/reports";
import { useAddRoom, useRemoveRoom } from "../queries/inspection";
import { ReportExportLoader } from "../components/report-export-loader";
import { useEmailReport, useGeneratePdf, useReportPdf } from "../queries/documents";
import { formatDate, formatDateInput, pluralise, shortAddress } from "../lib/format";
import { ALARM_STATUSES, ALARM_TYPES, METER_TYPES, ROOM_TEMPLATES } from "../../api/lib/domain";
import { TenantShare } from "../components/tenant-share";
import { localSigningRoles } from "../../api/lib/delivery-policy";

export default function ReportDetail({ id }: { id?: string }) {
  const [, navigate] = useLocation();
  const me = useMe();
  const query = useReport(id);
  const complete = useCompleteReport();
  const reopen = useReopenReport();
  const remove = useDeleteReport();
  const [dirty, setDirty] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmRedraft, setConfirmRedraft] = useState(false);
  const redraft = useMutation(orpc.reports.redraft.mutationOptions({ onSuccess: ({id}) => {
    setConfirmRedraft(false);
    navigate(`/reports/${id}`);
  } }));

  useEffect(()=>{if(query.data&&window.location.hash==="#tenant-review")document.getElementById("tenant-review")?.scrollIntoView();},[id,query.isSuccess]);

  if (query.isLoading) {
    return (
      <AppShell title="Inspection" back="/reports">
        <Loading />
      </AppShell>
    );
  }
  if (query.error || !query.data) {
    return (
      <AppShell title="Inspection" back="/reports">
        <ErrorNote error={query.error ?? new Error("Report not found.")} />
      </AppShell>
    );
  }

  const { report, property, rooms, meters, keys, alarms, signatures } = query.data;
  const locked = Boolean(report.lockedAt);
  const checklist = report.type === "mid_term" && rooms.some(room => room.roomType === checklistRoomType);
  const reviewStatus=query.data.tenantReviewStatus;
  const recordedClerk=signatures.some(s=>s.signerRole==="clerk");
  const recordedTenant=signatures.some(s=>s.signerRole==="tenant");
  const signable=localSigningRoles(report,signatures,Boolean(reviewStatus));
  const emailTenant=!locked&&!report.tenantPresent&&!recordedTenant;
  const showsTenantReview=(report.type==="check_in"||report.type==="check_out")&&(emailTenant||Boolean(reviewStatus));
  const doneRooms = rooms.filter((r) => r.completed).length;
  const photoTotal = query.data.photos.length;

  return (
    <AppShell
      title={shortAddress(property)}
      subtitle={`${report.reference ?? report.id} · ${formatDate(report.inspectionDate)}`}
      back={me.data?.role === "admin" || me.data?.id === property.userId ? `/properties/${property.id}` : "/"}
      wide
      actions={!dirty.length && signable.length>0 &&
        <Link href={`/reports/${report.id}/sign`}>
          <Button size="sm">
            <PenLine className="size-4" />
            <span>{signable[0]==="clerk"?"Sign as clerk":"Tenant signs in person"}</span>
          </Button>
        </Link>
      }
    >
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="flex min-w-0 flex-col gap-4">
          <Card className="p-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <TypePill type={report.type} />
              <StatusPill status={report.status} locked={locked} />
              {signatures.length > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-100 px-2.5 py-1 text-[11px] font-medium text-brand-800">
                  <PenLine className="size-3" />
                  {pluralise(signatures.length, "signature")}
                </span>
              )}
              <span className="inline-flex items-center gap-1 rounded-full bg-ink-100 px-2.5 py-1 text-[11px] font-medium text-ink-700">
                <Camera className="size-3" />
                {photoTotal}
              </span>
            </div>
            {query.data.revisionOf && <p className="mt-3 text-xs text-ink-700">Revision of{" "}
              <Link className="font-medium underline" href={`/reports/${query.data.revisionOf.id}`}>
                {query.data.revisionOf.reference ?? "the previous inspection"}
              </Link>. Its signatures do not carry over.</p>}
            {locked && (
              <p className="mt-3 flex items-start gap-2 rounded-[10px] bg-ok-soft px-3 py-2 text-[13px] text-ok">
                <Lock className="mt-0.5 size-4 shrink-0" />
                Signed on {formatDate(report.lockedAt)}. This report is locked and can no longer be changed.
              </p>
            )}
            {!checklist && <div className="mt-3">
              <div className="mb-1.5 flex items-center justify-between text-[12px] text-ink-500">
                <span>Room progress</span>
                <span className="tabular">
                  {doneRooms}/{rooms.length}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-ink-100">
                <div
                  className="h-full rounded-full bg-brand-800 transition-all"
                  style={{ width: `${rooms.length ? (doneRooms / rooms.length) * 100 : 0}%` }}
                />
              </div>
            </div>}
          </Card>

          {import.meta.env.VITE_REPORT_TEMPLATE_STUDIO==="1"&&canManageReportTemplates(me.data?.role)&&report.status==="draft"&&!locked&&!signatures.length&&<ReportTemplatePicker key={report.id} id={report.id} type={report.type} />}
          {report.type !== "mid_term" && <Card className="space-y-2 p-4"><SectionTitle>Document branding</SectionTitle><CircularReportLogo url={query.data.logoUrl} /><p className="text-xs text-ink-700">{locked ? "Branding is fixed for this signed report." : "This inventory uses its owner’s saved account logo. Generate a fresh PDF after changing branding."}</p></Card>}
           {report.type === "mid_term" && <MidTermCover key={report.id} reportId={report.id} preparedBy={report.clerkName} photoUrl={query.data.frontPhoto?.fullUrl} locked={locked||signatures.length>0} />}
           {report.type === "mid_term" && !locked && !signatures.length && <ReportLogo key={report.id+ "-logo"} reportId={report.id} currentUrl={query.data.logoUrl} />}
          {checklist ? rooms.map(room => <MidTermSection key={room.id} room={room} reportId={report.id} locked={locked}
            onDirty={(id, changed) => setDirty(previous => changed ? [...new Set([...previous, id])] : previous.filter(key => key !== id))} />) : <>
          <Rooms reportId={report.id} rooms={rooms} locked={locked} />

          <section>
            <SectionTitle className="mb-2">General photos</SectionTitle>
            <Card className="p-3">
              <PhotoGrid
                scope={{ reportId: report.id, roomId: null, itemId: null }}
                locked={locked}
                emptyLabel="No property-wide photos. Use these for the frontage, meters or documents."
              />
            </Card>
          </section>

          <Summary report={report} locked={locked} ratingsLocked={locked||signatures.length>0||!!reviewStatus} />
          <Meters reportId={report.id} rows={meters} locked={locked} />
          <Keys reportId={report.id} rows={keys} locked={locked} />
          <Alarms reportId={report.id} rows={alarms} locked={locked} />
          </>}
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          {showsTenantReview&&<TenantShare key={report.id} reportId={report.id} completed={report.status !== "draft" && !dirty.length} canInvite={emailTenant} clerkSigned={recordedClerk} locked={locked} email={property.tenantEmail} />}
          {!locked && !checklist && <GuruReview reportId={report.id} reportType={report.type}
            rooms={rooms} photos={query.data.photos} unsaved={dirty.length > 0} />}
          <Card className="p-4">
            <SectionTitle className="mb-3 text-[15px]">Report</SectionTitle>
            <div className="flex flex-col gap-2">
              {!locked && report.status === "draft" && (
                <OverallCompletion key={report.id+String(report.updatedAt)+JSON.stringify(rooms.map(r=>[r.id,r.condition,r.cleanliness]))}
                  report={report} rooms={rooms} disabled={dirty.length>0} pending={complete.isPending}
                  onConfirm={ratings=>complete.mutate({id:report.id,...ratings})}/>
              )}
              {!locked && report.status === "completed" && !signatures.length && !reviewStatus && (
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
              {query.data.canRedraft && (confirmRedraft ? <div className="space-y-2 rounded-lg border border-ink-200 p-3">
                <p className="text-xs">Create a separate editable copy with no signatures. Existing photo files are reused. The original stays on record. Nothing will be sent.</p>
                <div className="flex flex-wrap gap-2">
                  <Button disabled={redraft.isPending || !!dirty.length} onClick={() => redraft.mutate({id:report.id})}>
                    {redraft.isPending ? "Preparing unsigned draft…" : "Create unsigned draft"}
                  </Button>
                  <Button variant="ghost" disabled={redraft.isPending} onClick={() => setConfirmRedraft(false)}>Cancel</Button>
                </div>
                <ErrorNote error={redraft.error} />
              </div> : <Button variant="outline" className="justify-start border-ink-200" disabled={!!dirty.length}
                onClick={() => {redraft.reset();setConfirmRedraft(true);}}>
                <RotateCcw className="size-4" /> Re-draft report
              </Button>)}
              {!dirty.length && (signatures.length>0||signable.length>0||report.status==="completed"&&!reviewStatus&&!locked) && <Link href={`/reports/${report.id}/sign`}>
                <Button variant="outline" className="w-full justify-start border-ink-200">
                  <PenLine className="size-4" />
                  {signatures.length>0?`View signatures (${signatures.length})`:signable.length?"Signatures":"Review and approve"}
                </Button>
              </Link>}
              <ErrorNote error={complete.error ?? reopen.error} />
            </div>
          </Card>

          {dirty.length > 0 && <p className="text-sm">Save your edited sections before finishing or exporting.</p>}
          <fieldset disabled={dirty.length > 0}><Pdf key={report.id} reportId={report.id} contact={property.landlordEmail} checklist={checklist} canPublish={me.data?.role==="admin"&&me.data?.id===report.userId} locked={locked} clerkCopy={report.type!=="mid_term"&&report.type!=="inventory_only"&&signatures.some(s=>s.signerRole==="clerk")&&!signatures.some(s=>s.signerRole==="tenant")} /></fieldset>

          {me.data?.id===report.userId && <AuditDownload key={report.id} reportId={report.id} />}

          {!locked && !signatures.length && !reviewStatus && (
            <Card className="p-4">
              {confirmDelete ? (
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
                        remove.mutate(
                          { id: report.id },
                          { onSuccess: () => navigate(`/properties/${property.id}`) },
                        )
                      }
                    >
                      {remove.isPending ? <Spinner /> : <Trash2 className="size-4" />}
                      Delete
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <Button
                  variant="ghost"
                  className="w-full justify-start text-danger hover:bg-danger-soft"
                  onClick={() => setConfirmDelete(true)}
                >
                  <Trash2 className="size-4" />
                  Delete inspection
                </Button>
              )}
              <ErrorNote error={remove.error} className="mt-2" />
            </Card>
          )}
        </div>
      </div>
    </AppShell>
  );
}

/* ----------------------------------------------------------------- rooms */

type RoomRow = {
  id: string;
  name: string;
  roomType: string;
  completed: boolean;
  condition: string | null;
  cleanliness: string | null;
  photoCount: number;
  items: { id: string; condition: string | null }[];
};

function Rooms({ reportId, rooms, locked }: { reportId: string; rooms: RoomRow[]; locked: boolean }) {
  const addRoom = useAddRoom(reportId);
  const removeRoom = useRemoveRoom(reportId);
  const [adding, setAdding] = useState(false);
  const [template, setTemplate] = useState("bedroom");
  const [name, setName] = useState("");

  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <SectionTitle>Rooms</SectionTitle>
        {!locked && (
          <Button size="sm" variant="ghost" onClick={() => setAdding((v) => !v)}>
            <Plus className="size-4" />
            Add room
          </Button>
        )}
      </div>

      {adding && !locked && (
        <Card className="mb-2 p-3">
          <form
            className="flex flex-col gap-2.5 sm:flex-row sm:items-end"
            onSubmit={(e) => {
              e.preventDefault();
              const chosen = ROOM_TEMPLATES.find((t) => t.type === template);
              addRoom.mutate(
                {
                  reportId,
                  roomType: template,
                  name: name.trim() || chosen?.name || "Room",
                  withTemplateItems: true,
                },
                {
                  onSuccess: () => {
                    setAdding(false);
                    setName("");
                  },
                },
              );
            }}
          >
            <Field label="Template" className="sm:w-48">
              <Select value={template} onChange={(e) => setTemplate(e.target.value)}>
                {ROOM_TEMPLATES.map((t) => (
                  <option key={t.type} value={t.type}>
                    {t.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Room name" className="flex-1">
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={ROOM_TEMPLATES.find((t) => t.type === template)?.name ?? "Room"}
              />
            </Field>
            <Button type="submit" disabled={addRoom.isPending} className="h-11">
              {addRoom.isPending ? <Spinner /> : <Plus className="size-4" />}
              Add
            </Button>
          </form>
          <ErrorNote error={addRoom.error} className="mt-2" />
        </Card>
      )}

      {rooms.length === 0 ? (
        <Card>
          <EmptyState title="This inspection has no rooms yet." />
        </Card>
      ) : (
        <div className="flex flex-col gap-2">
          {rooms.map((room) => {
            const scored = room.items.filter((i) => i.condition).length;
            return (
              <SwipeRow
                key={room.id}
                className="rounded-[14px] border border-ink-100 bg-white shadow-soft transition-colors hover:border-brand-500"
                label={`Remove ${room.name}`}
                disabled={locked}
                pending={removeRoom.isPending}
                onDelete={() => removeRoom.mutate({ id: room.id })}
              >
                <Link
                  href={`/reports/${reportId}/rooms/${room.id}`}
                  className="flex min-w-0 items-center gap-3 p-3.5"
                >
                  <span
                    className={
                      "grid size-9 shrink-0 place-items-center rounded-full text-[12px] font-semibold " +
                      (room.completed ? "bg-ok-soft text-ok" : "bg-ink-100 text-ink-500")
                    }
                  >
                    {room.completed ? <Check className="size-4" /> : `${scored}/${room.items.length}`}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-medium text-ink-900">{room.name}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <ConditionPill value={room.condition} />
                      <CleanlinessPill value={room.cleanliness} />
                      {room.photoCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-ink-500">
                          <Camera className="size-3" />
                          {room.photoCount}
                        </span>
                      )}
                    </div>
                  </div>
                  <ChevronRight className="size-4 shrink-0 text-ink-300" />
                </Link>
              </SwipeRow>
            );
          })}
        </div>
      )}
      {!locked && rooms.length > 0 && (
        <p className="mt-2 text-[11px] text-ink-500">Swipe a room left to delete it.</p>
      )}
      <ErrorNote error={removeRoom.error} className="mt-2" />
    </section>
  );
}

/* --------------------------------------------------------------- summary */

type ReportRow = {
  id: string;
  type: string;
  inspectionDate: Date;
  tenantPresent: boolean;
  weather: string | null;
  generalCondition: string | null;
  generalCleanliness: string | null;
  maintenanceIssues: string | null;
  tenantObservations: string | null;
  summaryNotes: string | null;
};

function Summary({ report, locked, ratingsLocked }: { report: ReportRow; locked: boolean; ratingsLocked: boolean }) {
  const update = useUpdateReport();
  const usesKeyFindings = report.type === "check_in" || report.type === "inventory_only";
  const [form, setForm] = useState({
    inspectionDate: formatDateInput(report.inspectionDate),
    tenantPresent: report.tenantPresent,
    weather: report.weather ?? "",
    generalCondition: report.generalCondition,
    generalCleanliness: report.generalCleanliness,
    maintenanceIssues: report.maintenanceIssues ?? "",
    tenantObservations: report.tenantObservations ?? "",
    summaryNotes: report.summaryNotes ?? "",
  });
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setForm({
      inspectionDate: formatDateInput(report.inspectionDate),
      tenantPresent: report.tenantPresent,
      weather: report.weather ?? "",
      generalCondition: report.generalCondition,
      generalCleanliness: report.generalCleanliness,
      maintenanceIssues: report.maintenanceIssues ?? "",
      tenantObservations: report.tenantObservations ?? "",
      summaryNotes: report.summaryNotes ?? "",
    });
  }, [report]);

  return (
    <section>
      <SectionTitle className="mb-2">Overall &amp; summary</SectionTitle>
      <Card className="p-4">
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            setSaved(false);
            update.mutate(
              {
                id: report.id,
                inspectionDate: form.inspectionDate
                  ? new Date(`${form.inspectionDate}T09:00:00`).getTime()
                  : undefined,
                tenantPresent: form.tenantPresent,
                weather: form.weather.trim() || null,
                ...(ratingsLocked?{}:{generalCondition:form.generalCondition,generalCleanliness:form.generalCleanliness}),
                maintenanceIssues: form.maintenanceIssues.trim() || null,
                tenantObservations: form.tenantObservations.trim() || null,
                summaryNotes: form.summaryNotes.trim() || null,
              },
              { onSuccess: () => setSaved(true) },
            );
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Inspection date">
              <Input
                type="date"
                disabled={locked}
                value={form.inspectionDate}
                onChange={(e) => setForm((f) => ({ ...f, inspectionDate: e.target.value }))}
              />
            </Field>
            <Field label="Weather / conditions">
              <Input
                disabled={locked}
                value={form.weather}
                placeholder="Dry, mild"
                onChange={(e) => setForm((f) => ({ ...f, weather: e.target.value }))}
              />
            </Field>
          </div>

          <label className="flex items-center gap-2.5 text-[14px] text-ink-700">
            <input
              type="checkbox"
              aria-label="Tenant present at the inspection"
              disabled={locked}
              checked={form.tenantPresent}
              onChange={(e) => setForm((f) => ({ ...f, tenantPresent: e.target.checked }))}
              className="size-4 accent-brand-800"
            />
            Tenant present at the inspection
          </label>

          <ConditionPicker
            label="Overall condition"
            disabled={ratingsLocked}
            value={form.generalCondition}
            onChange={(v) => setForm((f) => ({ ...f, generalCondition: v }))}
          />
          <CleanlinessPicker
            label="Overall cleanliness"
            disabled={ratingsLocked}
            value={form.generalCleanliness}
            onChange={(v) => setForm((f) => ({ ...f, generalCleanliness: v }))}
          />

          <Field label="Maintenance issues">
            <Textarea
              disabled={locked}
              value={form.maintenanceIssues}
              placeholder="Anything needing attention from the landlord."
              onChange={(e) => setForm((f) => ({ ...f, maintenanceIssues: e.target.value }))}
            />
          </Field>
          <Field label="Tenant observations">
            <Textarea
              disabled={locked}
              value={form.tenantObservations}
              placeholder="Comments the tenant made during the visit."
              onChange={(e) => setForm((f) => ({ ...f, tenantObservations: e.target.value }))}
            />
          </Field>
          <Field label={usesKeyFindings ? "Additional key findings" : "Summary notes"}>
            <Textarea
              disabled={locked}
              value={form.summaryNotes}
              rows={usesKeyFindings ? 4 : undefined}
              aria-describedby={usesKeyFindings ? "additional-key-findings-hint" : undefined}
              placeholder={usesKeyFindings ? "One finding per line" : "Closing remarks for the report."}
              onChange={(e) => setForm((f) => ({ ...f, summaryNotes: e.target.value }))}
            />
            {usesKeyFindings && (
              <span id="additional-key-findings-hint" className="text-xs text-ink-700">Room comments are included automatically. Add anything else you want to highlight, one finding per line.</span>
            )}
          </Field>

          <ErrorNote error={update.error} />
          {!locked && (
            <div className="flex items-center gap-2">
              <Button type="submit" disabled={update.isPending}>
                {update.isPending ? <Spinner /> : <Check className="size-4" />}
                Save summary
              </Button>
              {saved && !update.isPending && <span className="text-[13px] text-ok">Saved</span>}
            </div>
          )}
        </form>
      </Card>
    </section>
  );
}

function newEvidenceId(prefix:"mtr"|"key"|"alm"){return prefix+"_"+crypto.randomUUID().replaceAll("-","");}
function useEvidenceRows<T extends {id?:string}>(rows:T[]){
 const [list,setList]=useState(rows);const previous=useRef(rows);
 useEffect(()=>{const prior=previous.current;previous.current=rows;setList(local=>mergeEvidenceRows(local,prior,rows));},[rows]);
 const saved=(next:T[])=>{previous.current=next;setList(next);};
 return {list,setList,saved};
}

/* ---------------------------------------------------------------- meters */

type MeterRow = {
  id?: string;
  meterType: string;
  serialNumber: string | null;
  reading: string | null;
  location: string | null;
  notes: string | null;
};

function Meters({ reportId, rows, locked }: { reportId: string; rows: MeterRow[]; locked: boolean }) {
  const save = useSaveMeters(reportId);
  const {list,setList,saved:recordSaved}=useEvidenceRows(rows);
  const [saved, setSaved] = useState(false);

  return (
    <section>
      <SectionTitle className="mb-2">Meter readings</SectionTitle>
      <Card className="p-4">
        <div className="flex flex-col gap-3">
          {list.length === 0 && <p className="text-[13px] text-ink-500">No readings recorded.</p>}
          {list.map((row, index) => (
            <div key={row.id ?? `new-${index}`} className="rounded-[10px] bg-ink-100/50 p-3">
            <div className="grid gap-2 sm:grid-cols-4">
              <Field label="Meter">
                <Select
                  disabled={locked}
                  value={row.meterType}
                  onChange={(e) =>
                    setList((l) => l.map((r, i) => (i === index ? { ...r, meterType: e.target.value } : r)))
                  }
                >
                  {METER_TYPES.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Reading">
                <Input
                  disabled={locked}
                  value={row.reading ?? ""}
                  onChange={(e) =>
                    setList((l) => l.map((r, i) => (i === index ? { ...r, reading: e.target.value } : r)))
                  }
                />
              </Field>
              <Field label="Serial number">
                <Input
                  disabled={locked}
                  value={row.serialNumber ?? ""}
                  onChange={(e) =>
                    setList((l) => l.map((r, i) => (i === index ? { ...r, serialNumber: e.target.value } : r)))
                  }
                />
              </Field>
              <Field label="Location">
                <div className="flex gap-2">
                  <Input
                    disabled={locked}
                    value={row.location ?? ""}
                    onChange={(e) =>
                      setList((l) => l.map((r, i) => (i === index ? { ...r, location: e.target.value } : r)))
                    }
                  />
                  {!locked && (
                    <button
                      type="button"
                      aria-label="Remove reading"
                      className="grid size-11 shrink-0 place-items-center rounded-[10px] text-ink-500 hover:bg-danger-soft hover:text-danger"
                      onClick={() => setList((l) => l.filter((_, i) => i !== index))}
                    >
                      <X className="size-4" />
                    </button>
                  )}
                </div>
              </Field>
            </div>
            <RowPhotos reportId={reportId} locked={locked} link={{meterId:row.id}} prepare={!rows.some(r=>r.id===row.id)&&row.id?()=>client.reports.prepareEvidenceRow({reportId,kind:"meter",row:{...row,id:row.id!}}):undefined}/>
            </div>
          ))}
        </div>

        {!locked && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="border-ink-200"
              onClick={() =>
                setList((l) => [
                  ...l,
                  { id:newEvidenceId("mtr"),meterType:"electricity",serialNumber:"",reading:"",location:"",notes:"" },
                ])
              }
            >
              <Plus className="size-4" />
              Add reading
            </Button>
            <Button
              size="sm"
              disabled={save.isPending}
              onClick={() => {
                setSaved(false);
                save.mutate(
                  {
                    reportId,
                    readings: list.map((r) => ({
                      id: r.id,
                      meterType: r.meterType,
                      serialNumber: r.serialNumber || null,
                      reading: r.reading || null,
                      location: r.location || null,
                      notes: r.notes || null,
                    })),
                  },
                  { onSuccess: result => {recordSaved(result);setSaved(true);} },
                );
              }}
            >
              {save.isPending ? <Spinner /> : <Gauge className="size-4" />}
              Save readings
            </Button>
            {saved && !save.isPending && <span className="text-[13px] text-ok">Saved</span>}
          </div>
        )}
        <ErrorNote error={save.error} className="mt-2" />
      </Card>
    </section>
  );
}

/* ------------------------------------------------------------------ keys */

type KeyRow = { id?: string; description: string; quantity: number; notes: string | null };

function Keys({ reportId, rows, locked }: { reportId: string; rows: KeyRow[]; locked: boolean }) {
  const save = useSaveKeys(reportId);
  const {list,setList,saved:recordSaved}=useEvidenceRows(rows);
  const [saved, setSaved] = useState(false);

  return (
    <section>
      <SectionTitle className="mb-2">Keys</SectionTitle>
      <Card className="p-4">
        <div className="flex flex-col gap-2">
          {list.length === 0 && <p className="text-[13px] text-ink-500">No keys recorded.</p>}
          {list.map((row, index) => (
            <div key={row.id ?? `new-${index}`} className="rounded-[10px] bg-ink-100/50 p-3">
            <div className="flex items-end gap-2">
              <Field label="Description" className="flex-1">
                <Input
                  disabled={locked}
                  value={row.description}
                  placeholder="Front door Yale"
                  onChange={(e) =>
                    setList((l) => l.map((r, i) => (i === index ? { ...r, description: e.target.value } : r)))
                  }
                />
              </Field>
              <Field label="Qty" className="w-20">
                <Input
                  type="number"
                  min={0}
                  disabled={locked}
                  value={row.quantity}
                  onChange={(e) =>
                    setList((l) =>
                      l.map((r, i) => (i === index ? { ...r, quantity: Number(e.target.value) || 0 } : r)),
                    )
                  }
                />
              </Field>
              {!locked && (
                <button
                  type="button"
                  aria-label="Remove key"
                  className="grid size-11 shrink-0 place-items-center rounded-[10px] text-ink-500 hover:bg-danger-soft hover:text-danger"
                  onClick={() => setList((l) => l.filter((_, i) => i !== index))}
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
            <RowPhotos reportId={reportId} locked={locked} link={{keyId:row.id}} prepare={!rows.some(r=>r.id===row.id)&&row.id?()=>client.reports.prepareEvidenceRow({reportId,kind:"key",row:{...row,id:row.id!}}):undefined}/>
            </div>
          ))}
        </div>

        {!locked && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="border-ink-200"
              onClick={() => setList((l) => [...l, { id:newEvidenceId("key"),description:"Key set",quantity:1,notes:null }])}
            >
              <Plus className="size-4" />
              Add key
            </Button>
            <Button
              size="sm"
              disabled={save.isPending}
              onClick={() => {
                setSaved(false);
                save.mutate(
                  {
                    reportId,
                    keys: list
                      .filter((k) => k.description.trim())
                      .map((k) => ({
                        id: k.id,
                        description: k.description.trim(),
                        quantity: k.quantity,
                        notes: k.notes || null,
                      })),
                  },
                  { onSuccess: result => {recordSaved(result);setSaved(true);} },
                );
              }}
            >
              {save.isPending ? <Spinner /> : <KeyRound className="size-4" />}
              Save keys
            </Button>
            {saved && !save.isPending && <span className="text-[13px] text-ok">Saved</span>}
          </div>
        )}
        <ErrorNote error={save.error} className="mt-2" />
      </Card>
    </section>
  );
}

/* ---------------------------------------------------------------- alarms */

type AlarmRow = {
  id?: string;
  alarmType: string;
  location: string | null;
  status: string | null;
  notes: string | null;
};

/** Photos can be selected before the row is saved; reserve its stable ID before upload. */
function RowPhotos({
  reportId,
  locked,
  link,prepare,
}: {
  reportId: string;
  locked: boolean;
  link: { meterId?: string; keyId?: string; alarmId?: string };
  prepare?:()=>Promise<unknown>;
}) {
  const id = link.meterId ?? link.keyId ?? link.alarmId;
  if (!id) {
    return <p className="mt-2 text-[12px] text-ink-500">A row identifier is missing. Add this row again.</p>;
  }
  return (
    <div className="mt-3">
      <PhotoGrid
        scope={{ reportId, ...link }}
        locked={locked}
        prepareScope={prepare}
        columns="grid-cols-3 md:grid-cols-5"
        emptyLabel="No photos yet."
      />
    </div>
  );
}

function Alarms({ reportId, rows, locked }: { reportId: string; rows: AlarmRow[]; locked: boolean }) {
  const save = useSaveAlarms(reportId);
  const {list,setList,saved:recordSaved}=useEvidenceRows(rows);
  const [saved, setSaved] = useState(false);

  const update = (index: number, patch: Partial<AlarmRow>) =>
    setList((l) => l.map((r, i) => (i === index ? { ...r, ...patch } : r)));

  return (
    <section>
      <SectionTitle className="mb-2">Alarms and safety</SectionTitle>
      <Card className="p-4">
        <div className="flex flex-col gap-3">
          {list.length === 0 && (
            <p className="text-[13px] text-ink-500">
              No alarms recorded. Add smoke alarms, CO alarms and other safety equipment.
            </p>
          )}
          {list.map((row, index) => (
            <div key={row.id ?? `new-${index}`} className="rounded-[10px] bg-ink-100/50 p-3">
              <div className="grid gap-2 sm:grid-cols-3">
                <Field label="Type">
                  <Select
                    disabled={locked}
                    value={row.alarmType}
                    onChange={(e) => update(index, { alarmType: e.target.value })}
                  >
                    {ALARM_TYPES.map((a) => (
                      <option key={a.value} value={a.value}>
                        {a.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Status">
                  <Select
                    disabled={locked}
                    value={row.status ?? ""}
                    onChange={(e) => update(index, { status: e.target.value || null })}
                  >
                    <option value="">Not recorded</option>
                    {ALARM_STATUSES.map((a) => (
                      <option key={a.value} value={a.value}>
                        {a.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Location">
                  <div className="flex gap-2">
                    <Input
                      disabled={locked}
                      value={row.location ?? ""}
                      placeholder="Hallway"
                      onChange={(e) => update(index, { location: e.target.value })}
                    />
                    {!locked && (
                      <button
                        type="button"
                        aria-label="Remove alarm"
                        className="grid size-11 shrink-0 place-items-center rounded-[10px] text-ink-500 hover:bg-danger-soft hover:text-danger"
                        onClick={() => setList((l) => l.filter((_, i) => i !== index))}
                      >
                        <X className="size-4" />
                      </button>
                    )}
                  </div>
                </Field>
              </div>
              <Field label="Notes" className="mt-2">
                <Input
                  disabled={locked}
                  value={row.notes ?? ""}
                  onChange={(e) => update(index, { notes: e.target.value })}
                />
              </Field>
              <RowPhotos reportId={reportId} locked={locked} link={{alarmId:row.id}} prepare={!rows.some(r=>r.id===row.id)&&row.id?()=>client.reports.prepareEvidenceRow({reportId,kind:"alarm",row:{...row,id:row.id!,status:(row.status||null) as "working"|"not_working"|"missing"|"not_tested"|null}}):undefined}/>
            </div>
          ))}
        </div>

        {!locked && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="border-ink-200"
              onClick={() =>
                setList((l) => [...l, { id:newEvidenceId("alm"),alarmType:"smoke",status:"not_tested",location:"",notes:"" }])
              }
            >
              <Plus className="size-4" />
              Add alarm
            </Button>
            <Button
              size="sm"
              disabled={save.isPending}
              onClick={() => {
                setSaved(false);
                save.mutate(
                  {
                    reportId,
                    alarms: list.map((a) => ({
                      id: a.id,
                      alarmType: a.alarmType,
                      status: (a.status || null) as "working" | "not_working" | "missing" | "not_tested" | null,
                      location: a.location || null,
                      notes: a.notes || null,
                    })),
                  },
                  { onSuccess: result => {recordSaved(result);setSaved(true);} },
                );
              }}
            >
              {save.isPending ? <Spinner /> : <BellRing className="size-4" />}
              Save alarms
            </Button>
            {saved && !save.isPending && <span className="text-[13px] text-ok">Saved</span>}
          </div>
        )}
        <ErrorNote error={save.error} className="mt-2" />
      </Card>
    </section>
  );
}

function AuditDownload({ reportId }: { reportId: string }) {
  const audit=useMutation({
    mutationFn:async()=>{
      const {filename,base64}=await client.reportAudit.download({reportId});
      const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
      const url=URL.createObjectURL(new Blob([bytes],{type:"application/pdf"}));
      const link=document.createElement("a");
      link.href=url;link.download=filename;
      document.body.appendChild(link);
      try{link.click();}finally{link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),30_000);}
    },
  });
  return <Card className="p-4">
    <SectionTitle className="mb-2 text-[15px]">Audit trail</SectionTitle>
    <p className="mb-3 text-[13px] text-ink-600">Download a separate PDF of saved inspection activity. Your inspection report is unchanged.</p>
    <Button type="button" variant="outline" className="w-full justify-start" disabled={audit.isPending} onClick={()=>audit.mutate()}>
      {audit.isPending?<Spinner />:<Download className="size-4" />}
      {audit.isPending?"Preparing audit trail…":"Download audit trail"}
    </Button>
    <ErrorNote error={audit.error} className="mt-2" />
  </Card>;
}

/* ------------------------------------------------------------------- pdf */

function Pdf({ reportId, contact, checklist, clerkCopy, canPublish, locked }: { reportId: string; contact: string | null; checklist: boolean; clerkCopy:boolean; canPublish:boolean; locked:boolean }) {
  const pdf = useReportPdf(reportId);
  const generate = useGeneratePdf(reportId);
  const email = useEmailReport();
  const [to, setTo] = useState(contact ?? "");
  const [subject,setSubject]=useState("");
  const [clientId,setClientId]=useState("");
  const qc=useQueryClient();
  const clients=useQuery(orpc.documents.clients.queryOptions({enabled:canPublish}));
  const publications=useQuery(orpc.documents.publications.queryOptions({input:{reportId},enabled:canPublish}));
  const history=useQuery(orpc.documents.deliveryHistory.queryOptions({input:{reportId},enabled:canPublish}));
  const refreshDelivery=()=>{void qc.invalidateQueries({queryKey:orpc.documents.key()})};
  const publish=useMutation({mutationFn:()=>client.documents.publish({reportId,clientId}),onSuccess:refreshDelivery});
  const revoke=useMutation({mutationFn:(id:string)=>client.documents.revokePublication({reportId,clientId:id}),onSuccess:refreshDelivery});
  const active=publications.data?.some(p=>p.clientId===clientId);
  const [message, setMessage] = useState("");
  const [showEmail, setShowEmail] = useState(false);
  const [exportError, setExportError] = useState("");
  const [fresh,setFresh]=useState<{url:string;downloadUrl:string}|null>(null);
  async function readyToExport() {
    try{
      const pending=await pendingExportCount(reportId);
      if(pending){setExportError(pending+" photo(s) are still preparing or waiting to upload. Retry uploads before exporting so the PDF contains all evidence.");void drain();return false;}
    }catch{setExportError("Unable to check locally saved photos. Reopen this report in the same browser and retry.");return false;}
    setExportError("");
    return true;
  }
  const [sent, setSent] = useState(false);
  const galleryStatus=useQuery(orpc.documents.galleryStatus.queryOptions({input:{reportId},staleTime:15000}));
  const revokeGallery=useMutation({mutationFn:()=>client.documents.revokeGalleries({reportId}),onSuccess:()=>void galleryStatus.refetch()});

  return (
    <Card className="p-4">
      {generate.isPending&&<ReportExportLoader label="Preparing report PDF…"/>}
      <SectionTitle className="mb-3 text-[15px]">PDF report</SectionTitle>
      <details className="mb-3 rounded-lg border border-ink-100 p-3 text-xs"><summary className="cursor-pointer font-semibold">Private photo galleries</summary><p className="mt-2 text-ink-700">New PDFs link to room folders and full stored photographs. Anyone holding a PDF link can view that export’s evidence. Share securely. {galleryStatus.data?galleryStatus.data.active+" active gallery link(s).":""}</p>{!!galleryStatus.data?.active&&<Button className="mt-2" type="button" size="sm" variant="outline" disabled={revokeGallery.isPending} onClick={()=>{if(window.confirm("Revoke ALL gallery links for this report? Recipients of existing PDFs will lose gallery access; their downloaded files remain unchanged."))revokeGallery.mutate();}}>Revoke all gallery links</Button>}<ErrorNote error={revokeGallery.error}/></details>
      <div className="flex flex-col gap-2">
        {canPublish&&<div className="space-y-2 border-b border-ink-100 pb-3">
          <SectionTitle>Client distribution</SectionTitle>
          <Field label="Designated client"><Select value={clientId} onChange={e=>{setClientId(e.target.value);const c=clients.data?.find(x=>x.id===e.target.value);if(c)setTo(c.email);}}>
            <option value="">Choose agency or landlord</option>{clients.data?.map(c=><option key={c.id} value={c.id}>{c.companyName||c.name} ({c.role})</option>)}
          </Select></Field>
          <p className="text-xs text-ink-500">Publishing and emailing are independent. Finalise and lock the report before publishing.</p>
          <Button type="button" disabled={!locked||!clientId||active||publish.isPending||revoke.isPending} onClick={async()=>{if(await readyToExport()&&window.confirm("Publish this final PDF to the selected account?"))publish.mutate();}}>{active?"Published to this client":publish.isPending?"Publishing…":"Publish final PDF"}</Button>
          <Button type="button" variant="outline" onClick={()=>setShowEmail(true)}>Email PDF instead or as well</Button>
          {publications.data?.map(p=><div key={p.clientId} className="flex items-center justify-between gap-2 text-xs"><span>{clients.data?.find(c=>c.id===p.clientId)?.companyName||clients.data?.find(c=>c.id===p.clientId)?.name||"Client account"}</span><Button type="button" size="sm" variant="outline" disabled={revoke.isPending} onClick={()=>{if(p.clientId&&window.confirm("Remove this report from the client portal? Previously downloaded copies cannot be revoked."))revoke.mutate(p.clientId);}}>Revoke</Button></div>)}
          <ErrorNote error={clients.error||publications.error||publish.error||revoke.error||history.error}/>
          {!!history.data?.length&&<details className="text-xs text-ink-500"><summary>Delivery history</summary>{history.data.map(h=><p key={h.id} className="mt-1">{formatDate(h.at)} · {h.action.replaceAll("_"," ")} · {clients.data?.find(c=>c.id===h.detail)?.name||h.detail}</p>)}</details>}
        </div>}
        <Link href={`/reports/${reportId}/view`}>
          <Button variant="outline" className="w-full justify-start border-ink-200">
            <FileText className="size-4" />
            View report online
          </Button>
        </Link>
        <Button
          className="justify-start"
          disabled={generate.isPending}
          onClick={async () => { if (await readyToExport()) {setFresh(null);generate.mutate({ reportId }, { onSuccess: result => {setFresh({url:result.url,downloadUrl:result.downloadUrl});void galleryStatus.refetch();} });} }}
        >
          {generate.isPending ? <Spinner /> : <FileDown className="size-4" />}
          {generate.isPending?"Preparing PDF…":pdf.data?.url?"Regenerate PDF":"Generate PDF"}
        </Button>

        {fresh&&<div className="flex flex-wrap gap-2"><a className="underline text-sm" href={fresh.url} target="_blank" rel="noreferrer">Preview PDF</a><a className="underline text-sm" href={fresh.downloadUrl} target="_blank" rel="noreferrer">Download PDF</a></div>}
        {exportError&&<Button type="button" size="sm" variant="outline" onClick={()=>void retryFailed(reportId).then(()=>setExportError("Uploads retried. Generate the PDF once all photos are uploaded."))}>Retry photo uploads</Button>}
        {(checklist || pdf.data?.url || fresh) && (
          <>
            {!fresh && pdf.data?.url && <><a href={pdf.data.url} target="_blank" rel="noreferrer">
              <Button variant="outline" className="w-full justify-start border-ink-200">
                <Download className="size-4" />
                View / download
              </Button>
            </a>
            <p className="text-[12px] text-ink-500">
              Last generated {formatDate(pdf.data.generatedAt)}
            </p></>}
            <Button
              variant="ghost"
              className="justify-start"
              onClick={() => setShowEmail((v) => !v)}
            >
              <Mail className="size-4" />
              {clerkCopy?"Email clerk-signed copy":"Email PDF"}
            </Button>
          </>
        )}

        {showEmail && (
          <form
            className="flex flex-col gap-2 rounded-[10px] bg-brand-50 p-3"
            onSubmit={async (e) => {
              e.preventDefault();
              setSent(false);
              const recipients = to
                .split(/[,\s]+/)
                .map((s) => s.trim())
                .filter(Boolean);
              if (!recipients.length || recipients.length > 5) {
                setExportError("Enter between one and five recipient email addresses.");
                return;
              }
              if (!await readyToExport()) return;
              if(clerkCopy&&!window.confirm("Send a clerk-signed copy without tenant agreement?"))return;
              email.mutate({ reportId, to: recipients, message, subject:subject.trim()||undefined, mode:clerkCopy?"clerk_copy":"final" }, { onSuccess: () => {setSent(true);refreshDelivery();} });
            }}
          >
            <Field label="Recipients" hint="Separate several addresses with commas.">
              <Input
                required
                type="text"
                value={to}
                placeholder="tenant@example.com, landlord@example.com"
                onChange={(e) => setTo(e.target.value)}
              />
            </Field>
            <Field label="Subject"><Input value={subject} maxLength={200} placeholder="Default report subject" onChange={e=>setSubject(e.target.value)}/></Field>
            <Field label="Message"><Textarea value={message} maxLength={2000} onChange={e => setMessage(e.target.value)} /></Field>
            <ErrorNote error={email.error} />
            {sent && <p className="text-[13px] text-ok" role="status">Accepted by Resend for delivery.{email.data?.providerId ? " Reference: " + email.data.providerId : ""}</p>}
            <Button type="submit" size="sm" disabled={email.isPending}>
              {email.isPending ? <Spinner /> : <Mail className="size-4" />}
              Send
            </Button>
          </form>
        )}

        <ErrorNote error={exportError || generate.error} />
      </div>
    </Card>
  );
}

