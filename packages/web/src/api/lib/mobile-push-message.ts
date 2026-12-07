export const mobilePushToken = /^(?:ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]{15,100}\](?![\s\S])/;
// Keep both kinds indistinguishable outside the app. No case IDs, names, addresses,
// email addresses or signup positions go to Expo, APNs, FCM or the lock screen.
export function mobilePushMessage(token: string) {
  return { to: token, title: "In360View", body: "You have a new admin notification.",
    sound: "default", channelId: "admin-updates", ttl: 3600, data: { screen: "admin-notifications" } };
}
