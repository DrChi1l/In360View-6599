import { z } from "zod";
import { clauses } from "../web/lib/tenancy-agreement-clauses";
import { draftIssues, poundsToPence, type TenancyDraft } from "../web/lib/tenancy-draft";

const field = z.string().trim().max(280);
export const draftSchema = z.object({
  landlord: field, tenants: field, property: field, notices: field, repairs: field, moveIn: field,
  rent: field, deposit: field, included: field, direct: field, occupiers: field, inventory: field,
  annexes: field, additionalTerms: z.string().trim().max(2000).optional(), eligible: z.literal(true),
}).strict();
export const createSigningInput = z.object({ draft: draftSchema, approved: z.literal(true) }).strict();
export const tenantAccess = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  code: z.string().trim().regex(/^[A-Za-z0-9_-]{22}$/),
}).strict();
export const signInput = z.object({ name: z.string().trim().min(1).max(120), accepted: z.literal(true), hash: z.string().regex(/^[a-f0-9]{64}$/) });
export const tenantSignInput = tenantAccess.merge(signInput).strict();
export const SIGN_CONSENT = "I have read this exact agreement and intend my typed name to be my electronic signature on it.";
export const TEMPLATE = "in360view-england-monthly-apt-v0.1";
export const normalName = (s: string) => s.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
const lines = (s: string) => s.split(/\r?\n/).map(v => v.trim()).filter(Boolean);
export const additionalParagraphs = (d: TenancyDraft) => lines(d.additionalTerms ?? "");
export function parties(d: TenancyDraft) { return { owner: lines(d.landlord), tenants: lines(d.tenants) }; }
export function ukDay(now: Date) { return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/London" }).format(now); }

export function signingIssues(d: TenancyDraft, now = new Date()) {
  const issues = draftIssues(d);
  const p = parties(d);
  if (p.owner.length !== 1) issues.push("Online signing currently supports one landlord.");
  if (p.tenants.length < 1 || p.tenants.length > 6) issues.push("Enter one to six tenants, one full name per line.");
  const names = [...p.owner, ...p.tenants].map(normalName);
  if (new Set(names).size !== names.length || names.some(n => n.length < 2 || n.length > 120)) issues.push("Use distinct full names for all signers.");
  if (d.annexes.trim() && !/^none$/i.test(d.annexes.trim())) issues.push("This version does not attach contractual annexes. Use another signing process if annexes form part of the agreement.");
  if (d.moveIn < ukDay(now)) issues.push("This flow cannot be used to backdate a tenancy.");
  return issues;
}
const formatMoney = (s: string) => new Intl.NumberFormat("en-GB", {style:"currency",currency:"GBP"}).format(poundsToPence(s)! / 100);
export function snapshot(d: TenancyDraft) {
  const date = new Date(d.moveIn + "T00:00:00Z");
  const firstDay = new Intl.DateTimeFormat("en-GB", {year:"numeric",month:"long",day:"numeric",timeZone:"UTC"}).format(date);
  const rent = formatMoney(d.rent);
  return {
    version: TEMPLATE, title: "Assured Periodic Tenancy Agreement",
    introduction: "The landlord lets the property below to the tenants from the stated start date. This periodic tenancy has no fixed end date.",
    moveIn: d.moveIn,
    rows: [
      ["Landlord", d.landlord], ["Tenants", d.tenants], ["Property", d.property],
      ["Landlord’s notice address", d.notices], ["Repairs contact", d.repairs],
      ["First day of possession", firstDay], ["Monthly rent", rent],
      ["First rent", rent + " due on the start date, only after all parties have signed."],
      ["Later rent", rent + " due on day " + date.getUTCDate() + " of each following month; pay the landlord or authorised agent by the method they confirm."],
      ["Tenancy deposit", formatMoney(d.deposit)], ["Bills included in rent", d.included || "None"],
      ["Bills payable separately to landlord or connected person", "None"], ["Bills paid direct", d.direct || "None listed"],
      ["Other permitted occupiers", d.occupiers || "None"], ["Check-in inventory reference", d.inventory || "To be supplied at check-in"],
      ["Contractual annexes", "None"],
    ],
    sections: [...clauses.map(c => ({
      title: c.title,
      paragraphs: c.paragraphs.map(s => s.replace(/on page 1/g, "in the key terms above")),
    })), ...(additionalParagraphs(d).length ? [{ title: "Additional property-specific clauses", paragraphs: additionalParagraphs(d) }] : [])],
    platform: "In360View is the software provider. It is not a party to this tenancy and does not collect rent or the deposit.",
    consent: SIGN_CONSENT,
  };
}
export type AgreementSnapshot = ReturnType<typeof snapshot>;
