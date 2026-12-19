import {captureTimeFromExif} from "../../shared/photo-capture-time";
import {prepareImage} from "./images";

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
  const [prepared,captureTime] = await Promise.all([prepareImage(file),readOriginalCaptureTime(file)]);
  return {...prepared,captureTime};
}
