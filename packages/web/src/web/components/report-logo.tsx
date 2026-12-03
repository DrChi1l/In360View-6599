import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { orpc } from "../lib/api";
import { Card, SectionTitle } from "./ui/field";
import { ErrorNote } from "./empty-state";

export function ReportLogo({
  reportId,
  currentUrl,
  onBusy,
  accountScope,
}: {
  reportId?: string;
  currentUrl?: string | null;
  onBusy?: (busy: boolean) => void;
  accountScope?: "all" | "mid_term";
}) {
  const cache = useQueryClient();
  const logo = useMutation(
    orpc.account.saveLogo.mutationOptions({
      onSuccess: () => {
        void cache.invalidateQueries({ queryKey: orpc.account.key() });
        void cache.invalidateQueries({ queryKey: orpc.reports.key() });
        void cache.invalidateQueries({ queryKey: orpc.documents.key() });
        void cache.invalidateQueries({ queryKey: orpc.invoices.key() });
        if (reportId)
          void cache.invalidateQueries({
            queryKey: orpc.reports.get.key({ input: { id: reportId } }),
          });
      },
    }),
  );
  const [logoError, setLogoError] = useState("");
  const [uploading, setUploading] = useState(false);
  return (
    <Card className="flex flex-col gap-3 p-4">
      <SectionTitle>{accountScope ? "Document branding" : "Mid-Term report logo"}</SectionTitle>
      <img
        className="h-16 max-w-52 object-contain object-left"
        src={(reportId ? currentUrl : logo.data?.url ?? currentUrl) ?? "/images/logo-wordmark.png"}
        alt={logo.data?.url || currentUrl ? "Saved document logo" : "Default In360View logo"}
      />
      <p className="text-sm text-ink-600">{accountScope === "all"
        ? "Upload your company logo for new inspection reports and invoices you issue (where permitted). Without an uploaded logo, In360View is used. Custom branding is currently free."
        : accountScope === "mid_term"
          ? "Your uploaded logo is available for the mid-term inspections you create. Without an uploaded logo, In360View is used. Custom branding is currently free."
          : "Choose a PNG or JPEG for the cover and footer of this mid-term PDF. This changes this report only."}</p>
      <label className="inline-flex cursor-pointer items-center self-start rounded-lg bg-brand-800 px-4 py-2 text-sm font-medium text-white focus-within:ring-2">
        Upload logo
        <input
          className="sr-only"
          type="file"
          accept="image/png,image/jpeg"
          disabled={uploading}
          onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            if (!["image/png", "image/jpeg"].includes(file.type) || file.size > 10 * 1024 * 1024) {
              setLogoError("Choose a PNG or JPEG image up to 10 MB.");
              return;
            }
            setUploading(true);
            onBusy?.(true);
            setLogoError("");
            try {
              const bitmap = await createImageBitmap(file);
              const scale = Math.min(1, 640 / Math.max(bitmap.width, bitmap.height));
              const canvas = document.createElement("canvas");
              canvas.width = Math.max(1, Math.round(bitmap.width * scale));
              canvas.height = Math.max(1, Math.round(bitmap.height * scale));
              const ctx = canvas.getContext("2d");
              if (!ctx) throw new Error("Unable to read the image.");
              ctx.fillStyle = "white";
              ctx.fillRect(0, 0, canvas.width, canvas.height);
              ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
              bitmap.close();
              await logo.mutateAsync({
                reportId,
                png: canvas.toDataURL("image/png").split(",")[1],
              });
            } catch (error) {
              setLogoError(error instanceof Error ? error.message : "Logo upload failed.");
            } finally {
              setUploading(false);
              onBusy?.(false);
            }
          }}
        />
      </label>
      {uploading && <p>Saving logo…</p>}
      <ErrorNote error={logoError} />
    </Card>
  );
}
