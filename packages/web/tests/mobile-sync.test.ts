import {test,expect} from "bun:test";
import {mergeSyncFields} from "../src/api/lib/mobile-sync";
const base={notes:"Original",condition:"good",completed:false};
test("unrelated remote edit is preserved",()=>{
 expect(mergeSyncFields(base,{...base,notes:"Local"},{...base,condition:"fair"})).toEqual({patch:{notes:"Local"},conflicts:[]});
});
test("same field conflict is rejected",()=>{
 expect(mergeSyncFields(base,{...base,notes:"Local"},{...base,notes:"Remote"}).conflicts).toEqual(["notes"]);
});
test("retry after committed write is idempotent",()=>{
 expect(mergeSyncFields(base,{...base,notes:"Local"},{...base,notes:"Local"})).toEqual({patch:{},conflicts:[]});
});
test("unchanged local copy does not overwrite server",()=>{
 expect(mergeSyncFields(base,base,{...base,notes:"Remote"})).toEqual({patch:{},conflicts:[]});
});
test("null and boolean changes are retained",()=>{
 const b={condition:null as string|null,completed:false};
 expect(mergeSyncFields(b,{condition:"good",completed:true},b)).toEqual({patch:{condition:"good",completed:true},conflicts:[]});
});
