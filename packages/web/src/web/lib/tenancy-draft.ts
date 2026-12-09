export const blankDraft = {
  landlord: "", tenants: "", property: "", notices: "", repairs: "", moveIn: "", rent: "",
  deposit: "0", included: "", direct: "", occupiers: "", inventory: "", annexes: "",
  additionalTerms: "",
  eligible: false,
};
export type TenancyDraft = Omit<typeof blankDraft, "additionalTerms"> & { additionalTerms?: string };

export const exampleDraft: TenancyDraft = {
  landlord: "Morgan Sample", tenants: "Alex Example\nJamie Example",
  property: "12 Fictional Lane, Exampleton (fictional address)",
  notices: "PO Box 0, Exampleton (fictional address)",
  repairs: "Morgan Sample, repairs@example.invalid",
  moveIn: "2027-02-12", rent: "1200", deposit: "1200",
  included: "None", direct: "Electricity, water and council tax where applicable",
  occupiers: "None", inventory: "Exampleton check-in inventory (fictional)",
  annexes: "None", additionalTerms: "", eligible: true,
};

export function poundsToPence(s: string): number | null {
  if (!/^\d{1,6}(?:\.\d{1,2})?$/.test(s.trim())) return null;
  const [pounds, pennies = ""] = s.trim().split(".");
  return Number(pounds) * 100 + Number(pennies.padEnd(2, "0"));
}

export function draftIssues(d: TenancyDraft): string[] {
  const issues: string[] = [];
  if ((d.additionalTerms?.trim().length ?? 0) > 2000) issues.push("Keep additional clauses to 2,000 characters or fewer.");
  if (!d.eligible) issues.push("Confirm the tenancy matches the scope below.");
  if ([d.landlord, d.tenants, d.property, d.notices, d.repairs].some(v => !v.trim())) issues.push("Add all parties, the property, the postal notice address and the repairs contact.");
  const date = new Date(d.moveIn + "T00:00:00.000Z");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.moveIn) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== d.moveIn || date.getUTCDate() > 28) {
    issues.push("Choose a valid start date from the 1st to the 28th of a month.");
  }
  const rent = poundsToPence(d.rent);
  const deposit = poundsToPence(d.deposit);
  if (rent === null || rent <= 0) issues.push("Enter the monthly rent in pounds and pence.");
  if (deposit === null) issues.push("Enter the tenancy deposit, or 0 if none.");
  if (rent !== null && rent > 0) {
    const annual = rent * 12;
    if (annual <= 100_000 || annual > 10_000_000) issues.push("This standard draft does not cover that rent. Check whether the tenancy qualifies as assured.");
    if (deposit !== null && deposit * 52 > annual * (annual < 5_000_000 ? 5 : 6)) issues.push("That deposit exceeds the standard tenancy deposit cap.");
  }
  return issues;
}
