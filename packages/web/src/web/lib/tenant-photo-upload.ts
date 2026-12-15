/** Keep server decisions authoritative when the browser changes upload transport. */
const finalFailure = new Set([
  "BAD_REQUEST", "UNAUTHORIZED", "FORBIDDEN", "NOT_FOUND", "METHOD_NOT_SUPPORTED",
  "CONFLICT", "UNPROCESSABLE_CONTENT", "PAYLOAD_TOO_LARGE", "TOO_MANY_REQUESTS",
]);

export async function directTenantUploadWithFallback<T>(
  direct: () => Promise<T | null>,
  sameOrigin: () => Promise<T>,
): Promise<T> {
  try {
    const result = await direct();
    if (result !== null) return result;
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error
      && typeof error.code === "string" && finalFailure.has(error.code)) throw error;
  }
  return sameOrigin();
}
