import {
  Activity,
  Archive,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  Bell,
  BookMarked,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  Code2,
  Copy,
  Download,
  Eye,
  FileArchive,
  FileCode2,
  FileImage,
  FilePlus2,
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
  Link2,
  List,
  LockKeyhole,
  Menu,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  QrCode,
  Search,
  Settings,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Upload,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
  type ReactNode,
  type RefObject,
} from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Progress } from "@/components/ui/progress";
import {
  activityLog,
  personalFiles,
  resourceShortcuts,
  resourceTree,
  type FileKind,
  type ResourceFolder,
  type VaultFile,
} from "./mock-data";

type ViewKey = "dashboard" | "files" | "resources" | "private" | "recent" | "shared" | "admin" | "help";
type PrivateStage = "hub" | "create" | "access" | "created" | "viewer";
type FileGroup = "All files" | "PDF" | "Documents" | "Images" | "Archives" | "Code";
type MockUpload = { id: string; name: string; size: string; kind: FileKind; progress: number };
type PrivateFolderInfo = {
  name: string;
  description: string;
  code: string;
  pin: string;
  expiryLabel: string;
  expiresAt: number;
  files: VaultFile[];
  owner: boolean;
};

const navigation: { id: ViewKey; label: string; icon: LucideIcon }[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "files", label: "My files", icon: FolderOpen },
  { id: "resources", label: "Academic resources", icon: BookOpen },
  { id: "private", label: "Private folder", icon: FolderLock },
  { id: "recent", label: "Recent files", icon: Clock3 },
  { id: "shared", label: "Shared files", icon: Users },
];

const categoryConfig: { label: string; group: FileGroup; icon: LucideIcon; note: string }[] = [
  { label: "Documents", group: "Documents", icon: FileText, note: "Word & text files" },
  { label: "PDFs", group: "PDF", icon: FileText, note: "Notes & handouts" },
  { label: "Images", group: "Images", icon: ImageIcon, note: "Photos & diagrams" },
  { label: "Other files", group: "Archives", icon: Archive, note: "Code & archives" },
];

const typeFilters: FileGroup[] = ["All files", "PDF", "Documents", "Images", "Archives", "Code"];

function fileGroup(file: VaultFile): Exclude<FileGroup, "All files"> {
  if (file.kind === "PDF") return "PDF";
  if (file.kind === "DOCX") return "Documents";
  if (file.kind === "JPG" || file.kind === "PNG") return "Images";
  if (file.kind === "ZIP") return "Archives";
  return "Code";
}

function fileIcon(kind: FileKind): LucideIcon {
  if (kind === "PDF" || kind === "DOCX") return FileText;
  if (kind === "JPG" || kind === "PNG") return FileImage;
  if (kind === "ZIP") return FileArchive;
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
  if (extension === "docx" || extension === "doc" || extension === "txt") return "DOCX";
  if (extension === "jpg" || extension === "jpeg") return "JPG";
  if (extension === "png" || extension === "webp") return "PNG";
  if (extension === "zip" || extension === "rar") return "ZIP";
  if (extension === "py") return "PY";
  if (extension === "java" || extension === "js" || extension === "cpp") return "JAVA";
  return "PDF";
}

function gatherFiles(node: ResourceFolder): VaultFile[] {
  return [
    ...(node.files ?? []),
    ...(node.folders ?? []).flatMap((folder) => gatherFiles(folder)),
  ];
}

