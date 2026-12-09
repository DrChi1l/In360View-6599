import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import type { db } from "../database";
import { profiles } from "../database/auth-schema";
import { tenancyAgreements as agreements, tenancyAgreementSigners as signers } from "../database/tenancy-signing-schema";
import { normalName, parties, signingIssues, snapshot, ukDay } from "../../shared/tenancy-signing";
import type { TenancyDraft } from "../../web/lib/tenancy-draft";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
function canonical(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value !== null && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    return "{" + Object.keys(obj).sort().map(k => JSON.stringify(k) + ":" + canonical(obj[k])).join(",") + "}";
  }
  return JSON.stringify(value);
}
const sixWeeks = 42 * 86_400_000;
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Agreement = typeof agreements.$inferSelect;
type Signer = typeof signers.$inferSelect;
type Signed = { name: string; hash: string };
function notFound(): never { throw new ORPCError("NOT_FOUND", { message: "This agreement or invitation isn’t available." }); }
function conflict(message: string): never { throw new ORPCError("CONFLICT", {message}); }
function invalid(message: string): never { throw new ORPCError("BAD_REQUEST", {message}); }
function assertSnapshot(a: Agreement) {
  if (a.hash !== sha(canonical(a.snapshot))) conflict("This agreement cannot be verified.");
}
function canSign(a: Agreement, now: Date) {
  if (a.cancelledAt || a.completedAt) conflict("This agreement is closed for signing.");
  if (a.snapshot.moveIn < ukDay(now)) conflict("The tenancy start date passed. Create a new request rather than backdating.");
}
function sameName(actual: string, expected: string) {
  if (normalName(actual) !== normalName(expected)) invalid("Enter your name as shown on the agreement.");
}
function expectedHash(a: Agreement, hash: string) {
  if (hash !== a.hash) conflict("The agreement reference changed. Re-open the exact copy before signing.");
}
const slim = (a: Agreement) => ({ id:a.id, property:a.propertyLabel, createdAt:a.createdAt, cancelledAt:a.cancelledAt, completedAt:a.completedAt });
const signerView = (s: Signer) => ({id:s.id,name:s.name,openedAt:s.openedAt,signedAt:s.signedAt,signature:s.signature,expiresAt:s.expiresAt});
function exportRecord(a: Agreement, people: Signer[]) {
  assertSnapshot(a);
  return {...slim(a), snapshot:a.snapshot, hash:a.hash, ownerSignature:a.ownerSignature, signers:people.map(signerView)};
}
async function ownerAgreement(tx: Tx, ownerId: string, id: string) {
  const [a] = await tx.select().from(agreements).where(and(eq(agreements.id,id),eq(agreements.ownerId,ownerId))).for("update");
  if (!a) notFound();
  assertSnapshot(a);
  return a;
}
const tenantList = (tx: Tx, id: string) => tx.select().from(signers).where(eq(signers.agreementId,id)).orderBy(signers.id);

