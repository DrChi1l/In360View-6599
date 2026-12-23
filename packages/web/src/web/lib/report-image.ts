import {captureTimeFromExif} from "../../shared/photo-capture-time";
import {prepareImage} from "./images";
import {hexDigest,MAX_ORIGINAL_HASH_BYTES} from "../../shared/photo-duplicate";
export async function blobHash(blob:Blob,maxBytes=MAX_ORIGINAL_HASH_BYTES){
 if(blob.size>maxBytes||!globalThis.crypto?.subtle)return null;
 try{return hexDigest(await crypto.subtle.digest("SHA-256",await blob.arrayBuffer()));}catch{return null;}
}

export async function readOriginalCaptureTime(file: Blob) {
  try {
    const {parse} = await import("exifr");
    const input = typeof FileReader === "undefined" ? await file.arrayBuffer() : file;
    return captureTimeFromExif(await parse(input, {pick:["DateTimeOriginal","OffsetTimeOriginal"],reviveValues:false}));
  } catch {
    // Readable photos must still upload if their metadata is missing or invalid.
    return null;
  }
}

/** Keep just the original timestamp; resized evidence remains EXIF-free. */
export async function prepareReportImage(file: Blob) {
  const [prepared,captureTime,sourceHash] = await Promise.all([prepareImage(file),readOriginalCaptureTime(file),blobHash(file)]);
  return {...prepared,captureTime,sourceHash};
}
