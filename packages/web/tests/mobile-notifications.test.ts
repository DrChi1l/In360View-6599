import {describe,expect,test} from "bun:test";
import {hasCustomerBookingChange,mobilePushMessage,mobilePushToken,type MobileEventKind} from "../src/api/lib/mobile-push-message";

describe("mobile notification transport",()=>{
 const token="ExpoPushToken[xxxxxxxxxxxxxxxxxxxxxx]";
 test("only accepts Expo device token formats",()=>{
  expect(mobilePushToken.test(token)).toBe(true);
  expect(mobilePushToken.test("ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]")).toBe(true);
  for(const input of ["https://example.com","ExpoPushToken[abc]","ExpoPushToken[../../../../../../]","ExpoPushToken[xxxxxxxxxxxxxxxxxxxxxx]\n"])
    expect(mobilePushToken.test(input)).toBe(false);
 });
 test("uses meaningful lock-screen text without any private identifiers or details",()=>{
  const expected={
   booking_created:["A new booking has come in.","admin-notifications"],
   waitlist_joined:["A new Founding 50 signup was confirmed.","admin-notifications"],
   booking_updated:["Your booking has been updated.","my-booking-updates"],
   report_ready:["Your completed inspection report is ready.","published-reports"],
  } satisfies Record<MobileEventKind,string[]>;
  for(const kind of Object.keys(expected) as MobileEventKind[]){
   const [body,screen]=expected[kind];expect(mobilePushMessage(token,kind)).toEqual({
    to:token,title:"In360View",body,sound:"default",channelId:"account-updates",ttl:1800,data:{screen},
   });
  }
 });
 test("only customer-visible booking changes can trigger a push",()=>{
  const before={status:"new",confirmedDate:null,confirmedTime:null,internalNotes:"old"};
  const unchanged={...before,internalNotes:"new only private notes"};
  expect(hasCustomerBookingChange(before,unchanged)).toBe(false);
  expect(hasCustomerBookingChange(before,{...before,status:"confirmed"})).toBe(true);
  expect(hasCustomerBookingChange(before,{...before,confirmedDate:"2027-01-02"})).toBe(true);
  expect(hasCustomerBookingChange(before,{...before,confirmedTime:"16:00"})).toBe(true);
 });
});
