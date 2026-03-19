import { app, BrowserWindow, ipcMain, shell, globalShortcut } from "electron";
import { spawn, type ChildProcess } from "child_process";
import path from "path";
import { randomUUID } from "crypto";

let serverProcess: ChildProcess | null = null;
let mainWindow: BrowserWindow | null = null;

// Single instance lock to prevent multiple app instances
const shouldQuit = app.requestSingleInstanceLock();
if (!shouldQuit) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      if (!mainWindow.isVisible()) mainWindow.show();
      mainWindow.focus();
    }
  });
}

type DownloadSaveRequest = {
  id: string;
  url: string;
  filename: string;
  totalBytes: number;
  mimeType: string;
};

const pendingSaveResolvers = new Map<string, (savePath: string | null) => void>();
const overriddenSavePaths = new Map<string, string[]>();
const wiredSessions = new WeakSet<Electron.Session>();

function downloadKey(url: string, filename: string): string {
  return `${url}::${filename}`;
}

function enqueueOverriddenPath(url: string, filename: string, savePath: string): void {
  const key = downloadKey(url, filename);
  const queue = overriddenSavePaths.get(key) ?? [];
  queue.push(savePath);
  overriddenSavePaths.set(key, queue);
}

function dequeueOverriddenPath(url: string, filename: string): string | null {
  const key = downloadKey(url, filename);
  const queue = overriddenSavePaths.get(key);
  if (!queue || queue.length === 0) return null;
  const value = queue.shift() ?? null;
  if (queue.length === 0) {
    overriddenSavePaths.delete(key);
  } else {
    overriddenSavePaths.set(key, queue);
  }
  return value;
}

function requestSavePathFromRenderer(win: BrowserWindow, payload: DownloadSaveRequest): Promise<string | null> {
  return new Promise((resolve) => {
    const timeout = setTimeout(() => {
      pendingSaveResolvers.delete(payload.id);
      resolve(null);
    }, 120000);

    pendingSaveResolvers.set(payload.id, (savePath) => {
      clearTimeout(timeout);
      pendingSaveResolvers.delete(payload.id);
      resolve(savePath);
    });

    if (win.isDestroyed()) {
      clearTimeout(timeout);
      pendingSaveResolvers.delete(payload.id);
      resolve(null);
      return;
    }

    win.webContents.send("downloads:save-path-request", payload);
  });
}

function wireDownloadInterceptor(win: BrowserWindow): void {
  if (wiredSessions.has(win.webContents.session)) {
    return;
  }
  wiredSessions.add(win.webContents.session);

  win.webContents.session.on("will-download", (event, item) => {
    const url = item.getURLChain().at(-1) || item.getURL();
    const filename = item.getFilename();
    const existingSavePath = dequeueOverriddenPath(url, filename);

    if (existingSavePath) {
      item.setSavePath(existingSavePath);
      return;
    }

    event.preventDefault();

    const payload: DownloadSaveRequest = {
      id: randomUUID(),
      url,
      filename,
      totalBytes: item.getTotalBytes(),
      mimeType: item.getMimeType(),
    };

    void (async () => {
      const chosenPath = await requestSavePathFromRenderer(win, payload);
      if (!chosenPath || win.isDestroyed()) {
        return;
      }
      enqueueOverriddenPath(url, filename, chosenPath);
      win.webContents.downloadURL(url);
    })();
  });
}

function getServerEntryPath(): string {
  return path.join(app.getAppPath(), "dist", "index.cjs");
}

function startServer(): Promise<number> {
  return new Promise((resolve, reject) => {
    const serverEntry = getServerEntryPath();
    serverProcess = spawn(process.execPath, [serverEntry], {
      env: {
        ...process.env,
        ELECTRON_RUN_AS_NODE: "1",
        NODE_ENV: "production",
        PORT: "0",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });

    const timeout = setTimeout(() => {
      reject(new Error("Timed out waiting for internal server startup"));
    }, 15000);

    const handleOutput = (chunk: Buffer) => {
      const text = chunk.toString();
      const match = text.match(/serving on port (\d+)/i);
      if (match) {
        clearTimeout(timeout);
        resolve(Number(match[1]));
      }
    };

    if (!serverProcess.stdout || !serverProcess.stderr) {
      clearTimeout(timeout);
      reject(new Error("Internal server process streams are not available"));
      return;
    }

    serverProcess.stdout.on("data", handleOutput);

    serverProcess.stderr.on("data", (chunk) => {
      const text = chunk.toString();
      process.stderr.write(text);
    });

    serverProcess.on("exit", (code) => {
      clearTimeout(timeout);
      if (code !== 0) {
        reject(new Error(`Internal server exited with code ${code}`));
      }
    });
  });
}

function createWindow(serverPort: number): void {
  const win = new BrowserWindow({
    show: false,
    width: 1400,
    height: 900,
    minWidth: 960,
    minHeight: 640,
    title: "Nexplorer",
    autoHideMenuBar: true,
    backgroundColor: "#020617",
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      preload: path.join(app.getAppPath(), "dist", "electron", "preload.cjs"),
    },
  });

  mainWindow = win;

  wireDownloadInterceptor(win);

  win.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: "deny" };
  });

  void win.loadURL(`http://127.0.0.1:${serverPort}`);
  win.show();
}

app.whenReady().then(async () => {
  try {
    const serverPort = await startServer();
    createWindow(serverPort);
  } catch (error) {
    console.error(error);
    app.quit();
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("before-quit", () => {
  if (serverProcess && !serverProcess.killed) {
    serverProcess.kill("SIGTERM");
  }
  Array.from(pendingSaveResolvers.values()).forEach((resolver) => resolver(null));
  pendingSaveResolvers.clear();
});

ipcMain.on("downloads:save-path-response", (_event, payload: { id?: string; savePath?: string | null }) => {
  if (!payload.id) return;
  const resolver = pendingSaveResolvers.get(payload.id);
  if (!resolver) return;
  resolver(payload.savePath ?? null);
});

ipcMain.on("app:register-global-shortcut", (_event, enableShortcut: boolean) => {
  if (enableShortcut) {
    const shortcuts = [
      { key: "CommandOrControl+Alt+F", label: "Ctrl+Alt+F / Cmd+Alt+F" },
    ];

    // Windows-specific
    if (process.platform === "win32") {
      shortcuts.push({ key: "Win+E", label: "Windows+E" });
    }

    // macOS-specific
    if (process.platform === "darwin") {
      shortcuts.push({ key: "Cmd+Shift+E", label: "Cmd+Shift+E" });
    }

    for (const shortcut of shortcuts) {
      try {
        globalShortcut.register(shortcut.key, () => {
          if (mainWindow) {
            if (mainWindow.isMinimized()) {
              mainWindow.restore();
            } else if (mainWindow.isVisible()) {
              mainWindow.hide();
            } else {
              mainWindow.show();
            }
            mainWindow.focus();
          }
        });
      } catch (error) {
        console.error(`Failed to register shortcut ${shortcut.label}:`, error);
      }
    }
  } else {
    globalShortcut.unregisterAll();
  }
});
