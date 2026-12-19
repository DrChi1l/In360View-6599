/** Persist the camera's original timestamp, never a file's modification or upload time.
 * ISO dates without an offset describe the photo's local clock, not the viewer's. */
export function normalizeCaptureTime(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|[+-]\d{2}:\d{2})?$/.exec(input.trim());
  if (!match) return null;
  const [, year, month, day, hour, minute, second, fraction, zone] = match;
  const wallTime = year+"-"+month+"-"+day+"T"+hour+":"+minute+":"+second;
  const wallMs = Date.parse(wallTime+"Z");
  if (+year! < 1900 || !Number.isFinite(wallMs) || new Date(wallMs).toISOString().slice(0,19) !== wallTime) return null;
  if (!zone) return wallTime;
  if (zone !== "Z" && (+zone.slice(1,3)>14 || +zone.slice(4)>59 || (+zone.slice(1,3)===14 && +zone.slice(4)>0))) return null;
  const instant = Date.parse(wallTime+(fraction?"."+fraction:"")+zone);
  return Number.isFinite(instant) ? new Date(instant).toISOString() : null;
}

export function captureTimeFromExif(exif: unknown): string | null {
  if (!exif || typeof exif !== "object") return null;
  const {DateTimeOriginal,OffsetTimeOriginal} = exif as Record<string, unknown>;
  if (typeof DateTimeOriginal !== "string") return null;
  const exifDate = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(DateTimeOriginal.trim());
  if (exifDate) {
    const [,y,m,d,h,min,s] = exifDate;
    const local = y+"-"+m+"-"+d+"T"+h+":"+min+":"+s;
    const offset = typeof OffsetTimeOriginal === "string" ? OffsetTimeOriginal.trim() : "";
    const zoned = offset && offset !== "-00:00" ? normalizeCaptureTime(local+offset) : null;
    return zoned ?? normalizeCaptureTime(local);
  }
  return normalizeCaptureTime(DateTimeOriginal);
}

const reportFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone:"Europe/London", day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",hourCycle:"h23",
});

export function photoCaptureLabel(value: unknown) {
  const time = normalizeCaptureTime(value);
  if (!time) return "Capture time unavailable";
  if (time.endsWith("Z")) return "Taken "+reportFormat.format(new Date(time))+" (UK time)";
  return "Taken "+time.slice(8,10)+"/"+time.slice(5,7)+"/"+time.slice(0,4)+", "+time.slice(11,16)+" (photo local time)";
}
