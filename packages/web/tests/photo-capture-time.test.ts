import {expect,test} from "bun:test";
import sharp from "sharp";
import {captureTimeFromExif,normalizeCaptureTime,photoCaptureLabel} from "../src/shared/photo-capture-time";
import {readOriginalCaptureTime} from "../src/web/lib/report-image";

test("an original JPEG timestamp travels independently of the later upload",async()=>{
 const jpeg=await sharp({create:{width:18,height:18,channels:3,background:"#fff"}})
  .jpeg().withExif({IFD2:{DateTimeOriginal:"2026:07:04 10:08:57",OffsetTimeOriginal:"+01:00"}}).toBuffer();
 const file=new File([new Uint8Array(jpeg)],"evidence.jpg",{type:"image/jpeg",lastModified:Date.parse("2026-12-19T18:41:00Z")});
 const captured=await readOriginalCaptureTime(file);
 expect(captured).toBe("2026-07-04T09:08:57.000Z");
 expect(photoCaptureLabel(captured)).toBe("Taken 04/07/2026, 10:08 (UK time)");
});
test("an original timestamp lacking an offset retains camera wall time",()=>{
 expect(photoCaptureLabel(captureTimeFromExif({DateTimeOriginal:"2026:10:25 01:45:00"}))).toBe("Taken 25/10/2026, 01:45 (photo local time)");
 expect(captureTimeFromExif({DateTimeOriginal:"2026:10:25 01:45:00",OffsetTimeOriginal:"+99:99"})).toBe("2026-10-25T01:45:00");
});
test("a photo without original metadata does not fall back to a modified or uploaded date",async()=>{
 const jpeg=await sharp({create:{width:18,height:18,channels:3,background:"#fff"}}).jpeg().toBuffer();
 const file=new File([new Uint8Array(jpeg)],"no-metadata.jpg",{type:"image/jpeg",lastModified:Date.parse("2026-12-19T18:41:00Z")});
 expect(await readOriginalCaptureTime(file)).toBe(null);
 expect(captureTimeFromExif({DateTime:"2026:12:19 18:41:00",CreateDate:"2026:12:19 18:41:00"})).toBe(null);
 expect(photoCaptureLabel(null)).toBe("Capture time unavailable");
});
test("the API's canonical parser rejects invalid calendar dates and malformed input",()=>{
 for(const value of ["2026-02-30T12:00:00Z","2026-01-01T24:00:00Z","2026-01-01T12:00:00+14:30","2026-01-01",{},undefined]) expect(normalizeCaptureTime(value)).toBe(null);
 expect(normalizeCaptureTime("2026-12-19T16:04:22.258Z")).toBe("2026-12-19T16:04:22.258Z");
});
