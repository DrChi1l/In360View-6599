export const mobilePushToken = /^(?:ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]{15,100}\](?![\s\S])/;

const alerts={
 booking_created:{body:"A new booking has come in.",screen:"admin-notifications"},
 waitlist_joined:{body:"A new Founding 50 signup was confirmed.",screen:"admin-notifications"},
 booking_updated:{body:"Your booking has been updated.",screen:"my-booking-updates"},
 report_ready:{body:"Your completed inspection report is ready.",screen:"published-reports"},
} as const;
export type MobileEvent=
 | {kind:"booking_created"|"waitlist_joined"}
 | {kind:"booking_updated";bookingId:string}
 | {kind:"report_ready";reportId:string;recipientId:string};
export type MobileEventKind=MobileEvent["kind"];

/** Only a generic message and a fixed screen name reach the push provider/lock screen. */
export function mobilePushMessage(token:string,kind:MobileEventKind) {
 const alert=alerts[kind];
 return {to:token,title:"In360View",body:alert.body,sound:"default",
  channelId:"account-updates",ttl:1800,data:{screen:alert.screen}};
}

type BookingState={status:string;confirmedDate:string|null;confirmedTime:string|null};
export function hasCustomerBookingChange(before:BookingState,after:BookingState){
 return before.status!==after.status||before.confirmedDate!==after.confirmedDate||before.confirmedTime!==after.confirmedTime;
}
