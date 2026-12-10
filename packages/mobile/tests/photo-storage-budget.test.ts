import {expect,test} from "bun:test";
import {photoStorageLevel} from "../lib/photo-storage-budget";
const MiB=1024**2;
test("gives storage advice at report start without guessing unavailable readings",()=>{
 expect(photoStorageLevel(undefined)).toBe("unknown");
 expect(photoStorageLevel(NaN)).toBe("unknown");
 expect(photoStorageLevel(-1)).toBe("unknown");
 expect(photoStorageLevel(0)).toBe("critical");
 expect(photoStorageLevel(256*MiB)).toBe("low");
 expect(photoStorageLevel(1024*MiB)).toBe("ready");
});
test("keeps headroom for SQLite and camera working files",()=>{
 expect(photoStorageLevel(135*MiB,3*MiB)).toBe("critical");
 expect(photoStorageLevel(140*MiB,3*MiB)).toBe("low");
});
