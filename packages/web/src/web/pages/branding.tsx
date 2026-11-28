import { useEffect, useMemo, useState } from "react";
import { Check, ImagePlus, Save, Trash2 } from "lucide-react";
import { AppShell } from "../components/app-shell";
import { Button } from "../components/ui/button";
import { Card, Field, Input, SectionTitle, Textarea } from "../components/ui/field";
import { ErrorNote, Loading, Spinner } from "../components/empty-state";
import { useBranding, useSaveBranding } from "../lib/branding";
import { DEFAULT_COLOUR, DEFAULT_HEADING, parseColour, type Branding } from "../../api/lib/checklist";

/** Ready-made colours; any other can be typed as a code or picked. */
const SWATCHES = [DEFAULT_COLOUR, "#A32638", "#0B5394", "#0E7C5A", "#6A1B9A", "#B45309", "#C9A227", "#111111"];

/** A picked picture as a PNG (see-through areas kept), longest side at most 800 pixels. */
async function prepareLogo(file: File) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 800 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The picture could not be read."))), "image/png"),
  );
}

export default function BrandingPage() {
  const query = useBranding();
  return (
    <AppShell title="Report branding" subtitle="How your property inspection reports look" back="/account">
      {query.data ? (
        <BrandingForm saved={query.data.branding} logoUrl={query.data.logoUrl} />
      ) : query.error ? (
        <ErrorNote error={query.error} />
      ) : (
        <Loading />
      )}
    </AppShell>
  );
}

function BrandingForm({ saved, logoUrl }: { saved: Branding; logoUrl: string | null }) {
  const save = useSaveBranding();
  const [form, setForm] = useState<Branding>(saved);
  const [colourText, setColourText] = useState(saved.colour);
  const [logo, setLogo] = useState<Blob | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const newLogoUrl = useMemo(() => (logo ? URL.createObjectURL(logo) : null), [logo]);
  useEffect(() => () => void (newLogoUrl && URL.revokeObjectURL(newLogoUrl)), [newLogoUrl]);
  const shownLogo = newLogoUrl ?? (form.logoKey ? logoUrl : null);

  function patch(values: Partial<Branding>) {
    setDone(false);
    setForm((f) => ({ ...f, ...values }));
  }
  function pickColour(value: string) {
    setColourText(value);
    const colour = parseColour(value);
    if (colour) patch({ colour });
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!parseColour(colourText)) return;
        setDone(false);
        save.mutate(
          { branding: form, logo },
          {
            onSuccess: (next) => {
              setForm(next);
              setLogo(null);
              setDone(true);
            },
          },
        );
      }}
    >
      <Preview branding={form} logoUrl={shownLogo} />

      <Card className="flex flex-col gap-3 p-4">
        <SectionTitle className="text-[15px]">Logo</SectionTitle>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-[10px] border border-ink-200 px-4 text-[13px] font-medium text-ink-900 hover:border-brand-500">
            <ImagePlus className="size-4" />
            Choose picture
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              aria-label="Choose a logo picture"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                setLogoError(null);
                setDone(false);
                prepareLogo(file).then(setLogo, () => setLogoError("Choose a PNG, JPEG or WebP picture."));
              }}
            />
          </label>
          {shownLogo && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-danger hover:bg-danger-soft"
              onClick={() => {
                setLogo(null);
                patch({ logoKey: null });
              }}
            >
              <Trash2 className="size-4" />
              Remove logo
            </Button>
          )}
        </div>
        <ErrorNote error={logoError} />
        <p className="text-[12px] text-ink-500">
          Without a logo, your company name is printed in a block of your colour. A logo with a see-through
          background looks best.
        </p>
      </Card>

      <Card className="flex flex-col gap-3 p-4">
        <Field label="Company name">
          <Input value={form.companyName} maxLength={120} onChange={(e) => patch({ companyName: e.target.value })} />
        </Field>
        <Field label="Report title">
          <Input
            value={form.heading}
            maxLength={80}
            placeholder={DEFAULT_HEADING}
            onChange={(e) => patch({ heading: e.target.value })}
          />
        </Field>
        <Field label="Footer" hint="Address, phone, email, website. Printed on every page.">
          <Textarea value={form.footer} maxLength={250} onChange={(e) => patch({ footer: e.target.value })} />
        </Field>
      </Card>

      <Card className="flex flex-col gap-3 p-4">
        <SectionTitle className="text-[15px]">Colour</SectionTitle>
        <div className="flex flex-wrap gap-2.5">
          {SWATCHES.map((swatch) => (
            <button
              key={swatch}
              type="button"
              aria-label={`Colour ${swatch}`}
              aria-pressed={form.colour === swatch}
              onClick={() => pickColour(swatch)}
              className="grid size-11 place-items-center rounded-full text-white"
              style={{ background: swatch }}
            >
              {form.colour === swatch && <Check className="size-5" />}
            </button>
          ))}
          <input
            type="color"
            aria-label="Pick another colour"
            value={form.colour.toLowerCase()}
            onChange={(e) => pickColour(e.target.value.toUpperCase())}
            className="size-11 cursor-pointer rounded-full border border-ink-200 bg-white p-1"
          />
        </div>
        <Field
          label="Colour code"
          error={parseColour(colourText) ? null : "Six characters, for example #A32638."}
        >
          <Input value={colourText} maxLength={7} onChange={(e) => pickColour(e.target.value)} />
        </Field>
      </Card>

      <ErrorNote error={save.error} />
      <div className="flex items-center gap-3 pb-2">
        <Button type="submit" size="lg" disabled={save.isPending}>
          {save.isPending ? <Spinner /> : <Save className="size-4" />}
          Save branding
        </Button>
        {done && <span className="text-[13px] font-medium text-ok">Saved</span>}
      </div>
    </form>
  );
}

/** A small picture of the first page, updated as the person types. */
function Preview({ branding, logoUrl }: { branding: Branding; logoUrl: string | null }) {
  const company = branding.companyName.trim();
  return (
    <Card className="p-5 text-black">
      <div className="flex h-14 justify-end">
        {logoUrl || !company ? (
          <img
            src={logoUrl ?? "/images/logo-wordmark.png"}
            alt="Report logo"
            className="h-full max-w-[180px] object-contain object-right-top"
          />
        ) : (
          <span
            className="self-start px-4 py-2.5 text-[15px] font-bold"
            style={{ background: branding.colour, color: readableOn(branding.colour) }}
          >
            {company}
          </span>
        )}
      </div>
      <p
        className="mt-3 text-center text-[17px] font-bold underline underline-offset-4"
        style={{ textDecorationColor: branding.colour }}
      >
        {branding.heading.trim() || DEFAULT_HEADING}
      </p>
      <p className="mt-3 inline-block border-b-2 text-[12px] font-bold" style={{ borderColor: branding.colour }}>
        1. SAFETY & SECURITY
      </p>
      <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[12px]">
        Smoke Alarms Working:
        <span className="grid size-3.5 place-items-center" style={{ background: branding.colour }}>
          <Check className="size-3" style={{ color: readableOn(branding.colour) }} />
        </span>
        <strong>Satisfactory</strong>
      </p>
      <p
        className="mt-4 whitespace-pre-line border-t-2 pt-1.5 text-[10px] text-ink-500"
        style={{ borderColor: branding.colour }}
      >
        {[company, branding.footer.trim()].filter(Boolean).join("\n") || " "}
      </p>
    </Card>
  );
}

function readableOn(hex: string) {
  const n = Number.parseInt(hex.slice(1), 16);
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 160 ? "#000000" : "#FFFFFF";
}
