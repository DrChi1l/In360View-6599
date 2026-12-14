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

export async function putObject(key: string, body: Uint8Array | string, contentType: string) {
  await s3.send(new PutObjectCommand({ Bucket: BUCKET, Key: key, Body: body, ContentType: contentType }));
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
