import { API_BASE_URL, apiDownloadUrl, apiRequest } from "@/lib/api";

export interface AcademicFolder {
  id: string;
  sectionId: string;
  title: string;
  isPublished: boolean;
  displayOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface AcademicSection {
  id: string;
  title: string;
  description: string;
  slug: string;
  isPublished: boolean;
  isPinned: boolean;
  displayOrder: number;
  createdAt: string;
  updatedAt: string;
  folders: AcademicFolder[];
}

export interface FolderContent {
  id: string;
  contentType: "text" | "code" | "file";
  title: string;
  textContent?: string;
  codeContent?: string;
  language?: CodeLanguage;
  file?: {
    originalName: string;
    fileType: string;
    mimeType: string;
    size: number;
  };
  isPublished: boolean;
  displayOrder: number;
  createdAt: string;
  updatedAt: string;
}

export const CODE_LANGUAGES = [
  { value: "javascript", label: "JavaScript" },
  { value: "python", label: "Python" },
  { value: "java", label: "Java" },
  { value: "c", label: "C" },
  { value: "cpp", label: "C++" },
  { value: "html", label: "HTML" },
  { value: "css", label: "CSS" },
  { value: "json", label: "JSON" },
  { value: "sql", label: "SQL" },
  { value: "bash", label: "Bash" },
  { value: "plain-text", label: "Plain Text" },
] as const;

export type CodeLanguage = (typeof CODE_LANGUAGES)[number]["value"];

export type NewFolderContent =
  | { contentType: "text"; title: string; textContent: string; allowDuplicate?: boolean }
  | { contentType: "code"; title: string; codeContent: string; language: CodeLanguage };

export interface AcademicFolderPage {
  section: Omit<AcademicSection, "folders">;
  folder: AcademicFolder;
  contents: FolderContent[];
}

const ADMIN_SECTIONS = "/api/admin/academic-sections";
const ADMIN_FOLDERS = "/api/admin/academic-sections/folders";
const jsonHeaders = { "Content-Type": "application/json" };

function sectionPath(sectionId: string) {
  return `${ADMIN_SECTIONS}/${encodeURIComponent(sectionId)}`;
}

function folderPath(folderId: string) {
  return `${ADMIN_FOLDERS}/${encodeURIComponent(folderId)}`;
}

export const academicSectionService = {
  list: () => apiRequest<{ sections: AcademicSection[] }>("/api/academic-sections"),
  folderDetail: (slug: string, folderId: string) =>
    apiRequest<AcademicFolderPage>(
      `/api/academic-sections/${encodeURIComponent(slug)}/folders/${encodeURIComponent(folderId)}`,
    ),
  adminList: () => apiRequest<{ sections: AcademicSection[] }>(ADMIN_SECTIONS),
  adminFolderDetail: (folderId: string) => apiRequest<AcademicFolderPage>(folderPath(folderId)),
  create: (data: { title: string; description: string }) =>
    apiRequest<{ section: AcademicSection }>(ADMIN_SECTIONS, {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify(data),
    }),
  update: (
    sectionId: string,
    data: Partial<Pick<AcademicSection, "title" | "description" | "isPublished" | "isPinned">>,
  ) =>
    apiRequest<{ section: AcademicSection }>(sectionPath(sectionId), {
      method: "PATCH",
      headers: jsonHeaders,
      body: JSON.stringify(data),
    }),
  remove: (sectionId: string) =>
    apiRequest<{ success: boolean }>(sectionPath(sectionId), { method: "DELETE" }),
  reorder: (ids: string[]) =>
    apiRequest<{ sections: Omit<AcademicSection, "folders">[] }>(`${ADMIN_SECTIONS}/reorder`, {
      method: "PATCH",
      headers: jsonHeaders,
      body: JSON.stringify({ ids }),
    }),
  createFolder: (sectionId: string, title: string) =>
    apiRequest<{ folder: AcademicFolder }>(`${sectionPath(sectionId)}/folders`, {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ title }),
    }),
  updateFolder: (
    sectionId: string,
    folderId: string,
    data: Partial<Pick<AcademicFolder, "title" | "isPublished">>,
  ) =>
    apiRequest<{ folder: AcademicFolder }>(
      `${sectionPath(sectionId)}/folders/${encodeURIComponent(folderId)}`,
      {
        method: "PATCH",
        headers: jsonHeaders,
        body: JSON.stringify(data),
      },
    ),
  removeFolder: (sectionId: string, folderId: string) =>
    apiRequest<{ success: boolean }>(
      `${sectionPath(sectionId)}/folders/${encodeURIComponent(folderId)}`,
      { method: "DELETE" },
    ),
  reorderFolders: (sectionId: string, ids: string[]) =>
    apiRequest<{ folders: AcademicFolder[] }>(`${sectionPath(sectionId)}/folders/reorder`, {
      method: "PATCH",
      headers: jsonHeaders,
      body: JSON.stringify({ ids }),
    }),
  createContent: (folderId: string, data: NewFolderContent) =>
    apiRequest<{ content: FolderContent }>(`${folderPath(folderId)}/content`, {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify(data),
    }),
  createText: (
    folderId: string,
    data: { title: string; textContent: string; allowDuplicate?: boolean },
  ) => academicSectionService.createContent(folderId, { contentType: "text", ...data }),
  updateContent: (
    folderId: string,
    contentId: string,
    data: Partial<
      Pick<
        FolderContent,
        "title" | "contentType" | "textContent" | "codeContent" | "language" | "isPublished"
      >
    >,
  ) =>
    apiRequest<{ content: FolderContent }>(
      `${folderPath(folderId)}/content/${encodeURIComponent(contentId)}`,
      {
        method: "PATCH",
        headers: jsonHeaders,
        body: JSON.stringify(data),
      },
    ),
  removeContent: (folderId: string, contentId: string) =>
    apiRequest<{ success: boolean }>(
      `${folderPath(folderId)}/content/${encodeURIComponent(contentId)}`,
      { method: "DELETE" },
    ),
  reorderContent: (folderId: string, ids: string[]) =>
    apiRequest<{ contents: FolderContent[] }>(`${folderPath(folderId)}/content/reorder`, {
      method: "PATCH",
      headers: jsonHeaders,
      body: JSON.stringify({ ids }),
    }),
  uploadFiles: (folderId: string, files: File[], onProgress?: (progress: number) => void) => {
    const formData = new FormData();
    files.forEach((file) => formData.append("files", file));
    return new Promise<{ contents: FolderContent[] }>((resolve, reject) => {
      const request = new XMLHttpRequest();
      request.open("POST", `${API_BASE_URL}${folderPath(folderId)}/files`);
      request.withCredentials = true;
      request.upload.addEventListener("progress", (event) => {
        if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
      });
      request.addEventListener("load", () => {
        let body: { message?: string; contents?: FolderContent[] } | null = null;
        try {
          body = JSON.parse(request.responseText) as {
            message?: string;
            contents?: FolderContent[];
          };
        } catch {
          body = null;
        }
        if (request.status < 200 || request.status >= 300) {
          reject(new Error(body?.message || `Upload failed (${request.status})`));
          return;
        }
        resolve({ contents: body?.contents ?? [] });
      });
      request.addEventListener("error", () =>
        reject(
          new Error(
            `Backend unavailable at ${API_BASE_URL}. Check that the API server is running.`,
          ),
        ),
      );
      request.addEventListener("abort", () => reject(new Error("Upload was cancelled.")));
      request.send(formData);
    });
  },
  fileUrl: (slug: string, folderId: string, contentId: string, download = false) =>
    apiDownloadUrl(
      `/api/academic-sections/${encodeURIComponent(slug)}/folders/${encodeURIComponent(folderId)}/content/${encodeURIComponent(contentId)}/file${download ? "?download=1" : ""}`,
    ),
};
