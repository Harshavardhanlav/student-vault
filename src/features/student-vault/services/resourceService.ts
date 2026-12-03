import { apiRequest } from "@/lib/api";

export interface ResourceFile {
  id?: string;
  _id?: string;
  name?: string;
  displayName?: string;
  originalName?: string;
  kind?: string;
  fileType?: string;
  size: number;
  uploadedAt?: string;
  uploaded?: string;
  updatedAt?: string;
  modified?: string;
  folderId?: string;
  pinned?: boolean;
}

export interface ResourceTreeNode {
  id: string | null;
  name: string;
  academicYear?: string;
  semester?: string;
  folders: ResourceTreeNode[];
  files: ResourceFile[];
}

export const resourceService = {
  tree: () => apiRequest<{ tree: ResourceTreeNode }>("/api/resources/tree"),
  recent: (page = 1, limit = 20) =>
    apiRequest<{ files: ResourceFile[]; pagination: unknown }>(
      `/api/resources/recent?page=${page}&limit=${limit}`,
    ),
  pinned: () => apiRequest<{ files: ResourceFile[] }>("/api/resources/pinned"),
  search: (q: string, page = 1, limit = 20) =>
    apiRequest<{ files: ResourceFile[]; pagination: unknown }>(
      `/api/resources/search?q=${encodeURIComponent(q)}&page=${page}&limit=${limit}`,
    ),
  folder: (folderId: string) =>
    apiRequest<{ folder: unknown; children: unknown[]; files: ResourceFile[] }>(
      `/api/resources/folders/${folderId}`,
    ),
  createFolder: (data: {
    name: string;
    parentFolder: string | null;
    branch?: string;
    academicYear?: string;
    semester?: string;
  }) =>
    apiRequest<{ folder: { _id: string; name: string } }>("/api/resources/folders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  updateFolder: (folderId: string, data: { name: string }) =>
    apiRequest<{ folder: { _id: string; name: string } }>(
      `/api/admin/resources/folders/${encodeURIComponent(folderId)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      },
    ),
  deleteFolder: (folderId: string) =>
    apiRequest<{ success: boolean }>(
      `/api/admin/resources/folders/${encodeURIComponent(folderId)}`,
      { method: "DELETE" },
    ),
  stats: () =>
    apiRequest<{
      academicFiles: number;
      resourceFolders: number;
      activePrivateFolders: number;
      downloads: number;
      views: number;
      storageBytes: number;
      recentUploads: ResourceFile[];
    }>("/api/resources/stats"),
};
