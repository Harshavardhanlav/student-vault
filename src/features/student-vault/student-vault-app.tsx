import {
  Archive,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Copy,
  Download,
  Eye,
  FileArchive,
  FileCode2,
  FileImage,
  FileText,
  Filter,
  Folder,
  FolderLock,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Image as ImageIcon,
  LayoutDashboard,
  LayoutGrid,
  LoaderCircle,
  Link2,
  List,
  LockKeyhole,
  LogOut,
  Menu,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  PinOff,
  Pencil,
  Plus,
  QrCode,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  useEffect,
  useCallback,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
  type ReactNode,
} from "react";
import { Link } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { privateFolderService } from "./services/privateFolderService";
import { adminService } from "./services/adminService";
import { resourceService } from "./services/resourceService";
import type { ResourceFile, ResourceTreeNode } from "./services/resourceService";
import { academicSectionService } from "./services/academicSectionService";
import type { AcademicSection } from "./services/academicSectionService";
import { fileService } from "./services/fileService";
import { analyticsService } from "./services/analyticsService";
import type { FileKind, ResourceFolder, VaultFile } from "./types";
import { AcademicSectionsAdmin } from "./academic-sections/academic-sections-admin";

type ViewKey = "dashboard" | "resources" | "private" | "recent" | "admin";
type PrivateStage = "hub" | "create" | "access" | "manage" | "created" | "viewer";
type FileGroup = "All files" | "PDF" | "Documents" | "Images" | "Archives" | "Code";
type PendingUpload = { id: string; name: string; size: string; kind: FileKind; file: File };
type AcademicUploadTarget = {
  branch: "CSE";
  yearFolderId: string;
  academicYear: string;
  semesterFolderId: string;
  semester: string;
  subjectFolderId: string;
  subject: string;
};
const NEW_RESOURCE_FOLDER = "__create_new_resource_folder__";
type PrivateFolderInfo = {
  id: string;
  name: string;
  description: string;
  expiryLabel: string;
  expiresAt: number;
  files: VaultFile[];
  owner: boolean;
  ownerToken?: string;
  viewerToken?: string;
  viewerLink?: string;
  qrImageData?: string;
  passcode?: string;
  shareEnabled: boolean;
};

const navigation: { id: ViewKey; label: string; icon: LucideIcon }[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "resources", label: "CSE Resources", icon: BookOpen },
  { id: "private", label: "Private folder", icon: FolderLock },
  { id: "recent", label: "Recent files", icon: Clock3 },
];

const typeFilters: FileGroup[] = ["All files", "PDF", "Documents", "Images", "Archives", "Code"];

function fileGroup(file: VaultFile): Exclude<FileGroup, "All files"> {
  if (file.kind === "PDF") return "PDF";
  if (["DOC", "DOCX", "PPT", "PPTX", "XLS", "XLSX", "TXT"].includes(file.kind)) return "Documents";
  if (["JPG", "PNG", "WEBP"].includes(file.kind)) return "Images";
  if (file.kind === "ZIP" || file.kind === "RAR") return "Archives";
  return "Code";
}

