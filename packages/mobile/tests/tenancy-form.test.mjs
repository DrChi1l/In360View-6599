import {test} from "node:test";
import assert from "node:assert/strict";
import {savedTenantFields,tenancyInput,withSavedTenancy} from "../lib/tenancy-form.ts";
test("one or multiple tenants with optional details use the existing server contract",()=>{
 assert.deepEqual(tenancyInput("fictional-1"," Alex Example\n Morgan Example "," "," "),{propertyId:"fictional-1",names:"Alex Example\n Morgan Example",tenantEmail:null,startDate:null});
 assert.deepEqual(tenancyInput("fictional-1","Alex Example"," alex@example.com ","21/12/2026"),{propertyId:"fictional-1",names:"Alex Example",tenantEmail:"alex@example.com",startDate:"2026-12-21"});
});
test("UK and ISO dates work; invalid dates and email show a save error",()=>{
 assert.equal(tenancyInput("fictional-1","Alex","","1/2/2027").startDate,"2027-02-01");
 assert.equal(tenancyInput("fictional-1","Alex","","2028-02-29").startDate,"2028-02-29");
 assert.throws(()=>tenancyInput("fictional-1","Alex","","29/02/2027"),/valid start date/);
 assert.throws(()=>tenancyInput("fictional-1","Alex","invalid",""),/email/);
 assert.throws(()=>tenancyInput("fictional-1"," ","",""),/names/);
});
test("new and reused server tenancies appear once and remain selectable immediately",()=>{
 const first={id:"ten-1",tenantName:"Alex Example",tenantEmail:null,startDate:null};
 const second={id:"ten-2",tenantName:"Morgan Example",tenantEmail:null,startDate:"2026-12-21"};
 assert.deepEqual(withSavedTenancy([first],second),[second,first]);
 const reused={...first,startDate:"2026-12-19",reused:true};
 assert.deepEqual(withSavedTenancy([second,first],reused),[second,{...first,startDate:"2026-12-19"}]);
});

test("existing property tenant details prefill without creating a tenancy or guessing dates",()=>{
 assert.deepEqual(savedTenantFields("Alex Example","alex@example.com"),{names:"Alex Example",email:"alex@example.com"});
 assert.deepEqual(savedTenantFields(null,null),{names:"",email:""});
 const initial=savedTenantFields("Alex Example","alex@example.com");
 assert.deepEqual(tenancyInput("fictional-1",initial.names,initial.email,""),{propertyId:"fictional-1",names:"Alex Example",tenantEmail:"alex@example.com",startDate:null});
 assert.equal(tenancyInput("fictional-1","New Tenant","","").tenantEmail,null);
});
