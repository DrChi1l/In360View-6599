import {expect,test} from "bun:test";
import {reportGalleryFilename,reportGalleryName} from "../lib/report-gallery-names";
test("allocates a distinct album per report without using tenant names or addresses",()=>{
 expect(reportGalleryName("rpt-abcd_123")).toBe("In360View rpt-abcd_123");
 expect(reportGalleryName("rpt-abcd_123")).not.toBe(reportGalleryName("rpt-abcd_124"));
 expect(()=>reportGalleryName("../unsafe")).toThrow();
});
test("reuses the same JPEG identity when moving a photo into the offline queue",()=>{
 expect(reportGalleryFilename("offline-1234-abcd")).toBe(reportGalleryFilename("1234-abcd"));
 expect(()=>reportGalleryFilename("https://example.test/photo")).toThrow();
});
