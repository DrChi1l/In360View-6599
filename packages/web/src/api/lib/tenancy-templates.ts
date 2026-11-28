/**
 * Tenancy agreement templates: plain-text starting points with {{placeholders}}.
 *
 * These are general templates, NOT legal advice. Tenancy law differs by nation and changes
 * (England's Renters' Rights Act replaces assured shorthold tenancies with periodic assured
 * tenancies). Every rendered document carries a notice telling the landlord to have it checked.
 */
export type TemplateField = { key: string; label: string; required?: boolean; example?: string };

export type TenancyTemplate = {
  id: string;
  name: string;
  summary: string;
  fields: TemplateField[];
  body: string;
};

const COMMON_FIELDS: TemplateField[] = [
  { key: "landlordName", label: "Landlord name", required: true },
  { key: "landlordAddress", label: "Landlord address for notices", required: true },
  { key: "tenantNames", label: "Tenant name(s)", required: true },
  { key: "propertyAddress", label: "Property address", required: true },
  { key: "startDate", label: "Tenancy start date", required: true, example: "1 January 2027" },
  { key: "rent", label: "Rent per month (GBP)", required: true, example: "950" },
  { key: "rentDay", label: "Rent due on day of month", required: true, example: "1" },
  { key: "deposit", label: "Deposit (GBP)", required: true, example: "1096" },
  { key: "depositScheme", label: "Deposit protection scheme", required: true, example: "MyDeposits" },
];

const NOTICE =
  "NOTICE: This is a general template, not legal advice. Check it against current law for your nation and your circumstances (or ask a solicitor or accredited landlord body) before anyone signs it.";

export const TENANCY_TEMPLATES: TenancyTemplate[] = [
  {
    id: "assured_periodic_england",
    name: "Assured periodic tenancy (England)",
    summary: "Rolling monthly tenancy for a whole property let to one household.",
    fields: [...COMMON_FIELDS, { key: "noticeEmail", label: "Email for notices", example: "landlord@example.com" }],
    body: `${NOTICE}

TENANCY AGREEMENT (ASSURED PERIODIC TENANCY)

1. PARTIES
Landlord: {{landlordName}}, of {{landlordAddress}}.
Tenant(s): {{tenantNames}}.

2. PROPERTY
The property known as {{propertyAddress}}, together with the fixtures, fittings and contents listed in the inventory.

3. TERM
The tenancy begins on {{startDate}} and continues from month to month until ended in the way the law allows.

4. RENT
The tenant will pay £{{rent}} per month, in advance, on day {{rentDay}} of each month. Rent may only be increased in the way the law allows.

5. DEPOSIT
The tenant has paid a deposit of £{{deposit}}. The landlord will protect it in the {{depositScheme}} scheme within 30 days of receiving it and give the tenant the prescribed information.

6. THE TENANT WILL
a) pay the rent on time and pay council tax and utilities (unless agreed otherwise);
b) keep the property clean and in good condition, allowing for fair wear and tear;
c) tell the landlord promptly about any repair needed, damage, damp or mould;
d) not sublet, take in lodgers or keep pets without the landlord's written consent;
e) not cause nuisance or annoyance to neighbours;
f) allow the landlord or their contractors access on at least 24 hours' written notice (except in an emergency) to inspect, repair or carry out safety checks;
g) test smoke and carbon monoxide alarms regularly and report faults.

7. THE LANDLORD WILL
a) allow the tenant quiet enjoyment of the property;
b) keep the structure, exterior, and the installations for water, gas, electricity, heating and sanitation in repair;
c) provide, before the tenancy starts, a valid Gas Safety Certificate (if there is a gas supply), an Electrical Installation Condition Report, an Energy Performance Certificate and the government's "How to Rent" guide, and keep them valid during the tenancy;
d) protect the deposit and provide the prescribed information.

8. INVENTORY
An inventory and schedule of condition has been prepared. The tenant should check it and tell the landlord of any differences within 7 days of the start date.

9. ENDING THE TENANCY
Either party may end the tenancy only by giving the notice and using the grounds the law requires. Notices to the landlord go to {{landlordAddress}}{{#noticeEmail}} or {{noticeEmail}}{{/noticeEmail}}.

10. SIGNED
Landlord: ______________________   Date: ____________
Tenant(s): ______________________   Date: ____________
`,
  },
  {
    id: "lodger_agreement",
    name: "Lodger (resident landlord) agreement",
    summary: "A room let in the landlord's own home, shared with the landlord.",
    fields: [...COMMON_FIELDS.filter((f) => f.key !== "depositScheme"), { key: "room", label: "Room let", required: true, example: "the front bedroom" }],
    body: `${NOTICE}

LODGER AGREEMENT

Landlord: {{landlordName}} ("the landlord"), of {{landlordAddress}}.
Lodger: {{tenantNames}} ("the lodger").

1. The landlord lets {{room}} at {{propertyAddress}} ("the room"), with shared use of the kitchen, bathroom and living areas, from {{startDate}}.
2. The lodger will pay £{{rent}} per month on day {{rentDay}} of each month. Bills are included unless agreed in writing.
3. The lodger has paid a deposit of £{{deposit}}, to be returned at the end of the arrangement less any agreed deductions for unpaid rent or damage.
4. The lodger will keep the room and shared areas clean and tidy, respect the landlord's household, and not allow others to live in the room.
5. The landlord may enter the room with reasonable notice to carry out repairs or safety checks, and at any time in an emergency.
6. Either party may end the arrangement by giving reasonable written notice (suggested: at least one month, or the length of a rent period if shorter).
7. Smoke and carbon monoxide alarms are fitted. The lodger will report any fault.

Landlord: ______________________   Date: ____________
Lodger: ______________________   Date: ____________
`,
  },
];

/** Fills {{key}} placeholders; {{#key}}...{{/key}} sections appear only when the value is non-empty. */
export function renderTemplate(t: TenancyTemplate, values: Record<string, string>): { text: string; missing: string[] } {
  const clean = (v: string) => v.replace(/[\r\n]+/g, " ").trim().slice(0, 300);
  const missing = t.fields.filter((f) => f.required && !clean(values[f.key] ?? "")).map((f) => f.label);
  let text = t.body.replace(/\{\{#(\w+)\}\}([\s\S]*?)\{\{\/\1\}\}/g, (_, key, inner) => (clean(values[key] ?? "") ? inner : ""));
  text = text.replace(/\{\{(\w+)\}\}/g, (_, key) => clean(values[key] ?? "") || "[" + (t.fields.find((f) => f.key === key)?.label ?? key) + "]");
  return { text, missing };
}
