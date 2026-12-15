import {expect,test} from "bun:test";
import {signatureControls} from "../lib/signature-controls";

const checkIn={type:"check_in",complete:true,locked:false,tenantPresent:true,hasClerk:false,hasTenant:false,reviewKnown:true};

test("only an outstanding signer can sign in person",()=>{
  expect(signatureControls(checkIn)).toEqual({roles:["clerk","tenant"],canEmail:false});
  expect(signatureControls({...checkIn,hasClerk:true})).toEqual({roles:["tenant"],canEmail:false});
  expect(signatureControls({...checkIn,hasTenant:true})).toEqual({roles:["clerk"],canEmail:false});
  expect(signatureControls({...checkIn,hasClerk:true,hasTenant:true})).toEqual({roles:[],canEmail:false});
});

test("absent tenants use the private email flow; a pending remote link cannot coexist with in-person signing",()=>{
  expect(signatureControls({...checkIn,type:"check_out",tenantPresent:false,hasClerk:true})).toEqual({roles:[],canEmail:true});
  expect(signatureControls({...checkIn,hasClerk:true,remoteStatus:"open"})).toEqual({roles:[],canEmail:false});
  expect(signatureControls({...checkIn,tenantPresent:false,remoteStatus:"open"}).canEmail).toBe(true);
  for(const remoteStatus of ["submitted","deadline_passed"] as const) {
    expect(signatureControls({...checkIn,tenantPresent:false,hasClerk:true,remoteStatus})).toEqual({roles:[],canEmail:false});
  }
  expect(signatureControls({...checkIn,tenantPresent:false,reviewKnown:false}).canEmail).toBe(false);
  expect(signatureControls({...checkIn,reviewKnown:false}).roles).toEqual(["clerk"]);
});

test("final, redrafted, mid-term, standalone and unrelated report states stay distinct",()=>{
  expect(signatureControls({...checkIn,tenantPresent:false,locked:true})).toEqual({roles:[],canEmail:false});
  expect(signatureControls({...checkIn,tenantPresent:false,complete:false})).toEqual({roles:[],canEmail:false});
  expect(signatureControls({...checkIn,complete:true,tenantPresent:true}).roles).toEqual(["clerk","tenant"]);
  expect(signatureControls({...checkIn,type:"inventory_only",tenantPresent:false})).toEqual({roles:["clerk"],canEmail:false});
  expect(signatureControls({...checkIn,type:"mid_term",complete:false})).toEqual({roles:["tenant"],canEmail:false});
  expect(signatureControls({...checkIn,type:"mid_term",tenantPresent:false})).toEqual({roles:[],canEmail:false});
  expect(signatureControls({...checkIn,type:"mid_term",hasTenant:true})).toEqual({roles:[],canEmail:false});
  expect(signatureControls({...checkIn,type:undefined})).toEqual({roles:[],canEmail:false});
});
