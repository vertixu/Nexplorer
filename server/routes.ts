import type { Express } from "express";
import type { Server } from "http";
import { storage } from "./storage";
import { api, type FileSystemResponse, type FileItem, type Drive, type FolderTreeNode, type UsageTreeNode } from "@shared/routes";
import { z } from "zod";
import fs from "fs/promises";
import fsSync from "fs";
import path from "path";
import os from "os";
import { execSync, spawn as spawnChild, spawnSync } from "child_process";
import { randomUUID } from "crypto";

async function getFileType(stat: any): Promise<FileItem['type']> {
  if (stat.isDirectory()) return "directory";
  if (stat.isFile()) return "file";
  if (stat.isSymbolicLink()) return "symlink";
  return "unknown";
}

async function buildFolderTree(
  rootPath: string,
  depth: number,
  showHiddenFiles: boolean,
  maxChildrenPerFolder = 200,
): Promise<FolderTreeNode> {
  const nodeName = path.basename(rootPath) || rootPath;

  if (depth <= 0) {
    return { name: nodeName, path: rootPath, children: [] };
  }

  let entries: fsSync.Dirent[] = [];
  try {
    entries = await fs.readdir(rootPath, { withFileTypes: true });
  } catch {
    return { name: nodeName, path: rootPath, children: [] };
  }

  const directoryEntries = entries
    .filter((entry) => entry.isDirectory())
    .filter((entry) => showHiddenFiles || !entry.name.startsWith("."))
    .sort((a, b) => a.name.localeCompare(b.name));

  const limited = directoryEntries.slice(0, maxChildrenPerFolder);
  const children = await Promise.all(
    limited.map(async (entry) => {
      const childPath = path.join(rootPath, entry.name);
      return buildFolderTree(childPath, depth - 1, showHiddenFiles, maxChildrenPerFolder);
    }),
  );

  return {
    name: nodeName,
    path: rootPath,
    children,
    hasMoreChildren: directoryEntries.length > limited.length,
  };
}

function shouldSkipHiddenPath(rootPath: string, targetPath: string, showHiddenFiles: boolean): boolean {
  if (showHiddenFiles) return false;
  if (targetPath === rootPath) return false;
  const relative = path.relative(rootPath, targetPath);
  if (!relative || relative.startsWith("..")) return false;
  return relative.split(path.sep).some((part) => part.startsWith("."));
}

