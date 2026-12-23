import { createHash } from "node:crypto";
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export const s3 = new S3Client({
  // Supabase Storage: S3_ENDPOINT=https://<ref>.storage.supabase.co/storage/v1/s3, S3_REGION=<project region>,
  // S3_FORCE_PATH_STYLE=true. Other providers (Tigris, R2) keep the defaults.
  region: process.env.S3_REGION ?? "auto",
  endpoint: process.env.S3_ENDPOINT,
  forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
  // S3-compatible storage need not implement optional AWS checksum trailers.
  requestChecksumCalculation:"WHEN_REQUIRED",
  responseChecksumValidation:"WHEN_REQUIRED",
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY_ID!,
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY!,
  },
});

const BUCKET = process.env.S3_BUCKET;

export function presignPut(key: string, contentType: string, expiresIn = 900) {
  return getSignedUrl(
    s3,
    new PutObjectCommand({ Bucket: BUCKET, Key: key, ContentType: contentType }),
    { expiresIn },
  );
}

export function presignGet(key: string, expiresIn = 60 * 60 * 6, attachment = false) {
  return getSignedUrl(s3, new GetObjectCommand({ Bucket: BUCKET, Key: key, ResponseContentDisposition: attachment ? "attachment" : undefined }), { expiresIn });
}

export async function putObject(key: string, body: Uint8Array | string, contentType: string, abortSignal?: AbortSignal) {
  await s3.send(new PutObjectCommand({ Bucket: BUCKET, Key: key, Body: body, ContentType: contentType }), { abortSignal });
  return key;
}

export async function getObjectBytes(key: string, abortSignal?: AbortSignal): Promise<Uint8Array | null> {
  try {
    const res = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }), { abortSignal });
    const body = res.Body as unknown as { transformToByteArray?: () => Promise<Uint8Array> };
    if (!body?.transformToByteArray) return null;
    return await body.transformToByteArray();
  } catch(error) {
    const kind=error instanceof Error?error.name:"Unknown";
    if(!/NoSuchKey|NotFound/.test(kind))console.warn("STORAGE_READ_FAILED",{kind});
    return null;
  }
}

/** Bound the extra request; callers can fall back to a normal read. */
export async function headObjectSize(key: string): Promise<number | null> {
  const result = await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: key }), { abortSignal: AbortSignal.timeout(900) });
  return result.ContentLength ?? null;
}

export async function deleteObject(key: string) {
  try {
    await s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }));
  } catch {
    // Deleting storage should never fail a user action.
  }
}


/** Confirm a photo reference without downloading or writing any bytes. */
export async function assertStoredReportPhoto(key: string, abortSignal: AbortSignal) {
  const result = await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: key }), { abortSignal });
  if (!(typeof result.ContentLength === "number" && result.ContentLength > 0)) throw Error("Report photo is unavailable");
}

/** Browser uploads are signed to their exact length and MIME, on a private key. */
export async function presignSizedPut(key: string, contentType: string, contentLength: number, expiresIn: number) {
  if (!BUCKET || !process.env.S3_ENDPOINT) throw new Error("Private storage is not configured");
  const url = await getSignedUrl(
    s3, new PutObjectCommand({ Bucket: BUCKET, Key: key, ContentType: contentType, ContentLength: contentLength }),
    { expiresIn, signableHeaders: new Set(["content-type", "content-length"]) },
  );
  const signed = new URL(url).searchParams.get("X-Amz-SignedHeaders")?.split(";") ?? [];
  if (!signed.includes("content-length") || !signed.includes("content-type")) {
    throw new Error("Private upload bounds could not be signed");
  }
  return url;
}

/** Read only a fixed, expected number of bytes from storage. */
export async function getBoundedObject(key: string, expectedBytes: number, contentType: string) {
  const result = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }), { abortSignal: AbortSignal.timeout(15000) });
  const body = result.Body;
  if (!body) throw new Error("Upload is missing");
  const reader = body.transformToWebStream().getReader();
  try {
    if (result.ContentLength !== expectedBytes || result.ContentType?.split(";")[0] !== contentType) {
      throw new Error("Uploaded file differs from its reservation");
    }
    const output = new Uint8Array(expectedBytes);
    let offset = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.length > expectedBytes) throw new Error("File exceeds the reserved size");
      output.set(value, offset);
      offset += value.length;
    }
    if (offset !== expectedBytes) throw new Error("Uploaded file is incomplete");
    return output;
  } finally {
    await reader.cancel().catch(() => {});
  }
}

/** Unlike the legacy best-effort delete, retention must keep failed work queued. */
export async function deletePrivateObject(key: string) {
  try {
    await s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }), { abortSignal: AbortSignal.timeout(4000) });
  } catch (error) {
    if (!/NoSuchKey|NotFound/.test(error instanceof Error ? error.name : "")) throw error;
  }
}

// Full report JPEGs are re-encoded at at most 1800px in web/1600px on mobile.
// A 12 MiB cap exceeds 1800×1800 RGB bytes; bound legacy/corrupt uploads too.
export const MAX_EVIDENCE_HASH_BYTES = 12 * 1024 * 1024;
export async function getReportPhotoDigest(key: string) {
  const result = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }), { abortSignal: AbortSignal.timeout(15000) });
  const body=result.Body;
  if(!body)throw Error("Missing evidence");
  const reader=body.transformToWebStream().getReader();
  try {
    const length=result.ContentLength;
    if(typeof length!=="number" || length<=0 || length>MAX_EVIDENCE_HASH_BYTES)throw Error("Evidence outside verification bounds");
    let received=0;const hash=createHash("sha256");
    while(true){const {done,value}=await reader.read();if(done)break;
      received+=value.length;if(received>length || received>MAX_EVIDENCE_HASH_BYTES)throw Error("Evidence exceeds verification bounds");
      hash.update(value);
    }
    if(received!==length)throw Error("Evidence incomplete");
    return hash.digest("hex");
  } finally {await reader.cancel().catch(()=>{});}
}
