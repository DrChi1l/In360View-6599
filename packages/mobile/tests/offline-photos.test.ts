import {expect,test} from "bun:test";
import {ITEM_PHOTO_LIMIT,planOfflinePhotoSync,preparePhotoReceipt,registerThenRemove,type QueuedPhoto,type ReportPhotoState} from "../lib/offline-photo-plan";

const photo=(id:string,roomId:string|null="room",itemId:string|null="item"):QueuedPhoto=>({id,roomId,itemId});
const state=(p:Partial<ReportPhotoState>={}):ReportPhotoState=>({editable:true,rooms:[{id:"room",items:[{id:"item"}]},{id:"other",items:[{id:"otherItem"}]}],photos:[],...p});

test("valid report, room and item photos preserve capture order",()=>{
 const queued=[photo("report",null,null),photo("room","room",null),photo("item")];
 expect(planOfflinePhotoSync(queued,state()).ready).toEqual(queued);
});
test("a changed room/item is not redirected to the wrong destination",()=>{
 const queued=[photo("moved","other","item"),photo("missing","missing",null),photo("good")];
 const result=planOfflinePhotoSync(queued,state());
 expect(result.ready.map(p=>p.id)).toEqual(["good"]);
 expect(result.blocked.map(p=>p.photo.id)).toEqual(["moved","missing"]);
});
test("a locked report retains unregistered photos but clears confirmed uploads",()=>{
 const queued=[photo("already"),photo("pending")];
 const result=planOfflinePhotoSync(queued,state({editable:false,photos:[{...photo("remote"),clientId:"already"}]}));
 expect(result.ready).toEqual([]);
 expect(result.alreadySaved.map(p=>p.id)).toEqual(["already"]);
 expect(result.blocked.map(p=>p.photo.id)).toEqual(["pending"]);
});
test("reconcile known ids and account for remotely occupied item slots",()=>{
 const existing=Array.from({length:ITEM_PHOTO_LIMIT-1},(_,i)=>({...photo(String(i)),clientId:String(i)}));
 const result=planOfflinePhotoSync([photo("0"),photo("new1"),photo("new2")],state({photos:existing}));
 expect(result.alreadySaved.map(x=>x.id)).toEqual(["0"]);
 expect(result.ready.map(x=>x.id)).toEqual(["new1"]);
 expect(result.blocked.map(x=>x.photo.id)).toEqual(["new2"]);
});
test("failed transfer is not recorded and a restarted transfer can be retried",async()=>{
 let stored:string|null=null;
 const persist=async(value:string)=>{stored=value;};
 await expect(preparePhotoReceipt(null,async()=>{throw Error("network down");},persist)).rejects.toThrow("network down");
 expect(stored).toBe(null);
 expect(await preparePhotoReceipt(null,async()=>"server-key",persist)).toBe("server-key");
 expect(stored).toBe("server-key");
});
test("register failure keeps the photo and the existing receipt avoids another upload",async()=>{
 let uploads=0,deletes=0;let receipt:string|null=null;
 const prepare=()=>preparePhotoReceipt(receipt,async()=>{uploads++;return "server-key";},async r=>{receipt=r;});
 const remove=async()=>{deletes++;};
 await prepare();
 await expect(registerThenRemove(async()=>{throw Error("offline");},remove)).rejects.toThrow("offline");
 expect(deletes).toBe(0);
 expect(await prepare()).toBe("server-key");
 await registerThenRemove(async()=>{},remove);
 expect(uploads).toBe(1);
 expect(deletes).toBe(1);
});


test("queues 25 offline photos per item and keeps the 26th pending",()=>{
 const input=Array.from({length:26},(_,i)=>photo("pending-"+i));
 const plan=planOfflinePhotoSync(input,state());
 expect(plan.ready).toEqual(input.slice(0,25));
 expect(plan.blocked.map(row=>row.photo)).toEqual(input.slice(25));
});