function fileIcon(kind: FileKind): LucideIcon {
  if (["PDF", "DOC", "DOCX", "PPT", "PPTX", "XLS", "XLSX", "TXT"].includes(kind)) return FileText;
  if (["JPG", "PNG", "WEBP"].includes(kind)) return FileImage;
  if (kind === "ZIP" || kind === "RAR") return FileArchive;
  return FileCode2;
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function sizeInBytes(label: string) {
  const [amount, unit] = label.split(" ");
  const value = Number(amount ?? 0);
  if (unit === "GB") return value * 1024 * 1024 * 1024;
  if (unit === "MB") return value * 1024 * 1024;
  return value * 1024;
}

function kindFromName(name: string): FileKind {
  const extension = name.split(".").pop()?.toLowerCase();
  if (extension === "doc") return "DOC";
  if (extension === "docx") return "DOCX";
  if (extension === "ppt") return "PPT";
  if (extension === "pptx") return "PPTX";
  if (extension === "xls") return "XLS";
  if (extension === "xlsx") return "XLSX";
  if (extension === "txt") return "TXT";
  if (extension === "jpg" || extension === "jpeg") return "JPG";
  if (extension === "png") return "PNG";
  if (extension === "webp") return "WEBP";
  if (extension === "zip") return "ZIP";
  if (extension === "rar") return "RAR";
  if (extension === "py") return "PY";
  if (extension === "java" || extension === "js" || extension === "cpp") return "JAVA";
  return "PDF";
}

function gatherFiles(node: ResourceFolder): VaultFile[] {
  return [...(node.files ?? []), ...(node.folders ?? []).flatMap((folder) => gatherFiles(folder))];
}

function getResourceFolder(root: ResourceFolder, path: string[]) {
  let node = root;
  for (const part of path) {
    const next = node.folders?.find((folder) => folder.name === part);
    if (!next) break;
    node = next;
  }
  return node;
}

function mapResourceTree(node: ResourceTreeNode): ResourceFolder {
  return {
    id: node.id,
    name: node.name,
    ...(node.academicYear ? { academicYear: node.academicYear } : {}),
    ...(node.semester ? { semester: node.semester } : {}),
    folders: node.folders.map((folder) => mapResourceTree(folder)),
    files: node.files.map((file) => {
      const name = file.displayName || file.originalName || file.name || "Untitled file";
      const folderId = file.folderId ?? node.id;
      return {
        id: file.id || file._id || "",
        name,
        kind: kindFromName(name),
        size: formatSize(file.size),
        uploaded: formatDate(file.uploadedAt || file.uploaded),
        modified: formatDate(file.updatedAt || file.modified),
        folder: node.name,
        ...(folderId ? { folderId } : {}),
        pinned: file.pinned ?? false,
      };
    }),
  };
}

function formatDate(value?: string) {
  return value ? new Date(value).toLocaleDateString() : "Recently";
}

function mapRecentFile(file: ResourceFile): VaultFile {
  const name = file.displayName || file.originalName || file.name || "Untitled file";
  return {
    id: file.id || file._id || "",
    name,
    kind: kindFromName(name),
    size: formatSize(file.size),
    uploaded: formatDate(file.uploadedAt),
    modified: formatDate(file.updatedAt),
    folder: "CSE resources",
    ...(file.folderId ? { folderId: file.folderId } : {}),
    pinned: file.pinned ?? false,
  };
}

function countdown(expiresAt: number, now: number | null) {
  if (now === null) return "Calculating…";
  const seconds = Math.max(0, Math.floor((expiresAt - now) / 1000));
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remaining = seconds % 60;
  if (days > 0) return `${days}d ${hours}h remaining`;
  return `${hours}h ${minutes}m ${remaining}s remaining`;
}

function FileKindBadge({ kind }: { kind: FileKind }) {
  const group = fileGroup({
    id: "",
    name: "",
    kind,
    size: "",
    uploaded: "",
    modified: "",
    folder: "",
  });
  const color =
    group === "Code"
      ? "text-success bg-success/10"
      : group === "Archives"
        ? "text-warning bg-warning/10"
        : group === "Images"
          ? "text-muted-foreground bg-secondary"
          : "text-primary bg-primary/10";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded px-2 py-1 text-[11px] font-semibold ${color}`}
    >
      {kind}
    </span>
  );
}

function StudentVaultApp({
  viewerToken: sharedViewerToken,
  ownerToken: ownerManagementToken,
}: {
  viewerToken?: string;
  ownerToken?: string;
}) {
  const [activeView, setActiveView] = useState<ViewKey>("dashboard");
  const [privateStage, setPrivateStage] = useState<PrivateStage>("hub");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState("");
  const [fileFilter, setFileFilter] = useState<FileGroup>("All files");
  const [sortBy, setSortBy] = useState("name");
  const [fileLayout, setFileLayout] = useState<"grid" | "list">("grid");
  const [files, setFiles] = useState<VaultFile[]>([]);
  const [academicSections, setAcademicSections] = useState<AcademicSection[]>([]);
  const [academicSectionsLoading, setAcademicSectionsLoading] = useState(true);
  const [academicSectionsError, setAcademicSectionsError] = useState("");
  const [resourceTree, setResourceTree] = useState<ResourceFolder>({
    name: "Academic Resources",
    folders: [],
    files: [],
  });
  const [loadingResources, setLoadingResources] = useState(true);
  const [resourceError, setResourceError] = useState("");
  const [adminOverview, setAdminOverview] = useState<Awaited<
    ReturnType<typeof analyticsService.overview>
  > | null>(null);
  const [adminError, setAdminError] = useState("");
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminSessionChecked, setAdminSessionChecked] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [resourcePath, setResourcePath] = useState<string[]>([]);
  const [previewFile, setPreviewFile] = useState<VaultFile | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [previewZoom, setPreviewZoom] = useState(100);
  const [qrOpen, setQrOpen] = useState(false);
  const [subjectDialogOpen, setSubjectDialogOpen] = useState(false);
  const [newSubject, setNewSubject] = useState("");
  const [toast, setToast] = useState("");
  const [now, setNow] = useState<number | null>(null);
  const [folderName, setFolderName] = useState("");
  const [folderDescription, setFolderDescription] = useState("");
  const [expirySeconds, setExpirySeconds] = useState("86400");
  const [uploads, setUploads] = useState<PendingUpload[]>([]);
  const [createFiles, setCreateFiles] = useState<File[]>([]);
  const [privateUploading, setPrivateUploading] = useState(false);
  const [formError, setFormError] = useState("");
  const [accessPasscode, setAccessPasscode] = useState("");
  const [accessLoading, setAccessLoading] = useState(false);
  const [accessError, setAccessError] = useState("");
  const [ownerAccessToken, setOwnerAccessToken] = useState("");
  const [ownerAccessLoading, setOwnerAccessLoading] = useState(false);
  const [ownerAccessError, setOwnerAccessError] = useState("");
  const [privateFolder, setPrivateFolder] = useState<PrivateFolderInfo | null>(null);
  const [adminDialogOpen, setAdminDialogOpen] = useState(false);
  const [adminUsername, setAdminUsername] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminAuthenticated, setAdminAuthenticated] = useState(false);
  const [adminLoginLoading, setAdminLoginLoading] = useState(false);
  const copyrightClicks = useRef<number[]>([]);
  const createInputRef = useRef<HTMLInputElement>(null);
  const viewerInputRef = useRef<HTMLInputElement>(null);
  const refreshAcademicSections = useCallback(() => setReloadKey((key) => key + 1), []);
  const handleAdminSessionExpired = useCallback(() => {
    setAdminAuthenticated(false);
    setAdminError("Your admin session has expired. Please sign in again.");
    setAdminDialogOpen(true);
  }, []);

  const loadOwnerFolder = useCallback(async (ownerToken: string) => {
    setOwnerAccessLoading(true);
    setOwnerAccessError("");
    try {
      const { folder } = await privateFolderService.owner(ownerToken);
      const expiresAt = new Date(folder.expiresAt).getTime();
      setPrivateFolder({
        id: folder.id,
        name: folder.folderName,
        description: folder.description,
        expiryLabel: countdown(expiresAt, Date.now()),
        expiresAt,
        files: folder.files.map((file) => ({
          id: file.id,
          name: file.name,
          kind: kindFromName(file.name),
          size: formatSize(file.size),
          uploaded: formatDate(file.uploaded),
          modified: formatDate(file.uploaded),
          folder: folder.folderName,
          privateFolderId: folder.id,
        })),
        owner: true,
        ownerToken,
        viewerLink: "",
        shareEnabled: folder.shareEnabled,
      });
      setOwnerAccessToken("");
      setPrivateStage("viewer");
      setNow(Date.now());
    } catch (error) {
      setOwnerAccessError(
        error instanceof Error ? error.message : "Could not verify the owner token.",
      );
    } finally {
      setOwnerAccessLoading(false);
    }
  }, []);
  const resourceFiles = useMemo(() => gatherFiles(resourceTree), [resourceTree]);
  const allFiles = useMemo(
    () => [...files, ...resourceFiles, ...(privateFolder?.files ?? [])],
    [files, resourceFiles, privateFolder],
  );
  const resourceFolder = getResourceFolder(resourceTree, resourcePath);
  const privateViewerLink =
    privateFolder?.viewerLink ??
    (privateFolder?.owner && privateFolder.viewerToken
      ? `${typeof window === "undefined" ? "" : window.location.origin}/folder/${privateFolder.viewerToken}`
      : "");
  const privateOwnerLink =
    privateFolder?.ownerToken && typeof window !== "undefined"
      ? `${window.location.origin}/folder/owner/${privateFolder.ownerToken}`
      : "";
  const title = navigation.find((item) => item.id === activeView)?.label ?? "Admin dashboard";
  const activeFileList = useMemo(() => {
    let result = [...files];
    if (fileFilter !== "All files")
      result = result.filter((file) => fileGroup(file) === fileFilter);
    if (globalSearch.trim()) {
      const query = globalSearch.toLowerCase();
      result = result.filter((file) =>
        `${file.name} ${file.kind} ${file.folder}`.toLowerCase().includes(query),
      );
    }
    if (sortBy === "name") result.sort((a, b) => a.name.localeCompare(b.name));
    if (sortBy === "size") result.sort((a, b) => sizeInBytes(b.size) - sizeInBytes(a.size));
    if (sortBy === "date") result.sort((a, b) => b.uploaded.localeCompare(a.uploaded));
    return result;
  }, [files, fileFilter, globalSearch, sortBy]);
  const globalMatches = useMemo(() => {
    const query = globalSearch.trim().toLowerCase();
    if (!query) return [];
    return allFiles
      .filter((file) => `${file.name} ${file.kind} ${file.folder}`.toLowerCase().includes(query))
      .slice(0, 5);
  }, [allFiles, globalSearch]);

  useEffect(() => {
    if (privateStage !== "viewer" && privateStage !== "created") return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [privateStage]);

  useEffect(() => {
    let active = true;
    adminService
      .session()
      .then(({ admin }) => {
        if (active) setAdminAuthenticated(Boolean(admin));
      })
      .catch(() => {
        if (active) setAdminAuthenticated(false);
      })
      .finally(() => {
        if (active) setAdminSessionChecked(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoadingResources(true);
    setResourceError("");

    Promise.all([resourceService.tree(), resourceService.recent(1, 20)])
      .then(([treeResponse, recentResponse]) => {
        if (!active) return;
        setResourceTree(mapResourceTree(treeResponse.tree));
        setFiles(recentResponse.files.map(mapRecentFile));
      })
      .catch((error) => {
        if (active)
          setResourceError(error instanceof Error ? error.message : "Could not load resources.");
      })
      .finally(() => {
        if (active) setLoadingResources(false);
      });

    return () => {
      active = false;
    };
  }, [reloadKey]);

  useEffect(() => {
    let active = true;
    setAcademicSectionsLoading(true);
    setAcademicSectionsError("");
    academicSectionService
      .list()
      .then(({ sections }) => {
        if (active) setAcademicSections(sections);
      })
      .catch((error) => {
        if (active) {
          setAcademicSections([]);
          setAcademicSectionsError(
            error instanceof Error ? error.message : "Could not load academic sections.",
          );
        }
      })
      .finally(() => {
        if (active) setAcademicSectionsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  useEffect(() => {
    if (!ownerManagementToken) return;
    setActiveView("private");
    setPrivateStage("manage");
    setOwnerAccessToken(ownerManagementToken);
    void loadOwnerFolder(ownerManagementToken);
  }, [ownerManagementToken, loadOwnerFolder]);

  useEffect(() => {
    if (!sharedViewerToken) return;
    setActiveView("private");
    setPrivateStage("access");
    setAccessPasscode("");
    setAccessError("");
  }, [sharedViewerToken]);

  useEffect(() => {
    let active = true;
    if (!previewFile) {
      setPreviewUrl(null);
      setPreviewError("");
      setPreviewLoading(false);
      return;
    }

    setPreviewUrl(null);
    setPreviewError("");
    setPreviewLoading(true);
    const loadPreview = async () => {
      try {
        const url =
          previewFile.privateFolderId && privateFolder
            ? await privateFolderService.file(
                privateFolder.owner ? privateFolder.ownerToken : undefined,
                privateFolder.viewerToken,
                previewFile.privateFolderId,
                previewFile.id,
                "preview",
              )
            : fileService.preview(previewFile.id);
        if (active) setPreviewUrl(url);
        else if (url.startsWith("blob:")) URL.revokeObjectURL(url);
      } catch (error) {
        if (active)
          setPreviewError(error instanceof Error ? error.message : "Could not load preview.");
      } finally {
        if (active) setPreviewLoading(false);
      }
    };
    void loadPreview();
    return () => {
      active = false;
    };
  }, [previewFile, privateFolder]);

  function notify(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 2800);
  }

  async function loadAdminAnalytics() {
    setAdminLoading(true);
    setAdminError("");
    try {
      setAdminOverview(await analyticsService.overview());
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not load admin analytics.";
      if (/401|authentication|required|expired/i.test(message)) {
        setAdminAuthenticated(false);
        setAdminError("Your admin session has expired. Please sign in again.");
        setAdminDialogOpen(true);
      } else {
        setAdminError(message);
      }
    } finally {
      setAdminLoading(false);
    }
  }

  function handleCopyrightClick() {
    if (!adminSessionChecked || adminAuthenticated) return;
    const now = Date.now();
    copyrightClicks.current = [
      ...copyrightClicks.current.filter((timestamp) => now - timestamp < 3000),
      now,
    ];
    if (copyrightClicks.current.length >= 5) {
      copyrightClicks.current = [];
      setAdminError("");
      setAdminDialogOpen(true);
    }
  }

  async function submitAdminLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAdminLoginLoading(true);
    setAdminError("");
    try {
      await adminService.login(adminUsername, adminPassword);
      setAdminAuthenticated(true);
      setAdminSessionChecked(true);
      setAdminDialogOpen(false);
      setAdminPassword("");
      setActiveView("admin");
      await loadAdminAnalytics();
      notify("Admin login successful.");
    } catch (error) {
      setAdminAuthenticated(false);
      setAdminError(error instanceof Error ? error.message : "Admin login failed.");
    } finally {
      setAdminLoginLoading(false);
    }
  }

  async function logoutAdmin() {
    try {
      await adminService.logout();
      setAdminAuthenticated(false);
      setAdminSessionChecked(true);
      setAdminOverview(null);
      setAdminError("");
      setActiveView("dashboard");
      notify("Admin logged out.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not log out.");
    }
  }

  async function navigateTo(view: ViewKey) {
    if (view === "admin") {
      try {
        const { admin } = await adminService.session();
        if (!admin) {
          setAdminAuthenticated(false);
          setAdminDialogOpen(true);
          setAdminError("Please sign in with an administrator account.");
          return;
        }
        setAdminAuthenticated(true);
        setAdminSessionChecked(true);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Could not authenticate admin.";
        if (/401|authentication|expired/i.test(message)) {
          setAdminAuthenticated(false);
          setAdminDialogOpen(true);
          setAdminError("Your admin session has expired. Please sign in again.");
          return;
        }
        setAdminError(message);
        setActiveView("admin");
        return;
      }
      await loadAdminAnalytics();
    }
    setActiveView(view);
    setMobileMenuOpen(false);
    setGlobalSearch("");
    if (view === "private") setPrivateStage("hub");
  }

  function openResources(path: string[]) {
    setResourcePath(path);
    setActiveView("resources");
    setFileFilter("All files");
    setGlobalSearch("");
    setMobileMenuOpen(false);
  }

  function downloadAcademicFile(file: VaultFile) {
    if (!file.id) {
      notify("This file is missing its database identifier.");
      return;
    }
    const link = document.createElement("a");
    link.href = fileService.download(file.id);
    link.download = file.name;
    link.rel = "noopener noreferrer";
    link.click();
  }

  async function downloadFile(file: VaultFile) {
    try {
      if (file.privateFolderId && privateFolder) {
        const url = await privateFolderService.file(
          privateFolder.owner ? privateFolder.ownerToken : undefined,
          privateFolder.viewerToken,
          file.privateFolderId,
          file.id,
          "download",
        );
        const link = document.createElement("a");
        link.href = url;
        link.download = file.name;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else {
        downloadAcademicFile(file);
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not download file.");
    }
  }

  function openFilePreview(file: VaultFile) {
    setPreviewFile(file);
  }

  async function copyText(value: string, message: string) {
    try {
      if (navigator.clipboard) await navigator.clipboard.writeText(value);
      notify(message);
    } catch {
      notify("Copy is unavailable in this preview.");
    }
  }

  function addUploads(fileList: File[]) {
    setCreateFiles((current) => [...current, ...fileList]);
    const next = fileList.map((file) => ({
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      name: file.name,
      size: formatSize(file.size),
      kind: kindFromName(file.name),
      file,
    }));
    setUploads((current) => [...current, ...next]);
  }

  function onCreateFiles(event: ChangeEvent<HTMLInputElement>) {
    if (event.currentTarget.files) addUploads(Array.from(event.currentTarget.files));
    event.currentTarget.value = "";
  }

  function onDropFiles(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    addUploads(Array.from(event.dataTransfer.files));
  }

  async function handleCreateFolder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!folderName.trim()) {
      setFormError("Enter a folder name to continue.");
      return;
    }
    setPrivateUploading(true);
    try {
      const formData = new FormData();
      formData.set("folderName", folderName.trim());
      formData.set("description", folderDescription.trim());
      formData.set("expirySeconds", expirySeconds);
      createFiles.forEach((file) => formData.append("files", file));
      const response = await privateFolderService.create(formData);
      if (!response.ownerManagementSecret || !response.accessPasscode || !response.viewerToken) {
        throw new Error("The API did not return the private folder access tokens.");
      }
      const folder = response.folder;
      const expiryLabel =
        expirySeconds === "3600"
          ? "1 hour"
          : expirySeconds === "86400"
            ? "1 day"
            : expirySeconds === "604800"
              ? "7 days"
              : "30 days";
      const privateFiles = folder.files.map((file) => ({
        id: file.id,
        name: file.name,
        kind: kindFromName(file.name),
        size: formatSize(file.size),
        uploaded: formatDate(file.uploaded),
        modified: formatDate(file.uploaded),
        folder: folder.folderName,
        privateFolderId: folder.id,
      }));
      setPrivateFolder({
        id: folder.id,
        name: folder.folderName,
        description: folder.description,
        passcode: response.accessPasscode,
        expiryLabel,
        expiresAt: new Date(folder.expiresAt).getTime(),
        files: privateFiles,
        owner: true,
        ownerToken: response.ownerManagementSecret,
        viewerToken: response.viewerToken,
        viewerLink:
          response.viewerLink ?? `${window.location.origin}/folder/${response.viewerToken}`,
        ...(response.qrImageData ? { qrImageData: response.qrImageData } : {}),
        shareEnabled: folder.shareEnabled,
      });
      setFormError("");
      setPrivateStage("created");
      setNow(Date.now());
      notify("Private folder created securely.");
      setUploads([]);
      setCreateFiles([]);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not create the private folder.");
    } finally {
      setPrivateUploading(false);
    }
  }

  async function accessFolder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAccessLoading(true);
    setAccessError("");
    try {
      const response = await privateFolderService.access(accessPasscode, sharedViewerToken);
      const folder = response.folder;
      const expiresAt = new Date(folder.expiresAt).getTime();
      setPrivateFolder({
        id: folder.id,
        name: folder.folderName,
        description: folder.description,
        expiryLabel: countdown(expiresAt, Date.now()),
        expiresAt,
        files: folder.files.map((file) => ({
          id: file.id,
          name: file.name,
          kind: kindFromName(file.name),
          size: formatSize(file.size),
          uploaded: formatDate(file.uploaded),
          modified: formatDate(file.uploaded),
          folder: folder.folderName,
          privateFolderId: folder.id,
        })),
        owner: false,
        viewerToken: response.viewerToken,
        viewerLink: sharedViewerToken ? window.location.href : "",
        shareEnabled: folder.shareEnabled,
      });
      setAccessError("");
      setAccessPasscode("");
      setPrivateStage("viewer");
      setNow(Date.now());
    } catch (error) {
      setAccessError(error instanceof Error ? error.message : "Could not access the folder.");
    } finally {
      setAccessLoading(false);
    }
  }

  async function managePrivateFolder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await loadOwnerFolder(ownerAccessToken.trim());
  }

  async function addViewerFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    if (files.length === 0 || !privateFolder) return;
    event.currentTarget.value = "";
    if (!privateFolder.ownerToken) {
      notify("Owner access is required to add files.");
      return;
    }
    try {
      await privateFolderService.addOwnerFiles(privateFolder.ownerToken, files);
      const ownerData = await privateFolderService.owner(privateFolder.ownerToken);
      const next = ownerData.folder.files.map((file) => ({
        id: file.id,
        name: file.name,
        kind: kindFromName(file.name),
        size: formatSize(file.size),
        uploaded: formatDate(file.uploaded),
        modified: formatDate(file.uploaded),
        folder: privateFolder.name,
        privateFolderId: privateFolder.id,
      }));
      setPrivateFolder({ ...privateFolder, files: next });
      notify("Files added to the private folder.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not add files.");
    }
  }

  async function deleteOwnerFile(file: VaultFile) {
    if (!privateFolder?.ownerToken) {
      notify("Owner access is required to delete files.");
      return;
    }
    try {
      await privateFolderService.deleteOwnerFile(privateFolder.ownerToken, file.id);
      setPrivateFolder((current) =>
        current
          ? { ...current, files: current.files.filter((entry) => entry.id !== file.id) }
          : current,
      );
      notify("File deleted.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not delete the file.");
    }
  }

  async function togglePrivateSharing() {
    if (!privateFolder?.ownerToken) {
      notify("Owner access is required to change sharing.");
      return;
    }
    const enableSharing = !privateFolder.shareEnabled;
    try {
      const response = await privateFolderService.updateSharing(privateFolder.ownerToken, {
        shareEnabled: enableSharing,
        rotateViewerToken: enableSharing,
      });
      setPrivateFolder((current) =>
        current
          ? {
              ...current,
              shareEnabled: response.shareEnabled,
              ...(response.viewerToken ? { viewerToken: response.viewerToken } : {}),
              ...(response.viewerLink ? { viewerLink: response.viewerLink } : {}),
              ...(response.qrImageData ? { qrImageData: response.qrImageData } : {}),
            }
          : current,
      );
      notify(enableSharing ? "Sharing enabled with a new viewer link." : "Sharing disabled.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not update sharing.");
    }
  }

  async function deleteOwnerFolder() {
    if (!privateFolder?.ownerToken) {
      notify("Owner access is required.");
      return;
    }
    try {
      await privateFolderService.deleteOwnerFolder(privateFolder.ownerToken);
      setPrivateFolder(null);
      setPrivateStage("hub");
      notify("Private folder deleted.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not delete private folder.");
    }
  }

  async function uploadAcademicFiles(
    target: AcademicUploadTarget,
    selectedFiles: File[],
    onProgress: (progress: number) => void,
  ) {
    if (!adminAuthenticated) throw new Error("Admin authentication is required to upload files.");
    const ensureFolder = async (
      siblings: ResourceFolder[],
      selectedId: string,
      name: string,
      parentFolder: string | null,
      metadata: { academicYear?: string; semester?: string } = {},
    ) => {
      const selectedFolder = siblings.find((folder) => folder.id === selectedId);
      if (selectedFolder?.id) return selectedFolder;
      const folderName = name.trim();
      if (!folderName) throw new Error("Complete the academic year, semester, and subject fields.");
      const existingFolder = siblings.find(
        (folder) => folder.name.toLocaleLowerCase() === folderName.toLocaleLowerCase(),
      );
      if (existingFolder?.id) return existingFolder;
      const created = await resourceService.createFolder({
        name: folderName,
        parentFolder,
        branch: target.branch,
        ...metadata,
      });
      return {
        id: created.folder._id,
        name: created.folder.name,
        folders: [],
        files: [],
      } satisfies ResourceFolder;
    };

    let cse = resourceTree.folders?.find((folder) => folder.name.toUpperCase() === target.branch);
    if (!cse?.id) {
      const created = await resourceService.createFolder({
        name: target.branch,
        parentFolder: null,
        branch: target.branch,
      });
      cse = {
        id: created.folder._id,
        name: created.folder.name,
        folders: [],
        files: [],
      };
    }
    if (!cse.id) throw new Error("Could not resolve the CSE resource folder.");

    const yearFolder = await ensureFolder(
      cse.folders ?? [],
      target.yearFolderId,
      target.academicYear,
      cse.id,
      { academicYear: target.academicYear },
    );
    const semesterFolder = await ensureFolder(
      yearFolder.folders ?? [],
      target.semesterFolderId,
      target.semester,
      yearFolder.id ?? null,
      { academicYear: target.academicYear, semester: target.semester },
    );
    const subjectFolder = await ensureFolder(
      semesterFolder.folders ?? [],
      target.subjectFolderId,
      target.subject,
      semesterFolder.id ?? null,
      { academicYear: target.academicYear, semester: target.semester },
    );
    if (!subjectFolder.id) throw new Error("Could not resolve the selected subject folder.");

    await fileService.upload(subjectFolder.id, selectedFiles, onProgress);
    setReloadKey((key) => key + 1);
  }

  async function toggleResourcePin(file: VaultFile) {
    if (!file.id) return;
    try {
      await fileService.setPinned(file.id, !file.pinned);
      notify(file.pinned ? "Resource unpinned." : "Resource pinned.");
      setReloadKey((key) => key + 1);
    } catch (error) {
      if (error instanceof Error && /401|authentication|required|expired/i.test(error.message)) {
        setAdminAuthenticated(false);
        setAdminError("Your admin session has expired. Please sign in again.");
        setAdminDialogOpen(true);
      }
      notify(error instanceof Error ? error.message : "Could not update pinned resource.");
    }
  }

  async function renameResourceFolder(folder: ResourceFolder) {
    if (!folder.id) return;
    const name = window.prompt("Enter a new folder name:", folder.name)?.trim();
    if (!name || name === folder.name) return;
    try {
      await resourceService.updateFolder(folder.id, { name });
      notify("Folder renamed.");
      setReloadKey((key) => key + 1);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not rename folder.");
    }
  }

  async function deleteResourceFolder(folder: ResourceFolder) {
    if (!folder.id || !window.confirm(`Delete the folder "${folder.name}"?`)) return;
    try {
      await resourceService.deleteFolder(folder.id);
      notify("Folder deleted.");
      setReloadKey((key) => key + 1);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not delete folder.");
    }
  }

  async function deleteResourceFile(file: VaultFile) {
    if (!file.id || !window.confirm(`Delete the file "${file.name}"?`)) return;
    try {
      await fileService.remove(file.id);
      notify("Academic file deleted.");
      setReloadKey((key) => key + 1);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not delete academic file.");
    }
  }

  async function replaceResourceFile(fileId: string, event: ChangeEvent<HTMLInputElement>) {
    const replacement = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!replacement) return;
    try {
      await fileService.replace(fileId, replacement);
      notify("Academic file replaced.");
      setReloadKey((key) => key + 1);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not replace academic file.");
    }
  }

  async function submitSubject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const subject = newSubject.trim();
    if (!subject) return;
    try {
      let cse = resourceTree.folders?.find((folder) => folder.name === "CSE");
      if (!cse?.id) {
        const created = await resourceService.createFolder({
          name: "CSE",
          parentFolder: null,
          branch: "CSE",
        });
        cse = { id: created.folder._id, name: created.folder.name, folders: [], files: [] };
      }
      if (!cse.id) throw new Error("The CSE root folder could not be created.");
      await resourceService.createFolder({ name: subject, parentFolder: cse.id, branch: "CSE" });
      setNewSubject("");
      setSubjectDialogOpen(false);
      notify(`${subject} folder created.`);
      setReloadKey((key) => key + 1);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not create folder.");
    }
  }

  function renderFileActions(file: VaultFile) {
    return (
      <div className="flex items-center justify-end gap-1">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Preview ${file.name}`}
          title="Preview"
          onClick={() => {
            setPreviewZoom(100);
            openFilePreview(file);
          }}
        >
          <Eye />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Download ${file.name}`}
          title="Download"
          onClick={() => void downloadFile(file)}
        >
          <ArrowDownToLine />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Copy filename for ${file.name}`}
          title="Copy filename"
          onClick={() => copyText(file.name, "File name copied.")}
        >
          <MoreHorizontal />
        </Button>
      </div>
    );
  }

  function renderFileTable(list: VaultFile[]) {
    if (!list.length)
      return (
        <EmptyState
          icon={FolderOpen}
          title="No files found."
          description="Try another search or choose a different file type."
        />
      );
    return (
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead className="bg-secondary/55 text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-medium">File name</th>
              <th className="px-4 py-3 font-medium">Type</th>
              <th className="px-4 py-3 font-medium">Size</th>
              <th className="px-4 py-3 font-medium">Modified</th>
              <th className="px-4 py-3 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {list.map((file) => {
              const Icon = fileIcon(file.kind);
              return (
                <tr key={file.id} className="transition-colors hover:bg-secondary/35">
                  <td className="px-4 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-secondary text-primary">
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">{file.name}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">{file.folder}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <FileKindBadge kind={file.kind} />
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{file.size}</td>
                  <td className="px-4 py-3 text-muted-foreground">{file.modified}</td>
                  <td className="px-4 py-3">{renderFileActions(file)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  function renderFileGrid(list: VaultFile[]) {
    if (!list.length)
      return (
        <EmptyState
          icon={FolderOpen}
          title="No files found."
          description="Try another search or choose a different file type."
        />
      );
    return (
      <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((file) => {
          const Icon = fileIcon(file.kind);
          return (
            <article
              key={file.id}
              className="group min-w-0 rounded-lg border border-border bg-card p-4 transition-colors hover:border-primary/45"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-md bg-secondary text-primary">
                  <Icon className="h-5 w-5" />
                </span>
                <FileKindBadge kind={file.kind} />
              </div>
              <button
                type="button"
                className="mt-4 block w-full min-w-0 text-left"
                onClick={() => {
                  setPreviewZoom(100);
                  openFilePreview(file);
                }}
              >
                <span className="block truncate text-sm font-medium text-foreground group-hover:text-primary">
                  {file.name}
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {file.size} <span aria-hidden="true">·</span> {file.modified}
                </span>
              </button>
              <div className="mt-4 flex items-center justify-between border-t border-border pt-3">
                <FileKindBadge kind={file.kind} />
                <div className="flex items-center gap-0.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Preview ${file.name}`}
                    onClick={() => {
                      setPreviewZoom(100);
                      openFilePreview(file);
                    }}
                  >
                    <Eye />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Download ${file.name}`}
                    onClick={() => void downloadFile(file)}
                  >
                    <Download />
                  </Button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    );
  }

  function renderSidebar() {
    return (
      <>
        <div className="flex h-[72px] items-center gap-3 border-b border-border px-5">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground">
            <LockKeyhole className="h-[18px] w-[18px]" />
          </div>
          {!sidebarCollapsed && (
            <div className="min-w-0">
              <p className="text-[15px] font-semibold leading-tight">Student Vault</p>
              <p className="mt-1 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                Academic workspace
              </p>
            </div>
          )}
        </div>
        <div className="flex flex-1 flex-col px-3 py-5">
          {!sidebarCollapsed && (
            <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Workspace
            </p>
          )}
          <nav className="space-y-1" aria-label="Main navigation">
            {navigation.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <Button
                  key={item.id}
                  type="button"
                  variant="ghost"
                  size="sm"
                  title={sidebarCollapsed ? item.label : undefined}
                  aria-current={active ? "page" : undefined}
                  className={`relative h-10 w-full justify-start gap-3 px-3 text-muted-foreground hover:text-foreground ${active ? "bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary" : ""}`}
                  onClick={() => navigateTo(item.id)}
                >
                  <Icon className="h-[17px] w-[17px] shrink-0" />
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                  {active && (
                    <span className="absolute inset-y-2 left-0 w-0.5 rounded-r bg-primary" />
                  )}
                </Button>
              );
            })}
          </nav>
          <div className="mt-auto pt-6">
            {!sidebarCollapsed && (
              <p className="px-3 text-[10px] text-muted-foreground">
                CSE learning resources and temporary private sharing
              </p>
            )}
          </div>
        </div>
      </>
    );
  }

  const currentSearchResults = globalSearch.trim().length > 0;
  const visibleResourceFiles = (resourceFolder.files ?? []).filter((file) => {
    const matchesQuery =
      !globalSearch.trim() ||
      `${file.name} ${file.kind}`.toLowerCase().includes(globalSearch.toLowerCase());
    const matchesType = fileFilter === "All files" || fileGroup(file) === fileFilter;
    return matchesQuery && matchesType;
  });

  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      <div className="flex min-h-screen">
        <aside
          className={`hidden shrink-0 flex-col border-r border-border bg-sidebar transition-[width] duration-200 md:flex ${sidebarCollapsed ? "w-[76px]" : "w-[248px]"}`}
        >
          {renderSidebar()}
        </aside>
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-40 bg-background/80 md:hidden"
            onClick={() => setMobileMenuOpen(false)}
          />
        )}
        <aside
          className={`fixed inset-y-0 left-0 z-50 flex w-[260px] flex-col border-r border-border bg-sidebar transition-transform md:hidden ${mobileMenuOpen ? "translate-x-0" : "-translate-x-full"}`}
        >
          {renderSidebar()}
        </aside>
        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-30 flex h-[72px] items-center gap-3 border-b border-border bg-background/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Open navigation"
              className="md:hidden"
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="hidden md:inline-flex"
              onClick={() => setSidebarCollapsed((value) => !value)}
            >
              {sidebarCollapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
            </Button>
            <div className="hidden h-5 w-px bg-border sm:block" />
            <h1 className="min-w-0 truncate text-sm font-semibold sm:text-base">{title}</h1>
            <div className="relative ml-auto hidden w-full max-w-[420px] sm:block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Search files and resources"
                value={globalSearch}
                onChange={(event) => setGlobalSearch(event.target.value)}
                placeholder="Search files, folders, resources..."
                className="h-9 border-border bg-secondary/45 pl-9 pr-9 text-sm shadow-none placeholder:text-muted-foreground"
              />
              {globalSearch && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Clear search"
                  className="absolute right-1 top-1/2 h-7 w-7 -translate-y-1/2"
                  onClick={() => setGlobalSearch("")}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              )}
              {currentSearchResults && (
                <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-50 overflow-hidden rounded-lg border border-border bg-card shadow-xl">
                  <div className="flex items-center justify-between border-b border-border px-3 py-2">
                    <span className="text-[11px] font-semibold uppercase text-muted-foreground">
                      Quick results
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {globalMatches.length} shown
                    </span>
                  </div>
                  {globalMatches.length === 0 ? (
                    <p className="px-3 py-4 text-xs text-muted-foreground">
                      No matching results found.
                    </p>
                  ) : (
                    globalMatches.map((file) => {
                      const Icon = fileIcon(file.kind);
                      return (
                        <Button
                          key={file.id}
                          type="button"
                          variant="ghost"
                          className="h-auto w-full justify-start gap-3 rounded-none px-3 py-2.5 text-left"
                          onClick={() => {
                            setPreviewFile(file);
                            setGlobalSearch("");
                          }}
                        >
                          <Icon className="h-4 w-4 shrink-0 text-primary" />
                          <span className="min-w-0 flex-1 truncate text-xs">{file.name}</span>
                          <span className="text-[10px] text-muted-foreground">{file.kind}</span>
                        </Button>
                      );
                    })
                  )}
                </div>
              )}
            </div>
            <div className="relative flex shrink-0 items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Search files"
                className="sm:hidden"
                onClick={() => setMobileSearchOpen((value) => !value)}
              >
                <Search />
              </Button>
            </div>
            {adminSessionChecked && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="ml-auto h-9 shrink-0 border-[#F47721]/50 px-2 text-xs text-[#F47721] hover:bg-[#F47721]/10 hover:text-[#F47721] sm:ml-0 sm:px-3"
                onClick={() => {
                  if (!adminAuthenticated) {
                    setAdminError("");
                    setAdminDialogOpen(true);
                  } else if (activeView === "admin") {
                    void logoutAdmin();
                  } else {
                    void navigateTo("admin");
                  }
                }}
              >
                {adminAuthenticated && activeView === "admin" ? (
                  <LogOut className="h-4 w-4" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                {adminAuthenticated
                  ? activeView === "admin"
                    ? "Log out"
                    : "Admin dashboard"
                  : "Admin Login"}
              </Button>
            )}
          </header>

          <main className="mx-auto w-full max-w-[1540px] px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
            {mobileSearchOpen && (
              <div className="relative mb-5 sm:hidden">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  autoFocus
                  aria-label="Search files and resources"
                  value={globalSearch}
                  onChange={(event) => setGlobalSearch(event.target.value)}
                  placeholder="Search files and resources..."
                  className="border-border bg-secondary/45 pl-9 pr-9"
                />
                {globalSearch && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Clear search"
                    className="absolute right-1 top-1/2 h-7 w-7 -translate-y-1/2"
                    onClick={() => setGlobalSearch("")}
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                )}
                {globalSearch.trim().length > 0 && (
                  <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-40 overflow-hidden rounded-md border border-border bg-card shadow-xl">
                    {globalMatches.length === 0 ? (
                      <p className="px-3 py-3 text-xs text-muted-foreground">
                        No matching results found.
                      </p>
                    ) : (
                      globalMatches.map((file) => (
                        <Button
                          key={file.id}
                          type="button"
                          variant="ghost"
                          className="h-auto w-full justify-start gap-3 rounded-none px-3 py-2.5 text-left"
                          onClick={() => {
                            setPreviewFile(file);
                            setMobileSearchOpen(false);
                            setGlobalSearch("");
                          }}
                        >
                          <FileText className="h-4 w-4 shrink-0 text-primary" />
                          <span className="truncate text-xs">{file.name}</span>
                        </Button>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}
            {["dashboard", "resources", "recent"].includes(activeView) && loadingResources && (
              <DataStatus icon={LoaderCircle} message="Loading resources..." />
            )}
            {["dashboard", "resources", "recent"].includes(activeView) &&
              !loadingResources &&
              resourceError && (
                <ErrorState
                  message={resourceError}
                  onRetry={() => setReloadKey((key) => key + 1)}
                />
              )}
            {activeView === "dashboard" && !loadingResources && !resourceError && (
              <DashboardPage
                recentFiles={files}
                academicSections={academicSections}
                academicSectionsLoading={academicSectionsLoading}
                academicSectionsError={academicSectionsError}
                folders={resourceTree.folders ?? []}
                onNavigate={navigateTo}
                onOpenResources={openResources}
                onPreview={openFilePreview}
                onDownload={(file) => void downloadFile(file)}
                onRetryAcademicSections={refreshAcademicSections}
              />
            )}

            {activeView === "recent" && !loadingResources && !resourceError && (
              <section>
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-[0.12em] text-primary">
                      Your activity
                    </p>
                    <h2 className="mt-2 text-2xl font-semibold">Recent files</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Recently uploaded academic resources.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Select
                      value={fileFilter}
                      onValueChange={(value) => setFileFilter(value as FileGroup)}
                    >
                      <SelectTrigger className="h-9 w-[142px] border-border bg-card text-xs">
                        <Filter className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {typeFilters.map((filter) => (
                          <SelectItem key={filter} value={filter}>
                            {filter}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select value={sortBy} onValueChange={setSortBy}>
                      <SelectTrigger className="h-9 w-[138px] border-border bg-card text-xs">
                        <SlidersHorizontal className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="name">Sort by name</SelectItem>
                        <SelectItem value="date">Sort by date</SelectItem>
                        <SelectItem value="size">Sort by size</SelectItem>
                      </SelectContent>
                    </Select>
                    <div className="flex rounded-md border border-border bg-card p-0.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Grid view"
                        className={`h-8 w-8 ${fileLayout === "grid" ? "bg-secondary text-primary" : "text-muted-foreground"}`}
                        onClick={() => setFileLayout("grid")}
                      >
                        <LayoutGrid className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="List view"
                        className={`h-8 w-8 ${fileLayout === "list" ? "bg-secondary text-primary" : "text-muted-foreground"}`}
                        onClick={() => setFileLayout("list")}
                      >
                        <List className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-y border-border py-3">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Folder className="h-4 w-4" />
                    <span>Recent academic uploads</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                    <span className="text-foreground">{activeFileList.length} files</span>
                  </div>
                </div>
                <div className="mt-5">
                  {activeFileList.length === 0 ? (
                    <EmptyState
                      icon={Clock3}
                      title="No recent files found."
                      description="New academic uploads will appear here."
                    />
                  ) : fileLayout === "grid" ? (
                    renderFileGrid(activeFileList)
                  ) : (
                    renderFileTable(activeFileList)
                  )}
                </div>
                <div className="mt-5 text-xs text-muted-foreground">
                  Showing {activeFileList.length} recent files
                </div>
              </section>
            )}

            {activeView === "resources" && !loadingResources && !resourceError && (
              <section>
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-[0.12em] text-primary">
                      Open learning library
                    </p>
                    <h2 className="mt-2 text-2xl font-semibold">Academic resources</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Browse notes, lab manuals, and previous question papers.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Select
                      value={fileFilter}
                      onValueChange={(value) => setFileFilter(value as FileGroup)}
                    >
                      <SelectTrigger className="h-9 w-[150px] border-border bg-card text-xs">
                        <Filter className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {typeFilters.map((filter) => (
                          <SelectItem key={filter} value={filter}>
                            {filter}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <nav
                  aria-label="Resource breadcrumbs"
                  className="mt-6 flex flex-wrap items-center gap-1.5 border-y border-border py-3 text-xs"
                >
                  {["Academic Resources", ...resourcePath].map((crumb, index) => (
                    <span key={`${crumb}-${index}`} className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className={`h-7 px-2 ${index === resourcePath.length ? "text-foreground" : "text-muted-foreground"}`}
                        onClick={() =>
                          setResourcePath(index === 0 ? [] : resourcePath.slice(0, index))
                        }
                      >
                        {crumb}
                      </Button>
                      {index < resourcePath.length && (
                        <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
                      )}
                    </span>
                  ))}
                </nav>
                {(resourceFolder.folders?.length ?? 0) > 0 && (
                  <div className="mt-6">
                    <div className="mb-3 flex items-center justify-between">
                      <h3 className="text-sm font-semibold">
                        Folders{" "}
                        <span className="ml-1 font-normal text-muted-foreground">
                          ({resourceFolder.folders?.length})
                        </span>
                      </h3>
                      <span className="text-xs text-muted-foreground">{resourceFolder.name}</span>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {resourceFolder.folders?.map((folder) => (
                        <button
                          key={folder.name}
                          type="button"
                          className="flex min-w-0 items-center gap-3 rounded-lg border border-border bg-card p-4 text-left transition-colors hover:border-primary/45 hover:bg-secondary/45"
                          onClick={() => setResourcePath((current) => [...current, folder.name])}
                        >
                          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-secondary text-primary">
                            <Folder className="h-5 w-5" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">
                              {folder.name}
                            </span>
                            <span className="mt-1 block text-xs text-muted-foreground">
                              {folder.folders?.length ?? 0} folders{" "}
                              <span aria-hidden="true">·</span> {folder.files?.length ?? 0} files
                            </span>
                          </span>
                          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div className="mt-8">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-sm font-semibold">
                      Files{" "}
                      <span className="ml-1 font-normal text-muted-foreground">
                        ({visibleResourceFiles.length})
                      </span>
                    </h3>
                    <span className="text-xs text-muted-foreground">Public academic library</span>
                  </div>
                  {visibleResourceFiles.length ? (
                    renderFileTable(visibleResourceFiles)
                  ) : (
                    <EmptyState
                      icon={FolderOpen}
                      title={
                        resourceFiles.length === 0
                          ? "No academic resources found."
                          : globalSearch.trim()
                            ? "No matching results found."
                            : "No files found."
                      }
                      description="Choose a folder to browse its academic files."
                    />
                  )}
                </div>
              </section>
            )}

            {activeView === "private" && (
              <section>
                {privateStage === "hub" && (
                  <PrivateHub
                    onCreate={() => setPrivateStage("create")}
                    onAccess={() => {
                      setAccessError("");
                      setAccessPasscode("");
                      setPrivateStage("access");
                    }}
                  />
                )}
                {privateStage === "create" && (
                  <div className="mx-auto max-w-[940px]">
                    <BackButton onClick={() => setPrivateStage("hub")} label="Private folder" />
                    <div className="mb-6 mt-5">
                      <p className="text-xs font-medium uppercase tracking-[0.12em] text-primary">
                        Temporary sharing
                      </p>
                      <h2 className="mt-2 text-2xl font-semibold">Create a private folder</h2>
                      <p className="mt-1 text-sm text-muted-foreground">
                        A unique passcode will be generated when you create the folder.
                      </p>
                    </div>
                    <form
                      onSubmit={handleCreateFolder}
                      className="grid gap-6 lg:grid-cols-[1fr_0.9fr]"
                    >
                      <div className="space-y-5">
                        <FormField label="Folder name">
                          <Input
                            value={folderName}
                            onChange={(event) => setFolderName(event.target.value)}
                            placeholder="e.g. Study group handouts"
                            className="border-border bg-card"
                          />
                        </FormField>
                        <FormField label="Description" hint="Optional">
                          <Input
                            value={folderDescription}
                            onChange={(event) => setFolderDescription(event.target.value)}
                            placeholder="What are you sharing?"
                            className="border-border bg-card"
                          />
                        </FormField>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <FormField label="Expires after">
                            <Select value={expirySeconds} onValueChange={setExpirySeconds}>
                              <SelectTrigger className="border-border bg-card">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="3600">1 hour</SelectItem>
                                <SelectItem value="86400">1 day</SelectItem>
                                <SelectItem value="604800">7 days</SelectItem>
                                <SelectItem value="2592000">30 days</SelectItem>
                              </SelectContent>
                            </Select>
                          </FormField>
                        </div>
                        {formError && (
                          <p
                            role="alert"
                            className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                          >
                            {formError}
                          </p>
                        )}
                        <div className="flex flex-wrap gap-2">
                          <Button type="submit" disabled={privateUploading}>
                            <FolderPlus className="h-4 w-4" />
                            {privateUploading ? "Creating folder..." : "Create private folder"}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => setPrivateStage("hub")}
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                      <div>
                        <div
                          onDragOver={(event) => event.preventDefault()}
                          onDrop={onDropFiles}
                          className="rounded-lg border border-dashed border-border bg-card/60 p-5 text-center sm:p-7"
                        >
                          <div className="mx-auto grid h-11 w-11 place-items-center rounded-md bg-secondary text-primary">
                            <Upload className="h-5 w-5" />
                          </div>
                          <p className="mt-3 text-sm font-medium">Drop files to add them</p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            Files are uploaded when you create the folder.
                          </p>
                          <input
                            ref={createInputRef}
                            type="file"
                            multiple
                            className="hidden"
                            onChange={onCreateFiles}
                          />
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="mt-4"
                            onClick={() => createInputRef.current?.click()}
                          >
                            <Plus className="h-4 w-4" />
                            Browse files
                          </Button>
                        </div>
                        <div className="mt-4 space-y-2">
                          {uploads.map((upload) => (
                            <div
                              key={upload.id}
                              className="flex items-center gap-3 rounded-md border border-border bg-card px-3 py-3"
                            >
                              <span className="grid h-8 w-8 shrink-0 place-items-center rounded bg-secondary text-primary">
                                <FileText className="h-4 w-4" />
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-medium">{upload.name}</p>
                                <p className="mt-1 text-[10px] text-muted-foreground">
                                  {upload.size} · Ready to upload
                                </p>
                              </div>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label={`Remove ${upload.name}`}
                                className="h-8 w-8"
                                onClick={() => {
                                  setUploads((current) =>
                                    current.filter((entry) => entry.id !== upload.id),
                                  );
                                  setCreateFiles((current) =>
                                    current.filter((file) => file !== upload.file),
                                  );
                                }}
                              >
                                <X className="h-4 w-4" />
                              </Button>
                            </div>
                          ))}
                          {uploads.length === 0 && (
                            <p className="py-3 text-center text-xs text-muted-foreground">
                              No files selected yet
                            </p>
                          )}
                        </div>
                      </div>
                    </form>
                  </div>
                )}
                {privateStage === "access" && (
                  <div className="mx-auto max-w-[510px]">
                    <BackButton onClick={() => setPrivateStage("hub")} label="Private folder" />
                    <div className="mt-6 rounded-lg border border-border bg-card p-5 sm:p-7">
                      <div className="mx-auto grid h-12 w-12 place-items-center rounded-lg bg-primary/10 text-primary">
                        <LockKeyhole className="h-6 w-6" />
                      </div>
                      <div className="mt-4 text-center">
                        <p className="text-xs font-medium uppercase tracking-[0.12em] text-primary">
                          Secure access
                        </p>
                        <h2 className="mt-2 text-xl font-semibold">Access a private folder</h2>
                        <p className="mt-1 text-sm text-muted-foreground">
                          Enter the access passcode shared by the folder owner.
                        </p>
                      </div>
                      <form onSubmit={accessFolder} className="mt-6 space-y-4">
                        <FormField label="Folder passcode">
                          <Input
                            value={accessPasscode}
                            onChange={(event) => setAccessPasscode(event.target.value)}
                            autoComplete="one-time-code"
                            placeholder="Enter passcode"
                            className="border-border bg-background"
                          />
                        </FormField>
                        {accessError && (
                          <p
                            role="alert"
                            className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                          >
                            {accessError}
                          </p>
                        )}
                        <Button type="submit" className="w-full" disabled={accessLoading}>
                          {accessLoading ? (
                            <LoaderCircle className="h-4 w-4 animate-spin" />
                          ) : (
                            <LockKeyhole className="h-4 w-4" />
                          )}
                          {accessLoading ? "Checking access..." : "Access folder"}
                        </Button>
                      </form>
                    </div>
                  </div>
                )}
                {privateStage === "manage" && (
                  <div className="mx-auto max-w-[510px]">
                    <BackButton onClick={() => setPrivateStage("hub")} label="Private folder" />
                    <div className="mt-6 rounded-lg border border-border bg-card p-5 sm:p-7">
                      <div className="mx-auto grid h-12 w-12 place-items-center rounded-lg bg-primary/10 text-primary">
                        <ShieldCheck className="h-6 w-6" />
                      </div>
                      <div className="mt-4 text-center">
                        <p className="text-xs font-medium uppercase tracking-[0.12em] text-primary">
                          Owner access
                        </p>
                        <h2 className="mt-2 text-xl font-semibold">Manage a private folder</h2>
                        <p className="mt-1 text-sm text-muted-foreground">
                          Enter the private owner-management token. The folder passcode cannot
                          manage files.
                        </p>
                      </div>
                      <form onSubmit={managePrivateFolder} className="mt-6 space-y-4">
                        <FormField label="Owner management token">
                          <Input
                            required
                            type="password"
                            autoComplete="off"
                            value={ownerAccessToken}
                            onChange={(event) => setOwnerAccessToken(event.target.value)}
                            className="border-border bg-background"
                          />
                        </FormField>
                        {ownerAccessError && (
                          <p
                            role="alert"
                            className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                          >
                            {ownerAccessError}
                          </p>
                        )}
                        <Button type="submit" className="w-full" disabled={ownerAccessLoading}>
                          {ownerAccessLoading ? (
                            <LoaderCircle className="h-4 w-4 animate-spin" />
                          ) : (
                            <LockKeyhole className="h-4 w-4" />
                          )}
                          {ownerAccessLoading ? "Verifying owner..." : "Manage folder"}
                        </Button>
                      </form>
                    </div>
                  </div>
                )}
                {privateStage === "created" && privateFolder && (
                  <div className="mx-auto max-w-[820px]">
                    <BackButton onClick={() => setPrivateStage("hub")} label="Private folder" />
                    <div className="mt-5 flex flex-col gap-6 rounded-lg border border-border bg-card p-5 sm:p-8 lg:flex-row">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-success">
                          <CheckCircle2 className="h-5 w-5" />
                          <span className="text-sm font-semibold">Your folder is ready</span>
                        </div>
                        <h2 className="mt-4 break-words text-2xl font-semibold">
                          {privateFolder.name}
                        </h2>
                        <p className="mt-2 text-sm text-muted-foreground">
                          {privateFolder.description || "No description added."}
                        </p>
                        <div className="mt-6 rounded-md border border-[#F47721]/30 bg-[#F47721]/5 p-3">
                          <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                            Folder access passcode
                          </p>
                          <div className="mt-2 flex items-center justify-between gap-2">
                            <p className="break-all font-mono text-lg font-semibold tracking-wider text-[#F47721]">
                              {privateFolder.passcode}
                            </p>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label="Copy folder passcode"
                              onClick={() =>
                                privateFolder.passcode &&
                                copyText(privateFolder.passcode, "Folder passcode copied.")
                              }
                            >
                              <Copy />
                            </Button>
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">
                            Share this passcode separately from the folder link.
                          </p>
                        </div>
                        {privateFolder.ownerToken && (
                          <div className="mt-3 rounded-md border border-border bg-background p-3">
                            <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                              Owner management token — keep private
                            </p>
                            <div className="mt-2 flex items-center justify-between gap-2">
                              <p className="min-w-0 flex-1 break-all font-mono text-xs">
                                {privateFolder.ownerToken}
                              </p>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label="Copy owner management token"
                                onClick={() =>
                                  privateFolder.ownerToken &&
                                  copyText(
                                    privateFolder.ownerToken,
                                    "Owner management token copied.",
                                  )
                                }
                              >
                                <Copy />
                              </Button>
                            </div>
                            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
                              <a
                                href={privateOwnerLink}
                                className="break-all text-xs text-[#F47721] underline underline-offset-2"
                              >
                                Open owner management link
                              </a>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  copyText(privateOwnerLink, "Owner management link copied.")
                                }
                              >
                                <Copy className="h-3.5 w-3.5" />
                                Copy owner link
                              </Button>
                            </div>
                          </div>
                        )}
                        <div className="mt-4 rounded-md border border-border bg-background p-3">
                          <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                            Quick viewer link
                          </p>
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                            <p className="min-w-0 flex-1 break-all font-mono text-xs text-muted-foreground">
                              {privateViewerLink}
                            </p>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => copyText(privateViewerLink, "Viewer link copied.")}
                            >
                              <Copy />
                              Copy link
                            </Button>
                          </div>
                        </div>
                        <div className="mt-4 flex items-center gap-2 rounded-md bg-secondary/60 px-3 py-2.5 text-xs">
                          <Clock3 className="h-4 w-4 text-warning" />
                          <span>Expires in {privateFolder.expiryLabel}</span>
                          <span className="ml-auto text-muted-foreground">
                            {countdown(privateFolder.expiresAt, now)}
                          </span>
                        </div>
                        <div className="mt-5 flex flex-wrap gap-2">
                          <Button type="button" onClick={() => setPrivateStage("viewer")}>
                            <FolderOpen className="h-4 w-4" />
                            Open folder
                          </Button>
                          <Button type="button" variant="outline" onClick={() => setQrOpen(true)}>
                            <QrCode className="h-4 w-4" />
                            Show QR code
                          </Button>
                          <span className="inline-flex items-center gap-1.5 rounded-md border border-success/35 bg-success/10 px-3 py-2 text-xs font-medium text-success">
                            <ShieldCheck className="h-4 w-4" />
                            Owner access
                          </span>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col items-center justify-center rounded-lg border border-border bg-background p-4">
                        {privateFolder.qrImageData && (
                          <img
                            src={privateFolder.qrImageData}
                            alt="QR code for the private viewer link"
                            className="h-48 w-48"
                          />
                        )}
                        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
                          <QrCode className="h-3.5 w-3.5" />
                          Share this folder
                        </p>
                      </div>
                    </div>
                  </div>
                )}
                {privateStage === "viewer" && privateFolder && (
                  <div>
                    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                      <div>
                        <BackButton onClick={() => setPrivateStage("hub")} label="Private folder" />
                        <div className="mt-5 flex items-center gap-3">
                          <div className="grid h-11 w-11 place-items-center rounded-md bg-primary/10 text-primary">
                            <FolderLock className="h-5 w-5" />
                          </div>
                          <div>
                            <h2 className="text-2xl font-semibold">{privateFolder.name}</h2>
                            <p className="mt-1 text-sm text-muted-foreground">
                              {privateFolder.description || "Private shared folder"}
                            </p>
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {privateFolder.viewerLink && privateFolder.shareEnabled && (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => copyText(privateViewerLink, "Viewer link copied.")}
                          >
                            <Link2 className="h-4 w-4" />
                            Copy link
                          </Button>
                        )}
                        {privateFolder.qrImageData && privateFolder.shareEnabled && (
                          <Button type="button" variant="outline" onClick={() => setQrOpen(true)}>
                            <QrCode className="h-4 w-4" />
                            Show QR
                          </Button>
                        )}
                        {privateFolder.owner && (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => void togglePrivateSharing()}
                          >
                            {privateFolder.shareEnabled ? "Disable sharing" : "Enable sharing"}
                          </Button>
                        )}
                        {privateFolder.owner && (
                          <Button
                            type="button"
                            variant="outline"
                            className="border-destructive/40 text-destructive hover:bg-destructive/10"
                            onClick={() => void deleteOwnerFolder()}
                          >
                            <Trash2 className="h-4 w-4" />
                            Delete folder
                          </Button>
                        )}
                      </div>
                    </div>
                    <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-y border-border py-3 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1.5">
                        <FileText className="h-4 w-4" />
                        {privateFolder.files.length} files
                      </span>
                      <span className="flex items-center gap-1.5">
                        <Clock3 className="h-4 w-4 text-warning" />
                        {countdown(privateFolder.expiresAt, now)}
                      </span>
                      {privateFolder.owner && (
                        <span className="rounded border border-success/35 bg-success/10 px-2 py-1 text-success">
                          Owner access
                        </span>
                      )}
                      <div className="ml-auto">
                        {privateFolder.owner && (
                          <>
                            <input
                              ref={viewerInputRef}
                              type="file"
                              multiple
                              className="hidden"
                              onChange={addViewerFiles}
                            />
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => viewerInputRef.current?.click()}
                            >
                              <Plus className="h-4 w-4" />
                              Add files
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="mt-5">
                      {privateFolder.files.length ? (
                        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                          {privateFolder.files.map((file) => {
                            const Icon = fileIcon(file.kind);
                            return (
                              <article
                                key={file.id}
                                className="rounded-lg border border-border bg-card p-4"
                              >
                                <div className="flex items-center justify-between">
                                  <span className="grid h-10 w-10 place-items-center rounded bg-secondary text-primary">
                                    <Icon className="h-5 w-5" />
                                  </span>
                                  <FileKindBadge kind={file.kind} />
                                </div>
                                <p className="mt-4 break-words text-sm font-medium">{file.name}</p>
                                <p className="mt-1 text-xs text-muted-foreground">
                                  {file.size} <span aria-hidden="true">·</span> {file.modified}
                                </p>
                                <div className="mt-4 flex gap-2 border-t border-border pt-3">
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="flex-1"
                                    aria-label={`Preview ${file.name}`}
                                    onClick={() => setPreviewFile(file)}
                                  >
                                    <Eye />
                                    Preview
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="flex-1"
                                    aria-label={`Download ${file.name}`}
                                    onClick={() => void downloadFile(file)}
                                  >
                                    <Download />
                                    Download
                                  </Button>
                                  {privateFolder.owner && (
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      aria-label={`Delete ${file.name}`}
                                      onClick={() => void deleteOwnerFile(file)}
                                    >
                                      <Trash2 />
                                    </Button>
                                  )}
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      ) : (
                        <EmptyState
                          icon={FolderOpen}
                          title="This folder is empty"
                          description="Add files when you are ready to share them."
                        />
                      )}
                    </div>
                  </div>
                )}
              </section>
            )}

            {activeView === "admin" && !adminAuthenticated && (
              <ErrorState
                message="An authenticated admin session is required to manage resources."
                onRetry={() => {
                  setAdminError("");
                  setAdminDialogOpen(true);
                }}
              />
            )}
            {activeView === "admin" && adminAuthenticated && (
              <AdminPage
                overview={adminOverview}
                tree={resourceTree}
                onSectionsChanged={refreshAcademicSections}
                loading={adminLoading}
                error={adminError}
                onAddFolder={() => setSubjectDialogOpen(true)}
                onUpload={uploadAcademicFiles}
                onRenameFolder={(folder) => void renameResourceFolder(folder)}
                onDeleteFolder={(folder) => void deleteResourceFolder(folder)}
                onDeleteFile={(file) => void deleteResourceFile(file)}
                onReplaceFile={(fileId, event) => void replaceResourceFile(fileId, event)}
                onTogglePin={(file) => void toggleResourcePin(file)}
                onRetry={() => void loadAdminAnalytics()}
                onSessionExpired={handleAdminSessionExpired}
              />
            )}
          </main>
          <footer className="mx-auto flex max-w-[1540px] flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-4 text-[11px] text-muted-foreground sm:px-6 lg:px-10">
            <button
              type="button"
              onClick={handleCopyrightClick}
              className="cursor-default text-left"
            >
              Student Vault <span aria-hidden="true">·</span> Your academic files, one vault.
            </button>
            <span>MongoDB-backed academic workspace</span>
          </footer>
        </div>
      </div>

      <Dialog
        open={Boolean(previewFile)}
        onOpenChange={(open) => {
          if (!open) setPreviewFile(null);
        }}
      >
        {previewFile && (
          <DialogContent className="max-h-[92vh] w-[min(96vw,1000px)] max-w-none overflow-hidden border-border bg-card p-0 text-foreground">
            <DialogHeader className="flex flex-row items-start justify-between gap-4 border-b border-border px-5 py-4 pr-12 text-left">
              <div className="min-w-0">
                <DialogTitle className="truncate text-sm font-semibold">
                  {previewFile.name}
                </DialogTitle>
                <DialogDescription className="mt-1 text-xs">
                  {previewFile.kind} <span aria-hidden="true">·</span> {previewFile.size}{" "}
                  <span aria-hidden="true">·</span> {previewFile.modified}
                </DialogDescription>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void downloadFile(previewFile)}
                >
                  <Download className="h-4 w-4" />
                  <span className="hidden sm:inline">Download</span>
                </Button>
              </div>
            </DialogHeader>
            <div className="flex min-h-0 flex-col">
              <div className="flex items-center justify-end gap-1 border-b border-border px-4 py-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Zoom out"
                  className="h-8 w-8"
                  onClick={() => setPreviewZoom((zoom) => Math.max(65, zoom - 10))}
                >
                  <span className="text-lg leading-none">−</span>
                </Button>
                <span className="w-12 text-center text-xs text-muted-foreground">
                  {previewZoom}%
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Zoom in"
                  className="h-8 w-8"
                  onClick={() => setPreviewZoom((zoom) => Math.min(130, zoom + 10))}
                >
                  <span className="text-lg leading-none">+</span>
                </Button>
              </div>
              <div className="max-h-[67vh] min-h-[420px] overflow-auto bg-secondary/50 p-5 sm:p-8">
                {previewLoading ? (
                  <DataStatus icon={LoaderCircle} message="Loading preview..." />
                ) : previewError ? (
                  <ErrorState
                    message={previewError}
                    onRetry={() => setPreviewFile({ ...previewFile })}
                  />
                ) : (
                  previewUrl && (
                    <div
                      className="mx-auto transition-[width]"
                      style={{ width: `${previewZoom}%`, maxWidth: "720px" }}
                    >
                      <PreviewSurface file={previewFile} url={previewUrl} />
                    </div>
                  )
                )}
              </div>
            </div>
          </DialogContent>
        )}
      </Dialog>

      <Dialog open={qrOpen} onOpenChange={setQrOpen}>
        <DialogContent className="max-w-sm border-border bg-card text-foreground">
          <DialogHeader>
            <DialogTitle>Folder QR code</DialogTitle>
            <DialogDescription>Scan to open the private viewer link.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-center rounded-md border border-border bg-background p-5">
            {privateFolder?.qrImageData && (
              <img
                src={privateFolder.qrImageData}
                alt="QR code for the private viewer link"
                className="h-48 w-48"
              />
            )}
          </div>
          {privateFolder?.viewerLink && (
            <Button
              type="button"
              variant="outline"
              onClick={() => copyText(privateFolder.viewerLink!, "Viewer link copied.")}
            >
              <Copy className="h-4 w-4" />
              Copy viewer link
            </Button>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={subjectDialogOpen} onOpenChange={setSubjectDialogOpen}>
        <DialogContent className="max-w-md border-border bg-card text-foreground">
          <DialogHeader>
            <DialogTitle>Add a subject folder</DialogTitle>
            <DialogDescription>Create a folder in the CSE resource library.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submitSubject} className="space-y-4">
            <Input
              autoFocus
              value={newSubject}
              onChange={(event) => setNewSubject(event.target.value)}
              placeholder="e.g. Computer Architecture"
              className="border-border bg-background"
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setSubjectDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">
                <FolderPlus className="h-4 w-4" />
                Add folder
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={adminDialogOpen} onOpenChange={setAdminDialogOpen}>
        <DialogContent className="max-w-sm border-border bg-card text-foreground">
          <DialogHeader>
            <DialogTitle>Admin login</DialogTitle>
            <DialogDescription>
              Sign in with the configured administrator account.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitAdminLogin} className="space-y-4">
            <FormField label="Username">
              <Input
                autoFocus
                value={adminUsername}
                onChange={(event) => setAdminUsername(event.target.value)}
                autoComplete="username"
                disabled={adminLoginLoading}
              />
            </FormField>
            <FormField label="Password">
              <Input
                value={adminPassword}
                onChange={(event) => setAdminPassword(event.target.value)}
                type="password"
                autoComplete="current-password"
                disabled={adminLoginLoading}
              />
            </FormField>
            {adminError && (
              <p
                role="alert"
                className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                {adminError}
              </p>
            )}
            <Button type="submit" className="w-full" disabled={adminLoginLoading}>
              {adminLoginLoading ? (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              ) : (
                <ShieldCheck className="h-4 w-4" />
              )}
              {adminLoginLoading ? "Signing in..." : "Sign in"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 z-[100] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-md border border-border bg-card px-4 py-3 text-sm shadow-xl"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
          <span className="truncate">{toast}</span>
        </div>
      )}
    </div>
  );
}

function DashboardPage({
  recentFiles,
  academicSections,
  academicSectionsLoading,
  academicSectionsError,
  folders,
  onNavigate,
  onOpenResources,
  onPreview,
  onDownload,
  onRetryAcademicSections,
}: {
  recentFiles: VaultFile[];
  academicSections: AcademicSection[];
  academicSectionsLoading: boolean;
  academicSectionsError: string;
  folders: ResourceFolder[];
  onNavigate: (view: ViewKey) => void;
  onOpenResources: (path: string[]) => void;
  onPreview: (file: VaultFile) => void;
  onDownload: (file: VaultFile) => void;
  onRetryAcademicSections: () => void;
}) {
  return (
    <div className="space-y-9">
      <section className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-primary">
            Your workspace
          </p>
          <h2 className="mt-2 text-3xl font-semibold">Welcome to Student Vault</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Your academic files, organized in one place.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="h-11 self-start border-primary/50 px-4 text-primary hover:bg-primary/10 hover:text-primary lg:self-auto"
          onClick={() => onNavigate("private")}
        >
          <FolderLock className="h-4 w-4" />
          Private folder
          <ArrowRight className="ml-1 h-4 w-4" />
        </Button>
      </section>

      {academicSectionsError ? (
        <ErrorState message={academicSectionsError} onRetry={onRetryAcademicSections} />
      ) : academicSectionsLoading ? (
        <DataStatus icon={LoaderCircle} message="Loading academic sections..." />
      ) : academicSections.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No academic sections found."
          description="Published sections will appear here when an admin adds them."
        />
      ) : (
        <div className="space-y-6">
          {academicSections.map((section) => (
            <section key={section.id} className="space-y-3">
              <header className="border-b border-border pb-2">
                <h2 className="flex items-center gap-2 text-lg font-semibold">
                  {section.title}
                  {section.isPinned && (
                    <Pin
                      aria-label="Pinned section"
                      className="h-3.5 w-3.5 shrink-0 text-[#F47721]"
                    />
                  )}
                </h2>
                {section.description && (
                  <p className="mt-1 text-sm text-muted-foreground">{section.description}</p>
                )}
              </header>
              {section.folders.length ? (
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {section.folders.map((folder) => (
                    <Link
                      key={folder.id}
                      to="/academic-sections/$slug/folders/$folderId"
                      params={{ slug: section.slug, folderId: folder.id }}
                      className="flex min-h-[56px] items-center gap-3 rounded-md border border-border bg-card px-3 py-2.5 transition-colors hover:border-[#F47721]/60 hover:bg-[#F47721]/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F47721]"
                    >
                      <Folder className="h-4 w-4 shrink-0 text-[#F47721]" />
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">
                        {folder.title}
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No folders available.</p>
              )}
            </section>
          ))}
        </div>
      )}

      <section>
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.12em] text-primary">
              Open library
            </p>
            <h3 className="mt-1 text-lg font-semibold">CSE resources</h3>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-muted-foreground"
            onClick={() => onNavigate("resources")}
          >
            Browse all
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
        {folders.length ? (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {folders.map((folder) => (
              <Button
                key={folder.id || folder.name}
                type="button"
                variant="outline"
                className="h-auto min-h-[54px] justify-start gap-3 border-border bg-card px-3 py-3 text-left hover:border-primary/40 hover:bg-secondary/55"
                onClick={() => onOpenResources([folder.name])}
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded bg-secondary text-primary">
                  <BookOpen className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1 truncate text-xs font-medium">{folder.name}</span>
                <span className="shrink-0 text-[10px] text-muted-foreground">
                  {folder.folders?.length ?? 0} folders
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </Button>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={BookOpen}
            title="No academic resources found."
            description="Resources will appear here after they are added to the CSE library."
          />
        )}
      </section>

      <section>
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.12em] text-primary">
              Recently updated
            </p>
            <h3 className="mt-1 text-lg font-semibold">Recent files</h3>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-muted-foreground"
            onClick={() => onNavigate("recent")}
          >
            View all
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
        {recentFiles.length ? (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="bg-secondary/55 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">File name</th>
                  <th className="px-4 py-3 font-medium">File type</th>
                  <th className="px-4 py-3 font-medium">Size</th>
                  <th className="px-4 py-3 font-medium">Uploaded</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {recentFiles.slice(0, 5).map((file) => {
                  const Icon = fileIcon(file.kind);
                  return (
                    <tr key={file.id} className="hover:bg-secondary/35">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <span className="grid h-9 w-9 place-items-center rounded-md bg-secondary text-primary">
                            <Icon className="h-4 w-4" />
                          </span>
                          <span className="max-w-[280px] truncate text-sm font-medium">
                            {file.name}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <FileKindBadge kind={file.kind} />
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{file.size}</td>
                      <td className="px-4 py-3 text-muted-foreground">{file.uploaded}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Preview ${file.name}`}
                            onClick={() => onPreview(file)}
                          >
                            <Eye />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Download ${file.name}`}
                            onClick={() => onDownload(file)}
                          >
                            <Download />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={Clock3}
            title="No recent files found."
            description="New academic uploads will appear here."
          />
        )}
      </section>
    </div>
  );
}

function PrivateHub({ onCreate, onAccess }: { onCreate: () => void; onAccess: () => void }) {
  return (
    <section>
      <p className="text-xs font-medium uppercase tracking-[0.12em] text-primary">
        Temporary sharing
      </p>
      <h2 className="mt-2 text-2xl font-semibold">Private folder</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Create a temporary space for files you want to share securely.
      </p>
      <div className="mx-auto mt-8 grid max-w-[740px] gap-4 md:grid-cols-2">
        <article className="flex min-h-[300px] flex-col rounded-lg border border-border bg-card p-6 sm:p-8">
          <div className="grid h-12 w-12 place-items-center rounded-md border border-primary/35 bg-primary/10 text-primary">
            <FolderPlus className="h-6 w-6" />
          </div>
          <h3 className="mt-6 text-lg font-semibold">Create folder</h3>
          <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
            Create a temporary private folder, add files, and share its passcode and viewer link.
          </p>
          <div className="mt-auto pt-7">
            <Button type="button" onClick={onCreate}>
              <FolderPlus className="h-4 w-4" />
              Create folder
            </Button>
          </div>
        </article>
        <article className="flex min-h-[300px] flex-col rounded-lg border border-border bg-card p-6 sm:p-8">
          <div className="grid h-12 w-12 place-items-center rounded-md border border-border bg-secondary text-foreground">
            <FolderLock className="h-6 w-6" />
          </div>
          <h3 className="mt-6 text-lg font-semibold">Access folder</h3>
          <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
            Open a folder shared with you using its access passcode.
          </p>
          <div className="mt-auto pt-7">
            <Button type="button" variant="outline" onClick={onAccess}>
              <LockKeyhole className="h-4 w-4" />
              Access folder
            </Button>
          </div>
        </article>
      </div>
      <div className="mx-auto mt-5 flex max-w-[900px] items-center gap-2 rounded-md border border-border bg-secondary/35 px-4 py-3 text-xs text-muted-foreground">
        <ShieldCheck className="h-4 w-4 shrink-0 text-success" />
        <span>Private folders use secure passcodes, owner credentials, and expiring access.</span>
      </div>
    </section>
  );
}

function AdminPage({
  overview,
  tree,
  onSectionsChanged,
  loading,
  error,
  onAddFolder,
  onUpload,
  onRenameFolder,
  onDeleteFolder,
  onDeleteFile,
  onReplaceFile,
  onTogglePin,
  onRetry,
  onSessionExpired,
}: {
  overview: Awaited<ReturnType<typeof analyticsService.overview>> | null;
  tree: ResourceFolder;
  onSectionsChanged: () => void;
  loading: boolean;
  error: string;
  onAddFolder: () => void;
  onUpload: (
    target: AcademicUploadTarget,
    files: File[],
    onProgress: (progress: number) => void,
  ) => Promise<void>;
  onRenameFolder: (folder: ResourceFolder) => void;
  onDeleteFolder: (folder: ResourceFolder) => void;
  onDeleteFile: (file: VaultFile) => void;
  onReplaceFile: (fileId: string, event: ChangeEvent<HTMLInputElement>) => void;
  onTogglePin: (file: VaultFile) => void;
  onRetry: () => void;
  onSessionExpired: () => void;
}) {
  const metrics = [
    { label: "Academic files", value: overview?.academicFiles ?? 0, icon: BookOpen },
    { label: "Resource folders", value: overview?.resourceFolders ?? 0, icon: FolderOpen },
    {
      label: "Active private folders",
      value: overview?.activePrivateFolders ?? 0,
      icon: FolderLock,
    },
    { label: "Academic downloads", value: overview?.academicDownloads ?? 0, icon: ArrowDownToLine },
    { label: "Academic views", value: overview?.academicViews ?? 0, icon: Eye },
  ];
  const folders = (
    node: ResourceFolder,
    path: string[] = [],
  ): Array<{ folder: ResourceFolder; path: string[] }> =>
    (node.folders ?? []).flatMap((folder) => [
      { folder, path: [...path, folder.name] },
      ...folders(folder, [...path, folder.name]),
    ]);

  return (
    <div className="space-y-8">
      <section>
        <p className="text-xs font-medium uppercase tracking-[0.12em] text-primary">
          Content management
        </p>
        <h2 className="mt-2 text-2xl font-semibold">Admin dashboard</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage CSE learning resources and review live database analytics.
        </p>
      </section>
      {loading ? (
        <DataStatus icon={LoaderCircle} message="Loading admin analytics..." />
      ) : error ? (
        <ErrorState message={error} onRetry={onRetry} />
      ) : (
        <section aria-label="Admin statistics" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {metrics.map((metric) => {
            const Icon = metric.icon;
            return (
              <article key={metric.label} className="rounded-lg border border-border bg-card p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">{metric.label}</span>
                  <Icon className="h-4 w-4 text-primary" />
                </div>
                <p className="mt-4 text-2xl font-semibold">{metric.value.toLocaleString()}</p>
              </article>
            );
          })}
        </section>
      )}
      <AcademicSectionsAdmin
        onSessionExpired={onSessionExpired}
        onSectionsChanged={onSectionsChanged}
      />
      <UploadAcademicFiles tree={tree} onUpload={onUpload} onSessionExpired={onSessionExpired} />
      <section>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.12em] text-primary">
              Library structure
            </p>
            <h3 className="mt-1 text-lg font-semibold">CSE resource folders</h3>
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onAddFolder}>
              <FolderPlus className="h-4 w-4" />
              Add folder
            </Button>
          </div>
        </div>
        {folders(tree).length ? (
          <div className="divide-y divide-border rounded-lg border border-border bg-card">
            {folders(tree).map(({ folder, path }) => (
              <div key={folder.id ?? path.join("/")}>
                <div className="flex items-center gap-2 px-4 py-3">
                  <Folder className="h-4 w-4 shrink-0 text-primary" />
                  <span className="min-w-0 flex-1 truncate text-sm">{path.join(" / ")}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {folder.files?.length ?? 0} files
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    aria-label={`Rename folder ${folder.name}`}
                    onClick={() => onRenameFolder(folder)}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-destructive hover:text-destructive"
                    aria-label={`Delete folder ${folder.name}`}
                    onClick={() => onDeleteFolder(folder)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
                {folder.files?.map((file) => (
                  <AdminResourceFileRow
                    key={file.id}
                    file={file}
                    onDelete={onDeleteFile}
                    onReplace={onReplaceFile}
                    onTogglePin={onTogglePin}
                  />
                ))}
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={FolderOpen}
            title="No academic resources found."
            description="Create a CSE folder or add resources to populate the library."
          />
        )}
      </section>
    </div>
  );
}

function UploadAcademicFiles({
  tree,
  onUpload,
  onSessionExpired,
}: {
  tree: ResourceFolder;
  onSessionExpired: () => void;
  onUpload: (
    target: AcademicUploadTarget,
    files: File[],
    onProgress: (progress: number) => void,
  ) => Promise<void>;
}) {
  const cseFolder = tree.folders?.find((folder) => folder.name.toUpperCase() === "CSE");
  const [yearFolderId, setYearFolderId] = useState(NEW_RESOURCE_FOLDER);
  const [yearName, setYearName] = useState("");
  const [semesterFolderId, setSemesterFolderId] = useState(NEW_RESOURCE_FOLDER);
  const [semesterName, setSemesterName] = useState("");
  const [subjectFolderId, setSubjectFolderId] = useState(NEW_RESOURCE_FOLDER);
  const [subjectName, setSubjectName] = useState("");
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const yearFolder = cseFolder?.folders?.find((folder) => folder.id === yearFolderId);
  const semesterFolder = yearFolder?.folders?.find((folder) => folder.id === semesterFolderId);
  const availableYears = cseFolder?.folders ?? [];
  const availableSemesters = yearFolder?.folders ?? [];
  const availableSubjects = semesterFolder?.folders ?? [];
  const acceptedExtensions =
    ".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.zip,.jpg,.jpeg,.png,.webp,.rar,.py,.java,.js,.cpp,.c";

  function addFiles(files: File[]) {
    setError("");
    setNotice("");
    const combined = [...selectedFiles, ...files];
    if (combined.length > 10) {
      setError("Select no more than 10 files per upload.");
      return;
    }
    const tooLarge = combined.find((file) => file.size > 25 * 1024 * 1024);
    if (tooLarge) {
      setError(`${tooLarge.name} exceeds the 25 MB per-file limit.`);
      return;
    }
    setSelectedFiles(combined);
  }

  async function submitUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (!selectedFiles.length) {
      setError("Choose at least one academic file.");
      return;
    }
    if (
      (yearFolderId === NEW_RESOURCE_FOLDER && !yearName.trim()) ||
      (semesterFolderId === NEW_RESOURCE_FOLDER && !semesterName.trim()) ||
      (subjectFolderId === NEW_RESOURCE_FOLDER && !subjectName.trim())
    ) {
      setError("Complete the academic year, semester, and subject fields.");
      return;
    }

    setUploading(true);
    setProgress(0);
    try {
      await onUpload(
        {
          branch: "CSE",
          yearFolderId,
          academicYear: yearFolder?.name ?? yearName.trim(),
          semesterFolderId,
          semester: semesterFolder?.name ?? semesterName.trim(),
          subjectFolderId,
          subject:
            availableSubjects.find((folder) => folder.id === subjectFolderId)?.name ??
            subjectName.trim(),
        },
        selectedFiles,
        setProgress,
      );
      setNotice(`${selectedFiles.length} file(s) uploaded successfully.`);
      setSelectedFiles([]);
      setYearFolderId(NEW_RESOURCE_FOLDER);
      setYearName("");
      setSemesterFolderId(NEW_RESOURCE_FOLDER);
      setSemesterName("");
      setSubjectFolderId(NEW_RESOURCE_FOLDER);
      setSubjectName("");
      setProgress(100);
      if (inputRef.current) inputRef.current.value = "";
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Academic file upload failed.";
      if (/401|authentication|required|expired/i.test(message)) onSessionExpired();
      setError(message);
    } finally {
      setUploading(false);
    }
  }

  return (
    <section className="space-y-4 rounded-lg border border-border bg-card p-4 sm:p-5">
      <div>
        <p className="text-xs font-medium uppercase tracking-[0.12em] text-primary">
          Academic resources
        </p>
        <h3 className="mt-1 text-lg font-semibold">Upload Academic Files</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Upload up to 10 files (25 MB each) into the CSE year, semester, and subject folders.
        </p>
      </div>
      <form onSubmit={submitUpload} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium">Branch</span>
            <Select value="CSE" disabled>
              <SelectTrigger aria-label="Branch" className="border-border bg-background">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="CSE">CSE</SelectItem>
              </SelectContent>
            </Select>
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium">Academic year</span>
            <Select
              value={yearFolderId}
              onValueChange={(value) => {
                setYearFolderId(value);
                setYearName(availableYears.find((folder) => folder.id === value)?.name ?? "");
                setSemesterFolderId(NEW_RESOURCE_FOLDER);
                setSemesterName("");
                setSubjectFolderId(NEW_RESOURCE_FOLDER);
                setSubjectName("");
              }}
            >
              <SelectTrigger aria-label="Academic year" className="border-border bg-background">
                <SelectValue placeholder="Choose or create a year" />
              </SelectTrigger>
              <SelectContent>
                {availableYears.map((folder) =>
                  folder.id ? (
                    <SelectItem key={folder.id} value={folder.id}>
                      {folder.name}
                    </SelectItem>
                  ) : null,
                )}
                <SelectItem value={NEW_RESOURCE_FOLDER}>Create new year...</SelectItem>
              </SelectContent>
            </Select>
            {yearFolderId === NEW_RESOURCE_FOLDER && (
              <Input
                required
                value={yearName}
                onChange={(event) => setYearName(event.target.value)}
                placeholder="e.g. 2025-2026"
                className="border-border bg-background"
                aria-label="New academic year name"
              />
            )}
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium">Semester</span>
            <Select
              value={semesterFolderId}
              onValueChange={(value) => {
                setSemesterFolderId(value);
                setSemesterName(
                  availableSemesters.find((folder) => folder.id === value)?.name ?? "",
                );
                setSubjectFolderId(NEW_RESOURCE_FOLDER);
                setSubjectName("");
              }}
            >
              <SelectTrigger aria-label="Semester" className="border-border bg-background">
                <SelectValue placeholder="Choose or create a semester" />
              </SelectTrigger>
              <SelectContent>
                {availableSemesters.map((folder) =>
                  folder.id ? (
                    <SelectItem key={folder.id} value={folder.id}>
                      {folder.name}
                    </SelectItem>
                  ) : null,
                )}
                <SelectItem value={NEW_RESOURCE_FOLDER}>Create new semester...</SelectItem>
              </SelectContent>
            </Select>
            {semesterFolderId === NEW_RESOURCE_FOLDER && (
              <Input
                required
                value={semesterName}
                onChange={(event) => setSemesterName(event.target.value)}
                placeholder="e.g. Semester 1"
                className="border-border bg-background"
                aria-label="New semester name"
              />
            )}
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium">Subject / folder</span>
            <Select
              value={subjectFolderId}
              onValueChange={(value) => {
                setSubjectFolderId(value);
                setSubjectName(availableSubjects.find((folder) => folder.id === value)?.name ?? "");
              }}
            >
              <SelectTrigger aria-label="Subject folder" className="border-border bg-background">
                <SelectValue placeholder="Choose or create a subject" />
              </SelectTrigger>
              <SelectContent>
                {availableSubjects.map((folder) =>
                  folder.id ? (
                    <SelectItem key={folder.id} value={folder.id}>
                      {folder.name}
                    </SelectItem>
                  ) : null,
                )}
                <SelectItem value={NEW_RESOURCE_FOLDER}>Create new subject...</SelectItem>
              </SelectContent>
            </Select>
            {subjectFolderId === NEW_RESOURCE_FOLDER && (
              <Input
                required
                value={subjectName}
                onChange={(event) => setSubjectName(event.target.value)}
                placeholder="e.g. Data Structures"
                className="border-border bg-background"
                aria-label="New subject folder name"
              />
            )}
          </label>
        </div>

        <input
          ref={inputRef}
          type="file"
          multiple
          accept={acceptedExtensions}
          className="hidden"
          disabled={uploading}
          onChange={(event) => {
            addFiles(Array.from(event.currentTarget.files ?? []));
            event.currentTarget.value = "";
          }}
        />
        <div className="flex flex-col gap-3 rounded-md border border-dashed border-border bg-background p-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium">Academic files</p>
            <p className="mt-1 text-xs text-muted-foreground">
              PDF, DOC/DOCX, PPT/PPTX, XLS/XLSX, TXT, ZIP, JPG/JPEG, PNG
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={uploading || selectedFiles.length >= 10}
            onClick={() => inputRef.current?.click()}
          >
            <Plus className="h-4 w-4" />
            Select files
          </Button>
        </div>
        {selectedFiles.length > 0 && (
          <ul className="divide-y divide-border rounded-md border border-border bg-background">
            {selectedFiles.map((file, index) => (
              <li
                key={`${file.name}-${file.lastModified}-${index}`}
                className="flex items-center gap-3 px-3 py-2"
              >
                <FileText className="h-4 w-4 shrink-0 text-primary" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium">{file.name}</span>
                  <span className="text-[10px] text-muted-foreground">
                    {formatSize(file.size)} ·{" "}
                    {file.type || file.name.split(".").pop()?.toUpperCase()}
                  </span>
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  disabled={uploading}
                  aria-label={`Remove ${file.name}`}
                  onClick={() =>
                    setSelectedFiles((current) =>
                      current.filter((_, fileIndex) => fileIndex !== index),
                    )
                  }
                >
                  <X className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
        {uploading && (
          <div role="status" className="space-y-2">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Uploading files to academic storage...</span>
              <span>{progress}%</span>
            </div>
            <progress
              className="h-2 w-full accent-[#F47721]"
              value={progress}
              max={100}
              aria-label="Academic file upload progress"
            />
          </div>
        )}
        {error && (
          <p role="alert" className="rounded-md border border-destructive/40 p-3 text-sm">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="rounded-md border border-primary/30 p-3 text-sm text-primary">
            {notice}
          </p>
        )}
        <div className="flex justify-end">
          <Button type="submit" disabled={uploading || selectedFiles.length === 0}>
            {uploading ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            {uploading ? `Uploading ${progress}%` : "Upload Academic Files"}
          </Button>
        </div>
      </form>
    </section>
  );
}

function AdminResourceFileRow({
  file,
  onDelete,
  onReplace,
  onTogglePin,
}: {
  file: VaultFile;
  onDelete: (file: VaultFile) => void;
  onReplace: (fileId: string, event: ChangeEvent<HTMLInputElement>) => void;
  onTogglePin: (file: VaultFile) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="flex items-center gap-3 border-t border-border/70 bg-background/40 px-4 py-2.5 pl-10">
      <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-medium">{file.name}</p>
        <p className="mt-0.5 text-[10px] text-muted-foreground">
          {file.size} · Uploaded {file.uploaded}
        </p>
      </div>
      <input
        ref={inputRef}
        type="file"
        className="hidden"
        onChange={(event) => onReplace(file.id, event)}
      />
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className={`h-8 w-8 ${file.pinned ? "text-primary" : ""}`}
        aria-label={`${file.pinned ? "Unpin" : "Pin"} ${file.name}`}
        title={`${file.pinned ? "Unpin" : "Pin"} resource`}
        onClick={() => onTogglePin(file)}
      >
        {file.pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-8 w-8"
        aria-label={`Replace ${file.name}`}
        onClick={() => inputRef.current?.click()}
      >
        <Upload className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-8 w-8 text-destructive hover:text-destructive"
        aria-label={`Delete ${file.name}`}
        onClick={() => onDelete(file)}
      >
        <Trash2 className="h-4 w-4" />
      </Button>
    </div>
  );
}

function PreviewSurface({ file, url }: { file: VaultFile; url: string }) {
  if (file.kind === "JPG" || file.kind === "PNG" || file.kind === "WEBP")
    return (
      <img
        src={url}
        alt={file.name}
        className="mx-auto max-h-[65vh] max-w-full rounded-md object-contain"
      />
    );
  if (file.kind === "PDF" || file.kind === "TXT")
    return (
      <iframe
        title={`Preview ${file.name}`}
        src={url}
        className="h-[65vh] min-h-[420px] w-full rounded-md border border-border bg-background"
      />
    );
  return (
    <div className="flex min-h-[260px] flex-col items-center justify-center gap-3 rounded-md border border-border bg-background p-8 text-center">
      <FileText className="h-10 w-10 text-primary" />
      <p className="text-sm font-medium">{file.name}</p>
      <p className="max-w-sm text-xs text-muted-foreground">
        Preview is not available for this file type. Download the file to open it.
      </p>
    </div>
  );
}

function BackButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="-ml-2 text-muted-foreground"
      onClick={onClick}
    >
      <ArrowLeft className="h-4 w-4" />
      Back to {label}
    </Button>
  );
}

function FormField({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-2">
      <span className="flex items-center justify-between text-xs font-medium">
        {label}
        {hint && <span className="font-normal text-muted-foreground">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

function EmptyState({
  icon: Icon,
  title,
  description,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  return (
    <div className="flex min-h-[220px] flex-col items-center justify-center rounded-lg border border-dashed border-border px-5 text-center">
      <span className="grid h-11 w-11 place-items-center rounded-md bg-secondary text-muted-foreground">
        <Icon className="h-5 w-5" />
      </span>
      <p className="mt-4 text-sm font-medium">{title}</p>
      <p className="mt-1 max-w-sm text-xs text-muted-foreground">{description}</p>
    </div>
  );
}

function DataStatus({ icon: Icon, message }: { icon: LucideIcon; message: string }) {
  return (
    <div
      role="status"
      className="flex min-h-[280px] flex-col items-center justify-center gap-3 text-sm text-muted-foreground"
    >
      <Icon className="h-6 w-6 animate-spin text-primary" />
      <span>{message}</span>
    </div>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="flex min-h-[220px] flex-col items-center justify-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-5 text-center"
    >
      <p className="text-sm font-medium">Could not load data</p>
      <p className="max-w-lg text-xs text-muted-foreground">{message}</p>
      <Button type="button" variant="outline" size="sm" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

export { StudentVaultApp };
