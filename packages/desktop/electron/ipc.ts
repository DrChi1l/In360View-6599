import { ipcMain, dialog, Notification, shell, type BrowserWindow } from "electron";
import fs from "node:fs/promises";
import { desktopLinkChannels } from "./link-channels";
import { parseExternalUrl } from "./link-urls";

// IPC backing window.electronAPI; keep preload and renderer types in sync.
export function registerIpcHandlers(
  getWindow: () => BrowserWindow | null,
  isTrustedRendererUrl: (url: string) => boolean,
) {
  ipcMain.handle(desktopLinkChannels.external, async (event, value: unknown) => {
    const win = getWindow();
    const frame = event.senderFrame;
    if (!win || win.isDestroyed() || !frame || frame !== win.webContents.mainFrame || !isTrustedRendererUrl(frame.url)) {
      throw new Error("External browser requests are only allowed from the desktop app.");
    }
    const url = parseExternalUrl(value);
    if (!url) throw new Error("Only HTTP(S) URLs can be opened.");
    await shell.openExternal(url);
  });

  // Dialog
  ipcMain.handle("dialog:open", async (_, opts) => {
    const result = await dialog.showOpenDialog(opts);
    return result.canceled ? [] : result.filePaths;
  });

  ipcMain.handle("dialog:save", async (_, opts) => {
    const result = await dialog.showSaveDialog(opts);
    return result.canceled ? null : result.filePath;
  });

  // File system
  ipcMain.handle("fs:read", async (_, filePath: string) => {
    return fs.readFile(filePath, "utf-8");
  });

  ipcMain.handle("fs:write", async (_, filePath: string, data: string) => {
    await fs.writeFile(filePath, data, "utf-8");
  });

  // Notifications
  ipcMain.handle("notification:show", (_, title: string, body: string) => {
    new Notification({ title, body }).show();
  });

  // Window controls
  ipcMain.handle("window:minimize", () => getWindow()?.minimize());
  ipcMain.handle("window:maximize", () => {
    const win = getWindow();
    if (win?.isMaximized()) {
      win.unmaximize();
    } else {
      win?.maximize();
    }
  });
  ipcMain.handle("window:close", () => getWindow()?.close());
}
