import {expect,test} from "bun:test";
import {exactPhotoMatch,hexDigest,isDuplicatePhoto,DUPLICATE_PHOTO} from "../src/shared/photo-duplicate";
test("identical stored evidence and exact original bytes are the only matches",()=>{
 expect(exactPhotoMatch({contentHash:"stored"},{contentHash:"stored"})).toBe(true);
 expect(exactPhotoMatch({sourceHash:"original",contentHash:"web"},{sourceHash:"original",contentHash:"mobile"})).toBe(true);
 expect(exactPhotoMatch({sourceHash:"another",contentHash:"web"},{sourceHash:"original",contentHash:"mobile"})).toBe(false);
 expect(exactPhotoMatch({contentHash:null,sourceHash:null},{contentHash:null,sourceHash:null})).toBe(false);
 expect(exactPhotoMatch({contentHash:"digest"},{sourceHash:"digest"})).toBe(false);
});
test("only confirmed duplicate errors suppress retries",()=>{
 expect(isDuplicatePhoto(Error(DUPLICATE_PHOTO))).toBe(true);
 expect(isDuplicatePhoto(Error("The server timed out"))).toBe(false);
 expect(hexDigest(Uint8Array.from([1,2,255]).buffer)).toBe("0102ff");
});
