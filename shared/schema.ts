import { pgTable, text, serial, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// --- Database Tables for Settings and Favorites ---

export const settings = pgTable("settings", {
  id: serial("id").primaryKey(),
  theme: text("theme").notNull().default("system"), // light, dark, system
  defaultView: text("default_view").notNull().default("grid"), // grid, list
  showHiddenFiles: boolean("show_hidden_files").notNull().default(false),
  language: text("language").notNull().default("en"), // en, pl
  accentColor: text("accent_color").notNull().default("blue"), // blue, emerald, amber, rose
  backgroundStyle: text("background_style").notNull().default("default"), // default, ocean, sunset, forest
  globalShortcutEnabled: boolean("global_shortcut_enabled").notNull().default(false), // enable global shortcut (Windows+E, Ctrl+Alt+F, etc)
});

export const favorites = pgTable("favorites", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  path: text("path").notNull(),
  icon: text("icon").notNull().default("folder"),
});

// --- Base Schemas ---
export const insertSettingsSchema = createInsertSchema(settings).omit({ id: true });
export const insertFavoriteSchema = createInsertSchema(favorites).omit({ id: true });

// --- Types ---
export type Settings = typeof settings.$inferSelect;
export type InsertSettings = z.infer<typeof insertSettingsSchema>;
export type Favorite = typeof favorites.$inferSelect;
export type InsertFavorite = z.infer<typeof insertFavoriteSchema>;

// --- File System Types (Not stored in DB) ---
export type FileType = "file" | "directory" | "symlink" | "unknown";

export interface FileItem {
  name: string;
  path: string;
  type: FileType;
  size: number; // in bytes
  lastModified: string; // ISO date string
  extension?: string;
}

export interface FileSystemResponse {
  currentPath: string;
  parentPath: string | null;
  items: FileItem[];
}
