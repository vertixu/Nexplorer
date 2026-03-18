import { contextBridge, ipcRenderer } from "electron";

type DownloadSaveRequest = {
  id: string;
  url: string;
  filename: string;
  totalBytes: number;
  mimeType: string;
};

type DownloadSaveResponse = {
  id: string;
  savePath: string | null;
};

contextBridge.exposeInMainWorld("electronDownloads", {
  onSaveRequest: (callback: (request: DownloadSaveRequest) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: DownloadSaveRequest) => {
      callback(payload);
    };
    ipcRenderer.on("downloads:save-path-request", listener);
    return () => {
      ipcRenderer.removeListener("downloads:save-path-request", listener);
    };
  },
  respondSavePath: (response: DownloadSaveResponse) => {
    ipcRenderer.send("downloads:save-path-response", response);
  },
});

contextBridge.exposeInMainWorld("electronShortcut", {
  registerGlobalShortcut: (enable: boolean) => {
    ipcRenderer.send("app:register-global-shortcut", enable);
  },
});
