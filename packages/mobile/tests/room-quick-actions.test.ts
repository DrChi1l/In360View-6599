import {expect,test} from "bun:test";
import {cleanRoomName,roomEvidenceCount,roomDeletionReason} from "../lib/room-quick-actions";
test("room names trim whitespace without normalising the clerk's wording",()=>{
 expect(cleanRoomName("  Main Bedroom  ")).toBe("Main Bedroom");
 for(const value of [" ","Room\n2","A".repeat(121)])expect(cleanRoomName(value)).toBeNull();
});
test("count overview and item evidence without double-counting",()=>{
 const room={id:"hall",items:[{id:"door"}]};
 expect(roomEvidenceCount(room,[{roomId:"hall",itemId:"door"},{roomId:"hall"},{itemId:"door"},{roomId:"kitchen"}])).toBe(3);
});
test("keep a room and guard offline evidence",()=>{
 expect(roomDeletionReason(1,0)).toBeString();
 expect(roomDeletionReason(2,1,true)).toBeString();
 expect(roomDeletionReason(2,0,true)).toBeUndefined();
 expect(roomDeletionReason(2,3)).toBeUndefined();
});
