import { useQuery } from "@tanstack/react-query";
import { FileDown } from "lucide-react";

type Shared = { label: string | null; expiresAt: string; documents: { title: string; kindLabel: string; status: string; daysLeft: number | null; expiryDate: string | null; issueDate: string | null; property: string | null; url: string }[] };

/** Public page opened from a landlord's share link. No sign-in; the token is the access. */
export default function SharedCompliance({ token }: { token: string }) {
  const q = useQuery({
    queryKey: ["shared-compliance", token],
    retry: false,
    queryFn: async (): Promise<Shared> => {
      const res = await fetch(`/api/compliance-share/${encodeURIComponent(token)}`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "This link is not valid.");
      return body;
    },
  });
  return (
    <main className="mx-auto max-w-xl p-4">
      <h1 className="mb-1 text-xl font-semibold text-ink-900">Property certificates</h1>
      {q.isLoading && <p className="text-ink-500">Loading…</p>}
      {q.error && <p className="text-danger">{(q.error as Error).message}</p>}
      {q.data && (
        <>
          <p className="mb-4 text-[13px] text-ink-500">{q.data.label ? `Shared for: ${q.data.label}. ` : ""}Link valid until {new Date(q.data.expiresAt).toLocaleDateString("en-GB")}.</p>
          <ul className="space-y-2">
            {q.data.documents.map((d) => (
              <li key={d.url} className="flex items-center gap-3 rounded-[10px] border border-ink-200 bg-white p-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-medium">{d.title}</p>
                  <p className="text-[12px] text-ink-500">{d.property ?? ""}{d.expiryDate ? ` · expires ${d.expiryDate}` : ""}{d.status === "expired" ? " (expired)" : ""}</p>
                </div>
                <a className="rounded-[10px] border border-ink-200 p-2" href={d.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${d.title}`}><FileDown className="size-4" /></a>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
