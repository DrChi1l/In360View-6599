import { app, BrowserWindow } from "electron";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createDesktopLinks } from "./desktop-links";
import { DESKTOP_PROTOCOL } from "./link-urls";
import { registerIpcHandlers } from "./ipc";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const isDev = process.env.NODE_ENV !== "production";
const WEB_DEV_URL = process.env.WEBSITE_URL ?? "http://localhost:3000";
const WEB_ENTRY = path.join(__dirname, "../web-dist/index.html");

let win: BrowserWindow | null = null;
const getWindow = () => win;

function isTrustedRendererUrl(value: string) {
  try {
    const url = new URL(value);
    if (isDev) return ["https:", "http:"].includes(url.protocol) && url.origin === new URL(WEB_DEV_URL).origin;
    url.hash = "";
    url.search = "";
    return url.href === pathToFileURL(WEB_ENTRY).href;
  } catch {
    return false;
  }
}

const deepLinks = createDesktopLinks(getWindow, isTrustedRendererUrl);

function registerProtocol() {
  if (process.defaultApp && process.argv[1]) {
    app.setAsDefaultProtocolClient(DESKTOP_PROTOCOL, process.execPath, [path.resolve(process.argv[1])]);
  } else {
    app.setAsDefaultProtocolClient(DESKTOP_PROTOCOL);
  }
}

function createWindow() {
  win = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });

  win.webContents.on("did-start-navigation", (_event, _url, isInPlace, isMainFrame) => {
    if (isMainFrame && !isInPlace) deepLinks.resetRenderer();
  });
  win.on("closed", () => {
    deepLinks.resetRenderer();
    win = null;
  });

  if (isDev) {
    win.loadURL(WEB_DEV_URL);
  } else {
    win.loadFile(WEB_ENTRY);
  }
}

registerIpcHandlers(getWindow, isTrustedRendererUrl);

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
    win = null;
  }
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

// Windows/Linux deliver deep links as argv — of a second instance while the app
// is running, of this instance on cold start. Keep one instance and forward both.
if (app.requestSingleInstanceLock()) {
  // Register before ready: macOS can deliver the event during a cold start.
  app.on("open-url", (event, url) => {
    event.preventDefault();
    deepLinks.receive(url);
  });
  app.on("second-instance", (_event, argv) => {
    const existing = getWindow();
    if (existing && !existing.isDestroyed()) {
      if (existing.isMinimized()) existing.restore();
      existing.focus();
    }
    deepLinks.receiveArgv(argv);
  });
  app.whenReady().then(() => {
    registerProtocol();
    createWindow();
    deepLinks.receiveArgv(process.argv);
  });
} else {
  app.quit();
}
