type Signer = "clerk" | "tenant";

export function signatureControls(input: {
  type?: string;
  locked: boolean;
  complete: boolean;
  tenantPresent: boolean;
  hasClerk: boolean;
  hasTenant: boolean;
  reviewKnown: boolean;
  remoteStatus?: "open" | "submitted" | "deadline_passed";
}) {
  const roles: Signer[] = [];
  if (!input.type || input.locked) return { roles, canEmail: false };
  const inventory = input.type === "check_in" || input.type === "check_out";
  if (input.type === "mid_term") {
    if (input.tenantPresent && !input.hasTenant) roles.push("tenant");
  } else if (input.complete) {
    if ((inventory || input.type === "inventory_only") && !input.hasClerk) roles.push("clerk");
    if (inventory && input.reviewKnown && !input.hasTenant && input.tenantPresent && !input.remoteStatus) {
      roles.push("tenant");
    }
  }
  return {
    roles,
    canEmail: inventory && input.complete && input.reviewKnown && !input.tenantPresent &&
      !input.hasTenant && (!input.remoteStatus || input.remoteStatus === "open"),
  };
}
