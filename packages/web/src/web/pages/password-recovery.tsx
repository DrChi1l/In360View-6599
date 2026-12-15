import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "../components/ui/button";
import { Field, Input } from "../components/ui/field";
import { openPasswordReset, requestPasswordReset } from "../lib/password-recovery";

const linkClass = "font-medium text-brand-800 underline underline-offset-4";

export default function PasswordRecovery({ mode }: { mode: "request" | "reset" }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [status, setStatus] = useState<"checking" | "ready" | "invalid" | "sent" | "done">(mode === "reset" ? "checking" : "ready");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const exchange = useRef<ReturnType<typeof openPasswordReset> | undefined>(undefined);
  const updatePassword = useRef<Awaited<ReturnType<typeof openPasswordReset>>>(null);
  useEffect(() => {
    if (mode !== "reset") return;
    let active = true;
    exchange.current ??= openPasswordReset();
    void exchange.current.then((update) => {
      if (!active) return;
      updatePassword.current = update;
      setStatus(update ? "ready" : "invalid");
    }).catch(() => { if (active) setStatus("invalid"); });
    return () => { active = false; };
  }, [mode]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || status !== "ready") return;
    if (mode === "reset" && password !== confirmation) {
      setError("The passwords don’t match.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (mode === "request") {
        await requestPasswordReset(email);
        setStatus("sent");
      } else if (updatePassword.current) {
        const problem = await updatePassword.current(password);
        if (problem) setError(problem);
        else {
          updatePassword.current = null;
          setPassword("");
          setConfirmation("");
          setStatus("done");
        }
      }
    } catch {
      setError("We couldn’t complete your request. Please try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-[100svh] place-items-center bg-brand-50 px-4 py-10">
      <section className="w-full max-w-md rounded-2xl border border-ink-200 bg-white p-6 shadow-sm sm:p-9">
        <a className={linkClass} href="/welcome">In360View</a>
        <h1 className="mt-4 text-3xl font-semibold text-ink-900">{mode === "request" ? "Reset your password" : "Choose a new password"}</h1>
        {status === "checking" && <p className="mt-4 text-ink-700" role="status">Checking your reset link…</p>}
        {status === "invalid" && <p className="mt-4 text-ink-700" role="status">This link is invalid, expired or was opened in a different browser. <a className={linkClass} href="/forgot-password">Request a new link</a>.</p>}
        {status === "sent" && <p className="mt-4 text-ink-700" role="status">If an account exists for that email, you’ll receive a reset link. Check your junk folder if it doesn’t arrive. Open the link in the same browser you used here.</p>}
        {status === "done" && <p className="mt-4 text-ink-700" role="status">Your password has been updated. You can now sign in with your new password.</p>}
        {status === "ready" && <form className="mt-5 grid gap-4" onSubmit={submit}>
          {mode === "request" ? <>
            <p className="text-sm text-ink-700">Enter your workspace email address. You’ll need to open the reset link in this browser.</p>
            <Field label="Email" htmlFor="recovery-email"><Input id="recovery-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></Field>
          </> : <>
            <Field label="New password" htmlFor="recovery-password" hint="Use at least 8 characters."><Input id="recovery-password" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} /></Field>
            <Field label="Confirm new password" htmlFor="recovery-confirmation"><Input id="recovery-confirmation" type="password" autoComplete="new-password" required minLength={8} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></Field>
          </>}
          {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
          <Button type="submit" disabled={busy}>{busy ? "Please wait…" : mode === "request" ? "Send reset link" : "Save new password"}</Button>
        </form>}
        <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm"><a className={linkClass} href="/sign-in">Back to sign in</a><a className={linkClass} href="/help">Get help</a></div>
      </section>
    </main>
  );
}

