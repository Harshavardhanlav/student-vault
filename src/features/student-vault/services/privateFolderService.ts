import { apiFileRequest, apiRequest } from "@/lib/api";

export interface PrivateFolderResponse {
  folder: {
    id: string;
    folderName: string;
    description: string;
    expiresAt: string;
    status: string;
    shareEnabled: boolean;
    files: Array<{ id: string; name: string; kind: string; size: number; uploaded: string }>;
  };
  ownerManagementSecret?: string;
  accessPasscode?: string;
  viewerToken?: string;
  viewerLink?: string;
  qrImageData?: string;
}

export const privateFolderService = {
  create(formData: FormData) {
    return apiRequest<PrivateFolderResponse>("/api/private-folders", {
      method: "POST",
      body: formData,
    });
  },
  access(passcode: string, viewerToken?: string) {
    return apiRequest<PrivateFolderResponse & { viewerToken: string }>(
      "/api/private-folders/access",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode, ...(viewerToken ? { viewerToken } : {}) }),
      },
    );
  },
  view(viewerToken: string) {
    return apiRequest<PrivateFolderResponse>(
      `/api/private-folders/view/${encodeURIComponent(viewerToken)}`,
    );
  },
  owner(ownerToken: string) {
    return apiRequest<PrivateFolderResponse>(
      `/api/private-folders/owner/${encodeURIComponent(ownerToken)}`,
    );
  },
  addOwnerFiles(ownerToken: string, files: File[]) {
    const formData = new FormData();
    files.forEach((file) => formData.append("files", file));
    return apiRequest<{ files: unknown[] }>(
      `/api/private-folders/owner/${encodeURIComponent(ownerToken)}/files`,
      {
        method: "POST",
        body: formData,
      },
    );
  },
  deleteOwnerFile(ownerToken: string, fileId: string) {
    return apiRequest<{ success: boolean }>(
      `/api/private-folders/owner/${encodeURIComponent(ownerToken)}/files/${encodeURIComponent(fileId)}`,
      {
        method: "DELETE",
      },
    );
  },
  deleteOwnerFolder(ownerToken: string) {
    return apiRequest<{ success: boolean }>(
      `/api/private-folders/owner/${encodeURIComponent(ownerToken)}`,
      {
        method: "DELETE",
      },
    );
  },
  updateSharing(ownerToken: string, data: { shareEnabled?: boolean; rotateViewerToken?: boolean }) {
    return apiRequest<{
      success: boolean;
      shareEnabled: boolean;
      viewerToken?: string;
      viewerLink?: string;
      qrImageData?: string;
    }>(`/api/private-folders/owner/${encodeURIComponent(ownerToken)}/sharing`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
  },
  async file(
    ownerToken: string | undefined,
    viewerToken: string | undefined,
    folderId: string,
    fileId: string,
    action: "preview" | "download",
  ) {
    const token = ownerToken || viewerToken;
    if (!token) throw new Error("Private folder access token is missing.");
    const role = ownerToken ? "owner" : "viewer";
    return apiFileRequest(
      `/api/private-folders/${encodeURIComponent(folderId)}/files/${encodeURIComponent(fileId)}/${action}`,
      token,
      role,
    );
  },
};
