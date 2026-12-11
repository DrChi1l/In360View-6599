/** A slow photo must not stall the other workers; results remain in exhibit order. */
export async function mapPdfWork<T, R>(rows: readonly T[], limit: number, run: (row: T, index: number) => Promise<R>): Promise<R[]> {
  if (!rows.length) return [];
  const results = new Array<R>(rows.length);
  let next = 0;
  let failed = false;
  let failure: unknown;
  await Promise.all(Array.from({ length: Math.min(rows.length, limit) }, async () => {
    while (!failed && next < rows.length) {
      const i = next++;
      try {
        results[i] = await run(rows[i], i);
      } catch (error) {
        if (!failed) failure = error;
        failed = true;
      }
    }
  }));
  if (failed) throw failure;
  return results;
}

export interface PdfObjectSizeReaders {
  head: (key: string) => Promise<number | null>;
  read: (key: string) => Promise<Uint8Array | null>;
}

/** Prefer metadata to transferring the entire file: keep the old read path as fallback. */
export async function storedPdfSize(key: string, { head, read }: PdfObjectSizeReaders) {
  const size = await head(key).catch(() => null);
  if (typeof size === "number" && Number.isSafeInteger(size) && size > 0) return size;
  const bytes = await read(key);
  return bytes?.byteLength ?? null;
}
