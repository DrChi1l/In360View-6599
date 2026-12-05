export const DESKTOP_PROTOCOL = "in360view-desktop";

export function parseDesktopLink(value: string) {
  if (!value.startsWith(`${DESKTOP_PROTOCOL}://`) || value.length > 8192) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol === `${DESKTOP_PROTOCOL}:` && url.hostname && !url.username && !url.password) {
      return url.href;
    }
  } catch {
    // Ignore malformed URLs; they should never reach the renderer.
  }
  return undefined;
}

export function desktopLinkFromArgv(argv: readonly string[]) {
  for (const value of argv) {
    const link = parseDesktopLink(value);
    if (link) return link;
  }
  return undefined;
}

export function parseExternalUrl(value: unknown) {
  if (typeof value !== "string") return undefined;
  try {
    const url = new URL(value);
    if ((url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password) {
      return url.href;
    }
  } catch {
    // Reject malformed URLs without launching a browser.
  }
  return undefined;
}
