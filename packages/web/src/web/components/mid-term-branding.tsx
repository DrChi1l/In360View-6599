import { useState } from "react";
import { Card, SectionTitle } from "./ui/field";
import { ErrorNote } from "./empty-state";

export type MidTermLogoMode = "saved" | "default" | "custom";
type Props = { savedUrl?: string | null; mode: MidTermLogoMode; png: string; onChange: (mode: MidTermLogoMode, png: string) => void; onBusy: (busy: boolean) => void; disabled?: boolean };
export function MidTermBranding({ savedUrl, mode, png, onChange, onBusy, disabled }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const url = mode === "custom" ? (png ? "data:image/png;base64," + png : null) : mode === "saved" ? savedUrl ?? "/images/logo-wordmark.png" : "/images/logo-wordmark.png";
  return <Card className="space-y-3 p-4">
    <SectionTitle>Which logo should appear on this mid-term report?</SectionTitle>
    <p className="text-sm text-ink-700">Choose your saved company logo, the In360View logo, or upload a different logo for this report only. Custom branding is currently free.</p>
    <fieldset disabled={busy || disabled} className="space-y-2">
      {([["saved", savedUrl ? "Use my saved account logo" : "Use account branding (In360View if none saved)"], ["default","Use In360View logo"], ["custom","Upload a different logo for this report"]] as const).map(([value,label]) => <label key={value} className="flex items-center gap-2 rounded-lg border border-ink-200 p-3 text-sm">
        <input type="radio" name="mid-term-logo" checked={mode===value} onChange={()=>{setError("");onChange(value,"");}} className="accent-brand-800"/>{label}
      </label>)}
      {mode==="custom" && <label className="block text-sm font-medium">Choose PNG or JPEG (up to 10 MB)
        <input className="mt-2 block w-full text-sm" type="file" accept="image/png,image/jpeg" onChange={async e=>{
          const file=e.target.files?.[0];e.target.value="";
          if(!file)return;
          setError("");onChange("custom","");setBusy(true);onBusy(true);
          try {
            if(!["image/png","image/jpeg"].includes(file.type)||file.size>10*1024*1024)throw new Error("Choose a PNG or JPEG up to 10 MB.");
            const bitmap=await createImageBitmap(file);
            try {
              const scale=Math.min(1,512/Math.max(bitmap.width,bitmap.height));
              const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
              const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Unable to read the image.");
              ctx.fillStyle="white";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
              const data=canvas.toDataURL("image/png").split(",")[1];
              if(!data||data.length>1_200_000)throw new Error("Choose a simpler or smaller logo.");
              onChange("custom",data);
            } finally { bitmap.close(); }
          } catch(err){setError(err instanceof Error?err.message:"Logo could not be read.");}
          finally{setBusy(false);onBusy(false);}
        }}/>
      </label>}
    </fieldset>
    {url && <img src={url} alt="Selected report logo" className="h-16 max-w-52 object-contain object-left"/>}
    {busy && <p role="status">Preparing logo…</p>}
    <ErrorNote error={error}/>
    <p className="text-xs text-ink-500">This selection does not replace the logo saved in Account. Your report keeps its selected branding.</p>
  </Card>;
}
