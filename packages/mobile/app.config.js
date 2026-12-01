// Fail closed for remote builds with missing or unsafe public authentication settings.
// Expo Go does not support this app's SQLCipher configuration.
module.exports = ({ config }) => {
  if (process.env.EAS_BUILD === "true") {
    const url = (process.env.EXPO_PUBLIC_SUPABASE_URL || "").trim();
    const key = (process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "").trim();
    let anon = false;
    if (key.startsWith("sb_publishable_")) anon = true;
    else {
      try {
        const parts = key.split(".");
        anon = parts.length === 3 && JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")).role === "anon";
      } catch {}
    }
    if (!/^https:\/\/[a-z0-9.-]+(?::443)?\/?$/i.test(url) || !anon) {
      throw new Error("Configure EXPO_PUBLIC_SUPABASE_URL and a Supabase publishable/anon key in the selected EAS environment. Never use service_role or sb_secret_ credentials.");
    }
  }
  return { ...config, userInterfaceStyle: 'light', backgroundColor: '#FFFFFF' };
};
