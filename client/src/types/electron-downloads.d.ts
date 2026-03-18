export {};

declare global {
  interface Window {
    electronDownloads?: {
      onSaveRequest: (
        callback: (request: {
          id: string;
          url: string;
          filename: string;
          totalBytes: number;
          mimeType: string;
        }) => void,
      ) => () => void;
      respondSavePath: (response: { id: string; savePath: string | null }) => void;
    };
  }
}
