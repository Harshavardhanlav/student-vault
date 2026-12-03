import { API_BASE_URL, apiDownloadUrl, apiRequest } from "@/lib/api";

export const fileService = {
  preview: (fileId: string) => apiDownloadUrl(`/api/resources/files/${fileId}/preview`),
  download: (fileId: string) => apiDownloadUrl(`/api/resources/files/${fileId}/download`),
  upload: (folderId: string, files: File[], onProgress?: (progress: number) => void) => {
    const formData = new FormData();
    formData.set("folderId", folderId);
    files.forEach((file) => formData.append("files", file));
    return new Promise<{ files: unknown[] }>((resolve, reject) => {
      const request = new XMLHttpRequest();
      request.open("POST", `${API_BASE_URL}/api/admin/resources/files`);
      request.withCredentials = true;
      request.upload.addEventListener("progress", (event) => {
        if (event.lengthComputable) {
          onProgress?.(Math.round((event.loaded / event.total) * 100));
        }
      });
      request.addEventListener("load", () => {
        let body: { message?: string; files?: unknown[] } | null = null;
        try {
          body = JSON.parse(request.responseText) as { message?: string; files?: unknown[] };
        } catch {
          body = null;
        }
        if (request.status < 200 || request.status >= 300) {
          reject(new Error(body?.message || `Upload failed (${request.status})`));
          return;
        }
        resolve({ files: body?.files ?? [] });
      });
      request.addEventListener("error", () => {
        reject(
          new Error(
            `Backend unavailable at ${API_BASE_URL}. Check that the API server is running.`,
          ),
        );
      });
      request.addEventListener("abort", () => reject(new Error("Upload was cancelled.")));
      request.send(formData);
    });
  },
  setPinned: (fileId: string, pinned: boolean) =>
    apiRequest<{ file: { _id: string; pinned: boolean } }>(
      `/api/admin/resources/files/${encodeURIComponent(fileId)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pinned }),
      },
    ),
  replace: (fileId: string, file: File) => {
    const formData = new FormData();
    formData.set("file", file);
    return apiRequest<{ file: unknown }>(
      `/api/admin/resources/files/${encodeURIComponent(fileId)}`,
      { method: "PATCH", body: formData },
    );
  },
  remove: (fileId: string) =>
    apiRequest<{ success: boolean }>(`/api/admin/resources/files/${encodeURIComponent(fileId)}`, {
      method: "DELETE",
    }),
};
