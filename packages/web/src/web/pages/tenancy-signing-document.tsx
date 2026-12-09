import type { AgreementSnapshot } from "../../shared/tenancy-signing";
export type SigningDate = string | Date | null;
export function SigningDocument({ snapshot, hash, completedAt, ownerSignature, signatures }:{
  snapshot:AgreementSnapshot; hash:string; completedAt?:SigningDate; ownerSignature?:string|null;
  signatures?:{name:string|null;signedAt:SigningDate}[];
}) {
  return <article className="iv-agreement-doc" aria-label="Fixed tenancy agreement">
    <p className="iv-doc-label">In360View · {snapshot.version}</p>
    <h2>{snapshot.title}</h2>
    <p className="iv-draft">{completedAt ? "Signed by all parties" : "Fixed copy for review and signing. Not fully signed."}</p>
    <p>{snapshot.introduction}</p>
    <dl>{snapshot.rows.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <p>{snapshot.platform}</p>
    {snapshot.sections.map(section=><section key={section.title}><h3>{section.title}</h3>{section.paragraphs.map((p,i)=><p key={i}>{p}</p>)}</section>)}
    <h3>Version reference</h3><p className="break-all text-xs">{hash}</p>
    {completedAt && <section><h3>Electronic signatures</h3>
      <p>{snapshot.consent}</p>
      {signatures?.map((s,i)=><p key={i}>Tenant: {s.name} — {s.signedAt && new Date(s.signedAt).toISOString()}</p>)}
      <p>Landlord: {ownerSignature} — {new Date(completedAt).toISOString()}</p>
      <p>Times are UTC. The signature record shows use of the invitation and access code, not independent identity verification.</p>
    </section>}
  </article>;
}
