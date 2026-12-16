/** Public launch information only. This does not configure checkout or billing. */
export const softwarePricing = {
  soloMonthly: 29,
  soloAnnual: 240,
  foundingMonthly: 19,
  includedProperties: 50,
  extraPropertyBlock: 25,
  extraBlockMonthly: 5,
  publishedExtraBlocks: 2,
  teamMonthly: 49,
  teamMembers: 3,
  teamIncludedProperties: 100,
  yearlyMonthsCharged: 10,
  waitlistHref: "/founding-50#waitlist",
} as const;

export function softwarePrice(monthly: number, billing: "monthly" | "yearly") {
  return billing === "yearly" ? monthly * softwarePricing.yearlyMonthsCharged : monthly;
}
