/** Exact byte fingerprints only; no visual similarity or cross-item suppression. */
export const DUPLICATE_PHOTO = "This photograph is already attached to this item. Do not upload it twice.";
export const PHOTO_BYTES_UNAVAILABLE = "The uploaded photograph could not be verified. Retry uploading your original.";
export const MAX_ORIGINAL_HASH_BYTES = 30 * 1024 * 1024;
export function isDuplicatePhoto(error: unknown) {
 return error instanceof Error && error.message.includes(DUPLICATE_PHOTO);
}
export function exactPhotoMatch(a:{contentHash?:string|null;sourceHash?:string|null}, b:{contentHash?:string|null;sourceHash?:string|null}) {
 return !!(a.contentHash && a.contentHash===b.contentHash || a.sourceHash && a.sourceHash===b.sourceHash);
}
export function hexDigest(buffer:ArrayBuffer) {
 return Array.from(new Uint8Array(buffer), n => n.toString(16).padStart(2,"0")).join("");
}
