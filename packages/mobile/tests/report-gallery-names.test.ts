import {expect,test} from "bun:test";
import {propertyAlbumAddress,reportGalleryName,reportGalleryTitle} from "../lib/report-gallery-names";

test("uses the address and postcode for Photos, while keeping inspection IDs separate",()=>{
 const address=propertyAlbumAddress({addressLine1:"  Flat 2, 7 Example Road ",postcode:" AB1 2CD "});
 expect(reportGalleryTitle(address)).toBe("Flat 2, 7 Example Road, AB1 2CD");
 expect(reportGalleryName("rep_inspection_1")).toBe("In360View rep_inspection_1");
 expect(reportGalleryName("rep_inspection_2")).toBe("In360View rep_inspection_2");
});

test("handles offline and Unicode addresses without leaking IDs into album titles",()=>{
 expect(reportGalleryTitle("  7 Rue de l’École,\n AB1 2CD\u202e ")).toBe("7 Rue de l’École, AB1 2CD");
 expect(reportGalleryTitle(propertyAlbumAddress())).toBe("In360View inspection");
 expect(Array.from(reportGalleryTitle("🏠".repeat(180))).length).toBe(160);
});
