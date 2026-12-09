/** Demonstration guidance for standard private assured periodic tenancies in England.
 * Never use this list to certify compliance or classify a tenancy. */
export type MoveInPackRule = {
  id: string;
  title: string;
  group: "agreement" | "occupation" | "deposit" | "other";
  issuer: string;
  deadline: string;
  sourceUrl: string;
  upload: boolean;
};
export const moveInPackRulesReviewed = "2026-12-09";
export const moveInPackRules: readonly MoveInPackRule[] = [
  {
    id: "terms", title: "Written tenancy terms", group: "agreement",
    issuer: "Landlord or authorised agent",
    deadline: "Give the written key terms before agreeing the tenancy, including before a verbal agreement. An agreement containing the required statements can serve as the written record.",
    sourceUrl: "https://www.gov.uk/guidance/tenancy-agreements-written-information-for-your-tenant", upload: true,
  },
  {
    id: "epc", title: "Energy performance certificate (EPC)", group: "agreement",
    issuer: "Accredited assessor or an existing certificate from the official register",
    deadline: "Where required, make a valid EPC available free at the earliest opportunity, by the earlier applicable trigger of requested written information or a viewing, and give the eventual tenant a copy.",
    sourceUrl: "https://www.legislation.gov.uk/uksi/2012/3118/regulation/6", upload: true,
  },
  {
    id: "gas", title: "Landlord gas safety record", group: "occupation",
    issuer: "Gas Safe registered engineer",
    deadline: "Where applicable, give the current record before the tenant moves in. Give existing tenants a copy within 28 days of the check.",
    sourceUrl: "https://www.hse.gov.uk/gas/domestic/faqlandlord.htm", upload: true,
  },
  {
    id: "electrical", title: "Electrical safety report (EICR)", group: "occupation",
    issuer: "Qualified person who inspected and tested the installation",
    deadline: "Give new tenants the relevant report before occupation. Give existing tenants a copy within 28 days of the inspection and test, and prospective tenants within 28 days of a written request.",
    sourceUrl: "https://www.legislation.gov.uk/uksi/2020/312/regulation/3", upload: true,
  },
  {
    id: "deposit-evidence", title: "Deposit protection evidence", group: "deposit",
    issuer: "Government-approved deposit protection scheme",
    deadline: "If a tenancy deposit is taken, protect it within 30 calendar days, counting the day of receipt as day one. A certificate alone does not replace prescribed information.",
    sourceUrl: "https://www.legislation.gov.uk/ukpga/2004/34/section/213", upload: true,
  },
  {
    id: "deposit-info", title: "Deposit prescribed information", group: "deposit",
    issuer: "Landlord or authorised agent, with the scheme’s information",
    deadline: "Give the prescribed information and required scheme material to the tenant and any relevant third-party payer within the same 30-day period.",
    sourceUrl: "https://www.legislation.gov.uk/uksi/2007/797/article/2/made", upload: true,
  },
  {
    id: "legacy", title: "2026 Renters’ Rights Act Information Sheet", group: "other",
    issuer: "MHCLG, downloaded from GOV.UK",
    deadline: "Separate historical workflow for eligible existing tenancies with written terms; the standard deadline was 31 May 2026. Do not add it automatically to a new pack or substitute a link for serving the actual sheet.",
    sourceUrl: "https://www.gov.uk/government/publications/the-renters-rights-act-information-sheet-2026", upload: false,
  },
  {
    id: "alarms", title: "Smoke and carbon monoxide alarm check", group: "other",
    issuer: "Landlord or authorised representative",
    deadline: "Check required alarms are working on the start day of a new tenancy. A signed record can help document the check; it is not a universal tenant document.",
    sourceUrl: "https://www.legislation.gov.uk/uksi/2015/1693/regulation/4", upload: false,
  },
];
