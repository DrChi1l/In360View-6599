import { ipcRenderer, contextBridge } from "electron";
import { desktopLinkChannels } from "./link-channels";

let linkListeners = 0;
function onDeepLink(callback: (url: string) => void) {
  const listener = (_event: Electron.IpcRendererEvent, url: string) => callback(url);
  ipcRenderer.on(desktopLinkChannels.received, listener);
  if (++linkListeners === 1) ipcRenderer.send(desktopLinkChannels.subscribe);
  let active = true;
  return () => {
    if (!active) return;
    active = false;
    ipcRenderer.removeListener(desktopLinkChannels.received, listener);
    if (--linkListeners === 0) ipcRenderer.send(desktopLinkChannels.unsubscribe);
  };
}

contextBridge.exposeInMainWorld("electronAPI", {
  platform: process.platform,

  // Dialog
  showOpenDialog: (opts: Electron.OpenDialogOptions) => ipcRenderer.invoke("dialog:open", opts),
  showSaveDialog: (opts: Electron.SaveDialogOptions) => ipcRenderer.invoke("dialog:save", opts),

  // File system
  readFile: (path: string) => ipcRenderer.invoke("fs:read", path),
  writeFile: (path: string, data: string) => ipcRenderer.invoke("fs:write", path, data),

  // Shell — opens in the user's default browser, http(s) only (enforced in the main process)
  openExternal: (url: string): Promise<void> => ipcRenderer.invoke(desktopLinkChannels.external, url),

  // Notifications
  showNotification: (title: string, body: string) =>
    ipcRenderer.invoke("notification:show", title, body),

  // Window controls
  minimize: () => ipcRenderer.invoke("window:minimize"),
  maximize: () => ipcRenderer.invoke("window:maximize"),
  close: () => ipcRenderer.invoke("window:close"),

  // OS deep links on the project-owned desktop scheme.
  onDeepLink,
});
