import { midTermOnlyRole } from "../../api/lib/domain";
import { Link, useSearch } from "wouter";
import { ukPostcode } from "../../api/lib/uk-postcode";
import { useQuery } from "@tanstack/react-query";
import { orpc } from "../lib/api";
import { useMe } from "../queries/account";
import { MidTermBranding, type MidTermLogoMode } from "../components/mid-term-branding";
import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { ArrowRight, Check, LogIn, LogOut, Minus, Plus, RotateCw } from "lucide-react";
import { AppShell } from "../components/app-shell";
import { Button } from "../components/ui/button";
import { Card, Field, Input, Select, SectionTitle } from "../components/ui/field";
import { ErrorNote, Loading, Spinner } from "../components/empty-state";
import { prepareImage } from "../lib/images";
import { useProperty } from "../queries/properties";
import { useBaseCandidates, useCreateReport } from "../queries/reports";
import { formatDate, formatDateInput, shortAddress } from "../lib/format";
import {
  REPORT_TYPE_LABELS,
  ROOM_TEMPLATES,
  suggestedRooms,
  type ReportType,
} from "../../api/lib/domain";

const TYPE_META: Record<ReportType, { icon: typeof LogIn; blurb: string }> = {
  inventory_only: { icon: LogIn, blurb: "A full property inventory and schedule of condition without a tenant check-in." },
  check_in: { icon: LogIn, blurb: "A full inventory at the start of the tenancy." },
  check_out: { icon: LogOut, blurb: "Compare the property against an earlier inventory or check-in." },
  mid_term: { icon: RotateCw, blurb: "A periodic visit part-way through the tenancy." },
};

type Draft = { type: string; name: string };

