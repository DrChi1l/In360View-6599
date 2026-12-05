import { Alert, Linking, Pressable, Text, View } from "react-native";

export const legalUrls = {
  platformPrivacy: "https://www.in360view.co.uk/privacy",
  bookingTerms: "https://www.in360view.co.uk/terms",
  inspectionPrivacy: "https://www.in360view.co.uk/terms#privacy",
} as const;

export function openLegalUrl(url: typeof legalUrls[keyof typeof legalUrls]) {
  void Linking.openURL(url).catch(() => Alert.alert(
    "Unable to open this page",
    "Reconnect to the internet or visit " + url + " in your browser."
  ));
}

export function LegalLinks({ color }: { color: string }) {
  return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14 }}>
    <Pressable accessibilityRole="link" onPress={() => openLegalUrl(legalUrls.platformPrivacy)} style={{ minHeight: 44, justifyContent: "center" }}>
      <Text style={{ color, fontSize: 13, fontWeight: "600", textDecorationLine: "underline" }}>Platform privacy</Text>
    </Pressable>
    <Pressable accessibilityRole="link" onPress={() => openLegalUrl(legalUrls.bookingTerms)} style={{ minHeight: 44, justifyContent: "center" }}>
      <Text style={{ color, fontSize: 13, fontWeight: "600", textDecorationLine: "underline" }}>Inspection booking terms</Text>
    </Pressable>
  </View>;
}
