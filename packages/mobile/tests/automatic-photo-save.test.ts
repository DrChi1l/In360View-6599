import {expect,test} from "bun:test";
import {autoSavePreference,cameraRollWarning,saveAutomaticCameraCopy} from "../lib/automatic-photo-save";

const setup=()=>{
 const events:string[]=[];
 const ports={
  supported:true,
  enabled:async()=>{events.push("preference");return true;},
  permission:async()=>{events.push("permission");return true;},
  write:async()=>{events.push("media save");return true;},
  current:()=>true,
 };
 return {events,ports};
};

test("new and previously-enabled accounts default to automatic camera copies; explicit off stays off",()=>{
 expect(autoSavePreference(null)).toBe(true);
 expect(autoSavePreference("yes")).toBe(true);
 expect(autoSavePreference("no")).toBe(false);
});

test("camera copy saves the new shot after permission, without requiring a second save action",async()=>{
 const {events,ports}=setup();
 expect(await saveAutomaticCameraCopy(ports)).toBe("saved");
 expect(events).toEqual(["preference","permission","preference","media save"]);
});

test("disabled, unsupported and denied states never write to Photos",async()=>{
 const {events,ports}=setup();
 expect(await saveAutomaticCameraCopy({...ports,supported:false})).toBe("unavailable");
 expect(await saveAutomaticCameraCopy({...ports,enabled:async()=>false})).toBe("off");
 expect(events).toEqual([]);
 expect(await saveAutomaticCameraCopy({...ports,permission:async()=>false})).toBe("permission");
 expect(events).not.toContain("media save");
});

test("a changed account or setting while the OS prompt is open prevents the write",async()=>{
 const {events,ports}=setup();let current=true;let optedIn=true;
 expect(await saveAutomaticCameraCopy({...ports,current:()=>current,permission:async()=>{current=false;return true;}})).toBe("off");
 expect(await saveAutomaticCameraCopy({...ports,enabled:async()=>optedIn,permission:async()=>{optedIn=false;return true;}})).toBe("off");
 expect(events).not.toContain("media save");
});

test("device save errors are nonfatal to report capture",async()=>{
 const {ports}=setup();
 expect(await saveAutomaticCameraCopy({...ports,write:async()=>{throw Error("storage failed");}})).toBe("failed");
 expect(cameraRollWarning("failed")).toContain("not saved");
 expect(cameraRollWarning("saved")).toBe("");
});