async function buildUsageTreeFromDu(
  rootPath: string,
  depth: number,
  showHiddenFiles: boolean,
): Promise<UsageTreeNode> {
  const duOutput = await new Promise<string>((resolve, reject) => {
    // -x keeps du within one filesystem to avoid counting mounted external trees.
    // Use du-level excludes for hidden entries to keep directory totals consistent.
    const duArgs = ["-x", "-B1", "-a", "-d", String(depth)];
    if (!showHiddenFiles) {
      duArgs.push("--exclude=*/.*");
    }
    duArgs.push(rootPath);

    const proc = spawnChild("du", duArgs, {
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";

    proc.stdout?.on("data", (chunk: Buffer | string) => {
      stdout += chunk.toString();
    });

    proc.stderr?.on("data", (chunk: Buffer | string) => {
      stderr += chunk.toString();
    });

    proc.on("error", reject);
    proc.on("close", (_code) => {
      // du can exit non-zero due permission warnings but still produce useful output.
      if (!stdout.trim()) {
        reject(new Error(stderr || "Failed to collect disk usage"));
        return;
      }
      resolve(stdout);
    });
  });

  const lines = duOutput.split("\n").filter((line) => line.trim().length > 0);
  const nodeMap = new Map<string, UsageTreeNode>();

  for (const line of lines) {
    const splitAt = line.indexOf("\t");
    if (splitAt <= 0) continue;
    const sizePart = line.slice(0, splitAt).trim();
    const nodePath = line.slice(splitAt + 1).trim();
    const size = Number.parseInt(sizePart, 10);

    if (!Number.isFinite(size) || !nodePath.startsWith("/")) continue;
    if (shouldSkipHiddenPath(rootPath, nodePath, showHiddenFiles)) continue;

    let kind: "file" | "directory" = "file";
    try {
      kind = fsSync.lstatSync(nodePath).isDirectory() ? "directory" : "file";
    } catch {
      continue;
    }

    const name = path.basename(nodePath) || nodePath;
    nodeMap.set(nodePath, {
      name,
      path: nodePath,
      kind,
      size,
      children: [],
    });
  }

  if (!nodeMap.has(rootPath)) {
    nodeMap.set(rootPath, {
      name: path.basename(rootPath) || rootPath,
      path: rootPath,
      kind: "directory",
      size: 0,
      children: [],
    });
  }

  const entries = Array.from(nodeMap.values()).sort((a, b) => a.path.length - b.path.length);
  for (const node of entries) {
    if (node.path === rootPath) continue;
    const parentPath = path.dirname(node.path);
    const parent = nodeMap.get(parentPath);
    if (parent && parent.kind === "directory") {
      parent.children.push(node);
    }
  }

  for (const node of Array.from(nodeMap.values())) {
    if (node.children.length > 0) {
      node.children.sort((a: UsageTreeNode, b: UsageTreeNode) => {
        if (b.size !== a.size) return b.size - a.size;
        return a.name.localeCompare(b.name);
      });
    }
  }

  return nodeMap.get(rootPath)!;
}

function getDrives(): Drive[] {
  try {
    const output = execSync(
      "df -B1 -P -x tmpfs -x devtmpfs -x overlay -x squashfs -x proc -x sysfs -x cgroup2 -x mqueue -x debugfs -x tracefs 2>/dev/null | tail -n +2",
    ).toString();

    type DriveCandidate = Drive & { filesystem: string };
    const candidates: DriveCandidate[] = [];

    const mountScore = (mountPoint: string): number => {
      if (mountPoint === "/home") return 0;
      if (mountPoint === "/") return 1;
      if (mountPoint.startsWith("/run/media/")) return 2;
      if (mountPoint.startsWith("/media/")) return 3;
      if (mountPoint.startsWith("/mnt/")) return 4;
      if (mountPoint === "/boot") return 5;
      return 100 + mountPoint.split("/").filter(Boolean).length;
    };

    output.split("\n").forEach((line) => {
      if (!line.trim()) return;
      const parts = line.trim().split(/\s+/);
      if (parts.length < 6) return;

      const filesystem = parts[0];
      const totalSize = parseInt(parts[1], 10);
      const usedSize = parseInt(parts[2], 10);
      const availableSize = parseInt(parts[3], 10);
      const mountPoint = parts[5];

      const isRealDevice = /^\/dev\//.test(filesystem);
      const isUserMount =
        mountPoint === "/" ||
        mountPoint === "/home" ||
        mountPoint.startsWith("/mnt/") ||
        mountPoint.startsWith("/media/") ||
        mountPoint.startsWith("/run/media/");

      if (totalSize <= 0 || !mountPoint.startsWith("/") || (!isRealDevice && !isUserMount)) {
        return;
      }

        // Skip boot/efi partitions
        if (mountPoint === "/boot" || mountPoint === "/boot/efi") {
          return;
        }

        // Skip partitions that are suspiciously small and empty (likely boot/firmware partitions)
        if (totalSize < 100 * 1024 * 1024 && usedSize === 0) {
          return;
        }

      const shortName = filesystem.includes("/")
        ? filesystem.split("/").pop() || filesystem
        : filesystem;

      const drive: DriveCandidate = {
        filesystem,
        name: shortName,
        path: mountPoint,
        size: totalSize,
        available: availableSize,
        use: totalSize > 0 ? Math.round((usedSize / totalSize) * 100) : 0,
      };

      candidates.push(drive);
    });

    const byFilesystem = new Map<string, DriveCandidate>();
    for (const drive of candidates) {
      const key = /^\/dev\//.test(drive.filesystem) ? drive.filesystem : drive.path;
      const existing = byFilesystem.get(key);
      if (!existing || mountScore(drive.path) < mountScore(existing.path)) {
        byFilesystem.set(key, drive);
      }
    }

    const deduped = Array.from(byFilesystem.values()).sort((a, b) => {
      if (a.path === '/home') return -1;
      if (b.path === '/home') return 1;
      if (a.path === '/') return -1;
      if (b.path === '/') return 1;
      return a.path.localeCompare(b.path);
    });

    return deduped.map(({ filesystem: _filesystem, ...drive }) => drive);
  } catch (error) {
    console.error('Error getting drives:', error);
    return [];
  }
}

function resolveUserDir(kind: "DESKTOP" | "DOWNLOAD" | "DOCUMENTS", fallbackName: string): string {
  const home = os.homedir();
  try {
    const cmd = `xdg-user-dir ${kind} 2>/dev/null`;
    const output = execSync(cmd).toString().trim();
    if (output.startsWith("/")) {
      return output;
    }
  } catch {
    // Ignore and fallback.
  }

  return path.join(home, fallbackName);
}

async function pathExists(targetPath: string): Promise<boolean> {
  try {
    await fs.lstat(targetPath);
    return true;
  } catch {
    return false;
  }
}

async function deletePathStrict(targetPath: string): Promise<void> {
  const existedBefore = await pathExists(targetPath);
  if (!existedBefore) {
    throw new Error("Path not found");
  }

  try {
    await fs.rm(targetPath, { recursive: true, force: false, maxRetries: 2, retryDelay: 30 });
  } catch (error) {
    // Retry once after normalizing user write permissions for stubborn trash entries.
    spawnSync("chmod", ["-R", "u+rwX", targetPath], { stdio: "ignore" });
    await fs.rm(targetPath, { recursive: true, force: false, maxRetries: 2, retryDelay: 30 });
  }

  const existsAfter = await pathExists(targetPath);
  if (existsAfter) {
    throw new Error("Path still exists after delete attempt");
  }
}

function emitSse(res: import("express").Response, payload: Record<string, unknown>): void {
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

// ─── Archive Job Engine ────────────────────────────────────────────────────────
type ConflictDecision = "replace" | "skip" | "cancel";

interface ArchiveConflict {
  archivePath: string;
  existingPath: string;
}

interface ArchiveEvent {
  type: "info" | "progress" | "complete" | "error" | "cancelled";
  totalFiles?: number;
  processedFiles?: number;
  currentFile?: string;
  outputPath?: string;
  message?: string;
  conflicts?: ArchiveConflict[];
}

interface ArchiveJob {
  id: string;
  opType: "extract" | "pack";
  sseClients: Set<import("express").Response>;
  conflictResolvers: ((d: ConflictDecision) => void)[];
  proc: ReturnType<typeof spawnChild> | null;
  eventBuffer: ArchiveEvent[];
}

const archiveJobs = new Map<string, ArchiveJob>();
const ARCHIVE_MOUNT_ROOT = path.join(os.homedir(), ".cache", "elegant-explorer", "archive-mounts");

interface OpenWithApp {
  id: string;
  name: string;
  icon?: string;
  exec?: string;
  isDefault?: boolean;
}

function isArchiveVirtualPath(filePath: string): boolean {
  const rel = path.relative(ARCHIVE_MOUNT_ROOT, filePath);
  return rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel);
}

function archiveOpenId(sourcePath: string, stat: fsSync.Stats): string {
  const safeBase = path.basename(sourcePath).replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 64) || "archive";
  const signature = `${sourcePath}|${stat.size}|${stat.mtimeMs}`;
  const encoded = Buffer.from(signature).toString("base64url").slice(0, 40);
  return `${safeBase}-${encoded}`;
}

async function extractArchiveToDirectory(sourcePath: string, destPath: string, password?: string): Promise<{ ok: true } | { ok: false; message: string; passwordRequired?: boolean }> {
  const archType = getArchiveType(sourcePath);
  if (!archType) {
    return { ok: false, message: "Unsupported archive format" };
  }

  await fs.mkdir(destPath, { recursive: true });

  let cmd: string;
  let args: string[];

  if (archType === "zip") {
    cmd = "unzip";
    args = ["-o", "-qq"];
    if (password) {
      args.push("-P", password);
    }
    args.push(sourcePath, "-d", destPath);
  } else if (archType === "tar" || archType === "tar.gz" || archType === "tar.bz2" || archType === "tar.xz") {
    const zFlag = archType === "tar.gz" ? "z" : archType === "tar.bz2" ? "j" : archType === "tar.xz" ? "J" : "";
    cmd = "tar";
    args = [zFlag ? `-${zFlag}xf` : "-xf", sourcePath, "-C", destPath];
  } else {
    const sevenZip = getSevenZipBinary();
    if (!sevenZip) {
      return { ok: false, message: "Unsupported archive format or missing extractor. Install '7z' or '7zz'." };
    }
    cmd = sevenZip;
    args = ["x", "-y", sourcePath, `-o${destPath}`];
    args.push(password ? `-p${password}` : "-p");
  }

  const runCommand = (extraEnv?: Record<string, string>) => new Promise<{ code: number | null; output: string; spawnError?: string }>((resolve) => {
    const proc = spawnChild(cmd, args, {
      stdio: ["ignore", "pipe", "pipe"],
      env: extraEnv ? { ...process.env, ...extraEnv } : process.env,
    });
    let stdout = "";
    let stderr = "";

    proc.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
    });

    proc.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });

    proc.on("error", (err) => {
      resolve({ code: null, output: `${stdout}\n${stderr}`, spawnError: err.message });
    });

    proc.on("close", (code) => {
      resolve({ code, output: `${stdout}\n${stderr}`.trim() });
    });
  });

  const first = await runCommand();
  if (first.spawnError) {
    return { ok: false, message: `Failed to run '${cmd}': ${first.spawnError}` };
  }

  if (first.code === 0 || (archType === "zip" && first.code === 1)) {
    return { ok: true };
  }

  const firstErr = first.output.toLowerCase();
  const passwordRequired = (
    firstErr.includes("unable to get password") ||
    firstErr.includes("incorrect password") ||
    firstErr.includes("wrong password") ||
    firstErr.includes("password required") ||
    firstErr.includes("encrypted") ||
    firstErr.includes("can not open encrypted archive") ||
    firstErr.includes("enter password") ||
    firstErr.includes("data error in encrypted file") ||
    (firstErr.includes("break signaled") && !password)
  );

  if (passwordRequired) {
    return { ok: false, passwordRequired: true, message: "Archive password required or invalid password" };
  }

  const zipBombBlocked = archType === "zip" && (
    firstErr.includes("zipbomb") ||
    firstErr.includes("overlapped components")
  );

  if (zipBombBlocked) {
    const retry = await runCommand({ UNZIP_DISABLE_ZIPBOMB_DETECTION: "TRUE" });
    if (retry.spawnError) {
      return { ok: false, message: `Failed to run '${cmd}' fallback: ${retry.spawnError}` };
    }
    if (retry.code === 0 || retry.code === 1) {
      return { ok: true };
    }
    return {
      ok: false,
      message:
        retry.output.trim() ||
        `Extraction failed after zipbomb fallback (exit code ${retry.code ?? "unknown"})`,
    };
  }

  return {
    ok: false,
    message: first.output.trim() || `Extraction failed (exit code ${first.code ?? "unknown"})`,
  };
}

type TrashEntry = {
  originalPath: string;
  trashPath: string;
};

let lastTrashAction: TrashEntry[] = [];

