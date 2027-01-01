import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { client } from "../lib/api";
import { authClient } from "../lib/auth";
import { Logo } from "../components/logo";
import { PublicHomeLink } from "../components/public-home-link";
import { ErrorNote, Loading } from "../components/empty-state";
import { deletionNotice, deletionRetention, deletionTiming, appleDeletionNotice, appleManualRevocationUrl } from "../../shared/account-deletion";

const button = "min-h-11 rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50";
const field = "mt-1 block w-full rounded-lg border border-ink-200 px-3 py-2.5";

export default function AccountDeletion() {
  const session = authClient.useSession();
  const owner = session.data?.user.id;
  const query = useQuery({ queryKey: ["account-deletion", owner], queryFn: () => client.accountDeletion.status(), enabled: !!owner, retry: false, gcTime: 0 });
  const [confirmation, setConfirmation] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  useEffect(() => { setConfirmation(""); }, [owner]);
  const signIn = useMutation({
    mutationFn: async () => {
      const result = await authClient.signIn.email({ email: email.trim(), password });
      if (result.error) throw new Error(result.error.message);
    },
    onSettled: () => setPassword(""),
  });
  const request = useMutation({
    mutationFn: () => client.accountDeletion.request({ confirmation: "DELETE" }),
    onSuccess: async () => { setConfirmation(""); await query.refetch(); },
  });
  return <div className="min-h-screen bg-canvas">
    <header className="border-b border-ink-100 bg-white p-5"><div className="mx-auto max-w-xl"><PublicHomeLink><Logo size={26}/></PublicHomeLink></div></header>
    <main className="mx-auto max-w-xl px-5 py-10">
      <h1 className="text-3xl font-bold text-brand-900">Delete your In360View account</h1>
      <p className="mt-3 text-sm text-ink-700">You can request deletion here without downloading the app.</p>
      <div className="mt-5 space-y-3 text-sm leading-relaxed text-ink-700"><p>{deletionNotice}</p><p>{deletionRetention}</p><p>{deletionTiming}</p><p>{appleDeletionNotice} <a className="underline" href={appleManualRevocationUrl} rel="noreferrer" target="_blank">Manage Sign in with Apple access</a>.</p></div>
      <section className="mt-6 space-y-4 rounded-xl border border-ink-100 bg-white p-5">
        {session.isPending || (owner && query.isPending) ? <Loading label="Checking account…"/> : !owner ?
          <form className="space-y-4" onSubmit={e=>{e.preventDefault();signIn.mutate();}}>
            <h2 className="font-semibold">Sign in to verify your account</h2>
            <label className="block text-sm font-medium">Account email<input required className={field} type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)}/></label>
            <label className="block text-sm font-medium">Password<input required className={field} type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label>
            <ErrorNote error={signIn.error}/>
            <button className={button+" bg-brand-800"} disabled={signIn.isPending}>Sign in</button>
            <Link className="ml-4 text-sm underline" href="/forgot-password">Can’t sign in?</Link>
          </form>
          : query.error ? <><ErrorNote error={query.error}/><button type="button" className="underline" onClick={()=>void query.refetch()}>Try again</button></>
          : query.data?.request ? <div className="space-y-2" role="status">
              <h2 className="font-semibold">Deletion requested</h2><p className="text-sm break-all">Reference: {query.data.request.id}</p><p className="text-sm">{deletionTiming}</p>
            </div>
          : !query.data?.available ? <p role="status" className="text-sm">Requests are temporarily unavailable. Please try again later.</p>
          : <form className="space-y-4" onSubmit={e=>{e.preventDefault();if(confirmation==="DELETE"&&!request.isPending)request.mutate();}}>
              <p className="text-sm break-all">Signed in as {session.data?.user.email}</p>
              <label className="block text-sm font-medium">Type DELETE to confirm<input className={field} value={confirmation} onChange={e=>setConfirmation(e.target.value)} autoComplete="off" spellCheck={false} /></label>
              <ErrorNote error={request.error}/>
              <button className={button+" bg-red-700"} disabled={confirmation!=="DELETE"||request.isPending}>{request.isPending?"Submitting…":"Request account deletion"}</button>
            </form>}
      </section>
      <nav className="mt-4 flex flex-wrap gap-4 text-sm underline"><Link href="/privacy">Privacy notice</Link>{owner&&<Link href="/account">Back to account</Link>}{query.data?.canProcess&&<Link href="/account/deletion-requests">Review deletion requests</Link>}</nav>
    </main>
  </div>;
}