function getResourceFolder(path: string[]) {
  let node = resourceTree;
  for (const part of path) {
    const next = node.folders?.find((folder) => folder.name === part);
    if (!next) break;
    node = next;
  }
  return node;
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

function QRPattern() {
  const cells = Array.from({ length: 21 * 21 }, (_, index) => {
    const row = Math.floor(index / 21);
    const column = index % 21;
    const finder = (x: number, y: number) => {
      const localX = column - x;
      const localY = row - y;
      if (localX < 0 || localX > 6 || localY < 0 || localY > 6) return null;
      return localX === 0 || localX === 6 || localY === 0 || localY === 6 || (localX >= 2 && localX <= 4 && localY >= 2 && localY <= 4);
    };
    const inTopLeft = finder(0, 0);
    const inTopRight = finder(14, 0);
    const inBottomLeft = finder(0, 14);
    const filled = inTopLeft ?? inTopRight ?? inBottomLeft ?? ((row * 17 + column * 11 + row * column) % 7 < 3);
    return filled ? { x: column + 4, y: row + 4, key: index } : null;
  }).filter((cell) => cell !== null);

  return (
    <svg viewBox="0 0 29 29" className="h-48 w-48 rounded-md bg-background p-3 text-foreground" role="img" aria-label="Simulated folder QR code">
      <rect x="0" y="0" width="29" height="29" className="fill-background" />
      {cells.map((cell) => cell && <rect key={cell.key} x={cell.x} y={cell.y} width="1" height="1" className="fill-foreground" />)}
    </svg>
  );
}

function FileKindBadge({ kind }: { kind: FileKind }) {
  const group = fileGroup({ id: "", name: "", kind, size: "", uploaded: "", modified: "", folder: "" });
  const color = group === "Code" ? "text-success bg-success/10" : group === "Archives" ? "text-warning bg-warning/10" : group === "Images" ? "text-muted-foreground bg-secondary" : "text-primary bg-primary/10";
  return <span className={`inline-flex items-center gap-1.5 rounded px-2 py-1 text-[11px] font-semibold ${color}`}>{kind}</span>;
}

function StudentVaultApp() {
  const [activeView, setActiveView] = useState<ViewKey>("dashboard");
  const [privateStage, setPrivateStage] = useState<PrivateStage>("hub");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState("");
  const [fileFilter, setFileFilter] = useState<FileGroup>("All files");
  const [sortBy, setSortBy] = useState("name");
  const [fileLayout, setFileLayout] = useState<"grid" | "list">("grid");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [files, setFiles] = useState<VaultFile[]>(personalFiles);
  const [adminUploads, setAdminUploads] = useState<VaultFile[]>([]);
  const [adminSubjects, setAdminSubjects] = useState(["Data Structures", "Operating Systems", "Database Management", "Python Lab"]);
  const [resourcePath, setResourcePath] = useState<string[]>([]);
  const [previewFile, setPreviewFile] = useState<VaultFile | null>(null);
  const [previewPage, setPreviewPage] = useState(1);
  const [previewZoom, setPreviewZoom] = useState(100);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [subjectDialogOpen, setSubjectDialogOpen] = useState(false);
  const [newSubject, setNewSubject] = useState("");
  const [settings, setSettings] = useState({ compactCards: false, showExtensions: true });
  const [toast, setToast] = useState("");
  const [now, setNow] = useState<number | null>(null);
  const [folderName, setFolderName] = useState("");
  const [folderDescription, setFolderDescription] = useState("");
  const [folderPin, setFolderPin] = useState("");
  const [expirySeconds, setExpirySeconds] = useState("86400");
  const [uploads, setUploads] = useState<MockUpload[]>([]);
  const [formError, setFormError] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [accessCode, setAccessCode] = useState("VAULT-8492");
  const [accessPin, setAccessPin] = useState("1234");
  const [accessError, setAccessError] = useState("");
  const [privateFolder, setPrivateFolder] = useState<PrivateFolderInfo | null>(null);
  const [publicUploadLabel, setPublicUploadLabel] = useState("");
  const createInputRef = useRef<HTMLInputElement>(null);
  const viewerInputRef = useRef<HTMLInputElement>(null);
  const adminInputRef = useRef<HTMLInputElement>(null);

  const resourceFiles = useMemo(() => gatherFiles(resourceTree), []);
  const allFiles = useMemo(
    () => [...files, ...resourceFiles, ...adminUploads, ...(privateFolder?.files ?? [])],
    [files, resourceFiles, adminUploads, privateFolder],
  );
  const resourceFolder = getResourceFolder(resourcePath);
  const title = navigation.find((item) => item.id === activeView)?.label ?? (activeView === "admin" ? "Admin dashboard" : "Help & about");
  const activeFileList = useMemo(() => {
    let result = activeView === "shared" ? files.filter((file) => file.shared) : activeView === "recent" ? [...files] : [...files];
    if (fileFilter !== "All files") result = result.filter((file) => fileGroup(file) === fileFilter);
    if (globalSearch.trim()) {
      const query = globalSearch.toLowerCase();
      result = result.filter((file) => `${file.name} ${file.kind} ${file.folder}`.toLowerCase().includes(query));
    }
    if (sortBy === "name") result.sort((a, b) => a.name.localeCompare(b.name));
    if (sortBy === "size") result.sort((a, b) => sizeInBytes(b.size) - sizeInBytes(a.size));
    if (sortBy === "date") result.sort((a, b) => b.id.localeCompare(a.id));
    if (activeView === "recent") result.reverse();
    return result;
  }, [activeView, files, fileFilter, globalSearch, sortBy]);
  const globalMatches = useMemo(() => {
    const query = globalSearch.trim().toLowerCase();
    if (!query) return [];
    return allFiles.filter((file) => `${file.name} ${file.kind} ${file.folder}`.toLowerCase().includes(query)).slice(0, 5);
  }, [allFiles, globalSearch]);

  useEffect(() => {
    if (privateStage !== "viewer" && privateStage !== "created") return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [privateStage]);

  function notify(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 2800);
  }

  function navigateTo(view: ViewKey) {
    setActiveView(view);
    setMobileMenuOpen(false);
    setGlobalSearch("");
    setSelectedIds([]);
    if (view === "private") setPrivateStage("hub");
  }

  function openResources(path: string[]) {
    setResourcePath(path);
    setActiveView("resources");
    setFileFilter("All files");
    setGlobalSearch("");
    setMobileMenuOpen(false);
  }

  function toggleSelected(id: string, checked: boolean) {
    setSelectedIds((current) => checked ? [...new Set([...current, id])] : current.filter((entry) => entry !== id));
  }

  function mockDownload(file: VaultFile) {
    notify(`Download prepared: ${file.name}`);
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
    const next = fileList.map((file) => ({
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      name: file.name,
      size: formatSize(file.size),
      kind: kindFromName(file.name),
      progress: 18,
    }));
    setUploads((current) => [...current, ...next]);
    window.setTimeout(() => setUploads((current) => current.map((upload) => ({ ...upload, progress: 100 }))), 360);
  }

  function onCreateFiles(event: ChangeEvent<HTMLInputElement>) {
    if (event.currentTarget.files) addUploads(Array.from(event.currentTarget.files));
    event.currentTarget.value = "";
  }

  function onDropFiles(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    addUploads(Array.from(event.dataTransfer.files));
  }

  function handleCreateFolder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!folderName.trim()) {
      setFormError("Enter a folder name to continue.");
      return;
    }
    if (folderPin.trim().length < 4) {
      setFormError("Use a PIN or passcode with at least 4 characters.");
      return;
    }
    const code = `VAULT-${Math.floor(1000 + Math.random() * 9000)}`;
    const expiryLabel = expirySeconds === "3600" ? "1 hour" : expirySeconds === "86400" ? "1 day" : expirySeconds === "604800" ? "7 days" : "30 days";
    const privateFiles = uploads.map((upload, index) => ({
      id: `private-${Date.now()}-${index}`,
      name: upload.name,
      kind: upload.kind,
      size: upload.size,
      uploaded: "Just now",
      modified: "Just now",
      folder: folderName.trim(),
    }));
    setPrivateFolder({
      name: folderName.trim(),
      description: folderDescription.trim(),
      code,
      pin: folderPin,
      expiryLabel,
      expiresAt: Date.now() + Number(expirySeconds) * 1000,
      files: privateFiles,
      owner: true,
    });
    setFormError("");
    setPrivateStage("created");
    setShowPin(false);
    setNow(Date.now());
  }

  function accessFolder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (accessCode.trim().toUpperCase() !== "VAULT-8492" || accessPin !== "1234") {
      setAccessError("That folder code and PIN did not match. Try the sample details below.");
      return;
    }
    setPrivateFolder({
      name: "Study group handouts",
      description: "Revision notes and lab references shared for this week’s study sessions.",
      code: "VAULT-8492",
      pin: "1234",
      expiryLabel: "1 day",
      expiresAt: Date.now() + 86400000,
      files: personalFiles.slice(0, 3),
      owner: false,
    });
    setAccessError("");
    setPrivateStage("viewer");
    setNow(Date.now());
  }

  function addViewerFiles(event: ChangeEvent<HTMLInputElement>) {
    if (!event.currentTarget.files || !privateFolder) return;
    const next = Array.from(event.currentTarget.files).map((file, index) => ({
      id: `added-${Date.now()}-${index}`,
      name: file.name,
      kind: kindFromName(file.name),
      size: formatSize(file.size),
      uploaded: "Just now",
      modified: "Just now",
      folder: privateFolder.name,
    }));
    setPrivateFolder({ ...privateFolder, files: [...privateFolder.files, ...next] });
    notify("Files added to this mock folder.");
    event.currentTarget.value = "";
  }

  function addPublicResource(event: ChangeEvent<HTMLInputElement>) {
    const upload = event.currentTarget.files?.[0];
    if (!upload) return;
    const file: VaultFile = {
      id: `admin-${Date.now()}`,
      name: upload.name,
      kind: kindFromName(upload.name),
      size: formatSize(upload.size),
      uploaded: "Just now",
      modified: "Just now",
      folder: "Academic resources",
      description: "Added in this local admin preview.",
    };
    setAdminUploads((current) => [file, ...current]);
    setPublicUploadLabel(upload.name);
    notify("Resource added to the local preview.");
    event.currentTarget.value = "";
  }

  function submitSubject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const subject = newSubject.trim();
    if (!subject) return;
    setAdminSubjects((current) => current.includes(subject) ? current : [subject, ...current]);
    setNewSubject("");
    setSubjectDialogOpen(false);
    notify(`${subject} added to the mock resource tree.`);
  }

  function deleteSelected() {
    setFiles((current) => current.filter((file) => !selectedIds.includes(file.id)));
    setSelectedIds([]);
    notify("Selected mock files removed.");
  }

  function renderFileActions(file: VaultFile) {
    return (
      <div className="flex items-center justify-end gap-1">
        <Button type="button" variant="ghost" size="icon" aria-label={`Preview ${file.name}`} title="Preview" onClick={() => { setPreviewFile(file); setPreviewPage(1); setPreviewZoom(100); }}><Eye /></Button>
        <Button type="button" variant="ghost" size="icon" aria-label={`Download ${file.name}`} title="Download" onClick={() => mockDownload(file)}><ArrowDownToLine /></Button>
        <Button type="button" variant="ghost" size="icon" aria-label={`More options for ${file.name}`} title="More options" onClick={() => copyText(file.name, "File name copied.")}><MoreHorizontal /></Button>
      </div>
    );
  }

  function renderFileTable(list: VaultFile[], selectable = false) {
    if (!list.length) return <EmptyState icon={FolderOpen} title="No files found" description="Try another search or choose a different file type." />;
    return (
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead className="bg-secondary/55 text-xs uppercase text-muted-foreground">
            <tr>
              {selectable && <th className="w-11 px-4 py-3"><Checkbox aria-label="Select all visible files" checked={list.every((file) => selectedIds.includes(file.id))} onCheckedChange={(checked) => setSelectedIds(checked === true ? list.map((file) => file.id) : [])} /></th>}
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
                  {selectable && <td className="px-4 py-3"><Checkbox aria-label={`Select ${file.name}`} checked={selectedIds.includes(file.id)} onCheckedChange={(checked) => toggleSelected(file.id, checked === true)} /></td>}
                  <td className="px-4 py-3"><div className="flex min-w-0 items-center gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-secondary text-primary"><Icon className="h-4 w-4" /></span><div className="min-w-0"><p className="truncate font-medium text-foreground">{file.name}</p><p className="mt-0.5 text-xs text-muted-foreground">{file.folder}</p></div></div></td>
                  <td className="px-4 py-3"><FileKindBadge kind={file.kind} /></td>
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
    if (!list.length) return <EmptyState icon={FolderOpen} title="No files found" description="Try another search or choose a different file type." />;
    return (
      <div className={`grid gap-3 ${settings.compactCards ? "grid-cols-1 sm:grid-cols-3 xl:grid-cols-4" : "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3"}`}>
        {list.map((file) => {
          const Icon = fileIcon(file.kind);
          return (
            <article key={file.id} className="group min-w-0 rounded-lg border border-border bg-card p-4 transition-colors hover:border-primary/45">
              <div className="flex items-start justify-between gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-md bg-secondary text-primary"><Icon className="h-5 w-5" /></span>
                <Checkbox aria-label={`Select ${file.name}`} checked={selectedIds.includes(file.id)} onCheckedChange={(checked) => toggleSelected(file.id, checked === true)} />
              </div>
              <button type="button" className="mt-4 block w-full min-w-0 text-left" onClick={() => { setPreviewFile(file); setPreviewPage(1); setPreviewZoom(100); }}>
                <span className="block truncate text-sm font-medium text-foreground group-hover:text-primary">{file.name}</span>
                <span className="mt-1 block text-xs text-muted-foreground">{file.size} <span aria-hidden="true">·</span> {file.modified}</span>
              </button>
              <div className="mt-4 flex items-center justify-between border-t border-border pt-3">
                <FileKindBadge kind={file.kind} />
                <div className="flex items-center gap-0.5">
                  <Button type="button" variant="ghost" size="icon" aria-label={`Preview ${file.name}`} onClick={() => { setPreviewFile(file); setPreviewPage(1); setPreviewZoom(100); }}><Eye /></Button>
                  <Button type="button" variant="ghost" size="icon" aria-label={`Download ${file.name}`} onClick={() => mockDownload(file)}><Download /></Button>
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
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground"><LockKeyhole className="h-[18px] w-[18px]" /></div>
          {!sidebarCollapsed && <div className="min-w-0"><p className="text-[15px] font-semibold leading-tight">Student Vault</p><p className="mt-1 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">Academic workspace</p></div>}
        </div>
        <div className="flex flex-1 flex-col px-3 py-5">
          {!sidebarCollapsed && <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Workspace</p>}
          <nav className="space-y-1" aria-label="Main navigation">
            {navigation.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return <Button key={item.id} type="button" variant="ghost" size="sm" title={sidebarCollapsed ? item.label : undefined} aria-current={active ? "page" : undefined} className={`relative h-10 w-full justify-start gap-3 px-3 text-muted-foreground hover:text-foreground ${active ? "bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary" : ""}`} onClick={() => navigateTo(item.id)}><Icon className="h-[17px] w-[17px] shrink-0" />{!sidebarCollapsed && <span className="truncate">{item.label}</span>}{active && <span className="absolute inset-y-2 left-0 w-0.5 rounded-r bg-primary" />}</Button>;
            })}
          </nav>
          {!sidebarCollapsed && <p className="px-3 pb-2 pt-8 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Manage</p>}
          <Button type="button" variant="ghost" size="sm" title={sidebarCollapsed ? "Admin view" : undefined} className={`h-10 w-full justify-start gap-3 px-3 text-muted-foreground hover:text-foreground ${activeView === "admin" ? "bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary" : ""}`} onClick={() => navigateTo("admin")}><ShieldCheck className="h-[17px] w-[17px] shrink-0" />{!sidebarCollapsed && <span>Admin view</span>}</Button>
          <div className="mt-auto pt-6">
            <Button type="button" variant="ghost" size="sm" title={sidebarCollapsed ? "Help & about" : undefined} className={`h-10 w-full justify-start gap-3 px-3 text-muted-foreground hover:text-foreground ${activeView === "help" ? "bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary" : ""}`} onClick={() => navigateTo("help")}><CircleHelp className="h-[17px] w-[17px] shrink-0" />{!sidebarCollapsed && <span>Help & about</span>}</Button>
            <div className={`mt-4 rounded-md border border-border bg-background/50 p-3 ${sidebarCollapsed ? "hidden" : ""}`}>
              <div className="flex items-center justify-between text-xs"><span className="text-muted-foreground">Storage used</span><span className="font-medium">6.2 GB</span></div>
              <Progress value={62} className="mt-2 h-1.5 bg-secondary [&>div]:bg-primary" />
              <p className="mt-2 text-[10px] text-muted-foreground">of 10 GB available</p>
            </div>
          </div>
        </div>
        <div className="border-t border-border p-3">
          <div className={`flex items-center gap-3 rounded-md px-2 py-2 ${sidebarCollapsed ? "justify-center" : ""}`}>
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-border bg-secondary text-xs font-semibold text-foreground">SV</div>
            {!sidebarCollapsed && <div className="min-w-0 flex-1"><p className="truncate text-xs font-medium">Student workspace</p><p className="mt-0.5 truncate text-[10px] text-muted-foreground">Personal vault</p></div>}
          </div>
        </div>
      </>
    );
  }

  const currentSearchResults = globalMatches.length > 0 && globalSearch.trim().length > 0;
  const visibleResourceFiles = (resourceFolder.files ?? []).filter((file) => {
    const matchesQuery = !globalSearch.trim() || `${file.name} ${file.kind}`.toLowerCase().includes(globalSearch.toLowerCase());
    const matchesType = fileFilter === "All files" || fileGroup(file) === fileFilter;
    return matchesQuery && matchesType;
  });

  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      <div className="flex min-h-screen">
        <aside className={`hidden shrink-0 flex-col border-r border-border bg-sidebar transition-[width] duration-200 md:flex ${sidebarCollapsed ? "w-[76px]" : "w-[248px]"}`}>
          {renderSidebar()}
        </aside>
        {mobileMenuOpen && <div className="fixed inset-0 z-40 bg-background/80 md:hidden" onClick={() => setMobileMenuOpen(false)} />}
        <aside className={`fixed inset-y-0 left-0 z-50 flex w-[260px] flex-col border-r border-border bg-sidebar transition-transform md:hidden ${mobileMenuOpen ? "translate-x-0" : "-translate-x-full"}`}>
          {renderSidebar()}
        </aside>
        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-30 flex h-[72px] items-center gap-3 border-b border-border bg-background/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
            <Button type="button" variant="ghost" size="icon" aria-label="Open navigation" className="md:hidden" onClick={() => setMobileMenuOpen(true)}><Menu /></Button>
            <Button type="button" variant="ghost" size="icon" aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} className="hidden md:inline-flex" onClick={() => setSidebarCollapsed((value) => !value)}>{sidebarCollapsed ? <PanelLeftOpen /> : <PanelLeftClose />}</Button>
            <div className="hidden h-5 w-px bg-border sm:block" />
            <h1 className="min-w-0 truncate text-sm font-semibold sm:text-base">{title}</h1>
            <div className="relative ml-auto hidden w-full max-w-[420px] sm:block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input aria-label="Search files and resources" value={globalSearch} onChange={(event) => setGlobalSearch(event.target.value)} placeholder="Search files, folders, resources..." className="h-9 border-border bg-secondary/45 pl-9 pr-9 text-sm shadow-none placeholder:text-muted-foreground" />
              {globalSearch && <Button type="button" variant="ghost" size="icon" aria-label="Clear search" className="absolute right-1 top-1/2 h-7 w-7 -translate-y-1/2" onClick={() => setGlobalSearch("")}><X className="h-3.5 w-3.5" /></Button>}
              {currentSearchResults && <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-50 overflow-hidden rounded-lg border border-border bg-card shadow-xl"><div className="flex items-center justify-between border-b border-border px-3 py-2"><span className="text-[11px] font-semibold uppercase text-muted-foreground">Quick results</span><span className="text-[11px] text-muted-foreground">{globalMatches.length} shown</span></div>{globalMatches.map((file) => { const Icon = fileIcon(file.kind); return <Button key={file.id} type="button" variant="ghost" className="h-auto w-full justify-start gap-3 rounded-none px-3 py-2.5 text-left" onClick={() => { setPreviewFile(file); setGlobalSearch(""); }}><Icon className="h-4 w-4 shrink-0 text-primary" /><span className="min-w-0 flex-1 truncate text-xs">{file.name}</span><span className="text-[10px] text-muted-foreground">{file.kind}</span></Button>; })}</div>}
            </div>
            <div className="relative flex shrink-0 items-center gap-1">
              <Button type="button" variant="ghost" size="icon" aria-label="Search files" className="sm:hidden" onClick={() => setMobileSearchOpen((value) => !value)}><Search /></Button>
              <Button type="button" variant="ghost" size="icon" aria-label="Notifications" onClick={() => setNotificationsOpen((value) => !value)}><Bell /></Button>
              {notificationsOpen && <div className="absolute right-0 top-12 z-50 w-[290px] rounded-lg border border-border bg-card p-4 shadow-xl"><div className="flex items-center justify-between"><p className="text-sm font-semibold">Notifications</p><span className="rounded bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">3 new</span></div><div className="mt-3 divide-y divide-border">{[{ title: "New resource available", detail: "ADSA notes were added", time: "12 min ago" }, { title: "Folder expires soon", detail: "Lab references · 18h left", time: "1 hour ago" }, { title: "Shared file downloaded", detail: "Study group handouts", time: "Yesterday" }].map((item) => <div key={item.title} className="py-3 first:pt-1 last:pb-0"><p className="text-xs font-medium">{item.title}</p><p className="mt-1 text-[11px] text-muted-foreground">{item.detail}</p><p className="mt-1.5 text-[10px] text-muted-foreground">{item.time}</p></div>)}</div></div>}
              <Button type="button" variant="ghost" size="icon" aria-label="Settings" onClick={() => setSettingsOpen(true)}><Settings /></Button>
            </div>
          </header>

          <main className="mx-auto w-full max-w-[1540px] px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
            {mobileSearchOpen && <div className="relative mb-5 sm:hidden"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input autoFocus aria-label="Search files and resources" value={globalSearch} onChange={(event) => setGlobalSearch(event.target.value)} placeholder="Search files and resources..." className="border-border bg-secondary/45 pl-9 pr-9" />{globalSearch && <Button type="button" variant="ghost" size="icon" aria-label="Clear search" className="absolute right-1 top-1/2 h-7 w-7 -translate-y-1/2" onClick={() => setGlobalSearch("")}><X className="h-3.5 w-3.5" /></Button>}{globalMatches.length > 0 && <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-40 overflow-hidden rounded-md border border-border bg-card shadow-xl">{globalMatches.map((file) => <Button key={file.id} type="button" variant="ghost" className="h-auto w-full justify-start gap-3 rounded-none px-3 py-2.5 text-left" onClick={() => { setPreviewFile(file); setMobileSearchOpen(false); setGlobalSearch(""); }}><FileText className="h-4 w-4 shrink-0 text-primary" /><span className="truncate text-xs">{file.name}</span></Button>)}</div>}</div>}
            {activeView === "dashboard" && <DashboardPage files={files} onNavigate={navigateTo} onOpenCategory={(group) => { setFileFilter(group); navigateTo("files"); }} onOpenResources={openResources} onPreview={(file) => setPreviewFile(file)} onDownload={mockDownload} />}

            {(activeView === "files" || activeView === "recent" || activeView === "shared") && (
              <section>
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
                  <div><p className="text-xs font-medium uppercase tracking-[0.12em] text-primary">{activeView === "shared" ? "Shared with you" : activeView === "recent" ? "Your activity" : "Personal storage"}</p><h2 className="mt-2 text-2xl font-semibold">{activeView === "shared" ? "Shared files" : activeView === "recent" ? "Recent files" : "My files"}</h2><p className="mt-1 text-sm text-muted-foreground">Browse, organize, and preview your academic files.</p></div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Select value={fileFilter} onValueChange={(value) => setFileFilter(value as FileGroup)}><SelectTrigger className="h-9 w-[142px] border-border bg-card text-xs"><Filter className="mr-2 h-3.5 w-3.5 text-muted-foreground" /><SelectValue /></SelectTrigger><SelectContent>{typeFilters.map((filter) => <SelectItem key={filter} value={filter}>{filter}</SelectItem>)}</SelectContent></Select>
                    <Select value={sortBy} onValueChange={setSortBy}><SelectTrigger className="h-9 w-[138px] border-border bg-card text-xs"><SlidersHorizontal className="mr-2 h-3.5 w-3.5 text-muted-foreground" /><SelectValue /></SelectTrigger><SelectContent><SelectItem value="name">Sort by name</SelectItem><SelectItem value="date">Sort by date</SelectItem><SelectItem value="size">Sort by size</SelectItem></SelectContent></Select>
                    <div className="flex rounded-md border border-border bg-card p-0.5"><Button type="button" variant="ghost" size="icon" aria-label="Grid view" className={`h-8 w-8 ${fileLayout === "grid" ? "bg-secondary text-primary" : "text-muted-foreground"}`} onClick={() => setFileLayout("grid")}><LayoutGrid className="h-4 w-4" /></Button><Button type="button" variant="ghost" size="icon" aria-label="List view" className={`h-8 w-8 ${fileLayout === "list" ? "bg-secondary text-primary" : "text-muted-foreground"}`} onClick={() => setFileLayout("list")}><List className="h-4 w-4" /></Button></div>
                    {activeView === "files" && <Button type="button" className="h-9" onClick={() => { setActiveView("private"); setPrivateStage("create"); }}><FilePlus2 className="h-4 w-4" /> Add files</Button>}
                  </div>
                </div>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-y border-border py-3">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground"><Folder className="h-4 w-4" /><span>{activeView === "shared" ? "Shared with me" : "My files"}</span><ChevronRight className="h-3.5 w-3.5" /><span className="text-foreground">{activeFileList.length} files</span></div>
                  {selectedIds.length > 0 && <div className="flex items-center gap-2"><span className="text-xs text-muted-foreground">{selectedIds.length} selected</span><Button type="button" variant="outline" size="sm" onClick={() => notify(`${selectedIds.length} mock files prepared for download.`)}><Download />Download</Button><Button type="button" variant="outline" size="sm" className="border-destructive/40 text-destructive hover:bg-destructive/10" onClick={deleteSelected}><Trash2 />Delete</Button></div>}
                </div>
                <div className="mt-5">{fileLayout === "grid" ? renderFileGrid(activeFileList) : renderFileTable(activeFileList, true)}</div>
                <div className="mt-5 flex items-center justify-between text-xs text-muted-foreground"><span>Showing {activeFileList.length} of {activeView === "shared" ? files.filter((file) => file.shared).length : files.length} files</span><span className="flex items-center gap-1"><HardDrive className="h-3.5 w-3.5" />6.2 GB of 10 GB used</span></div>
              </section>
            )}

            {activeView === "resources" && (
              <section>
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-xs font-medium uppercase tracking-[0.12em] text-primary">Open learning library</p><h2 className="mt-2 text-2xl font-semibold">Academic resources</h2><p className="mt-1 text-sm text-muted-foreground">Browse notes, lab manuals, and previous question papers.</p></div><div className="flex items-center gap-2"><Select value={fileFilter} onValueChange={(value) => setFileFilter(value as FileGroup)}><SelectTrigger className="h-9 w-[150px] border-border bg-card text-xs"><Filter className="mr-2 h-3.5 w-3.5 text-muted-foreground" /><SelectValue /></SelectTrigger><SelectContent>{typeFilters.map((filter) => <SelectItem key={filter} value={filter}>{filter}</SelectItem>)}</SelectContent></Select></div></div>
                <nav aria-label="Resource breadcrumbs" className="mt-6 flex flex-wrap items-center gap-1.5 border-y border-border py-3 text-xs">{["Academic Resources", ...resourcePath].map((crumb, index) => <span key={`${crumb}-${index}`} className="flex items-center gap-1.5"><Button type="button" variant="ghost" size="sm" className={`h-7 px-2 ${index === resourcePath.length ? "text-foreground" : "text-muted-foreground"}`} onClick={() => setResourcePath(index === 0 ? [] : resourcePath.slice(0, index))}>{crumb}</Button>{index < resourcePath.length && <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />}</span>)}</nav>
                {(resourceFolder.folders?.length ?? 0) > 0 && <div className="mt-6"><div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-semibold">Folders <span className="ml-1 font-normal text-muted-foreground">({resourceFolder.folders?.length})</span></h3><span className="text-xs text-muted-foreground">{resourceFolder.name}</span></div><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{resourceFolder.folders?.map((folder) => <button key={folder.name} type="button" className="flex min-w-0 items-center gap-3 rounded-lg border border-border bg-card p-4 text-left transition-colors hover:border-primary/45 hover:bg-secondary/45" onClick={() => setResourcePath((current) => [...current, folder.name])}><span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-secondary text-primary"><Folder className="h-5 w-5" /></span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{folder.name}</span><span className="mt-1 block text-xs text-muted-foreground">{folder.folders?.length ?? 0} folders <span aria-hidden="true">·</span> {folder.files?.length ?? 0} files</span></span><ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" /></button>)}</div></div>}
                <div className="mt-8"><div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-semibold">Files <span className="ml-1 font-normal text-muted-foreground">({visibleResourceFiles.length})</span></h3><span className="text-xs text-muted-foreground">Public academic library</span></div>{renderFileTable(visibleResourceFiles)}</div>
              </section>
            )}

            {activeView === "private" && (
              <section>
                {privateStage === "hub" && <PrivateHub onCreate={() => setPrivateStage("create")} onAccess={() => setPrivateStage("access")} />}
                {privateStage === "create" && <div className="mx-auto max-w-[940px]"><BackButton onClick={() => setPrivateStage("hub")} label="Private folder" /><div className="mb-6 mt-5"><p className="text-xs font-medium uppercase tracking-[0.12em] text-primary">Temporary sharing</p><h2 className="mt-2 text-2xl font-semibold">Create a private folder</h2><p className="mt-1 text-sm text-muted-foreground">Set an access PIN and choose when the folder should expire.</p></div><form onSubmit={handleCreateFolder} className="grid gap-6 lg:grid-cols-[1fr_0.9fr]">
                  <div className="space-y-5"><FormField label="Folder name"><Input value={folderName} onChange={(event) => setFolderName(event.target.value)} placeholder="e.g. Study group handouts" className="border-border bg-card" /></FormField><FormField label="Description" hint="Optional"><Input value={folderDescription} onChange={(event) => setFolderDescription(event.target.value)} placeholder="What are you sharing?" className="border-border bg-card" /></FormField><div className="grid gap-4 sm:grid-cols-2"><FormField label="Folder PIN / passcode"><div className="relative"><Input value={folderPin} onChange={(event) => setFolderPin(event.target.value)} type={showPin ? "text" : "password"} placeholder="At least 4 characters" className="border-border bg-card pr-10" /><Button type="button" variant="ghost" size="icon" aria-label={showPin ? "Hide PIN" : "Show PIN"} className="absolute right-1 top-1/2 h-7 w-7 -translate-y-1/2" onClick={() => setShowPin((value) => !value)}><Eye className="h-4 w-4" /></Button></div></FormField><FormField label="Expires after"><Select value={expirySeconds} onValueChange={setExpirySeconds}><SelectTrigger className="border-border bg-card"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="3600">1 hour</SelectItem><SelectItem value="86400">1 day</SelectItem><SelectItem value="604800">7 days</SelectItem><SelectItem value="2592000">30 days</SelectItem></SelectContent></Select></FormField></div>
                    {formError && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">{formError}</p>}
                    <div className="flex flex-wrap gap-2"><Button type="submit"><FolderPlus className="h-4 w-4" />Create private folder</Button><Button type="button" variant="outline" onClick={() => setPrivateStage("hub")}>Cancel</Button></div>
                  </div>
                  <div><div onDragOver={(event) => event.preventDefault()} onDrop={onDropFiles} className="rounded-lg border border-dashed border-border bg-card/60 p-5 text-center sm:p-7"><div className="mx-auto grid h-11 w-11 place-items-center rounded-md bg-secondary text-primary"><Upload className="h-5 w-5" /></div><p className="mt-3 text-sm font-medium">Drop files to add them</p><p className="mt-1 text-xs text-muted-foreground">Files are only listed in this preview.</p><input ref={createInputRef} type="file" multiple className="hidden" onChange={onCreateFiles} /><Button type="button" variant="outline" size="sm" className="mt-4" onClick={() => createInputRef.current?.click()}><Plus className="h-4 w-4" />Browse files</Button></div><div className="mt-4 space-y-2">{uploads.map((upload) => <div key={upload.id} className="flex items-center gap-3 rounded-md border border-border bg-card px-3 py-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded bg-secondary text-primary"><FileText className="h-4 w-4" /></span><div className="min-w-0 flex-1"><p className="truncate text-xs font-medium">{upload.name}</p><div className="mt-1 flex items-center gap-2"><span className="text-[10px] text-muted-foreground">{upload.size}</span><Progress value={upload.progress} className="h-1 flex-1 bg-secondary [&>div]:bg-primary" /></div></div><Button type="button" variant="ghost" size="icon" aria-label={`Remove ${upload.name}`} className="h-8 w-8" onClick={() => setUploads((current) => current.filter((entry) => entry.id !== upload.id))}><X className="h-4 w-4" /></Button></div>)}{uploads.length === 0 && <p className="py-3 text-center text-xs text-muted-foreground">No files selected yet</p>}</div></div>
                </form></div>}
                {privateStage === "access" && <div className="mx-auto max-w-[510px]"><BackButton onClick={() => setPrivateStage("hub")} label="Private folder" /><div className="mt-6 rounded-lg border border-border bg-card p-5 sm:p-7"><div className="mx-auto grid h-12 w-12 place-items-center rounded-lg bg-primary/10 text-primary"><LockKeyhole className="h-6 w-6" /></div><div className="mt-4 text-center"><p className="text-xs font-medium uppercase tracking-[0.12em] text-primary">Secure access</p><h2 className="mt-2 text-xl font-semibold">Access a private folder</h2><p className="mt-1 text-sm text-muted-foreground">Enter the folder code and PIN shared with you.</p></div><form onSubmit={accessFolder} className="mt-6 space-y-4"><FormField label="Folder access code"><Input value={accessCode} onChange={(event) => setAccessCode(event.target.value)} placeholder="VAULT-8492" className="border-border bg-background" /></FormField><FormField label="PIN / passcode"><Input value={accessPin} onChange={(event) => setAccessPin(event.target.value)} type="password" placeholder="Enter PIN" className="border-border bg-background" /></FormField>{accessError && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">{accessError}</p>}<Button type="submit" className="w-full"><LockKeyhole className="h-4 w-4" />Access folder</Button></form><div className="mt-5 rounded-md border border-border bg-background px-3 py-3 text-xs text-muted-foreground"><p className="font-medium text-foreground">Try the sample folder</p><p className="mt-1">Code <span className="font-mono text-primary">VAULT-8492</span> <span className="mx-1">·</span> PIN <span className="font-mono text-primary">1234</span></p></div></div></div>}
                {privateStage === "created" && privateFolder && <div className="mx-auto max-w-[820px]"><BackButton onClick={() => setPrivateStage("hub")} label="Private folder" /><div className="mt-5 flex flex-col gap-6 rounded-lg border border-border bg-card p-5 sm:p-8 lg:flex-row"><div className="min-w-0 flex-1"><div className="flex items-center gap-2 text-success"><CheckCircle2 className="h-5 w-5" /><span className="text-sm font-semibold">Your folder is ready</span></div><h2 className="mt-4 break-words text-2xl font-semibold">{privateFolder.name}</h2><p className="mt-2 text-sm text-muted-foreground">{privateFolder.description || "No description added."}</p><div className="mt-6 grid gap-3 sm:grid-cols-2"><div className="rounded-md border border-border bg-background p-3"><p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">Folder access code</p><div className="mt-2 flex items-center justify-between gap-2"><p className="font-mono text-lg font-semibold text-primary">{privateFolder.code}</p><Button type="button" variant="ghost" size="icon" aria-label="Copy folder code" onClick={() => copyText(privateFolder.code, "Folder code copied.")}><Copy /></Button></div></div><div className="rounded-md border border-border bg-background p-3"><p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">PIN / passcode</p><div className="mt-2 flex items-center justify-between gap-2"><p className="font-mono text-lg font-semibold">{showPin ? privateFolder.pin : "••••"}</p><Button type="button" variant="ghost" size="icon" aria-label={showPin ? "Hide PIN" : "Show PIN"} onClick={() => setShowPin((value) => !value)}><Eye /></Button></div></div></div><div className="mt-4 rounded-md border border-border bg-background p-3"><p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">Quick viewer link</p><div className="mt-2 flex flex-wrap items-center justify-between gap-2"><p className="min-w-0 flex-1 break-all font-mono text-xs text-muted-foreground">studentvault.app/folder/{privateFolder.code.toLowerCase()}</p><Button type="button" variant="outline" size="sm" onClick={() => copyText(`https://studentvault.app/folder/${privateFolder.code.toLowerCase()}`, "Viewer link copied.")}><Copy />Copy link</Button></div></div><div className="mt-4 flex items-center gap-2 rounded-md bg-secondary/60 px-3 py-2.5 text-xs"><Clock3 className="h-4 w-4 text-warning" /><span>Expires in {privateFolder.expiryLabel}</span><span className="ml-auto text-muted-foreground">{countdown(privateFolder.expiresAt, now)}</span></div><div className="mt-5 flex flex-wrap gap-2"><Button type="button" onClick={() => setPrivateStage("viewer")}><FolderOpen className="h-4 w-4" />Open folder</Button><Button type="button" variant="outline" onClick={() => setQrOpen(true)}><QrCode className="h-4 w-4" />Show QR code</Button><span className="inline-flex items-center gap-1.5 rounded-md border border-success/35 bg-success/10 px-3 py-2 text-xs font-medium text-success"><ShieldCheck className="h-4 w-4" />Owner access</span></div></div><div className="flex shrink-0 flex-col items-center justify-center rounded-lg border border-border bg-background p-4"><QRPattern /><p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground"><QrCode className="h-3.5 w-3.5" />Share this folder</p></div></div></div>}
                {privateStage === "viewer" && privateFolder && <div><div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start"><div><BackButton onClick={() => setPrivateStage("hub")} label="Private folder" /><div className="mt-5 flex items-center gap-3"><div className="grid h-11 w-11 place-items-center rounded-md bg-primary/10 text-primary"><FolderLock className="h-5 w-5" /></div><div><h2 className="text-2xl font-semibold">{privateFolder.name}</h2><p className="mt-1 text-sm text-muted-foreground">{privateFolder.description || "Private shared folder"}</p></div></div></div><div className="flex flex-wrap items-center gap-2"><Button type="button" variant="outline" onClick={() => copyText(`https://studentvault.app/folder/${privateFolder.code.toLowerCase()}`, "Viewer link copied.")}><Link2 className="h-4 w-4" />Copy link</Button><Button type="button" variant="outline" onClick={() => setQrOpen(true)}><QrCode className="h-4 w-4" />Show QR</Button>{privateFolder.owner && <Button type="button" variant="outline" className="border-destructive/40 text-destructive hover:bg-destructive/10" onClick={() => { setPrivateFolder(null); setPrivateStage("hub"); notify("Mock folder deleted."); }}><Trash2 className="h-4 w-4" />Delete</Button>}</div></div><div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-y border-border py-3 text-xs text-muted-foreground"><span className="flex items-center gap-1.5"><FileText className="h-4 w-4" />{privateFolder.files.length} files</span><span className="flex items-center gap-1.5"><Clock3 className="h-4 w-4 text-warning" />{countdown(privateFolder.expiresAt, now)}</span><span className="flex items-center gap-1.5"><LockKeyhole className="h-4 w-4" />Code {privateFolder.code}</span>{privateFolder.owner && <span className="rounded border border-success/35 bg-success/10 px-2 py-1 text-success">Owner access</span>}<div className="ml-auto">{privateFolder.owner && <><input ref={viewerInputRef} type="file" multiple className="hidden" onChange={addViewerFiles} /><Button type="button" size="sm" variant="outline" onClick={() => viewerInputRef.current?.click()}><Plus className="h-4 w-4" />Add files</Button></>}</div></div><div className="mt-5">{privateFolder.files.length ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{privateFolder.files.map((file) => { const Icon = fileIcon(file.kind); return <article key={file.id} className="rounded-lg border border-border bg-card p-4"><div className="flex items-center justify-between"><span className="grid h-10 w-10 place-items-center rounded bg-secondary text-primary"><Icon className="h-5 w-5" /></span><FileKindBadge kind={file.kind} /></div><p className="mt-4 break-words text-sm font-medium">{file.name}</p><p className="mt-1 text-xs text-muted-foreground">{file.size} <span aria-hidden="true">·</span> {file.modified}</p><div className="mt-4 flex gap-2 border-t border-border pt-3"><Button type="button" variant="outline" size="sm" className="flex-1" aria-label={`Preview ${file.name}`} onClick={() => setPreviewFile(file)}><Eye />Preview</Button><Button type="button" variant="ghost" size="sm" className="flex-1" aria-label={`Download ${file.name}`} onClick={() => mockDownload(file)}><Download />Download</Button></div></article>; })}</div> : <EmptyState icon={FolderOpen} title="This folder is empty" description="Add files when you are ready to share them." />}</div></div>}
              </section>
            )}

            {activeView === "admin" && <AdminPage adminSubjects={adminSubjects} adminUploads={adminUploads} publicUploadLabel={publicUploadLabel} uploadInputRef={adminInputRef} onAddSubject={() => setSubjectDialogOpen(true)} onUpload={(event) => addPublicResource(event)} onPreview={(file) => setPreviewFile(file)} onDownload={mockDownload} />}
            {activeView === "help" && <HelpPage onOpenSettings={() => setSettingsOpen(true)} />}
          </main>
          <footer className="mx-auto flex max-w-[1540px] flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-4 text-[11px] text-muted-foreground sm:px-6 lg:px-10"><span>Student Vault <span aria-hidden="true">·</span> Your academic files, one vault.</span><span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-success" />Local preview mode</span></footer>
        </div>
      </div>

      <Dialog open={Boolean(previewFile)} onOpenChange={(open) => { if (!open) setPreviewFile(null); }}>
        {previewFile && <DialogContent className="max-h-[92vh] w-[min(96vw,1000px)] max-w-none overflow-hidden border-border bg-card p-0 text-foreground">
          <DialogHeader className="flex flex-row items-start justify-between gap-4 border-b border-border px-5 py-4 pr-12 text-left"><div className="min-w-0"><DialogTitle className="truncate text-sm font-semibold">{previewFile.name}</DialogTitle><DialogDescription className="mt-1 text-xs">{previewFile.kind} <span aria-hidden="true">·</span> {previewFile.size} <span aria-hidden="true">·</span> {previewFile.modified}</DialogDescription></div><div className="flex shrink-0 items-center gap-1"><Button type="button" variant="outline" size="sm" onClick={() => mockDownload(previewFile)}><Download className="h-4 w-4" /><span className="hidden sm:inline">Download</span></Button></div></DialogHeader>
          <div className="flex min-h-0 flex-col"><div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2"><div className="flex items-center gap-1 text-xs text-muted-foreground"><Button type="button" variant="ghost" size="icon" aria-label="Previous page" className="h-8 w-8" onClick={() => setPreviewPage((page) => Math.max(1, page - 1))}><ChevronLeft /></Button><span className="min-w-[74px] text-center">Page {previewPage} of 8</span><Button type="button" variant="ghost" size="icon" aria-label="Next page" className="h-8 w-8" onClick={() => setPreviewPage((page) => Math.min(8, page + 1))}><ChevronRight /></Button></div><div className="flex items-center gap-1"><Button type="button" variant="ghost" size="icon" aria-label="Zoom out" className="h-8 w-8" onClick={() => setPreviewZoom((zoom) => Math.max(65, zoom - 10))}><span className="text-lg leading-none">−</span></Button><span className="w-12 text-center text-xs text-muted-foreground">{previewZoom}%</span><Button type="button" variant="ghost" size="icon" aria-label="Zoom in" className="h-8 w-8" onClick={() => setPreviewZoom((zoom) => Math.min(130, zoom + 10))}><span className="text-lg leading-none">+</span></Button></div></div><div className="max-h-[67vh] min-h-[420px] overflow-auto bg-secondary/50 p-5 sm:p-8"><div className="mx-auto transition-[width]" style={{ width: `${previewZoom}%`, maxWidth: "720px" }}><PreviewSurface file={previewFile} page={previewPage} /></div></div></div>
        </DialogContent>}
      </Dialog>

      <Dialog open={qrOpen} onOpenChange={setQrOpen}><DialogContent className="max-w-sm border-border bg-card text-foreground"><DialogHeader><DialogTitle>Folder QR code</DialogTitle><DialogDescription>Scan to open the mock viewer link.</DialogDescription></DialogHeader><div className="flex flex-col items-center rounded-md border border-border bg-background p-5"><QRPattern /><p className="mt-4 text-xs text-muted-foreground">{privateFolder?.code ?? "VAULT-8492"}</p></div><Button type="button" variant="outline" onClick={() => copyText(`https://studentvault.app/folder/${(privateFolder?.code ?? "VAULT-8492").toLowerCase()}`, "Viewer link copied.")}><Copy className="h-4 w-4" />Copy viewer link</Button></DialogContent></Dialog>

      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}><DialogContent className="max-w-md border-border bg-card text-foreground"><DialogHeader><DialogTitle>Workspace settings</DialogTitle><DialogDescription>Preferences for this local preview.</DialogDescription></DialogHeader><div className="divide-y divide-border rounded-md border border-border">{[{ id: "compactCards" as const, label: "Compact file cards", detail: "Show more files in each row" }, { id: "showExtensions" as const, label: "Show file extensions", detail: "Keep the full file name visible" }].map((setting) => <div key={setting.id} className="flex items-center justify-between gap-4 px-3 py-3"><div><p className="text-sm font-medium">{setting.label}</p><p className="mt-1 text-xs text-muted-foreground">{setting.detail}</p></div><Button type="button" variant={settings[setting.id] ? "default" : "outline"} size="sm" aria-pressed={settings[setting.id]} onClick={() => setSettings((current) => ({ ...current, [setting.id]: !current[setting.id] }))}>{settings[setting.id] ? "On" : "Off"}</Button></div>)}</div><p className="text-xs text-muted-foreground">Changes stay in this browser session.</p></DialogContent></Dialog>

      <Dialog open={subjectDialogOpen} onOpenChange={setSubjectDialogOpen}><DialogContent className="max-w-md border-border bg-card text-foreground"><DialogHeader><DialogTitle>Add a subject folder</DialogTitle><DialogDescription>Add a subject name to the local admin preview.</DialogDescription></DialogHeader><form onSubmit={submitSubject} className="space-y-4"><Input autoFocus value={newSubject} onChange={(event) => setNewSubject(event.target.value)} placeholder="e.g. Computer Architecture" className="border-border bg-background" /><div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setSubjectDialogOpen(false)}>Cancel</Button><Button type="submit"><FolderPlus className="h-4 w-4" />Add folder</Button></div></form></DialogContent></Dialog>

      {toast && <div role="status" className="fixed bottom-5 left-1/2 z-[100] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-md border border-border bg-card px-4 py-3 text-sm shadow-xl"><CheckCircle2 className="h-4 w-4 shrink-0 text-success" /><span className="truncate">{toast}</span></div>}
    </div>
  );
}

function DashboardPage({ files, onNavigate, onOpenCategory, onOpenResources, onPreview, onDownload }: {
  files: VaultFile[];
  onNavigate: (view: ViewKey) => void;
  onOpenCategory: (group: FileGroup) => void;
  onOpenResources: (path: string[]) => void;
  onPreview: (file: VaultFile) => void;
  onDownload: (file: VaultFile) => void;
}) {
  return (
    <div className="space-y-9">
      <section className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
        <div><p className="text-xs font-medium uppercase tracking-[0.14em] text-primary">Your workspace</p><h2 className="mt-2 text-3xl font-semibold">Welcome to Student Vault</h2><p className="mt-2 text-sm text-muted-foreground">Your academic files, organized in one place.</p></div>
        <Button type="button" variant="outline" className="h-11 self-start border-primary/50 px-4 text-primary hover:bg-primary/10 hover:text-primary lg:self-auto" onClick={() => onNavigate("private")}><FolderLock className="h-4 w-4" />Private folder<ArrowRight className="ml-1 h-4 w-4" /></Button>
      </section>

      <section aria-label="File categories" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {categoryConfig.map((category) => {
          const Icon = category.icon;
          const count = category.group === "Documents" ? files.filter((file) => fileGroup(file) === "Documents").length : category.group === "PDF" ? files.filter((file) => file.kind === "PDF").length : category.group === "Images" ? files.filter((file) => fileGroup(file) === "Images").length : files.filter((file) => fileGroup(file) === "Archives" || fileGroup(file) === "Code").length;
          return <button key={category.label} type="button" className="group rounded-lg border border-border bg-card p-4 text-left transition-colors hover:border-primary/45" onClick={() => onOpenCategory(category.group)}><div className="flex items-start justify-between"><span className="grid h-10 w-10 place-items-center rounded-md bg-secondary text-primary"><Icon className="h-5 w-5" /></span><span className="mt-1 text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">{count} files</span></div><div className="mt-5 flex items-end justify-between gap-2"><div><p className="text-sm font-semibold">{category.label}</p><p className="mt-1 text-xs text-muted-foreground">{category.note}</p></div><span className="text-xs font-medium text-primary transition-transform group-hover:translate-x-0.5">Open <ArrowRight className="ml-1 inline h-3.5 w-3.5" /></span></div><div className="mt-4 h-1 rounded-full bg-secondary"><div className="h-full rounded-full bg-primary/75" style={{ width: `${Math.min(92, 24 + count * 12)}%` }} /></div></button>;
        })}
      </section>

      <section>
        <div className="mb-4 flex items-end justify-between gap-3"><div><p className="text-xs font-medium uppercase tracking-[0.12em] text-primary">Open library</p><h3 className="mt-1 text-lg font-semibold">Academic resources</h3></div><Button type="button" variant="ghost" size="sm" className="text-muted-foreground" onClick={() => onNavigate("resources")}>Browse all<ArrowRight className="h-4 w-4" /></Button></div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{resourceShortcuts.map((resource, index) => <Button key={resource.label} type="button" variant="outline" className="h-auto min-h-[54px] justify-start gap-3 border-border bg-card px-3 py-3 text-left hover:border-primary/40 hover:bg-secondary/55" onClick={() => onOpenResources(resource.path)}><span className="grid h-8 w-8 shrink-0 place-items-center rounded bg-secondary text-primary">{index === 7 ? <BookMarked className="h-4 w-4" /> : index === 1 || index === 4 || index === 5 || index === 6 ? <Code2 className="h-4 w-4" /> : <BookOpen className="h-4 w-4" />}</span><span className="min-w-0 flex-1 truncate text-xs font-medium">{resource.label}</span><ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" /></Button>)}</div>
      </section>

      <section>
        <div className="mb-4 flex items-end justify-between gap-3"><div><p className="text-xs font-medium uppercase tracking-[0.12em] text-primary">Recently updated</p><h3 className="mt-1 text-lg font-semibold">Recent uploads</h3></div><Button type="button" variant="ghost" size="sm" className="text-muted-foreground" onClick={() => onNavigate("recent")}>View all<ArrowRight className="h-4 w-4" /></Button></div>
        <div className="overflow-x-auto rounded-lg border border-border"><table className="w-full min-w-[680px] text-left text-sm"><thead className="bg-secondary/55 text-xs uppercase text-muted-foreground"><tr><th className="px-4 py-3 font-medium">File name</th><th className="px-4 py-3 font-medium">File type</th><th className="px-4 py-3 font-medium">Size</th><th className="px-4 py-3 font-medium">Uploaded</th><th className="px-4 py-3 text-right font-medium">Actions</th></tr></thead><tbody className="divide-y divide-border">{files.slice(0, 5).map((file) => { const Icon = fileIcon(file.kind); return <tr key={file.id} className="hover:bg-secondary/35"><td className="px-4 py-3"><div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-md bg-secondary text-primary"><Icon className="h-4 w-4" /></span><span className="max-w-[280px] truncate text-sm font-medium">{file.name}</span></div></td><td className="px-4 py-3"><FileKindBadge kind={file.kind} /></td><td className="px-4 py-3 text-muted-foreground">{file.size}</td><td className="px-4 py-3 text-muted-foreground">{file.uploaded}</td><td className="px-4 py-3"><div className="flex justify-end gap-1"><Button type="button" variant="ghost" size="icon" aria-label={`Preview ${file.name}`} onClick={() => onPreview(file)}><Eye /></Button><Button type="button" variant="ghost" size="icon" aria-label={`Download ${file.name}`} onClick={() => onDownload(file)}><Download /></Button><Button type="button" variant="ghost" size="icon" aria-label={`More options for ${file.name}`} onClick={() => onDownload(file)}><MoreHorizontal /></Button></div></td></tr>; })}</tbody></table></div>
      </section>

      <section>
        <div className="mb-4 flex items-end justify-between gap-3"><div><p className="text-xs font-medium uppercase tracking-[0.12em] text-primary">Picked for your courses</p><h3 className="mt-1 text-lg font-semibold">Suggested resources</h3></div><Button type="button" variant="ghost" size="sm" className="text-muted-foreground" onClick={() => onNavigate("resources")}>Explore library<ArrowRight className="h-4 w-4" /></Button></div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{[
          { title: "Relational Database Systems", meta: "Course syllabus · PDF", mark: "DB" },
          { title: "Python Programming Lab", meta: "Lab manual · PDF", mark: "PY" },
          { title: "Data Structures & Algorithms", meta: "Lecture notes · PDF", mark: "DS" },
        ].map((item, index) => <article key={item.title} className="flex min-w-0 items-center gap-4 rounded-lg border border-border bg-card p-3"><div className="grid h-[82px] w-[66px] shrink-0 place-items-center rounded border border-border bg-background p-2"><div className="w-full"><div className="mb-2 flex h-6 items-center justify-center rounded-sm bg-primary/10 text-[9px] font-bold text-primary">{item.mark}</div><span className="mb-1 block h-1 rounded bg-muted-foreground/30" /><span className="mb-1 block h-1 w-4/5 rounded bg-muted-foreground/20" /><span className="mb-1 block h-1 w-3/5 rounded bg-muted-foreground/20" /><span className="block h-1 w-2/3 rounded bg-muted-foreground/20" /></div></div><div className="min-w-0 flex-1"><p className="line-clamp-2 text-sm font-medium">{item.title}</p><p className="mt-1.5 text-xs text-muted-foreground">{item.meta}</p><Button type="button" variant="ghost" size="sm" className="mt-2 h-7 px-0 text-primary hover:bg-transparent hover:text-primary" onClick={() => onOpenResources(index === 0 ? ["CSE", "2nd Year", "Database Management"] : index === 1 ? ["CSE", "1st Year", "Python Lab"] : ["CSE", "3rd Year", "Data Structures"])}>Preview resource<ChevronRight className="h-3.5 w-3.5" /></Button></div></article>)}</div>
      </section>
    </div>
  );
}

function PrivateHub({ onCreate, onAccess }: { onCreate: () => void; onAccess: () => void }) {
  return <section><p className="text-xs font-medium uppercase tracking-[0.12em] text-primary">Temporary sharing</p><h2 className="mt-2 text-2xl font-semibold">Private folder</h2><p className="mt-1 text-sm text-muted-foreground">Create a temporary space for files you want to share securely.</p><div className="mx-auto mt-8 grid max-w-[900px] gap-4 md:grid-cols-2"><article className="flex min-h-[300px] flex-col rounded-lg border border-border bg-card p-6 sm:p-8"><div className="grid h-12 w-12 place-items-center rounded-md border border-primary/35 bg-primary/10 text-primary"><FolderPlus className="h-6 w-6" /></div><h3 className="mt-6 text-lg font-semibold">Create folder</h3><p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">Create a temporary private folder, add files, and share access with a code or link.</p><div className="mt-auto pt-7"><Button type="button" onClick={onCreate}><FolderPlus className="h-4 w-4" />Create folder</Button></div></article><article className="flex min-h-[300px] flex-col rounded-lg border border-border bg-card p-6 sm:p-8"><div className="grid h-12 w-12 place-items-center rounded-md border border-border bg-secondary text-foreground"><FolderLock className="h-6 w-6" /></div><h3 className="mt-6 text-lg font-semibold">Access folder</h3><p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">Open a folder shared with you using its folder code and PIN.</p><div className="mt-auto pt-7"><Button type="button" variant="outline" onClick={onAccess}><LockKeyhole className="h-4 w-4" />Access folder</Button></div></article></div><div className="mx-auto mt-5 flex max-w-[900px] items-center gap-2 rounded-md border border-border bg-secondary/35 px-4 py-3 text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4 shrink-0 text-success" /><span>Private folders use temporary access codes in this local preview.</span></div></section>;
}

function AdminPage({ adminSubjects, adminUploads, publicUploadLabel, uploadInputRef, onAddSubject, onUpload, onPreview, onDownload }: {
  adminSubjects: string[];
  adminUploads: VaultFile[];
  publicUploadLabel: string;
  uploadInputRef: RefObject<HTMLInputElement | null>;
  onAddSubject: () => void;
  onUpload: (event: ChangeEvent<HTMLInputElement>) => void;
  onPreview: (file: VaultFile) => void;
  onDownload: (file: VaultFile) => void;
}) {
  const metrics = [
    { label: "Academic files", value: "1,284", icon: BookOpen, change: "+32 this week" },
    { label: "Active private folders", value: "47", icon: FolderLock, change: "12 expire today" },
    { label: "Storage used", value: "186 GB", icon: HardDrive, change: "of 250 GB" },
    { label: "Weekly downloads", value: "3,829", icon: ArrowDownToLine, change: "+14.8% this week" },
  ];
  return <div className="space-y-8"><section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-xs font-medium uppercase tracking-[0.12em] text-primary">Content management</p><h2 className="mt-2 text-2xl font-semibold">Admin dashboard</h2><p className="mt-1 text-sm text-muted-foreground">Manage public learning resources and monitor shared storage.</p></div><span className="inline-flex w-fit items-center gap-2 rounded-md border border-success/35 bg-success/10 px-3 py-2 text-xs font-medium text-success"><ShieldCheck className="h-4 w-4" />Admin preview</span></section>
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{metrics.map((metric) => { const Icon = metric.icon; return <article key={metric.label} className="rounded-lg border border-border bg-card p-4"><div className="flex items-center justify-between"><span className="text-xs text-muted-foreground">{metric.label}</span><Icon className="h-4 w-4 text-primary" /></div><p className="mt-4 text-2xl font-semibold">{metric.value}</p><p className="mt-1 text-xs text-muted-foreground">{metric.change}</p></article>; })}</section>
    <div className="grid gap-7 xl:grid-cols-[1.25fr_0.75fr]"><section><div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-medium uppercase tracking-[0.12em] text-primary">Library structure</p><h3 className="mt-1 text-lg font-semibold">Academic resource tree</h3></div><div className="flex gap-2"><Button type="button" variant="outline" size="sm" onClick={onAddSubject}><FolderPlus className="h-4 w-4" />Add subject</Button><input ref={uploadInputRef} type="file" className="hidden" onChange={onUpload} /><Button type="button" size="sm" onClick={() => uploadInputRef.current?.click()}><Upload className="h-4 w-4" />Upload resource</Button></div></div><div className="rounded-lg border border-border bg-card"><div className="flex items-center gap-3 border-b border-border px-4 py-3"><span className="grid h-8 w-8 place-items-center rounded bg-primary/10 text-primary"><FolderOpen className="h-4 w-4" /></span><div><p className="text-sm font-medium">Academic Resources</p><p className="text-[11px] text-muted-foreground">4 departments · 86 folders</p></div><ChevronDown className="ml-auto h-4 w-4 text-muted-foreground" /></div><div className="grid gap-2 p-3 sm:grid-cols-2">{["CSE", "ECE", "MECH", "IT"].map((department, index) => <div key={department} className="rounded-md border border-border bg-background p-3"><div className="flex items-center gap-2"><Folder className="h-4 w-4 text-primary" /><span className="text-xs font-semibold">{department}</span><span className="ml-auto text-[10px] text-muted-foreground">{index === 0 ? "28" : "16"} folders</span></div>{department === "CSE" && <div className="mt-3 space-y-1 border-l border-border pl-4">{["1st Year", "2nd Year", "3rd Year", "4th Year", ...adminSubjects].slice(0, 6).map((subject) => <div key={subject} className="flex items-center gap-2 py-1 text-[11px] text-muted-foreground"><Folder className="h-3.5 w-3.5 text-muted-foreground" /><span className="truncate">{subject}</span></div>)}</div>}</div>)}</div></div>{publicUploadLabel && <p className="mt-2 text-xs text-success">Latest local upload: {publicUploadLabel}</p>}{adminUploads.length > 0 && <div className="mt-3 space-y-2">{adminUploads.slice(0, 3).map((file) => <div key={file.id} className="flex items-center justify-between rounded-md border border-border bg-card px-3 py-2"><span className="truncate text-xs">{file.name}</span><div className="flex shrink-0 gap-1"><Button type="button" variant="ghost" size="icon" aria-label={`Preview ${file.name}`} onClick={() => onPreview(file)}><Eye /></Button><Button type="button" variant="ghost" size="icon" aria-label={`Download ${file.name}`} onClick={() => onDownload(file)}><Download /></Button></div></div>)}</div>}</section>
      <div className="space-y-7"><section><div className="mb-4"><p className="text-xs font-medium uppercase tracking-[0.12em] text-primary">Capacity</p><h3 className="mt-1 text-lg font-semibold">Storage breakdown</h3></div><div className="rounded-lg border border-border bg-card p-4"><div className="flex items-center justify-between"><span className="text-sm font-medium">186 GB <span className="font-normal text-muted-foreground">of 250 GB</span></span><span className="text-xs text-primary">74%</span></div><Progress value={74} className="mt-3 h-2 bg-secondary [&>div]:bg-primary" /><div className="mt-5 space-y-3">{[{ label: "Academic resources", value: "112 GB", percent: 60 }, { label: "Private folders", value: "48 GB", percent: 26 }, { label: "Other files", value: "26 GB", percent: 14 }].map((item) => <div key={item.label}><div className="flex justify-between text-xs"><span className="text-muted-foreground">{item.label}</span><span>{item.value}</span></div><div className="mt-1.5 h-1 rounded-full bg-secondary"><div className="h-full rounded-full bg-primary/75" style={{ width: `${item.percent}%` }} /></div></div>)}</div></div></section><section><div className="mb-3 flex items-center justify-between"><div><p className="text-xs font-medium uppercase tracking-[0.12em] text-primary">Latest changes</p><h3 className="mt-1 text-lg font-semibold">Recent activity</h3></div><Activity className="h-4 w-4 text-muted-foreground" /></div><div className="divide-y divide-border rounded-lg border border-border bg-card px-4">{activityLog.map((activity) => <div key={activity.action} className="flex items-start gap-3 py-3"><span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded bg-secondary text-primary"><Activity className="h-3.5 w-3.5" /></span><div className="min-w-0 flex-1"><p className="text-xs font-medium">{activity.action}</p><p className="mt-1 truncate text-[11px] text-muted-foreground">{activity.detail}</p></div><span className="shrink-0 text-[10px] text-muted-foreground">{activity.time}</span></div>)}</div></section></div></div>
  </div>;
}

function HelpPage({ onOpenSettings }: { onOpenSettings: () => void }) {
  return <section className="mx-auto max-w-[900px]"><p className="text-xs font-medium uppercase tracking-[0.12em] text-primary">Student Vault</p><h2 className="mt-2 text-2xl font-semibold">Help & about</h2><p className="mt-1 text-sm text-muted-foreground">A simple space for your academic files and shared resources.</p><div className="mt-7 divide-y divide-border border-y border-border">{[{ question: "How do private folders work?", answer: "Create a folder, choose an access PIN and expiry, then share its code or viewer link." }, { question: "Can I preview files?", answer: "Use Preview on a file to view a local document, image, or code sample." }, { question: "Are my files stored online?", answer: "No. This version is a frontend-only preview. Uploads and actions are simulated locally." }].map((item) => <article key={item.question} className="py-5"><h3 className="text-sm font-semibold">{item.question}</h3><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{item.answer}</p></article>)}</div><Button type="button" variant="outline" className="mt-6" onClick={onOpenSettings}><Settings className="h-4 w-4" />Workspace settings</Button></section>;
}

function PreviewSurface({ file, page }: { file: VaultFile; page: number }) {
  if (file.kind === "JPG" || file.kind === "PNG") return <div className="overflow-hidden rounded-md border border-border bg-background"><div className="flex items-center justify-between border-b border-border px-4 py-3"><div className="flex items-center gap-2 text-xs"><ImageIcon className="h-4 w-4 text-primary" />Image preview</div><span className="text-[10px] text-muted-foreground">{file.kind} · {file.size}</span></div><div className="grid min-h-[360px] place-items-center bg-secondary/45 p-8"><div className="flex aspect-[4/3] w-full max-w-[560px] flex-col items-center justify-center rounded-md border border-border bg-card text-center"><div className="grid h-16 w-16 place-items-center rounded-full bg-secondary text-primary"><ImageIcon className="h-8 w-8" /></div><p className="mt-4 text-sm font-medium">{file.name}</p><p className="mt-1 text-xs text-muted-foreground">Mock image contents</p></div></div></div>;
  if (file.kind === "PY" || file.kind === "JAVA") return <div className="overflow-hidden rounded-md border border-border bg-background"><div className="flex items-center gap-2 border-b border-border px-4 py-3 text-xs"><Code2 className="h-4 w-4 text-primary" />{file.name}</div><pre className="min-h-[400px] overflow-auto p-5 text-xs leading-7 text-foreground"><code><span className="text-primary"># {file.name}</span>{"\n"}<span className="text-success">def</span> <span className="text-primary">study_plan</span>(topics):{"\n"}    completed = []{"\n"}    <span className="text-success">for</span> topic <span className="text-success">in</span> topics:{"\n"}        notes = review(topic){"\n"}        completed.append(notes){"\n"}    <span className="text-success">return</span> completed{"\n\n"}<span className="text-muted-foreground"># Practice one concept at a time</span></code></pre></div>;
  return <div className="mx-auto min-h-[600px] rounded-sm border border-border bg-background p-8 text-foreground shadow-sm sm:p-12"><div className="mx-auto max-w-[520px]"><div className="flex items-center justify-between border-b border-border pb-4"><span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">Student Vault · Preview</span><span className="text-[10px] text-muted-foreground">PAGE {page}</span></div><h3 className="mt-8 text-xl font-semibold">{file.name.replace(/\.(pdf|docx|doc)$/i, "")}</h3><p className="mt-3 text-xs leading-5 text-muted-foreground">{file.description ?? "Course notes, study material, and reference content."}</p><div className="mt-8 space-y-5"><div><h4 className="text-sm font-semibold">Overview</h4><p className="mt-2 text-xs leading-6 text-muted-foreground">This study resource organizes essential concepts into clear sections with practical examples, review prompts, and key terminology for the course.</p></div><div><h4 className="text-sm font-semibold">Key topics</h4><div className="mt-3 space-y-2.5">{["Core concepts and definitions", "Worked examples and applications", "Review questions and practice", "Further reading and references"].map((line, index) => <div key={line} className="flex items-center gap-3"><span className="grid h-5 w-5 shrink-0 place-items-center rounded bg-secondary text-[9px] font-semibold text-primary">{index + 1}</span><span className="text-xs text-muted-foreground">{line}</span></div>)}</div></div><div><h4 className="text-sm font-semibold">Notes</h4><div className="mt-3 space-y-2"><span className="block h-1.5 rounded bg-muted-foreground/20" /><span className="block h-1.5 w-[94%] rounded bg-muted-foreground/20" /><span className="block h-1.5 w-[88%] rounded bg-muted-foreground/20" /><span className="block h-1.5 w-[76%] rounded bg-muted-foreground/20" /></div></div></div><div className="mt-10 border-t border-border pt-4 text-center text-[10px] text-muted-foreground">{file.kind} preview · {file.size}</div></div></div>;
}

function BackButton({ onClick, label }: { onClick: () => void; label: string }) {
  return <Button type="button" variant="ghost" size="sm" className="-ml-2 text-muted-foreground" onClick={onClick}><ArrowLeft className="h-4 w-4" />Back to {label}</Button>;
}

function FormField({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="block space-y-2"><span className="flex items-center justify-between text-xs font-medium">{label}{hint && <span className="font-normal text-muted-foreground">{hint}</span>}</span>{children}</label>;
}

function EmptyState({ icon: Icon, title, description }: { icon: LucideIcon; title: string; description: string }) {
  return <div className="flex min-h-[220px] flex-col items-center justify-center rounded-lg border border-dashed border-border px-5 text-center"><span className="grid h-11 w-11 place-items-center rounded-md bg-secondary text-muted-foreground"><Icon className="h-5 w-5" /></span><p className="mt-4 text-sm font-medium">{title}</p><p className="mt-1 max-w-sm text-xs text-muted-foreground">{description}</p></div>;
}

export { StudentVaultApp };