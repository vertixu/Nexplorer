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

const folderTreeNodeSchema: z.ZodType<{
  name: string;
  path: string;
  children: Array<any>;
  hasMoreChildren?: boolean;
}> = z.lazy(() =>
  z.object({
    name: z.string(),
    path: z.string(),
    children: z.array(folderTreeNodeSchema),
    hasMoreChildren: z.boolean().optional(),
  }),
);

const folderTreeResponseSchema = z.object({
  root: folderTreeNodeSchema,
});

const usageTreeNodeSchema: z.ZodType<{
  name: string;
  path: string;
  kind: "file" | "directory";
  size: number;
  children: Array<any>;
  hasMoreChildren?: boolean;
}> = z.lazy(() =>
  z.object({
    name: z.string(),
    path: z.string(),
    kind: z.enum(["file", "directory"]),
    size: z.number(),
    children: z.array(usageTreeNodeSchema),
    hasMoreChildren: z.boolean().optional(),
  }),
);

const usageTreeResponseSchema = z.object({
  root: usageTreeNodeSchema,
});

const driveSchema = z.object({
  name: z.string(),
  path: z.string(),
  size: z.number(),
  available: z.number(),
  use: z.number(),
});

const placesSchema = z.object({
  home: z.string(),
  desktop: z.string(),
  documents: z.string(),
  downloads: z.string(),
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
  places: {
    get: {
      method: "GET" as const,
      path: "/api/places" as const,
      responses: {
        200: placesSchema,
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
    tree: {
      method: "GET" as const,
      path: "/api/files/tree" as const,
      input: z.object({
        path: z.string().optional(),
        depth: z.number().int().min(1).max(8).optional(),
      }).optional(),
      responses: {
        200: folderTreeResponseSchema,
        400: errorSchemas.validation,
        404: errorSchemas.notFound,
        500: errorSchemas.internal,
      },
    },
    usageTree: {
      method: "GET" as const,
      path: "/api/files/usage-tree" as const,
      input: z.object({
        path: z.string().optional(),
        depth: z.number().int().min(1).max(8).optional(),
        showHidden: z.boolean().optional(),
      }).optional(),
      responses: {
        200: usageTreeResponseSchema,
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
    rename: {
      method: "POST" as const,
      path: "/api/files/rename" as const,
      input: z.object({
        path: z.string(),
        newName: z.string().min(1),
      }),
      responses: {
        200: z.object({ newPath: z.string() }),
        400: errorSchemas.validation,
        404: errorSchemas.notFound,
        500: errorSchemas.internal,
      },
    },
    duplicate: {
      method: "POST" as const,
      path: "/api/files/duplicate" as const,
      input: z.object({
        path: z.string(),
      }),
      responses: {
        200: z.object({ newPath: z.string() }),
        400: errorSchemas.validation,
        404: errorSchemas.notFound,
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
export type FolderTreeNode = z.infer<typeof folderTreeNodeSchema>;
export type FolderTreeResponse = z.infer<typeof folderTreeResponseSchema>;
export type UsageTreeNode = z.infer<typeof usageTreeNodeSchema>;
export type UsageTreeResponse = z.infer<typeof usageTreeResponseSchema>;
export type Drive = z.infer<typeof driveSchema>;
export type Places = z.infer<typeof placesSchema>;