function uniquePathWithSuffix(targetPath: string): string {
  if (!fsSync.existsSync(targetPath)) return targetPath;
  const dir = path.dirname(targetPath);
  const ext = path.extname(targetPath);
  const base = path.basename(targetPath, ext);
  let i = 1;
  let candidate = path.join(dir, `${base} (${i})${ext}`);
  while (fsSync.existsSync(candidate)) {
    i += 1;
    candidate = path.join(dir, `${base} (${i})${ext}`);
  }
  return candidate;
}

async function moveToTrash(sourcePath: string): Promise<TrashEntry> {
  const trashDir = path.join(os.homedir(), ".local", "share", "Trash", "files");
  await fs.mkdir(trashDir, { recursive: true });
  const baseName = path.basename(sourcePath);
  const trashPath = uniquePathWithSuffix(path.join(trashDir, baseName));
  await fs.rename(sourcePath, trashPath);
  return { originalPath: sourcePath, trashPath };
}

async function copyOrMoveItem(sourcePath: string, destinationDir: string, move: boolean): Promise<string> {
  const sourceStat = await fs.stat(sourcePath);
  const destinationPath = uniquePathWithSuffix(path.join(destinationDir, path.basename(sourcePath)));
  if (move) {
    await fs.rename(sourcePath, destinationPath);
    return destinationPath;
  }

  if (sourceStat.isDirectory()) {
    await fs.cp(sourcePath, destinationPath, { recursive: true });
  } else {
    await fs.copyFile(sourcePath, destinationPath);
  }
  return destinationPath;
}

function mergeGitStatus(prev: string | undefined, next: string): string {
  const weight = (code: string): number => {
    if (code.includes("U")) return 5;
    if (code.includes("M")) return 4;
    if (code.includes("A")) return 3;
    if (code.includes("D")) return 2;
    if (code.includes("?")) return 1;
    return 0;
  };
  if (!prev) return next;
  return weight(next) > weight(prev) ? next : prev;
}

function broadcastArchiveEvent(job: ArchiveJob, event: ArchiveEvent): void {
  job.eventBuffer.push(event);
  if (job.eventBuffer.length > 200) job.eventBuffer.shift();
  const msg = `data: ${JSON.stringify(event)}\n\n`;
  job.sseClients.forEach((client) => {
    try {
      client.write(msg);
    } catch {
      /* client disconnected */
    }
  });
}

type ArchiveType =
  | "zip"
  | "tar.gz"
  | "tar.bz2"
  | "tar.xz"
  | "tar"
  | "7z"
  | "rar"
  | "iso"
  | "cab"
  | "xz"
  | "gz"
  | "bz2"
  | "zst"
  | "arj"
  | "lzh";

function getSevenZipBinary(): string | null {
  const candidates = ["7z", "7zz"];
  for (const candidate of candidates) {
    const probe = spawnSync(candidate, ["-h"], { encoding: "utf-8" });
    if (!probe.error && probe.status === 0) {
      return candidate;
    }
  }
  return null;
}

function hasCommand(command: string): boolean {
  const probe = spawnSync("which", [command], { encoding: "utf-8" });
  return probe.status === 0;
}

function parseDesktopEntry(desktopId: string): OpenWithApp {
  const desktopDirs = [
    path.join(os.homedir(), ".local", "share", "applications"),
    "/usr/local/share/applications",
    "/usr/share/applications",
  ];

  for (const dir of desktopDirs) {
    const desktopPath = path.join(dir, desktopId);
    try {
      const raw = fsSync.readFileSync(desktopPath, "utf-8");
      const lines = raw.split("\n");
      let name = desktopId;
      let icon: string | undefined;
      let exec: string | undefined;
      for (const line of lines) {
        if (line.startsWith("Name=") && name === desktopId) name = line.slice(5).trim();
        if (line.startsWith("Icon=") && !icon) icon = line.slice(5).trim();
        if (line.startsWith("Exec=") && !exec) exec = line.slice(5).trim();
      }
      return { id: desktopId, name, icon, exec };
    } catch {
      // Try next location.
    }
  }

  return { id: desktopId, name: desktopId.replace(/\.desktop$/i, "") };
}

function hasVinegar(): boolean {
  const probe = spawnSync("which", ["vinegar"], { encoding: "utf-8" });
  return probe.status === 0;
}

function listOpenWithApps(filePath: string): { mimeType: string; defaultAppId?: string; apps: OpenWithApp[] } {
  const mimeProbe = spawnSync("xdg-mime", ["query", "filetype", filePath], { encoding: "utf-8" });
  const mimeType = mimeProbe.status === 0 ? mimeProbe.stdout.trim() : "";
  if (!mimeType) return { mimeType: "", apps: [] };

  const defaultProbe = spawnSync("xdg-mime", ["query", "default", mimeType], { encoding: "utf-8" });
  const defaultAppId = defaultProbe.status === 0 ? defaultProbe.stdout.trim() || undefined : undefined;

  const appIds = new Set<string>();
  if (defaultAppId) appIds.add(defaultAppId);

  const gioProbe = spawnSync("gio", ["mime", mimeType], { encoding: "utf-8" });
  if (gioProbe.status === 0) {
    const matches = gioProbe.stdout.match(/[A-Za-z0-9._-]+\.desktop/g) ?? [];
    for (const id of matches) appIds.add(id);
  }

  const apps = Array.from(appIds).map((id) => {
    const app = parseDesktopEntry(id);
    return { ...app, isDefault: id === defaultAppId };
  });

  const lower = filePath.toLowerCase();
  const isRbxl = lower.endsWith(".rbxl") || lower.endsWith(".rbxlx");
  if (isRbxl && hasVinegar()) {
    const existing = apps.find((a) => a.id === "__vinegar__");
    if (!existing) {
      apps.unshift({
        id: "__vinegar__",
        name: "Vinegar (Roblox Studio)",
        exec: "vinegar <file.rbxl>",
        isDefault: true,
      });
    }
  }

  apps.sort((a, b) => {
    if (a.isDefault) return -1;
    if (b.isDefault) return 1;
    return a.name.localeCompare(b.name);
  });

  return { mimeType, defaultAppId, apps };
}

function getArchiveType(
  filePath: string
): ArchiveType | null {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".7z")) return "7z";
  if (lower.endsWith(".rar")) return "rar";
  if (lower.endsWith(".iso")) return "iso";
  if (lower.endsWith(".cab")) return "cab";
  if (lower.endsWith(".zst") || lower.endsWith(".tzst")) return "zst";
  if (lower.endsWith(".arj")) return "arj";
  if (lower.endsWith(".lzh") || lower.endsWith(".lha")) return "lzh";
  if (lower.endsWith(".zip")) return "zip";
  if (lower.endsWith(".tar.gz") || lower.endsWith(".tgz")) return "tar.gz";
  if (lower.endsWith(".tar.bz2") || lower.endsWith(".tbz2")) return "tar.bz2";
  if (lower.endsWith(".tar.xz") || lower.endsWith(".txz")) return "tar.xz";
  if (lower.endsWith(".tar")) return "tar";
  if (lower.endsWith(".xz")) return "xz";
  if (lower.endsWith(".gz")) return "gz";
  if (lower.endsWith(".bz2")) return "bz2";
  return null;
}

function getMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  const map: Record<string, string> = {
    ".pdf": "application/pdf",
    ".txt": "text/plain; charset=utf-8",
    ".md": "text/markdown; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".csv": "text/csv; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".xml": "application/xml; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".ts": "application/typescript; charset=utf-8",
    ".jsx": "text/javascript; charset=utf-8",
    ".tsx": "text/tsx; charset=utf-8",
    ".yaml": "application/yaml; charset=utf-8",
    ".yml": "application/yaml; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".webp": "image/webp",
    ".bmp": "image/bmp",
    ".svg": "image/svg+xml",
    ".avif": "image/avif",
    ".mp4": "video/mp4",
    ".webm": "video/webm",
    ".mov": "video/quicktime",
    ".mkv": "video/x-matroska",
    ".avi": "video/x-msvideo",
    ".m4v": "video/x-m4v",
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
    ".ogg": "audio/ogg",
    ".flac": "audio/flac",
    ".m4a": "audio/mp4",
    ".aac": "audio/aac",
  };
  return map[ext] ?? "application/octet-stream";
}

function listArchiveFiles(archivePath: string): Promise<string[]> {
  const archType = getArchiveType(archivePath);
  if (!archType) return Promise.resolve([]);

  return new Promise((resolve) => {
    let cmd: string;
    let args: string[];

    if (archType === "zip") {
      cmd = "unzip";
      args = ["-Z1", archivePath];
    } else if (archType === "tar" || archType === "tar.gz" || archType === "tar.bz2" || archType === "tar.xz") {
      const zFlag =
        archType === "tar.gz" ? "z" : archType === "tar.bz2" ? "j" : archType === "tar.xz" ? "J" : "";
      cmd = "tar";
      args = [zFlag ? `-${zFlag}tf` : "-tf", archivePath];
    } else {
      const sevenZip = getSevenZipBinary();
      if (!sevenZip) {
        resolve([]);
        return;
      }
      cmd = sevenZip;
      args = ["l", "-ba", "-slt", "-p", archivePath];
    }

    const proc = spawnChild(cmd, args, { stdio: ["ignore", "pipe", "ignore"] });
    let stdout = "";
    proc.stdout.on("data", (d: Buffer) => {
      stdout += d.toString();
    });
    proc.on("close", () => {
      let files: string[] = [];
      if (cmd === "unzip" || cmd === "tar") {
        files = stdout
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => l && !l.endsWith("/"));
      } else {
        files = stdout
          .split("\n")
          .map((line) => line.trim())
          .filter((line) => line.startsWith("Path = "))
          .map((line) => line.slice("Path = ".length).trim())
          .filter((entry) => entry.length > 0 && !entry.endsWith("/") && !entry.endsWith("\\") && entry !== archivePath);
      }
      resolve(files);
    });
    proc.on("error", () => resolve([]));
  });
}

