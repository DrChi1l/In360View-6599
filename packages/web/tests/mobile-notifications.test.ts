import {describe,expect,test} from "bun:test";
import {mobilePushMessage,mobilePushToken} from "../src/api/lib/mobile-push-message";

describe("mobile notification transport",()=>{
 test("only accepts Expo device token formats",()=>{
  expect(mobilePushToken.test("ExpoPushToken[xxxxxxxxxxxxxxxxxxxxxx]")).toBe(true);
  expect(mobilePushToken.test("ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]")).toBe(true);
  for(const input of ["https://example.com","ExpoPushToken[abc]","ExpoPushToken[../../../../../../]","ExpoPushToken[xxxxxxxxxxxxxxxxxxxxxx]\n"])
    expect(mobilePushToken.test(input)).toBe(false);
 });
 test("uses the same generic push for both events and does not expose private data",()=>{
  expect(mobilePushMessage("ExpoPushToken[xxxxxxxxxxxxxxxxxxxxxx]")).toEqual({
   to:"ExpoPushToken[xxxxxxxxxxxxxxxxxxxxxx]", title:"In360View", body:"You have a new admin notification.",
   sound:"default", channelId:"admin-updates", ttl:3600, data:{screen:"admin-notifications"},
  });
 });
});
