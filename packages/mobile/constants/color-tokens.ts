/**
 * App color tokens. Recolor these to brand the app — every screen and component
 * reads from here via `useColors()` (see `hooks/use-colors.ts`), so changing a
 * value here updates the whole app in both light and dark mode.
 *
 * The token names mirror the web app's design tokens (`packages/web/src/web/styles.css`)
 * so the two platforms share one vocabulary: `background`, `foreground`, `card`,
 * `primary`, `muted`, `border`, etc. Values are plain hex/rgba strings — React
 * Native's StyleSheet does not support CSS color functions like `oklch()`.
 */
export const Colors = {
  light: {
    background: "#F7F8FA",
    foreground: "#171A26",
    card: "#FFFFFF",
    cardForeground: "#171717",
    primary: "#12065C",
    primaryForeground: "#FAFAFA",
    secondary: "#F5F5F5",
    secondaryForeground: "#1F1F1F",
    muted: "#F5F5F5",
    mutedForeground: "#626878",
    accent: "#F1F2F4",
    accentForeground: "#1F1F1F",
    border: "#E0E3EA",
    destructive: "#DC2626",
    success: "#16A34A",
    warning: "#D97706",
  },
  dark: {
    background: "#10121B",
    foreground: "#FAFAFA",
    card: "#191D2A",
    cardForeground: "#F6F7FC",
    primary: "#C9BEFF",
    primaryForeground: "#211746",
    secondary: "#25283A",
    secondaryForeground: "#FAFAFA",
    muted: "#25283A",
    mutedForeground: "#B6BED4",
    accent: "#2C2946",
    accentForeground: "#FAFAFA",
    border: "#353C50",
    destructive: "#FF9191",
    success: "#22C55E",
    warning: "#F59E0B",
  },
} as const;

export type ColorScheme = keyof typeof Colors;
export type ThemeColors = (typeof Colors)[ColorScheme];


export const workspaceChrome = (scheme: ColorScheme) => {
  const c = Colors[scheme];
  return {
    surface: c.card,
    canvas: c.background,
    rule: c.border,
    label: c.mutedForeground,
    active: c.primary,
    activeSurface: scheme === "dark" ? "#332A57" : "#EFEBFF",
    statusBar: scheme === "dark" ? "light" : "dark",
    wordmark: scheme === "dark" ? "light" : "dark",
  } as const;
};

export function statusColors(scheme: ColorScheme, status: string) {
  if(scheme === "dark") {
    return status === "signed" ? {bg:"#173B35",fg:"#9BE8CA"}
      : status === "completed" ? {bg:"#202F51",fg:"#AEC9FF"}
      : {bg:"#43331D",fg:"#FCD48E"};
  }
  return status === "signed" ? {bg:"#E0F3EA",fg:"#08754D"}
    : status === "completed" ? {bg:"#E5EFFD",fg:"#175DB2"}
    : {bg:"#FFF2DB",fg:"#86500A"};
}
