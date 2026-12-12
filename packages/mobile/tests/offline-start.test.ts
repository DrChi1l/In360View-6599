import {expect,test} from "bun:test";
import {confirmOfflineStart,offlineStartProperties} from "../lib/offline-start";

test("opening the confirmation or cancelling does not navigate",()=>{
 let buttons:Parameters<Parameters<typeof confirmOfflineStart>[0]>[2]=[];
 const visited:unknown[]=[];
 confirmOfflineStart((_title,_message,actions)=>{buttons=actions},params=>visited.push(params),"p-1");
 expect(visited).toEqual([]);
 expect(buttons[0]?.text).toBe("Cancel");
 buttons[0]?.onPress?.();
 expect(visited).toEqual([]);
});

test("confirmation opens offline setup for the selected property, or all saved properties",()=>{
 const visited:unknown[]=[];
 const accept:Parameters<typeof confirmOfflineStart>[0]=(_title,_message,buttons)=>buttons[1]?.onPress?.();
 confirmOfflineStart(accept,params=>visited.push(params),"p-1");
 confirmOfflineStart(accept,params=>visited.push(params));
 expect(visited).toEqual([{entry:"new-report",prepareProperty:"p-1"},{entry:"new-report"}]);
});

test("a property shortcut never offers another property by mistake",()=>{
 const saved=[{id:"p-1"},{id:"p-2"}];
 expect(offlineStartProperties(saved,true,"p-2")).toEqual([saved[1]]);
 expect(offlineStartProperties(saved,true,"not-saved")).toEqual([]);
 expect(offlineStartProperties(saved,true)).toEqual(saved);
 expect(offlineStartProperties(saved,false,"p-2")).toEqual(saved);
});
