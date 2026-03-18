import { db } from "./db";
import {
  settings,
  favorites,
  type Settings,
  type InsertSettings,
  type Favorite,
  type InsertFavorite,
} from "@shared/schema";
import { eq } from "drizzle-orm";
import os from "os";
import path from "path";
import fs from "fs/promises";

export interface IStorage {
  // Settings
  getSettings(): Promise<Settings>;
  updateSettings(updates: Partial<InsertSettings>): Promise<Settings>;

  // Favorites
  getFavorites(): Promise<Favorite[]>;
  addFavorite(favorite: InsertFavorite): Promise<Favorite>;
  removeFavorite(id: number): Promise<void>;
}

type JsonStorageData = {
  settings: Settings;
  favorites: Favorite[];
  nextFavoriteId: number;
};

class JsonFileStorage implements IStorage {
  private readonly filePath = path.join(
    os.homedir(),
    ".config",
    "elegant-explorer",
    "data.json",
  );

  private defaultData(): JsonStorageData {
    return {
      settings: {
        id: 1,
        theme: "system",
        defaultView: "grid",
        showHiddenFiles: false,
        language: "en",
        accentColor: "blue",
        backgroundStyle: "default",
        globalShortcutEnabled: false,
      },
      favorites: [],
      nextFavoriteId: 1,
    };
  }

  private async ensureDir(): Promise<void> {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
  }

  private async readData(): Promise<JsonStorageData> {
    await this.ensureDir();
    try {
      const raw = await fs.readFile(this.filePath, "utf-8");
      const parsed = JSON.parse(raw) as JsonStorageData;
      const defaults = this.defaultData();
      return {
        settings: {
          ...defaults.settings,
          ...(parsed.settings ?? {}),
        },
        favorites: parsed.favorites ?? [],
        nextFavoriteId: parsed.nextFavoriteId ?? 1,
      };
    } catch {
      const defaults = this.defaultData();
      await this.writeData(defaults);
      return defaults;
    }
  }

  private async writeData(data: JsonStorageData): Promise<void> {
    await this.ensureDir();
    await fs.writeFile(this.filePath, JSON.stringify(data, null, 2), "utf-8");
  }

  async getSettings(): Promise<Settings> {
    const data = await this.readData();
    return data.settings;
  }

  async updateSettings(updates: Partial<InsertSettings>): Promise<Settings> {
    const data = await this.readData();
    const updatedSettings: Settings = {
      ...data.settings,
      ...updates,
    };
    await this.writeData({
      ...data,
      settings: updatedSettings,
    });
    return updatedSettings;
  }

  async getFavorites(): Promise<Favorite[]> {
    const data = await this.readData();
    return data.favorites;
  }

  async addFavorite(favorite: InsertFavorite): Promise<Favorite> {
    const data = await this.readData();
    const newFavorite: Favorite = {
      id: data.nextFavoriteId,
      name: favorite.name,
      path: favorite.path,
      icon: favorite.icon ?? "folder",
    };
    data.favorites.push(newFavorite);
    data.nextFavoriteId += 1;
    await this.writeData(data);
    return newFavorite;
  }

  async removeFavorite(id: number): Promise<void> {
    const data = await this.readData();
    data.favorites = data.favorites.filter((f) => f.id !== id);
    await this.writeData(data);
  }
}

export class DatabaseStorage implements IStorage {
  private getDb() {
    if (!db) {
      throw new Error("Database is not configured");
    }
    return db;
  }

  async getSettings(): Promise<Settings> {
    const database = this.getDb();
    const allSettings = await database.select().from(settings);
    if (allSettings.length === 0) {
      // Create default settings if not exists
      const [newSettings] = await database.insert(settings).values({}).returning();
      return newSettings;
    }
    return allSettings[0];
  }

  async updateSettings(updates: Partial<InsertSettings>): Promise<Settings> {
    const database = this.getDb();
    const current = await this.getSettings();
    const [updated] = await database
      .update(settings)
      .set(updates)
      .where(eq(settings.id, current.id))
      .returning();
    return updated;
  }

  async getFavorites(): Promise<Favorite[]> {
    const database = this.getDb();
    return await database.select().from(favorites);
  }

  async addFavorite(favorite: InsertFavorite): Promise<Favorite> {
    const database = this.getDb();
    const [newFavorite] = await database.insert(favorites).values(favorite).returning();
    return newFavorite;
  }

  async removeFavorite(id: number): Promise<void> {
    const database = this.getDb();
    await database.delete(favorites).where(eq(favorites.id, id));
  }
}

export const storage: IStorage = process.env.DATABASE_URL
  ? new DatabaseStorage()
  : new JsonFileStorage();