export default function NewReport({ propertyId: initialId, midTermOnly = false }: { propertyId?: string; midTermOnly?: boolean }) {
  const [, navigate] = useLocation();
  const search = useSearch();
  const [selected, setSelected] = useState(()=>new URLSearchParams(search).get("property")??"");
  const [postcode,setPostcode]=useState("");
  const normalizedPostcode=ukPostcode(postcode);
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoMode, setLogoMode] = useState<MidTermLogoMode>("saved");
  const [logoPng, setLogoPng] = useState("");
  const me = useMe();
  const choices = useQuery(orpc.reports.midTermProperties.queryOptions({ enabled: midTermOnly }));
  const propertyId = midTermOnly ? choices.data?.find(row=>row.id===selected)?.id : initialId;
  const property = useProperty(initialId);
  const candidates = useBaseCandidates(initialId);
  const create = useCreateReport();

  const [type, setType] = useState<ReportType>(midTermOnly ? "mid_term" : "check_in");
  const restricted = midTermOnlyRole(me.data?.role);
  const [baseReportId, setBaseReportId] = useState<string | null>(null);
  const [date, setDate] = useState(formatDateInput(new Date()));
  const [tenantPresent, setTenantPresent] = useState(false);
  const [cover, setCover] = useState("");
  const [coverBusy, setCoverBusy] = useState(false);
  const [coverError, setCoverError] = useState("");
  async function chooseCover(file: File) {
    setCoverBusy(true);
    setCoverError("");
    setCover("");
    try {
      const { full } = await prepareImage(file);
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("The image could not be read."));
        reader.readAsDataURL(full);
      });
      if (dataUrl.length > 3_000_000) throw new Error("Choose a smaller photo.");
      setCover(dataUrl);
    } catch (error) {
      setCoverError(error instanceof Error ? error.message : "Choose another property photo.");
    } finally {
      setCoverBusy(false);
    }
  }
  const [rooms, setRooms] = useState<Draft[]>([]);

  const suggested = useMemo(() => {
    const p = property.data?.property;
    if (!p) return [];
    return suggestedRooms({ bedrooms: p.bedrooms, bathrooms: p.bathrooms, otherRooms: p.otherRooms });
  }, [property.data?.property]);

  useEffect(() => {
    if (suggested.length) setRooms(suggested);
  }, [suggested]);

  useEffect(() => {
    if (type !== "check_out") setBaseReportId(null);
    else if (!baseReportId && candidates.data?.length) setBaseReportId(candidates.data[0]!.id);
  }, [type, candidates.data, baseReportId]);

  useEffect(() => {
    if (midTermOnly || (me.data && restricted)) setType("mid_term");
  }, [restricted, midTermOnly, me.data]);

  if (me.isPending || (midTermOnly ? choices.isLoading : property.isLoading)) {
    return (
      <AppShell title="New inspection" back={`/properties/${propertyId}`}>
        <Loading />
      </AppShell>
    );
  }
  if (!me.data || (midTermOnly ? choices.error : !property.data)) {
    return (
      <AppShell title="New inspection" back="/properties">
        <ErrorNote error={me.error ?? choices.error ?? property.error ?? new Error("Property or account not found.")} />
      </AppShell>
    );
  }

  const copyingStructure = type === "check_out" && Boolean(baseReportId);
  const brandingIncomplete = type === "mid_term" && (logoBusy || (logoMode === "custom" && !logoPng));

  function addRoom(templateType: string) {
    const template = ROOM_TEMPLATES.find((t) => t.type === templateType);
    if (!template) return;
    const sameType = rooms.filter((r) => r.type === templateType).length;
    setRooms((list) => [
      ...list,
      { type: templateType, name: sameType ? `${template.name} ${sameType + 1}` : template.name },
    ]);
  }

  return (
    <AppShell
      title={midTermOnly ? "Create Mid-Term Inspection" : "New inspection"}
      subtitle={midTermOnly ? undefined : shortAddress(property.data?.property)}
      back={midTermOnly ? "/" : `/properties/${propertyId}`}
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!propertyId || (restricted && type !== "mid_term") || (type === "mid_term" && coverBusy) || brandingIncomplete) return;
          create.mutate(
            {
              propertyId,
              coverJpeg: type === "mid_term" && cover ? cover.split(",")[1] : undefined,
              logoMode: type === "mid_term" ? logoMode : undefined,
              logoPng: type === "mid_term" && logoMode === "custom" ? logoPng : undefined,
              type,
              baseReportId: type === "check_out" ? baseReportId : null,
              inspectionDate: date ? new Date(`${date}T09:00:00`).getTime() : undefined,
              tenantPresent,
              rooms: type === "mid_term" || copyingStructure ? undefined : rooms.filter((r) => r.name.trim()),
            },
            { onSuccess: (row) => row && navigate(`/reports/${row.id}`) },
          );
        }}
      >
        {midTermOnly ? (
          <Card className="space-y-2 p-4">
            <Field label="Find a saved property by UK postcode" htmlFor="report-postcode">
              <Input id="report-postcode" value={postcode} autoCapitalize="characters" className="uppercase" maxLength={12}
                onChange={e=>{setPostcode(e.target.value.toUpperCase());setSelected("");}}/>
            </Field>
            <Field label="Property">
              <Select required value={selected} onChange={event => setSelected(event.target.value)}>
                <option value="">Choose a property</option>
                {choices.data?.filter(p=>!normalizedPostcode||ukPostcode(p.postcode)===normalizedPostcode).map(p => <option key={p.id} value={p.id}>{p.addressLine1}, {p.postcode}</option>)}
              </Select>
            </Field>
            <Link href={`/properties/new?next=mid-term${normalizedPostcode?"&postcode="+encodeURIComponent(normalizedPostcode):""}`} className="text-sm underline">Add a property</Link>
          </Card>
        ) : <Card className="p-4">
          <SectionTitle className="mb-3 text-[15px]">Inspection type</SectionTitle>
          <div className="grid gap-2 sm:grid-cols-3">
            {(Object.keys(TYPE_META) as ReportType[]).filter(key => !restricted || key === "mid_term").map((key) => {
              const meta = TYPE_META[key];
              const active = type === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setType(key)}
                  className={
                    "flex flex-col gap-1.5 rounded-[12px] border p-3 text-left transition-colors " +
                    (active
                      ? "border-brand-800 bg-brand-50 ring-1 ring-brand-800"
                      : "border-ink-200 hover:border-brand-500")
                  }
                >
                  <span className="flex items-center gap-2">
                    <meta.icon className={active ? "size-4.5 text-brand-800" : "size-4.5 text-ink-500"} />
                    <span className="text-[14px] font-semibold text-ink-900">{REPORT_TYPE_LABELS[key]}</span>
                    {active && <Check className="ml-auto size-4 text-brand-800" />}
                  </span>
                  <span className="text-[12px] leading-snug text-ink-500">{meta.blurb}</span>
                </button>
              );
            })}
          </div>
        </Card>}

        {type === "mid_term" && <MidTermBranding savedUrl={me.data?.logoUrl} mode={logoMode} png={logoPng} onChange={(mode,png)=>{setLogoMode(mode);setLogoPng(png);}} onBusy={setLogoBusy} disabled={create.isPending} />}
        {type === "mid_term" && (
          <Card className="space-y-2 p-4">
            <Field label="Property photo for this report" hint="Choose a front photo for the PDF. Leave blank to use the property's saved photo.">
              <Input type="file" accept="image/*,.heic,.heif,.heics,.heifs" disabled={coverBusy || create.isPending} onChange={event => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void chooseCover(file);
              }} />
            </Field>
            {coverBusy && <p role="status">Preparing photo…</p>}
            {cover && <><img src={cover} alt="Selected property front" className="h-24 max-w-full rounded object-contain" />
              <Button type="button" variant="ghost" onClick={() => setCover("")}>Remove photo</Button></>}
            <ErrorNote error={coverError} />
          </Card>
        )}

        {type === "check_out" && (
          <Card className="p-4">
            <SectionTitle className="mb-1 text-[15px]">Compare against</SectionTitle>
            <p className="mb-3 text-[12px] text-ink-500">
              The check-out copies the rooms and items of this report, so every line can be compared.
            </p>
            {candidates.isLoading ? (
              <Loading label="Finding earlier reports…" className="py-6" />
            ) : !candidates.data?.length ? (
              <p className="rounded-[10px] bg-warn-soft px-3 py-2 text-[13px] text-warn">
                There is no baseline inventory on this property yet. The check-out will be built from the room templates
                instead.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {candidates.data.map((row) => {
                  const active = baseReportId === row.id;
                  return (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => setBaseReportId(active ? null : row.id)}
                      className={
                        "flex items-center gap-3 rounded-[10px] border p-3 text-left transition-colors " +
                        (active ? "border-brand-800 bg-brand-50" : "border-ink-200 hover:border-brand-500")
                      }
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-medium text-ink-900">
                          {REPORT_TYPE_LABELS[row.type as ReportType] ?? row.type} ·{" "}
                          {row.reference ?? row.id}
                        </p>
                        <p className="text-[12px] text-ink-500">{formatDate(row.inspectionDate)}</p>
                      </div>
                      {active && <Check className="size-4 shrink-0 text-brand-800" />}
                    </button>
                  );
                })}
              </div>
            )}
          </Card>
        )}

        <Card className="p-4">
          <SectionTitle className="mb-3 text-[15px]">Visit</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Inspection date">
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Field label="Tenant">
              <label className="flex h-11 items-center gap-2.5 rounded-[10px] border border-ink-200 px-3">
                <input
                  type="checkbox"
                  aria-label="Tenant present at the inspection"
                  checked={tenantPresent}
                  onChange={(e) => setTenantPresent(e.target.checked)}
                  className="size-4 accent-brand-800"
                />
                <span className="text-[14px] text-ink-700">Tenant present at the inspection</span>
              </label>
            </Field>
          </div>
        </Card>

        {type !== "mid_term" && !copyingStructure && (
          <Card className="p-4">
            <SectionTitle className="mb-1 text-[15px]">Rooms</SectionTitle>
            <p className="mb-3 text-[12px] text-ink-500">
              Proposed from the property details. Each room is created with its standard item list — you can
              add or remove rooms later too.
            </p>
            <div className="flex flex-col gap-2">
              {rooms.map((room, index) => (
                <div key={`${room.type}-${index}`} className="flex items-center gap-2">
                  <Input
                    value={room.name}
                    onChange={(e) =>
                      setRooms((list) =>
                        list.map((r, i) => (i === index ? { ...r, name: e.target.value } : r)),
                      )
                    }
                    className="h-10"
                  />
                  <button
                    type="button"
                    aria-label={`Remove ${room.name}`}
                    onClick={() => setRooms((list) => list.filter((_, i) => i !== index))}
                    className="grid size-10 shrink-0 place-items-center rounded-[10px] text-ink-500 hover:bg-danger-soft hover:text-danger"
                  >
                    <Minus className="size-4" />
                  </button>
                </div>
              ))}
              {rooms.length === 0 && <p className="text-[13px] text-ink-500">No rooms yet — add one below.</p>}
            </div>

            <div className="mt-3 border-t border-ink-100 pt-3">
              <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-ink-500">
                Add a room
              </p>
              <div className="flex flex-wrap gap-1.5">
                {ROOM_TEMPLATES.map((template) => (
                  <button
                    key={template.type}
                    type="button"
                    onClick={() => addRoom(template.type)}
                    className="inline-flex items-center gap-1 rounded-full border border-ink-200 px-3 py-1.5 text-[12px] font-medium text-ink-700 hover:border-brand-500 hover:text-brand-800"
                  >
                    <Plus className="size-3.5" />
                    {template.name}
                  </button>
                ))}
              </div>
            </div>
          </Card>
        )}

        <ErrorNote error={create.error} />

        <div className="flex justify-end gap-2 pb-2">
          <Button type="submit" size="lg" disabled={!propertyId || create.isPending || (restricted && type !== "mid_term") || (type === "mid_term" && coverBusy) || brandingIncomplete}>
            {create.isPending ? <Spinner /> : <ArrowRight className="size-4" />}
            Start inspection
          </Button>
        </div>
      </form>
    </AppShell>
  );
}
