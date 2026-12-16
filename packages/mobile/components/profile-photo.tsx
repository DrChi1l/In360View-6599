import { Image, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as ImagePicker from "expo-image-picker";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import * as FileSystem from "expo-file-system/legacy";
import { client } from "@/lib/api";
import { useColors } from "@/hooks/use-colors";
import { useLanguage } from "@/lib/language";
import { Action, Line } from "@/components/mobile-ui";

export function ProfilePhoto({ userId, name, email, detail }: {
  userId: string; name: string; email: string; detail?: string;
}) {
  const c = useColors(), { t } = useLanguage();
  const key = ["account-profile-photo", userId] as const;
  const cache = useQueryClient();
  const photo = useQuery({ queryKey: key, queryFn: () => client.account.profilePhoto(), retry: false });
  const save = useMutation({
    mutationFn: async () => {
      const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1, exif: false });
      if (picked.canceled) return;
      const asset = picked.assets[0];
      if (!asset?.width || !asset.height) throw Error(t("This image couldn’t be opened. Try a JPEG or PNG."));
      const side = Math.min(asset.width, asset.height);
      const image = await manipulateAsync(asset.uri, [
        { crop: { originX: Math.floor((asset.width - side) / 2), originY: Math.floor((asset.height - side) / 2), width: side, height: side } },
        { resize: { width: 320, height: 320 } },
      ], { format: SaveFormat.PNG, base64: true });
      try {
        if (!image.base64) throw Error(t("Unable to prepare the profile photo."));
        return await client.account.saveProfilePhoto({ png: image.base64 });
      } finally {
        if (image.uri.startsWith("file:")) await FileSystem.deleteAsync(image.uri, { idempotent: true }).catch(() => {});
      }
    },
    onSuccess: value => { if (value?.userId === userId) cache.setQueryData(key, value); },
  });
  const remove = useMutation({
    mutationFn: () => client.account.removeProfilePhoto(),
    onSuccess: value => { if (value.userId === userId) cache.setQueryData(key, value); },
  });
  const png = photo.data?.userId === userId ? photo.data.png : null;
  const busy = save.isPending || remove.isPending;
  const error = save.error ?? remove.error ?? photo.error;
  return <>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View style={{ height: 58, width: 58, borderRadius: 29, overflow: "hidden", backgroundColor: c.accent,
        alignItems: "center", justifyContent: "center" }}>
        {png
          ? <Image accessible accessibilityLabel={t("Your profile photo")} source={{ uri: "data:image/png;base64," + png }} style={{ width: 58, height: 58 }} />
          : <Ionicons name="person-outline" size={23} color={c.primary} />}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.foreground, fontSize: 17, fontWeight: "700" }}>{name}</Text>
        <Line muted>{email}</Line>
        {!!detail && <Line muted>{detail}</Line>}
      </View>
    </View>
    <View style={{flexDirection:"row",flexWrap:"wrap",gap:8,marginTop:3}}>
      <View style={{flexGrow:1}}><Action kind="secondary" icon="camera-outline" label={t(save.isPending ? "Saving photo…" : png ? "Change photo" : "Add profile photo")} disabled={busy}
        onPress={() => { remove.reset(); save.mutate(); }}/></View>
      {!!png && <Action kind="quiet" label={t(remove.isPending ? "Removing…" : "Remove photo")} disabled={busy}
        onPress={() => { save.reset(); remove.mutate(); }}/>}
    </View>
    <Line muted>{t("Your profile photo is visible only in your account. It won’t appear on reports or invoices.")}</Line>
    {!!error && <Text accessibilityRole="alert" style={{ color: c.destructive }}>{error.message}</Text>}
  </>;
}
