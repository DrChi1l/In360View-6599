import { test } from "node:test";
import assert from "node:assert/strict";
import { bookingDownloadAllowed, bookingPropertyMatches, bookingReportType, dispatchMatches, finalLock, requiredEmails, recipientProof } from "../src/api/lib/booking-progress-policy";

test("only the booking contact's verified email can download", () => {
  assert.equal(bookingDownloadAllowed("a@example.test", "A@example.test"), true);
  assert.equal(bookingDownloadAllowed("a@example.test", "other@example.test"), false);
  assert.equal(bookingDownloadAllowed("a@example.test", null), false);
});
test("a repeat booking uses exact property and contact, not only street or postcode", () => {
  const booking={reference:"BK-NEW",propertyAddress:"72 Example Road, Example Town, HP1 1AA",contactEmail:"a@example.test"};
  const property={reference:"BK-OLD",addressLine1:"72 Example Road",addressLine2:null,city:"Example Town",postcode:"HP1 1AA",landlordEmail:"a@example.test"};
  assert.equal(bookingPropertyMatches(booking,property),true);
  assert.equal(bookingPropertyMatches(booking,{...property,landlordEmail:"b@example.test"}),false);
  assert.equal(bookingPropertyMatches(booking,{...property,addressLine1:"73 Example Road"}),false);
  assert.equal(bookingReportType("Check-In Inventory"),"check_in");
});
test("a draft and a completed but unlocked report cannot be final", () => {
  const lockedAt=new Date();
  assert.equal(finalLock({status:"completed",type:"check_in",lockedAt}),false);
  assert.equal(finalLock({status:"signed",type:"check_in",lockedAt:null}),false);
  assert.equal(finalLock({status:"signed",type:"check_in",lockedAt}),true);
  assert.equal(finalLock({status:"completed",type:"mid_term",lockedAt}),true);
});
test("dispatch must be for the same locked version and include every known booking recipient", () => {
  const lock=new Date("2026-12-10T21:00:00Z");
  const parties=requiredEmails({contactEmail:" Agent@example.test ",tenantEmail:"tenant@example.test"});
  const event={key:"pdf-a",lock:lock.toISOString(),recipients:parties.map(recipientProof)};
  assert.equal(dispatchMatches(JSON.stringify(event),"pdf-a",lock,parties),true);
  assert.equal(dispatchMatches(JSON.stringify(event),"pdf-b",lock,parties),false);
  assert.equal(dispatchMatches(JSON.stringify(event),"pdf-a",new Date(lock.getTime()+1),parties),false);
  assert.equal(dispatchMatches(JSON.stringify({...event,recipients:[recipientProof(parties[0])]}),"pdf-a",lock,parties),false);
  assert.equal(dispatchMatches("old unstructured entry","pdf-a",lock,parties),false);
});
