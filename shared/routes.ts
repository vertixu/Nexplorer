import { z } from "zod";
import { insertSettingsSchema, insertFavoriteSchema, settings, favorites } from "./schema";

export const errorSchemas = {
  validation: z.object({
    message: z.string(),
    field: z.string().optional(),
  }),
  notFound: z.object({
    message: z.string(),
  }),
  internal: z.object({
    message: z.string(),
  }),
};

// Zod schemas for file system responses
const fileItemSchema = z.object({
  name: z.string(),
  path: z.string(),
  type: z.enum(["file", "directory", "symlink", "unknown"]),
  size: z.number(),
  lastModified: z.string(),
  extension: z.string().optional(),
});

const fileSystemResponseSchema = z.object({
  currentPath: z.string(),
  parentPath: z.string().nullable(),
  items: z.array(fileItemSchema),
});

const driveSchema = z.object({
  name: z.string(),
  path: z.string(),
  size: z.number(),
  available: z.number(),
  use: z.number(),
});

export const api = {
  drives: {
    list: {
      method: "GET" as const,
      path: "/api/drives" as const,
      responses: {
        200: z.array(driveSchema),
        500: errorSchemas.internal,
      },
    },
  },
  files: {
    list: {
      method: "GET" as const,
      path: "/api/files" as const,
      input: z.object({
        path: z.string().optional(),
      }).optional(),
      responses: {
        200: fileSystemResponseSchema,
        400: errorSchemas.validation,
        404: errorSchemas.notFound,
        500: errorSchemas.internal,
      },
    },
    content: {
      method: "GET" as const,
      path: "/api/files/content" as const,
      input: z.object({
        path: z.string(),
      }).optional(),
      responses: {
        200: z.object({ content: z.string() }), // For text files
        400: errorSchemas.validation,
        404: errorSchemas.notFound,
        500: errorSchemas.internal,
      },
    },
    createDirectory: {
      method: "POST" as const,
      path: "/api/files/directory" as const,
      input: z.object({
        path: z.string(),
        name: z.string(),
      }),
      responses: {
        201: z.object({ success: z.boolean() }),
        400: errorSchemas.validation,
        500: errorSchemas.internal,
      },
    },
    delete: {
      method: "DELETE" as const,
      path: "/api/files" as const,
      input: z.object({
        path: z.string(),
      }),
      responses: {
        204: z.void(),
        400: errorSchemas.validation,
        404: errorSchemas.notFound,
        500: errorSchemas.internal,
      },
    },
  },
  settings: {
    get: {
      method: "GET" as const,
      path: "/api/settings" as const,
      responses: {
        200: z.custom<typeof settings.$inferSelect>(),
      },
    },
    update: {
      method: "PUT" as const,
      path: "/api/settings" as const,
      input: insertSettingsSchema.partial(),
      responses: {
        200: z.custom<typeof settings.$inferSelect>(),
        400: errorSchemas.validation,
      },
    },
  },
  favorites: {
    list: {
      method: "GET" as const,
      path: "/api/favorites" as const,
      responses: {
        200: z.array(z.custom<typeof favorites.$inferSelect>()),
      },
    },
    add: {
      method: "POST" as const,
      path: "/api/favorites" as const,
      input: insertFavoriteSchema,
      responses: {
        201: z.custom<typeof favorites.$inferSelect>(),
        400: errorSchemas.validation,
      },
    },
    remove: {
      method: "DELETE" as const,
      path: "/api/favorites/:id" as const,
      responses: {
        204: z.void(),
        404: errorSchemas.notFound,
      },
    },
  },
};

export function buildUrl(path: string, params?: Record<string, string | number>): string {
  let url = path;
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (url.includes(`:${key}`)) {
        url = url.replace(`:${key}`, String(value));
      }
    });
  }
  return url;
}

export type FileItem = z.infer<typeof fileItemSchema>;
export type FileSystemResponse = z.infer<typeof fileSystemResponseSchema>;
export type Drive = z.infer<typeof driveSchema>;