/** All writes for one record lock the agreement first. Public access re-verifies invite after this lock. */
export function tenancySigningStore(database: Pick<typeof db, "select"|"transaction">, clock = () => new Date()) {
  return {
    async create(ownerId: string, draft: TenancyDraft) {
      const createdAt = clock();
      const problems = signingIssues(draft,createdAt);
      if (problems.length) invalid(problems.join(" "));
      const doc = snapshot(draft);
      const hash = sha(canonical(doc));
      const id = randomUUID();
      return database.transaction(async tx => {
        const [owner] = await tx.select({id:profiles.id}).from(profiles).where(eq(profiles.id,ownerId)).for("update");
        if (!owner) notFound();
        const [count] = await tx.select({n:sql<number>`count(*)::int`}).from(agreements).where(and(eq(agreements.ownerId,ownerId),isNull(agreements.cancelledAt),isNull(agreements.completedAt)));
        if (count.n >= 30) conflict("Close an old signing request before opening another.");
        const [a] = await tx.insert(agreements).values({id,ownerId,createdAt,propertyLabel:draft.property,snapshot:doc,hash}).returning();
        const people = await tx.insert(signers).values(parties(draft).tenants.map(name=>({id:randomUUID(),agreementId:id,name}))).returning();
        return exportRecord(a,people);
      });
    },
    async list(ownerId: string, offset: number) {
      return database.transaction(async tx => {
        const parts = await tx.select({id:agreements.id,property:agreements.propertyLabel,createdAt:agreements.createdAt,cancelledAt:agreements.cancelledAt,completedAt:agreements.completedAt})
          .from(agreements).where(eq(agreements.ownerId,ownerId)).orderBy(desc(agreements.createdAt),desc(agreements.id)).limit(26).offset(offset);
        return {items:parts.slice(0,25),more:parts.length>25};
      });
    },
    async get(ownerId: string, id: string) {
      return database.transaction(async tx => exportRecord(await ownerAgreement(tx,ownerId,id),await tenantList(tx,id)));
    },
    async issue(ownerId: string, id: string, signerId: string) {
      return database.transaction(async tx => {
        const a = await ownerAgreement(tx,ownerId,id);
        const now = clock();
        if (a.cancelledAt) notFound();
        if (!a.completedAt) canSign(a,now);
        const [signer] = await tx.select().from(signers).where(and(eq(signers.id,signerId),eq(signers.agreementId,id)));
        if (!signer) notFound();
        const token = randomBytes(32).toString("base64url"), code = randomBytes(16).toString("base64url");
        const expiresAt = new Date(now.getTime()+sixWeeks);
        await tx.update(signers).set({tokenHash:sha(token),codeHash:sha(code),expiresAt,...(signer.signedAt ? {} : {openedAt:null})}).where(eq(signers.id,signerId));
        return {token,code,expiresAt};
      });
    },
    async cancel(ownerId: string,id: string) {
      return database.transaction(async tx => {
        const a = await ownerAgreement(tx,ownerId,id);
        if (a.completedAt) conflict("A completed agreement can’t be cancelled here.");
        await tx.update(agreements).set({cancelledAt:a.cancelledAt??clock()}).where(eq(agreements.id,id));
        await tx.update(signers).set({tokenHash:null,codeHash:null,expiresAt:null}).where(eq(signers.agreementId,id));
        return {cancelled:true};
      });
    },
    async signOwner(ownerId: string,id: string,input: Signed) {
      return database.transaction(async tx => {
        const a = await ownerAgreement(tx,ownerId,id);
        const now = clock();
        canSign(a,now); expectedHash(a,input.hash);
        sameName(input.name,a.snapshot.rows[0][1]);
        const people = await tenantList(tx,id);
        if (!people.length || people.some(p=>!p.signedAt)) conflict("Every tenant must sign before the landlord countersigns.");
        const [done] = await tx.update(agreements).set({completedAt:now,ownerSignature:input.name}).where(eq(agreements.id,id)).returning();
        return exportRecord(done,people);
      });
    },
    async tenant(token: string, code: string, signing?: Signed) {
      const tokenHash = sha(token);
      return database.transaction(async tx => {
        const [match] = await tx.select({id:signers.id,agreementId:signers.agreementId}).from(signers).where(eq(signers.tokenHash,tokenHash));
        if (!match) notFound();
        const [a] = await tx.select().from(agreements).where(eq(agreements.id,match.agreementId)).for("update");
        if (!a || a.cancelledAt) notFound();
        const [owner] = await tx.select({disabled:profiles.disabled}).from(profiles).where(eq(profiles.id,a.ownerId));
        if (!owner || owner.disabled) notFound();
        const [s] = await tx.select().from(signers).where(and(eq(signers.id,match.id),eq(signers.tokenHash,tokenHash)));
        const now = clock();
        if (!s?.codeHash || !s.expiresAt || s.expiresAt <= now || !timingSafeEqual(Buffer.from(s.codeHash,"hex"),Buffer.from(sha(code),"hex"))) notFound();
        assertSnapshot(a);
        if (signing) {
          canSign(a,now); expectedHash(a,signing.hash);
          if (!s.openedAt) conflict("Read the agreement before signing.");
          if (s.signedAt) conflict("This signature has already been recorded.");
          sameName(signing.name,s.name);
          await tx.update(signers).set({signedAt:now,signature:signing.name}).where(eq(signers.id,s.id));
        } else if (!s.openedAt) {
          await tx.update(signers).set({openedAt:now}).where(eq(signers.id,s.id));
        }
        const completed = Boolean(a.completedAt);
        return { snapshot:a.snapshot, hash:a.hash, name:s.name, signedAt:signing ? now : s.signedAt, canSign:!s.signedAt&&!signing&&!completed&&a.snapshot.moveIn>=ukDay(now),
          completedAt:a.completedAt, ownerSignature:a.ownerSignature,
          signatures:completed ? (await tenantList(tx,a.id)).map(p=>({name:p.signature, signedAt:p.signedAt})) : [],
        };
      });
    },
  };
}
