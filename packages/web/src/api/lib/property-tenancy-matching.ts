/** Accept one occupant per line; ordering, case, and extra whitespace do not create a new household. */
export function tenancyOccupants(value: string) {
  const names = value.split(/[\n;,]|\s+&\s+/u).map(name => name.normalize("NFC").trim().replace(/\s+/gu, " ")).filter(Boolean);
  const byFoldedName = new Map<string, string>();
  for (const name of names) {
    const folded = name.normalize("NFKC").toLowerCase();
    if (!byFoldedName.has(folded)) byFoldedName.set(folded, name);
  }
  return { display: [...byFoldedName.values()].join(", "), key: JSON.stringify([...byFoldedName.keys()].sort()) };
}

export function validTenancyStart(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "1900-01-01") return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
}

type Existing = { startDate: string | null };

/** Undated requests never create a duplicate if there is a single known matching tenancy. */
export function matchTenancy<T extends Existing>(rows: readonly T[], startDate: string | null) {
  const exact = rows.find(row => row.startDate === startDate);
  if (exact) return { kind: "reuse", row: exact } as const;
  if (startDate) {
    const undated = rows.find(row => !row.startDate);
    if (undated && rows.length === 1) return { kind: "date_existing", row: undated } as const;
    if (undated) return { kind: "ambiguous" } as const;
    return { kind: "create" } as const;
  }
  if (rows.length === 1) return { kind: "reuse", row: rows[0]! } as const;
  if (rows.length > 1) return { kind: "ambiguous" } as const;
  return { kind: "create" } as const;
}

export function reportTenantContacts(
  report: { tenancyId: string | null; tenancyTenantName: string | null; tenancyTenantEmail: string | null },
  property: { tenantName: string | null; tenantEmail: string | null },
) {
  return report.tenancyId
    ? { tenantName: report.tenancyTenantName, tenantEmail: report.tenancyTenantEmail }
    : { tenantName: property.tenantName, tenantEmail: property.tenantEmail };
}
