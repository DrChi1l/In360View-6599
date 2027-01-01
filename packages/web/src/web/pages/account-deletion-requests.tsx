import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AppShell } from "../components/app-shell";
import { ErrorNote, Loading } from "../components/empty-state";
import { authClient } from "../lib/auth";
import { client } from "../lib/api";

export default function AccountDeletionRequests() {
  const session = authClient.useSession();
  const owner = session.data?.user.id;
  const [reviewed,setReviewed] = useState<string|null>(null);
  const [done,setDone] = useState(false);
  const query = useQuery({ queryKey: ["deletion-queue", owner], queryFn: () => client.accountDeletion.queue(), enabled: !!owner, gcTime: 0, retry: false });
  const prepareApple = useMutation({
    mutationFn: (id:string) => client.accountDeletion.prepareAppleRevocation({id,dataReviewed:true}),
    onSuccess: async () => { await query.refetch(); },
  });
  const complete = useMutation({
    mutationFn: (id: string) => client.accountDeletion.confirmCompletion({ id, dataReviewed: true }),
    onSuccess: async () => { setReviewed(null);setDone(true);await query.refetch(); },
  });
  return <AppShell title="Account deletion requests" subtitle="Private operator queue" back="/delete-account">
    {query.isPending ? <Loading/> : query.error ? <ErrorNote error={query.error}/> : <>
      <p className="mb-4 text-sm text-ink-700">Process personal data and billing first using the deletion checklist. For Apple sign-ins, try revocation before removing the sign-in account. If unavailable, the completion email includes manual instructions. Confirm only after removing the sign-in account. This sends a completion email; it does not delete any data.</p>
      {done&&<p role="status" className="mb-4 text-sm">Completion email accepted and request closed.</p>}
      <ErrorNote error={complete.error}/><ErrorNote error={prepareApple.error}/>
      {!query.data?.rows.length&&<p>No open deletion requests.</p>}
      <ul className="grid gap-4">
        {query.data?.rows.map(row=><li key={row.id} className="rounded-xl border border-ink-100 bg-white p-4">
          <p className="break-all font-semibold">{row.contactEmail}</p>
          <p className="text-xs">Requested {new Date(row.requestedAt).toLocaleDateString("en-GB")}</p>
          <p className="break-all text-xs">Account ID: {row.userId}</p>
          <p className="break-all text-xs">Request: {row.id}</p>
          <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={reviewed===row.id} onChange={e=>setReviewed(e.target.checked?row.id:null)}/>I verified that data and billing have been handled.</label>
          {row.appleRevocationStatus !== "none"&&<div className="mt-2 text-sm">
            <p>{row.appleRevocationStatus === "revoked" ? "Apple access revoked." : row.appleRevocationStatus === "manual_required" ? "Apple revocation could not be verified. Retry if available; otherwise the completion email gives manual instructions." : "Apple access revocation pending."}</p>
            {row.appleRevocationStatus!=="revoked"&&<button className="mt-2 rounded-lg border border-ink-300 px-4 py-2.5 font-semibold disabled:opacity-50" disabled={reviewed!==row.id||prepareApple.isPending} onClick={()=>prepareApple.mutate(row.id)}>Attempt Apple access revocation</button>}
          </div>}
          <button className="mt-2 rounded-lg bg-brand-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50" disabled={reviewed!==row.id||complete.isPending||prepareApple.isPending} onClick={()=>{setDone(false);complete.mutate(row.id);}}>Send completion confirmation</button>
        </li>)}
      </ul>
    </>}
  </AppShell>;
}
