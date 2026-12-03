export type FileKind =
  | "PDF"
  | "DOC"
  | "DOCX"
  | "PPT"
  | "PPTX"
  | "XLS"
  | "XLSX"
  | "TXT"
  | "JPG"
  | "PNG"
  | "WEBP"
  | "ZIP"
  | "RAR"
  | "PY"
  | "JAVA";

export interface VaultFile {
  id: string;
  name: string;
  kind: FileKind;
  size: string;
  uploaded: string;
  modified: string;
  folder: string;
  folderId?: string;
  pinned?: boolean;
  privateFolderId?: string;
  description?: string;
}

export interface ResourceFolder {
  id?: string | null;
  name: string;
  academicYear?: string;
  semester?: string;
  folders?: ResourceFolder[];
  files?: VaultFile[];
}
