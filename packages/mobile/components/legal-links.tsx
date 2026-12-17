import { Alert, Linking, Pressable, StyleSheet, Text, View } from "react-native";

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
  return <View style={styles.footer}>
    <Pressable accessibilityRole="link" onPress={() => openLegalUrl(legalUrls.platformPrivacy)} style={styles.link}>
      <Text style={[styles.label, { color }]}>Platform privacy</Text>
    </Pressable>
    <Pressable accessibilityRole="link" onPress={() => openLegalUrl(legalUrls.bookingTerms)} style={styles.link}>
      <Text style={[styles.label, { color }]}>Inspection booking terms</Text>
    </Pressable>
  </View>;
}

const styles = StyleSheet.create({
  footer: {
    alignSelf: "center",
    width: "100%",
    maxWidth: 396,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "stretch",
    justifyContent: "center",
    columnGap: 12,
    rowGap: 0,
    marginTop: 12,
  },
  link: {
    flexBasis: 128,
    flexGrow: 1,
    maxWidth: 192,
    minHeight: 44,
    paddingHorizontal: 6,
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "600",
    textAlign: "center",
    textDecorationLine: "underline",
  },
});
