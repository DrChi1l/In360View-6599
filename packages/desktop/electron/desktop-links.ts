import { ipcMain, type BrowserWindow, type IpcMainEvent } from "electron";
import { desktopLinkFromArgv, parseDesktopLink } from "./link-urls";

import { desktopLinkChannels } from "./link-channels";

export function createDesktopLinks(
  getWindow: () => BrowserWindow | null,
  isTrustedRendererUrl: (url: string) => boolean,
) {
  const pending: string[] = [];
  let subscribed: Electron.WebFrameMain | undefined;

  function currentFrame() {
    const win = getWindow();
    return win && !win.isDestroyed() && !win.webContents.isDestroyed()
      ? win.webContents.mainFrame
      : undefined;
  }

  function isTrusted(event: IpcMainEvent) {
    return Boolean(event.senderFrame && event.senderFrame === currentFrame() && isTrustedRendererUrl(event.senderFrame.url));
  }

  function flush() {
    const frame = currentFrame();
    if (!frame || frame !== subscribed || !isTrustedRendererUrl(frame.url)) return;
    for (const link of pending.splice(0)) frame.send(desktopLinkChannels.received, link);
  }

  ipcMain.on(desktopLinkChannels.subscribe, event => {
    if (!isTrusted(event)) return;
    subscribed = event.senderFrame ?? undefined;
    flush();
  });
  ipcMain.on(desktopLinkChannels.unsubscribe, event => {
    if (isTrusted(event) && subscribed === event.senderFrame) subscribed = undefined;
  });

  function receive(value: string) {
    const link = parseDesktopLink(value);
    if (!link) return;
    if (pending.length === 20) pending.shift();
    pending.push(link);
    flush();
  }

  return {
    receive,
    receiveArgv(argv: readonly string[]) {
      const link = desktopLinkFromArgv(argv);
      if (link) receive(link);
    },
    resetRenderer() {
      subscribed = undefined;
    },
  };
}
