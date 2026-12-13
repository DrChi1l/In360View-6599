import {expect,test} from "bun:test";
import {randomBytes} from "node:crypto";
import {openPcPhoto,sealPcPhoto,pcPhotoContext,stagedPcKey} from "../src/api/lib/guru-pc-staged";

test("the stage flag stays disabled without a separately configured 32-byte key",()=>{
 expect(stagedPcKey({})).toBeNull();
 expect(stagedPcKey({IN360VIEW_GURU_PC_STAGED_KEY:"short"})).toBeNull();
});
test("staged photos are authenticated and bound to one job, room and owner",()=>{
 const key=randomBytes(32),context=pcPhotoContext("owner","job","Kitchen"),plain="test photo";
 const sealed=sealPcPhoto(key,plain,context);
 expect(sealed.includes(plain)).toBe(false);
 expect(openPcPhoto(key,sealed,context)).toBe(plain);
 expect(()=>openPcPhoto(key,sealed,pcPhotoContext("another","job","Kitchen"))).toThrow();
 expect(()=>openPcPhoto(key,sealed,pcPhotoContext("owner","wrong job","Kitchen"))).toThrow();
 expect(()=>openPcPhoto(key,sealed,pcPhotoContext("owner","job","Bathroom"))).toThrow();
 const bytes=Buffer.from(sealed,"base64");bytes[15]^=1;
 expect(()=>openPcPhoto(key,bytes.toString("base64"),context)).toThrow();
});
