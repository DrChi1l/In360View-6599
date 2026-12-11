import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera } from "lucide-react";
import { Button } from "./ui/button";
import { ErrorNote } from "./empty-state";
import { client } from "../lib/api";
import { initials } from "../lib/format";

async function squarePhoto(file: File) {
  if (!file.type.startsWith("image/") || file.size > 15 * 1024 * 1024) {
    throw new Error("Choose an image up to 15 MB.");
  }
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("This image couldn’t be opened. Try a JPEG or PNG.");
  });
  try {
    const side = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 320;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser couldn’t prepare the photo.");
    context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 320, 320);
    return canvas.toDataURL("image/png").split(",")[1];
  } finally {
    bitmap.close();
  }
}

export function ProfilePhoto({ userId, name, email }: { userId: string; name: string; email: string }) {
  const key = ["account-profile-photo", userId] as const;
  const cache = useQueryClient();
  const photo = useQuery({ queryKey: key, queryFn: () => client.account.profilePhoto(), retry: false });
  const input = useRef<HTMLInputElement>(null);
  const save = useMutation({
    mutationFn: async (file: File) => client.account.saveProfilePhoto({ png: await squarePhoto(file) }),
    onSuccess: (value) => cache.setQueryData(key, value),
  });
  const remove = useMutation({
    mutationFn: () => client.account.removeProfilePhoto(),
    onSuccess: (value) => cache.setQueryData(key, value),
  });
  const [shownBroken, setBroken] = useState<string>();
  const png = photo.data?.userId === userId ? photo.data.png : null;
  const busy = save.isPending || remove.isPending;

  return <div className="grid gap-3">
    <div className="flex items-center gap-3">
      <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-full bg-brand-800 font-semibold text-white">
        {png && shownBroken !== png
          ? <img className="size-full object-cover" alt="Your profile photo" src={"data:image/png;base64," + png} onError={() => setBroken(png)}/>
          : <span aria-hidden="true">{initials(name)}</span>}
      </span>
      <div className="min-w-0">
        <p className="truncate text-[16px] font-semibold text-ink-900">{name || "Unnamed user"}</p>
        <p className="truncate text-[13px] text-ink-500">{email}</p>
      </div>
    </div>
    <p className="text-sm text-ink-600">Your profile photo is visible only in your account. It won’t appear on reports or invoices.</p>
    <input ref={input} type="file" accept="image/*" hidden onChange={event => {
      const file = event.currentTarget.files?.[0];
      event.currentTarget.value = "";
      if (file) { remove.reset(); save.mutate(file); }
    }}/>
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" disabled={busy} onClick={() => input.current?.click()}>
        <Camera className="size-4" />{save.isPending ? "Saving photo…" : png ? "Change photo" : "Add profile photo"}
      </Button>
      {png && <Button type="button" variant="outline" disabled={busy} onClick={() => { save.reset(); remove.mutate(); }}>
        {remove.isPending ? "Removing…" : "Remove photo"}
      </Button>}
    </div>
    <ErrorNote error={save.error ?? remove.error ?? photo.error}/>
  </div>;
}