async function runExtract(
  job: ArchiveJob,
  sourcePath: string,
  destPath: string
): Promise<void> {
  const archType = getArchiveType(sourcePath);
  if (!archType) {
    broadcastArchiveEvent(job, { type: "error", message: "Unsupported archive format" });
    return;
  }

  // Step 1: List archive contents
  let files: string[];
  try {
    files = await listArchiveFiles(sourcePath);
  } catch (e) {
    broadcastArchiveEvent(job, {
      type: "error",
      message: `Failed to read archive: ${(e as Error).message}`,
    });
    return;
  }

  if (files.length === 0) {
    broadcastArchiveEvent(job, {
      type: "error",
      message: "Archive appears empty or could not be read. Ensure 'unzip', 'tar', or '7z/7zz' is installed.",
    });
    return;
  }

  const totalFiles = files.length;

  // Step 2: Detect conflicts
  const conflicts: ArchiveConflict[] = [];
  for (const archivePath of files) {
    const existingPath = path.join(destPath, archivePath);
    if (fsSync.existsSync(existingPath)) {
      conflicts.push({ archivePath, existingPath });
    }
  }

  broadcastArchiveEvent(job, {
    type: "info",
    totalFiles,
    conflicts: conflicts.length > 0 ? conflicts : undefined,
  });

  // Step 3: Resolve conflicts if any
  let conflictDecision: ConflictDecision = "replace";
  if (conflicts.length > 0) {
    conflictDecision = await new Promise<ConflictDecision>((resolve) => {
      job.conflictResolvers.push(resolve);
    });
    if (conflictDecision === "cancel") {
      broadcastArchiveEvent(job, { type: "cancelled" });
      return;
    }
  }

  // Step 4: Run extraction
  try {
    await fs.mkdir(destPath, { recursive: true });
  } catch {
    /* may already exist */
  }

  let cmd: string;
  let args: string[];

  if (archType === "zip") {
    const overwriteFlag = conflictDecision === "skip" ? "-n" : "-o";
    cmd = "unzip";
    args = [overwriteFlag, sourcePath, "-d", destPath];
  } else if (archType === "tar" || archType === "tar.gz" || archType === "tar.bz2" || archType === "tar.xz") {
    const zFlag =
      archType === "tar.gz" ? "z" : archType === "tar.bz2" ? "j" : archType === "tar.xz" ? "J" : "";
    cmd = "tar";
    args = [zFlag ? `-${zFlag}xvf` : "-xvf", sourcePath, "-C", destPath];
    if (conflictDecision === "skip") args.push("--keep-old-files");
  } else {
    const sevenZip = getSevenZipBinary();
    if (!sevenZip) {
      broadcastArchiveEvent(job, {
        type: "error",
        message: "Unsupported archive format or missing extractor. Install '7z' or '7zz'.",
      });
      return;
    }
    cmd = sevenZip;
    args = ["x", "-y", "-bb1", sourcePath, `-o${destPath}`];
    args.push("-p");
    if (conflictDecision === "skip") {
      args.splice(1, 0, "-aos");
    }
  }

  let processedFiles = 0;

  await new Promise<void>((resolve) => {
    const proc = spawnChild(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
    job.proc = proc;

    const processLine = (line: string) => {
      let currentFile = "";
      if (archType === "zip") {
        const m = line.match(/(?:inflating|extracting|creating|linking):\s+(.+)/);
        if (m) currentFile = m[1].trim();
      } else if (archType === "tar" || archType === "tar.gz" || archType === "tar.bz2" || archType === "tar.xz") {
        if (line.trim() && !line.startsWith("tar:")) currentFile = line.trim();
      } else {
        const m = line.match(/(?:Extracting|Inflating|Copying|Creating)\s+(.+)/i);
        if (m) {
          currentFile = m[1].trim();
        }
      }
      if (currentFile) {
        processedFiles = Math.min(processedFiles + 1, totalFiles);
        broadcastArchiveEvent(job, { type: "progress", processedFiles, totalFiles, currentFile });
      }
    };

    let stdoutBuf = "";
    proc.stdout.on("data", (data: Buffer) => {
      stdoutBuf += data.toString();
      const lines = stdoutBuf.split("\n");
      stdoutBuf = lines.pop() ?? "";
      lines.forEach(processLine);
    });

    // unzip writes progress to stderr when using -o/-n
    let stderrBuf = "";
    proc.stderr.on("data", (data: Buffer) => {
      stderrBuf += data.toString();
      const lines = stderrBuf.split("\n");
      stderrBuf = lines.pop() ?? "";
      lines.forEach(processLine);
    });

    proc.on("close", (code) => {
      job.proc = null;
      // unzip exits 1 for warnings (skipped files etc.) — not a real failure
      if (code !== null && code > 1) {
        broadcastArchiveEvent(job, {
          type: "error",
          message: `Extraction failed (exit code ${code})`,
        });
      } else {
        broadcastArchiveEvent(job, {
          type: "complete",
          outputPath: destPath,
          processedFiles: totalFiles,
          totalFiles,
        });
      }
      resolve();
    });

    proc.on("error", (err) => {
      job.proc = null;
      broadcastArchiveEvent(job, {
        type: "error",
        message: `Command '${cmd}' failed: ${err.message}. Make sure archive tools are installed ('unzip', 'tar', '7z/7zz').`,
      });
      resolve();
    });
  });
}

async function runPack(
  job: ArchiveJob,
  srcPaths: string[],
  outputPath: string,
  format: string
): Promise<void> {
  const stagingRoot = await fs.mkdtemp(path.join(os.tmpdir(), "elegant-pack-"));

  const stagedNames: string[] = [];
  for (const sourcePath of srcPaths) {
    const sourceStat = await fs.stat(sourcePath);
    const stagedPath = uniquePathWithSuffix(path.join(stagingRoot, path.basename(sourcePath)));
    if (sourceStat.isDirectory()) {
      await fs.cp(sourcePath, stagedPath, { recursive: true });
    } else {
      await fs.copyFile(sourcePath, stagedPath);
    }
    stagedNames.push(path.basename(stagedPath));
  }

  const totalFiles = stagedNames.length;

  broadcastArchiveEvent(job, { type: "info", totalFiles });

  let cmd: string;
  let args: string[];

  if (format === "zip") {
    if (hasCommand("zip")) {
      cmd = "zip";
      args = ["-r", outputPath, ...stagedNames];
    } else {
      const sevenZip = getSevenZipBinary();
      if (!sevenZip) {
        broadcastArchiveEvent(job, { type: "error", message: "Packing to zip requires 'zip' or '7z/7zz'." });
        await fs.rm(stagingRoot, { recursive: true, force: true });
        return;
      }
      cmd = sevenZip;
      args = ["a", "-tzip", outputPath, ...stagedNames];
    }
  } else if (format === "7z") {
    const sevenZip = getSevenZipBinary();
    if (!sevenZip) {
      broadcastArchiveEvent(job, { type: "error", message: "Packing to 7z requires '7z' or '7zz'." });
      await fs.rm(stagingRoot, { recursive: true, force: true });
      return;
    }
    cmd = sevenZip;
    args = ["a", "-t7z", outputPath, ...stagedNames];
  } else if (format === "tar.gz") {
    cmd = "tar";
    args = ["-czvf", outputPath, ...stagedNames];
  } else if (format === "tar.bz2") {
    cmd = "tar";
    args = ["-cjvf", outputPath, ...stagedNames];
  } else if (format === "tar.xz") {
    cmd = "tar";
    args = ["-cJvf", outputPath, ...stagedNames];
  } else {
    broadcastArchiveEvent(job, { type: "error", message: "Unsupported archive format" });
    await fs.rm(stagingRoot, { recursive: true, force: true });
    return;
  }

  await fs.mkdir(path.dirname(outputPath), { recursive: true });

  let processedFiles = 0;

  try {
    await new Promise<void>((resolve) => {
      const proc = spawnChild(cmd, args, { cwd: stagingRoot, stdio: ["ignore", "pipe", "pipe"] });
      job.proc = proc;

      const processLine = (line: string) => {
        const trimmed = line.trim();
        if (!trimmed) return;

        let currentFile = trimmed;
        if (cmd === "zip" || cmd === "tar") {
          // leave currentFile as-is
        } else {
          const m = trimmed.match(/(?:Compressing|Adding)\s+(.+)/i);
          if (m) currentFile = m[1].trim();
        }

        processedFiles = Math.min(processedFiles + 1, totalFiles);
        broadcastArchiveEvent(job, {
          type: "progress",
          processedFiles,
          totalFiles,
          currentFile,
        });
      };

      let stdoutBuf = "";
      proc.stdout.on("data", (data: Buffer) => {
        stdoutBuf += data.toString();
        const lines = stdoutBuf.split("\n");
        stdoutBuf = lines.pop() ?? "";
        lines.forEach(processLine);
      });

      let stderrBuf = "";
      proc.stderr.on("data", (data: Buffer) => {
        stderrBuf += data.toString();
        const lines = stderrBuf.split("\n");
        stderrBuf = lines.pop() ?? "";
        lines.forEach(processLine);
      });

      proc.on("close", (code) => {
        job.proc = null;
        if (code !== 0) {
          broadcastArchiveEvent(job, {
            type: "error",
            message: `Packing failed (exit code ${code}). Is '${cmd}' installed?`,
          });
          try { fsSync.rmSync(outputPath, { force: true }); } catch { /* ignore */ }
        } else {
          broadcastArchiveEvent(job, {
            type: "complete",
            outputPath,
            processedFiles: Math.max(processedFiles, totalFiles),
            totalFiles,
          });
        }
        resolve();
      });

      proc.on("error", (err) => {
        job.proc = null;
        broadcastArchiveEvent(job, {
          type: "error",
          message: `Command '${cmd}' failed: ${err.message}. Make sure archive tools are installed ('zip', 'tar', '7z/7zz').`,
        });
        try { fsSync.rmSync(outputPath, { force: true }); } catch { /* ignore */ }
        resolve();
      });
    });
  } finally {
    await fs.rm(stagingRoot, { recursive: true, force: true });
  }
}
// ────────────────────────────────────────────────────────────────────────────────

async function nextDuplicatePath(originalPath: string): Promise<string> {
  const dir = path.dirname(originalPath);
  const ext = path.extname(originalPath);
  const baseName = path.basename(originalPath, ext);

  let candidate = path.join(dir, `${baseName} (copy)${ext}`);
  let index = 2;

  while (fsSync.existsSync(candidate)) {
    candidate = path.join(dir, `${baseName} (copy ${index})${ext}`);
    index += 1;
  }

  return candidate;
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  // Drives Routes
  app.get(api.drives.list.path, async (req, res) => {
    try {
      const drives = getDrives();
      res.status(200).json(drives);
    } catch (error) {
      console.error('Error listing drives:', error);
      res.status(500).json({ message: "Failed to get drives" });
    }
  });

  app.get("/api/home", (_req, res) => {
    res.status(200).json({ path: os.homedir() });
  });

  app.get(api.places.get.path, (_req, res) => {
    const home = os.homedir();
    res.status(200).json({
      home,
      desktop: resolveUserDir("DESKTOP", "Desktop"),
      documents: resolveUserDir("DOCUMENTS", "Documents"),
      downloads: resolveUserDir("DOWNLOAD", "Downloads"),
    });
  });

  // File System Routes
  app.get(api.files.list.path, async (req, res) => {
    try {
      // Default to user's home directory if no path is provided
      const currentPath = req.query.path ? String(req.query.path) : os.homedir();
      
      try {
        const stats = await fs.stat(currentPath);
        if (!stats.isDirectory()) {
          return res.status(400).json({ message: "Path is not a directory" });
        }
      } catch (err) {
        return res.status(404).json({ message: "Directory not found" });
      }

      const parentPath = path.dirname(currentPath) !== currentPath ? path.dirname(currentPath) : null;
      
      const files = await fs.readdir(currentPath, { withFileTypes: true });
      
      // Fetch settings to check if hidden files should be shown
      const currentSettings = await storage.getSettings();

      const items: FileItem[] = [];
      for (const file of files) {
        // Skip hidden files if setting is false
        if (!currentSettings.showHiddenFiles && file.name.startsWith('.')) {
          continue;
        }

        const filePath = path.join(currentPath, file.name);
        try {
          const stat = await fs.stat(filePath);
          items.push({
            name: file.name,
            path: filePath,
            type: await getFileType(file),
            size: stat.size,
            lastModified: stat.mtime.toISOString(),
            extension: file.isFile() ? path.extname(file.name) : undefined,
          });
        } catch (e) {
          // Skip files we can't stat (e.g. permission denied)
        }
      }

      // Sort: directories first, then files alphabetically
      items.sort((a, b) => {
        if (a.type === 'directory' && b.type !== 'directory') return -1;
        if (a.type !== 'directory' && b.type === 'directory') return 1;
        return a.name.localeCompare(b.name);
      });

      const response: FileSystemResponse = {
        currentPath,
        parentPath,
        items,
      };

      res.status(200).json(response);
    } catch (error) {
      console.error('Error listing files:', error);
      res.status(500).json({ message: "Failed to read directory" });
    }
  });

  app.get(api.files.tree.path, async (req, res) => {
    try {
      const rootPath = req.query.path ? String(req.query.path) : os.homedir();
      const parsedDepth = Number.parseInt(String(req.query.depth ?? "4"), 10);
      const depth = Number.isFinite(parsedDepth) ? Math.max(1, Math.min(8, parsedDepth)) : 4;

      let stats: fsSync.Stats;
      try {
        stats = await fs.stat(rootPath);
      } catch {
        return res.status(404).json({ message: "Directory not found" });
      }

      if (!stats.isDirectory()) {
        return res.status(400).json({ message: "Path is not a directory" });
      }

      const currentSettings = await storage.getSettings();
      const root = await buildFolderTree(rootPath, depth, currentSettings.showHiddenFiles);

      return res.status(200).json({ root });
    } catch (error) {
      console.error("Error building folder tree:", error);
      return res.status(500).json({ message: "Failed to build folder tree" });
    }
  });

  app.get(api.files.usageTree.path, async (req, res) => {
    try {
      const rootPath = req.query.path ? String(req.query.path) : os.homedir();
      const parsedDepth = Number.parseInt(String(req.query.depth ?? "4"), 10);
      const depth = Number.isFinite(parsedDepth) ? Math.max(1, Math.min(8, parsedDepth)) : 4;
      const showHiddenOverride = req.query.showHidden;

      let stats: fsSync.Stats;
      try {
        stats = await fs.stat(rootPath);
      } catch {
        return res.status(404).json({ message: "Directory not found" });
      }

      if (!stats.isDirectory()) {
        return res.status(400).json({ message: "Path is not a directory" });
      }

      const currentSettings = await storage.getSettings();
      const showHiddenFiles =
        typeof showHiddenOverride === "string"
          ? showHiddenOverride === "true"
          : currentSettings.showHiddenFiles;

      const root = await buildUsageTreeFromDu(rootPath, depth, showHiddenFiles);
      return res.status(200).json({ root });
    } catch (error) {
      console.error("Error building usage tree:", error);
      return res.status(500).json({ message: "Failed to build usage tree" });
    }
  });

  app.post("/api/files/delete-batch", async (req, res) => {
    try {
      const input = z.object({ paths: z.array(z.string().min(1)).min(1) }).parse(req.body);
      const deleted: string[] = [];
      const failed: Array<{ path: string; message: string }> = [];

      for (const targetPath of input.paths) {
        try {
          await deletePathStrict(targetPath);

          deleted.push(targetPath);
        } catch (error) {
          failed.push({ path: targetPath, message: (error as Error).message });
        }
      }

      return res.status(200).json({
        deleted,
        failed,
        deletedCount: deleted.length,
        failedCount: failed.length,
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message, field: error.errors[0].path.join('.') });
      }
      return res.status(500).json({ message: "Failed to delete items" });
    }
  });

  app.get("/api/files/watch", async (req, res) => {
    const rawPath = typeof req.query.path === "string" ? req.query.path.trim() : "";
    const requestedPath = rawPath || os.homedir();
    const watchPath = path.resolve(requestedPath);

    let stats: fsSync.Stats;
    try {
      stats = await fs.stat(watchPath);
    } catch {
      return res.status(404).json({ message: "Watch path not found" });
    }

    const directoryPath = stats.isDirectory() ? watchPath : path.dirname(watchPath);

    let watcher: fsSync.FSWatcher;
    try {
      watcher = fsSync.watch(
        directoryPath,
        { persistent: false },
        (eventType, filename) => {
          emitSse(res, {
            type: "change",
            eventType,
            filename: filename?.toString() ?? "",
            path: directoryPath,
            ts: Date.now(),
          });
        },
      );
    } catch (error) {
      return res.status(500).json({ message: `Failed to watch path: ${(error as Error).message}` });
    }

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders();

    emitSse(res, { type: "connected", path: directoryPath });

    watcher.on("error", (error) => {
      emitSse(res, { type: "error", message: (error as Error).message });
    });

    const heartbeatId = setInterval(() => {
      emitSse(res, { type: "ping", ts: Date.now() });
    }, 15000);

    req.on("close", () => {
      clearInterval(heartbeatId);
      watcher.close();
    });
  });

  app.get(api.files.content.path, async (req, res) => {
    try {
      const filePath = req.query.path as string;
      if (!filePath) {
        return res.status(400).json({ message: "Path is required" });
      }

      const stat = await fs.stat(filePath);
      if (!stat.isFile()) {
        return res.status(400).json({ message: "Path is not a file" });
      }

      // Only allow reading relatively small files to prevent memory issues (e.g. max 5MB)
      if (stat.size > 5 * 1024 * 1024) {
        return res.status(400).json({ message: "File is too large to read content" });
      }

      const content = await fs.readFile(filePath, 'utf-8');
      res.status(200).json({ content });
    } catch (error: any) {
      if (error.code === 'ENOENT') {
        res.status(404).json({ message: "File not found" });
      } else {
        res.status(500).json({ message: "Failed to read file content" });
      }
    }
  });

  app.get("/api/files/raw", async (req, res) => {
    try {
      const filePath = req.query.path as string;
      if (!filePath) {
        return res.status(400).json({ message: "Path is required" });
      }

      const stat = await fs.stat(filePath);
      if (!stat.isFile()) {
        return res.status(400).json({ message: "Path is not a file" });
      }

      const mimeType = getMimeType(filePath);
      res.setHeader("Content-Type", mimeType);
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("Content-Disposition", "inline");
      res.setHeader("Cache-Control", "no-store");

      const range = req.headers.range;
      if (range) {
        const match = /^bytes=(\d*)-(\d*)$/.exec(range);
        if (!match) {
          return res.status(416).end();
        }

        const start = match[1] ? Number.parseInt(match[1], 10) : 0;
        const end = match[2] ? Number.parseInt(match[2], 10) : stat.size - 1;

        if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start || end >= stat.size) {
          return res.status(416).end();
        }

        res.status(206);
        res.setHeader("Content-Range", `bytes ${start}-${end}/${stat.size}`);
        res.setHeader("Content-Length", String(end - start + 1));
        fsSync.createReadStream(filePath, { start, end }).pipe(res);
        return;
      }

      res.setHeader("Content-Length", String(stat.size));
      fsSync.createReadStream(filePath).pipe(res);
    } catch (error: any) {
      if (error.code === "ENOENT") {
        return res.status(404).json({ message: "File not found" });
      }
      return res.status(500).json({ message: "Failed to stream file" });
    }
  });

  app.post(api.files.createDirectory.path, async (req, res) => {
    try {
      const input = api.files.createDirectory.input.parse(req.body);
      const dirPath = path.join(input.path, input.name);
      await fs.mkdir(dirPath, { recursive: true });
      res.status(201).json({ success: true });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message, field: error.errors[0].path.join('.') });
      }
      res.status(500).json({ message: "Failed to create directory" });
    }
  });

  app.delete(api.files.delete.path, async (req, res) => {
    try {
      const input = api.files.delete.input.parse(req.body);

      await deletePathStrict(input.path);

      res.status(204).send();
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message, field: error.errors[0].path.join('.') });
      }
      res.status(500).json({ message: "Failed to delete file/directory" });
    }
  });

  app.post(api.files.rename.path, async (req, res) => {
    try {
      const input = api.files.rename.input.parse(req.body);
      const currentPath = input.path;
      const targetPath = path.join(path.dirname(currentPath), input.newName);

      try {
        await fs.stat(currentPath);
      } catch {
        return res.status(404).json({ message: "Source file not found" });
      }

      if (fsSync.existsSync(targetPath)) {
        return res.status(400).json({ message: "Target name already exists" });
      }

      await fs.rename(currentPath, targetPath);
      res.status(200).json({ newPath: targetPath });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message, field: error.errors[0].path.join(".") });
      }
      res.status(500).json({ message: "Failed to rename item" });
    }
  });

  app.post(api.files.duplicate.path, async (req, res) => {
    try {
      const input = api.files.duplicate.input.parse(req.body);
      const sourcePath = input.path;

      let stats;
      try {
        stats = await fs.stat(sourcePath);
      } catch {
        return res.status(404).json({ message: "Source file not found" });
      }

      const destinationPath = await nextDuplicatePath(sourcePath);
      if (stats.isDirectory()) {
        await fs.cp(sourcePath, destinationPath, { recursive: true });
      } else {
        await fs.copyFile(sourcePath, destinationPath);
      }

      res.status(200).json({ newPath: destinationPath });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message, field: error.errors[0].path.join(".") });
      }
      res.status(500).json({ message: "Failed to duplicate item" });
    }
  });

  app.post("/api/files/trash", async (req, res) => {
    try {
      const body = req.body as { paths?: string[] };
      if (!body.paths?.length) {
        return res.status(400).json({ message: "paths are required" });
      }

      const moved: TrashEntry[] = [];
      for (const sourcePath of body.paths) {
        if (!sourcePath) continue;
        try {
          const item = await moveToTrash(sourcePath);
          moved.push(item);
        } catch {
          // Ignore individual failures and continue remaining files.
        }
      }

      lastTrashAction = moved;
      return res.status(200).json({ entries: moved, count: moved.length });
    } catch {
      return res.status(500).json({ message: "Failed to move item(s) to trash" });
    }
  });

  app.post("/api/files/trash/undo", async (_req, res) => {
    try {
      if (lastTrashAction.length === 0) {
        return res.status(200).json({ restored: 0 });
      }

      let restored = 0;
      for (const entry of lastTrashAction) {
        try {
          await fs.mkdir(path.dirname(entry.originalPath), { recursive: true });
          const restorePath = uniquePathWithSuffix(entry.originalPath);
          await fs.rename(entry.trashPath, restorePath);
          restored += 1;
        } catch {
          // Continue restoring remaining entries.
        }
      }

      lastTrashAction = [];
      return res.status(200).json({ restored });
    } catch {
      return res.status(500).json({ message: "Failed to restore trash entries" });
    }
  });

  app.post("/api/files/copy", async (req, res) => {
    try {
      const body = req.body as { paths?: string[]; destinationDir?: string };
      if (!body.paths?.length || !body.destinationDir) {
        return res.status(400).json({ message: "paths and destinationDir are required" });
      }

      const created: string[] = [];
      for (const sourcePath of body.paths) {
        created.push(await copyOrMoveItem(sourcePath, body.destinationDir, false));
      }

      return res.status(200).json({ paths: created });
    } catch {
      return res.status(500).json({ message: "Failed to copy item(s)" });
    }
  });

  app.post("/api/files/move", async (req, res) => {
    try {
      const body = req.body as { paths?: string[]; destinationDir?: string };
      if (!body.paths?.length || !body.destinationDir) {
        return res.status(400).json({ message: "paths and destinationDir are required" });
      }

      const created: string[] = [];
      for (const sourcePath of body.paths) {
        const shouldMove = !isArchiveVirtualPath(sourcePath);
        created.push(await copyOrMoveItem(sourcePath, body.destinationDir, shouldMove));
      }

      return res.status(200).json({ paths: created });
    } catch {
      return res.status(500).json({ message: "Failed to move item(s)" });
    }
  });

  app.post("/api/files/batch-rename", async (req, res) => {
    try {
      const body = req.body as {
        paths?: string[];
        prefix?: string;
        startAt?: number;
        padding?: number;
      };
      const paths = body.paths ?? [];
      const prefix = (body.prefix ?? "renamed").trim();
      const startAt = Math.max(0, body.startAt ?? 1);
      const padding = Math.max(1, body.padding ?? 3);

      if (paths.length === 0) {
        return res.status(400).json({ message: "paths are required" });
      }

      const renamed: Array<{ oldPath: string; newPath: string }> = [];
      let index = startAt;
      for (const sourcePath of paths) {
        const dir = path.dirname(sourcePath);
        const ext = path.extname(sourcePath);
        const number = String(index).padStart(padding, "0");
        const targetBase = `${prefix}-${number}${ext}`;
        const targetPath = uniquePathWithSuffix(path.join(dir, targetBase));
        await fs.rename(sourcePath, targetPath);
        renamed.push({ oldPath: sourcePath, newPath: targetPath });
        index += 1;
      }

      return res.status(200).json({ renamed });
    } catch {
      return res.status(500).json({ message: "Failed to batch rename files" });
    }
  });

  app.get("/api/git/status", async (req, res) => {
    try {
      const currentPath = String(req.query.path ?? "");
      if (!currentPath) {
        return res.status(400).json({ message: "path query param is required" });
      }

      const statusProc = spawnSync("git", ["-C", currentPath, "status", "--porcelain", "--untracked-files=all"], {
        encoding: "utf-8",
      });

      if (statusProc.status !== 0) {
        return res.status(200).json({ statuses: {} });
      }

      const statuses: Record<string, string> = {};
      const lines = statusProc.stdout.split("\n").map((l) => l.trimEnd()).filter(Boolean);
      for (const line of lines) {
        const code = line.slice(0, 2).trim() || "??";
        const filePart = line.slice(3).trim();
        const relPath = filePart.includes(" -> ") ? filePart.split(" -> ").pop()! : filePart;
        const topName = relPath.split("/")[0];
        statuses[topName] = mergeGitStatus(statuses[topName], code);
      }

      return res.status(200).json({ statuses });
    } catch {
      return res.status(200).json({ statuses: {} });
    }
  });

  // ─── Archive Routes ──────────────────────────────────────────────────────────
  app.post("/api/archive/open-temp", async (req, res) => {
    try {
      const body = req.body as { sourcePath?: string; password?: string };
      if (!body.sourcePath) {
        return res.status(400).json({ message: "sourcePath is required" });
      }

      const sourcePath = body.sourcePath;
      const sourceStat = await fs.stat(sourcePath);
      if (!sourceStat.isFile()) {
        return res.status(400).json({ message: "sourcePath must be a file" });
      }

      const archType = getArchiveType(sourcePath);
      if (!archType) {
        return res.status(400).json({ message: "Unsupported archive format" });
      }

      const mountId = archiveOpenId(sourcePath, sourceStat);
      const mountDir = path.join(ARCHIVE_MOUNT_ROOT, mountId);
      const contentDir = path.join(mountDir, "content");
      const metaFile = path.join(mountDir, ".meta.json");

      await fs.mkdir(mountDir, { recursive: true });

      const passwordFingerprint = body.password ? "provided" : "none";
      const fingerprint = `${sourceStat.size}:${sourceStat.mtimeMs}:${passwordFingerprint}`;
      let alreadyMounted = false;

      try {
        const metaRaw = await fs.readFile(metaFile, "utf-8");
        const meta = JSON.parse(metaRaw) as { fingerprint?: string };
        alreadyMounted = meta.fingerprint === fingerprint && fsSync.existsSync(contentDir);
      } catch {
        alreadyMounted = false;
      }

      if (!alreadyMounted) {
        await fs.rm(contentDir, { recursive: true, force: true });
        await fs.mkdir(contentDir, { recursive: true });

        const result = await extractArchiveToDirectory(sourcePath, contentDir, body.password);
        if (!result.ok) {
          await fs.rm(contentDir, { recursive: true, force: true });
          if (result.passwordRequired) {
            return res.status(401).json({ passwordRequired: true, message: result.message });
          }
          return res.status(400).json({ message: result.message });
        }

        await fs.writeFile(metaFile, JSON.stringify({ fingerprint, sourcePath, openedAt: Date.now() }), "utf-8");
      }

      return res.status(200).json({ mountPath: contentDir });
    } catch (error) {
      return res.status(500).json({ message: `Failed to open archive: ${(error as Error).message}` });
    }
  });

  app.post("/api/archive/start-extract", async (req, res) => {
    const body = req.body as { sourcePath?: string; destPath?: string };
    if (!body.sourcePath || !body.destPath) {
      return res.status(400).json({ message: "sourcePath and destPath are required" });
    }
    try {
      await fs.stat(body.sourcePath);
    } catch {
      return res.status(404).json({ message: "Archive file not found" });
    }
    const jobId = randomUUID();
    const job: ArchiveJob = {
      id: jobId,
      opType: "extract",
      sseClients: new Set(),
      conflictResolvers: [],
      proc: null,
      eventBuffer: [],
    };
    archiveJobs.set(jobId, job);
    res.json({ jobId });
    runExtract(job, body.sourcePath, body.destPath).catch((err) => {
      broadcastArchiveEvent(job, { type: "error", message: (err as Error).message });
    });
    setTimeout(() => archiveJobs.delete(jobId), 10 * 60 * 1000);
  });

  app.post("/api/archive/start-pack", async (req, res) => {
    const body = req.body as { paths?: string[]; outputPath?: string; format?: string };
    if (!body.paths?.length || !body.outputPath || !body.format) {
      return res.status(400).json({ message: "paths, outputPath, and format are required" });
    }
    if (fsSync.existsSync(body.outputPath)) {
      return res
        .status(400)
        .json({ message: "Output file already exists. Choose a different name." });
    }
    const jobId = randomUUID();
    const job: ArchiveJob = {
      id: jobId,
      opType: "pack",
      sseClients: new Set(),
      conflictResolvers: [],
      proc: null,
      eventBuffer: [],
    };
    archiveJobs.set(jobId, job);
    res.json({ jobId });
    runPack(job, body.paths, body.outputPath, body.format).catch((err) => {
      broadcastArchiveEvent(job, { type: "error", message: (err as Error).message });
    });
    setTimeout(() => archiveJobs.delete(jobId), 10 * 60 * 1000);
  });

  app.get("/api/archive/progress/:jobId", (req, res) => {
    const job = archiveJobs.get(req.params.jobId);
    if (!job) return res.status(404).json({ message: "Job not found" });
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders();
    // Replay buffered events for late-joining clients
    for (const event of job.eventBuffer) {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    }
    job.sseClients.add(res);
    req.on("close", () => job.sseClients.delete(res));
  });

  app.post("/api/archive/conflict-resolve", (req, res) => {
    const body = req.body as { jobId?: string; decision?: ConflictDecision };
    if (!body.jobId || !body.decision) {
      return res.status(400).json({ message: "jobId and decision are required" });
    }
    const job = archiveJobs.get(body.jobId);
    if (!job) return res.status(404).json({ message: "Job not found" });
    const resolver = job.conflictResolvers.shift();
    if (resolver) resolver(body.decision);
    res.json({ ok: true });
  });

  app.post("/api/archive/cancel", (req, res) => {
    const body = req.body as { jobId?: string };
    if (!body.jobId) return res.status(400).json({ message: "jobId is required" });
    const job = archiveJobs.get(body.jobId);
    if (!job) return res.status(404).json({ message: "Job not found" });
    if (job.proc) job.proc.kill("SIGTERM");
    const resolver = job.conflictResolvers.shift();
    if (resolver) resolver("cancel");
    broadcastArchiveEvent(job, { type: "cancelled" });
    res.json({ ok: true });
  });
  // ─────────────────────────────────────────────────────────────────────────────

  app.get("/api/apps/open-with", async (req, res) => {
    try {
      const filePath = String(req.query.path ?? "");
      if (!filePath) {
        return res.status(400).json({ message: "path query param is required" });
      }

      let stats: fsSync.Stats;
      try {
        stats = await fs.stat(filePath);
      } catch {
        return res.status(404).json({ message: "File not found" });
      }

      if (!stats.isFile()) {
        return res.status(400).json({ message: "Path must be a file" });
      }

      const result = listOpenWithApps(filePath);
      return res.status(200).json(result);
    } catch (error) {
      return res.status(500).json({ message: `Failed to list applications: ${(error as Error).message}` });
    }
  });

  app.post("/api/apps/open-file", async (req, res) => {
    try {
      const body = req.body as { path?: string; appId?: string };
      if (!body.path) {
        return res.status(400).json({ message: "path is required" });
      }

      let stats: fsSync.Stats;
      try {
        stats = await fs.stat(body.path);
      } catch {
        return res.status(404).json({ message: "File not found" });
      }

      if (!stats.isFile()) {
        return res.status(400).json({ message: "Path must be a file" });
      }

      if (body.appId === "__vinegar__") {
        if (!hasVinegar()) {
          return res.status(400).json({ message: "Vinegar is not installed" });
        }
        const proc = spawnChild("vinegar", [body.path], {
          detached: true,
          stdio: "ignore",
        });
        proc.unref();
      } else if (body.appId) {
        const proc = spawnChild("gio", ["open", "-a", body.appId, body.path], {
          detached: true,
          stdio: "ignore",
        });
        proc.unref();
      } else {
        const proc = spawnChild("xdg-open", [body.path], {
          detached: true,
          stdio: "ignore",
        });
        proc.unref();
      }

      return res.status(200).json({ ok: true });
    } catch (error) {
      return res.status(500).json({ message: `Failed to open file: ${(error as Error).message}` });
    }
  });

  // Settings Routes
  app.get(api.settings.get.path, async (req, res) => {
    const userSettings = await storage.getSettings();
    res.status(200).json(userSettings);
  });

  app.put(api.settings.update.path, async (req, res) => {
    try {
      const input = api.settings.update.input.parse(req.body);
      const updated = await storage.updateSettings(input);
      res.status(200).json(updated);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message, field: error.errors[0].path.join('.') });
      }
      res.status(500).json({ message: "Internal server error" });
    }
  });

  // Favorites Routes
  app.get(api.favorites.list.path, async (req, res) => {
    const favs = await storage.getFavorites();
    res.status(200).json(favs);
  });

  app.post(api.favorites.add.path, async (req, res) => {
    try {
      const input = api.favorites.add.input.parse(req.body);
      const existing = await storage.getFavorites();
      const found = existing.find((fav) => fav.path === input.path);
      if (found) {
        return res.status(200).json(found);
      }
      const fav = await storage.addFavorite(input);
      res.status(201).json(fav);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message, field: error.errors[0].path.join('.') });
      }
      res.status(500).json({ message: "Internal server error" });
    }
  });

  app.delete(api.favorites.remove.path, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
         return res.status(400).json({ message: "Invalid ID" });
      }
      await storage.removeFavorite(id);
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ message: "Internal server error" });
    }
  });

  // Seed default favorites if empty
  setTimeout(async () => {
    try {
      const existing = await storage.getFavorites();
      if (existing.length === 0) {
        const home = os.homedir();
        await storage.addFavorite({ name: "Home", path: home, icon: "Home" });
        await storage.addFavorite({ name: "Desktop", path: path.join(home, "Desktop"), icon: "Monitor" });
        await storage.addFavorite({ name: "Downloads", path: path.join(home, "Downloads"), icon: "Download" });
        await storage.addFavorite({ name: "Documents", path: path.join(home, "Documents"), icon: "FileText" });
      }
    } catch (e) {
      console.error("Error seeding favorites:", e);
    }
  }, 1000);

  return httpServer;
}
