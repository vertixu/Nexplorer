import type { Express } from "express";
import type { Server } from "http";
import { storage } from "./storage";
import { api, type FileSystemResponse, type FileItem, type Drive } from "@shared/routes";
import { z } from "zod";
import fs from "fs/promises";
import path from "path";
import os from "os";
import { execSync } from "child_process";

async function getFileType(stat: any): Promise<FileItem['type']> {
  if (stat.isDirectory()) return "directory";
  if (stat.isFile()) return "file";
  if (stat.isSymbolicLink()) return "symlink";
  return "unknown";
}

function getDrives(): Drive[] {
  try {
    const output = execSync("df -B1 2>/dev/null | tail -n +2").toString();
    const drives: Drive[] = [];
    const isPhysicalDrive = (fs: string): boolean => {
      // Only include actual physical block devices
      return /^\/dev\/(sd|nvme|vd|mmcblk)/.test(fs);
    };
    
    output.split('\n').forEach(line => {
      if (!line.trim()) return;
      const parts = line.trim().split(/\s+/);
      if (parts.length >= 6) {
        const filesystem = parts[0];
        const totalSize = parseInt(parts[1], 10);
        const usedSize = parseInt(parts[2], 10);
        const availableSize = parseInt(parts[3], 10);
        const mountPoint = parts[parts.length - 1];
        
        // Only include physical drives and user-accessible mount points
        if (totalSize > 0 && mountPoint.startsWith('/') && 
            (isPhysicalDrive(filesystem) || mountPoint === '/home' || mountPoint.startsWith('/mnt/') || mountPoint.startsWith('/media/'))) {
          const shortName = filesystem.includes('/') ? filesystem.split('/').pop() || filesystem : filesystem;
          drives.push({
            name: shortName,
            path: mountPoint,
            size: totalSize,
            available: availableSize,
            use: totalSize > 0 ? Math.round((usedSize / totalSize) * 100) : 0,
          });
        }
      }
    });
    
    // Sort: main drives first (/home first if present)
    return drives.sort((a, b) => {
      if (a.path === '/home') return -1;
      if (b.path === '/home') return 1;
      return a.path.localeCompare(b.path);
    });
  } catch (error) {
    console.error('Error getting drives:', error);
    return [];
  }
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
      await fs.rm(input.path, { recursive: true, force: true });
      res.status(204).send();
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: error.errors[0].message, field: error.errors[0].path.join('.') });
      }
      res.status(500).json({ message: "Failed to delete file/directory" });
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
