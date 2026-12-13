import {expect,test} from "bun:test";
import {completeReviewPreview,parseReviewPreviewEntry,reviewPreviewFingerprint,reviewPreviewSingleFlight,usableReviewPreview} from "../src/api/lib/review-preview-cache";
import {newId} from "../src/api/lib/ids";
const prefix="properties/fictional/reports/inspection/tenant-reviewed/";
const entry={key:prefix+newId("pdf")+".pdf",galleryId:"a".repeat(64)};
test("exact render inputs, template and signatures change the preview identity",()=>{
 const data={notes:"Doors",photos:[{storageKey:"evidence/a",caption:"Before"}],review:{shareId:"one",decision:"accepted",signatureKey:"one.png"},logo:Uint8Array.of(3,2)};
 const base=reviewPreviewFingerprint(data,"build-a");
 expect(reviewPreviewFingerprint(structuredClone(data),"build-a")).toBe(base);
 expect(reviewPreviewFingerprint(data,"build-b")).not.toBe(base);
 expect(reviewPreviewFingerprint({...data,notes:"Windows"},"build-a")).not.toBe(base);
 expect(reviewPreviewFingerprint({...data,photos:[{...data.photos[0]!,caption:"After"}]},"build-a")).not.toBe(base);
 expect(reviewPreviewFingerprint({...data,review:{...data.review,decision:"not_accepted"}},"build-a")).not.toBe(base);
 expect(reviewPreviewFingerprint({...data,review:{...data.review,signatureKey:"two.png"}},"build-a")).not.toBe(base);
 expect(reviewPreviewFingerprint({...data,logo:Uint8Array.of(2,3)},"build-a")).not.toBe(base);
});
test("do not reuse partial previews, thumbnail fallbacks or incomplete signatures",()=>{
 const complete={missingPhotos:0,thumbnailFallbacks:0,missingSignatures:0};
 expect(completeReviewPreview(complete,["clerk","tenant"])).toBe(true);
 expect(completeReviewPreview(complete,["tenant"])).toBe(false);
 for(const key of ["missingPhotos","thumbnailFallbacks","missingSignatures"] as const){
  expect(completeReviewPreview({...complete,[key]:1},["clerk","tenant"])).toBe(false);
 }
});
test("a ready preview must remain stored, private to the report and have a live gallery",async()=>{
 const found=parseReviewPreviewEntry(JSON.stringify(entry),prefix);
 expect(found).toEqual(entry);
 expect(parseReviewPreviewEntry(JSON.stringify(entry),prefix.replace("inspection","other"))).toBeNull();
 expect(parseReviewPreviewEntry(JSON.stringify({...entry,key:prefix+"../secret.pdf"}),prefix)).toBeNull();
 expect(await usableReviewPreview(found,async()=>25,async()=>true)).toBe(entry.key);
 expect(await usableReviewPreview(found,async()=>25,async()=>false)).toBeNull();
 expect(await usableReviewPreview(found,async()=>null,async()=>true)).toBeNull();
 expect(await usableReviewPreview(found,async()=>{throw Error("storage unavailable");},async()=>true)).toBeNull();
});
test("simultaneous preview and download share work but a failure is not cached",async()=>{
 const run=reviewPreviewSingleFlight<number>();
 let count=0;
 const job=async()=>{count++;await Bun.sleep(10);return 42;};
 expect(await Promise.all([run("same",job),run("same",job)])).toEqual([42,42]);
 expect(count).toBe(1);
 await expect(run("failed",async()=>{throw Error("failed");})).rejects.toThrow("failed");
 expect(await run("failed",job)).toBe(42);
 expect(count).toBe(2);
});
