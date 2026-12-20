import {expect,test} from "bun:test";
import {omitInspectionPhotos} from "../../web/src/shared/inspection-photo-selection";

const detail={
 photos:[{id:"a",roomId:"hall"},{id:"b",roomId:"kitchen"},{id:"c",roomId:"hall"},{id:"d",roomId:null}],
 rooms:[{id:"hall",photoCount:2},{id:"kitchen",photoCount:1}],
 pdfUrl:"old-preview",
 signatures:[],
};

test("batch removal updates just the chosen photos and affected counts",()=>{
 const next=omitInspectionPhotos(detail,new Set(["a","c"]));
 expect(next.photos.map(p=>p.id)).toEqual(["b","d"]);
 expect(next.rooms.map(r=>r.photoCount)).toEqual([0,1]);
 expect(next.rooms[1]).toBe(detail.rooms[1]);
 expect(next.pdfUrl).toBeNull();
 expect(next.signatures).toBe(detail.signatures);
 expect(detail.photos).toHaveLength(4);
});

test("empty or stale removals leave the cached report unchanged",()=>{
 expect(omitInspectionPhotos(detail,new Set())).toBe(detail);
 expect(omitInspectionPhotos(detail,new Set(["stale"]))).toBe(detail);
});
