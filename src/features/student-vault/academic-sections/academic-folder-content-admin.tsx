import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  FileUp,
  LoaderCircle,
  Pencil,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react";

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
  CODE_LANGUAGES,
  academicSectionService,
  type CodeLanguage,
  type AcademicFolderPage,
  type FolderContent,
} from "../services/academicSectionService";
import {
  findDuplicateVivaQuestions,
  parseVivaImport,
  skipDuplicateVivaQuestions,
  serializeVivaImport,
} from "../viva/vivaImport";

const FILE_ACCEPT = ".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.zip,.jpg,.jpeg,.png,.webp";

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function fileType(name: string) {
  return name.split(".").pop()?.toUpperCase() ?? "FILE";
}

export function AcademicFolderContentAdmin({
  folderId,
  onBack,
  onSessionExpired,
}: {
  folderId: string;
  onBack: () => void;
  onSessionExpired: () => void;
}) {
  const [page, setPage] = useState<AcademicFolderPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [textFormOpen, setTextFormOpen] = useState(false);
  const [editingContent, setEditingContent] = useState<FolderContent | null>(null);
  const [contentTitle, setContentTitle] = useState("");
  const [contentBody, setContentBody] = useState("");
  const [contentType, setContentType] = useState<"text" | "code">("text");
  const [language, setLanguage] = useState<CodeLanguage>("javascript");
  const [contentPublished, setContentPublished] = useState(true);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkTitle, setBulkTitle] = useState("");
  const [bulkText, setBulkText] = useState("");
  const [bulkError, setBulkError] = useState("");
  const [bulkSaving, setBulkSaving] = useState(false);
  const [duplicateChoice, setDuplicateChoice] = useState<"skip" | "import">("skip");
  const parsedImport = useMemo(() => parseVivaImport(bulkText), [bulkText]);
  const destinationQuestions = useMemo(() => {
    const questions =
      page?.contents
        .filter((content) => content.contentType === "text")
        .flatMap((content) => parseVivaImport(content.textContent ?? "").questions) ?? [];
    return questions.map(({ question }) => question);
  }, [page]);
  const duplicateWarnings = useMemo(() => {
    return findDuplicateVivaQuestions(parsedImport.questions, destinationQuestions);
  }, [destinationQuestions, parsedImport.questions]);
  const duplicateLines = useMemo(
    () => new Set(duplicateWarnings.map(({ lineNumber }) => lineNumber)),
    [duplicateWarnings],
  );
  const importPlan = useMemo(() => {
    if (duplicateChoice === "import") {
      return {
        experiments: parsedImport.experiments,
        questionCount: parsedImport.questions.length,
        skippedCount: 0,
      };
    }
    return skipDuplicateVivaQuestions(parsedImport.experiments, destinationQuestions);
  }, [destinationQuestions, duplicateChoice, parsedImport]);

  const failureMessage = useCallback(
    (cause: unknown, fallback: string) => {
      const message = cause instanceof Error ? cause.message : fallback;
      if (/401|authentication|required|expired/i.test(message)) {
        onSessionExpired();
        return "Your admin session has expired. Please sign in again.";
      }
      return message;
    },
    [onSessionExpired],
  );

  const refreshFolder = useCallback(async () => {
    const result = await academicSectionService.adminFolderDetail(folderId);
    setPage(result);
  }, [folderId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    academicSectionService
      .adminFolderDetail(folderId)
      .then((result) => {
        if (active) setPage(result);
      })
      .catch((cause) => {
        if (active) setError(failureMessage(cause, "Could not load folder content."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [failureMessage, folderId]);

  function resetContentForm() {
    setEditingContent(null);
    setContentTitle("");
    setContentBody("");
    setContentType("text");
    setLanguage("javascript");
    setContentPublished(true);
    setTextFormOpen(false);
  }

  function beginEdit(content: FolderContent) {
    setEditingContent(content);
    setContentTitle(content.title);
    setContentType(content.contentType === "code" ? "code" : "text");
    setContentBody(
      content.contentType === "code" ? (content.codeContent ?? "") : (content.textContent ?? ""),
    );
    setLanguage(content.language ?? "javascript");
    setContentPublished(content.isPublished);
    setTextFormOpen(true);
    setError("");
    setNotice("");
  }

  async function submitContent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      if (editingContent) {
        await academicSectionService.updateContent(folderId, editingContent.id, {
          title: contentTitle.trim(),
          ...(editingContent.contentType !== "file"
            ? contentType === "code"
              ? { contentType: "code", codeContent: contentBody, language }
              : { contentType: "text", textContent: contentBody }
            : {}),
          isPublished: contentPublished,
        });
        setNotice("Content updated.");
      } else {
        await academicSectionService.createContent(
          folderId,
          contentType === "code"
            ? {
                contentType: "code",
                title: contentTitle.trim(),
                codeContent: contentBody,
                language,
              }
            : {
                contentType: "text",
                title: contentTitle.trim(),
                textContent: contentBody,
              },
        );
        setNotice(`${contentType === "code" ? "Code" : "Text"} content added.`);
      }
      resetContentForm();
      await refreshFolder();
    } catch (cause) {
      setError(failureMessage(cause, "Could not save this content."));
    } finally {
      setSaving(false);
    }
  }

  async function toggleContent(content: FolderContent) {
    setSaving(true);
    setError("");
    try {
      await academicSectionService.updateContent(folderId, content.id, {
        isPublished: !content.isPublished,
      });
      await refreshFolder();
    } catch (cause) {
      setError(failureMessage(cause, "Could not update content visibility."));
    } finally {
      setSaving(false);
    }
  }

  async function deleteContent(content: FolderContent) {
    if (!window.confirm(`Delete "${content.title}"?`)) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await academicSectionService.removeContent(folderId, content.id);
      if (editingContent?.id === content.id) resetContentForm();
      await refreshFolder();
      setNotice("Content deleted.");
    } catch (cause) {
      setError(failureMessage(cause, "Could not delete this content."));
    } finally {
      setSaving(false);
    }
  }

  async function reorderContent(index: number, offset: -1 | 1) {
    if (!page) return;
    const target = index + offset;
    if (target < 0 || target >= page.contents.length) return;
    const reordered = [...page.contents];
    [reordered[index], reordered[target]] = [reordered[target]!, reordered[index]!];
    setSaving(true);
    setError("");
    try {
      await academicSectionService.reorderContent(
        folderId,
        reordered.map(({ id }) => id),
      );
      await refreshFolder();
      setNotice("Content order saved.");
    } catch (cause) {
      setError(failureMessage(cause, "Could not reorder folder content."));
    } finally {
      setSaving(false);
    }
  }

  function selectFiles(event: ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(event.currentTarget.files ?? []);
    setSelectedFiles((current) => [...current, ...picked]);
    event.currentTarget.value = "";
  }

  async function uploadFiles() {
    if (!selectedFiles.length) return;
    setUploading(true);
    setUploadProgress(0);
    setError("");
    setNotice("");
    try {
      const result = await academicSectionService.uploadFiles(
        folderId,
        selectedFiles,
        setUploadProgress,
      );
      setSelectedFiles([]);
      setNotice(`Uploaded ${result.contents.length} file(s).`);
      await refreshFolder();
    } catch (cause) {
      setError(failureMessage(cause, "Could not upload files."));
    } finally {
      setUploading(false);
    }
  }

  function openBulkImport() {
    setBulkTitle("");
    setBulkText("");
    setBulkError("");
    setDuplicateChoice("skip");
    setBulkOpen(true);
  }

  async function submitBulkImport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!bulkTitle.trim() || parsedImport.errors.length || importPlan.questionCount === 0) return;
    setBulkSaving(true);
    setBulkError("");
    setError("");
    setNotice("");
    try {
      await academicSectionService.createText(folderId, {
        title: bulkTitle.trim(),
        textContent: serializeVivaImport(importPlan.experiments),
        allowDuplicate: duplicateChoice === "import",
      });
      setBulkOpen(false);
      setNotice(
        `Imported ${importPlan.questionCount} question(s).` +
          (importPlan.skippedCount
            ? ` Skipped ${importPlan.skippedCount} duplicate question(s).`
            : ""),
      );
      await refreshFolder();
    } catch (cause) {
      setBulkError(failureMessage(cause, "Could not import this text."));
    } finally {
      setBulkSaving(false);
    }
  }

  if (loading) {
    return (
      <section className="flex items-center gap-2 rounded-lg border border-border bg-card p-5 text-sm text-muted-foreground">
        <LoaderCircle className="h-4 w-4 animate-spin" />
        Loading folder content...
      </section>
    );
  }

  if (!page) {
    return (
      <section className="space-y-3 rounded-lg border border-border bg-card p-4">
        <p role="alert" className="text-sm text-destructive">
          {error || "This folder could not be found."}
        </p>
        <Button type="button" size="sm" variant="outline" onClick={onBack}>
          <ArrowLeft className="h-4 w-4" />
          Back to sections
        </Button>
      </section>
    );
  }

  return (
    <section className="space-y-4 rounded-lg border border-border bg-card p-4 sm:p-5">
      <Button type="button" size="sm" variant="ghost" className="-ml-2" onClick={onBack}>
        <ArrowLeft className="h-4 w-4" />
        Back to sections
      </Button>
      <header className="border-b border-border pb-3">
        <p className="text-xs text-muted-foreground">{page.section.title}</p>
        <h3 className="mt-1 text-lg font-semibold">{page.folder.title}</h3>
      </header>

      {error && (
        <p role="alert" className="rounded-md border border-destructive/40 px-3 py-2 text-sm">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-md border border-primary/30 px-3 py-2 text-sm">
          {notice}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            resetContentForm();
            setTextFormOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          Add Content
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={openBulkImport}>
          <FileUp className="h-4 w-4" />
          Bulk Import
        </Button>
        <label className="inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-md border border-border px-3 text-xs font-medium hover:bg-secondary/50">
          <Upload className="h-4 w-4" />
          Choose files
          <input
            type="file"
            multiple
            accept={FILE_ACCEPT}
            className="sr-only"
            disabled={uploading}
            onChange={selectFiles}
          />
        </label>
      </div>

      {textFormOpen && (
        <form
          onSubmit={(event) => void submitContent(event)}
          className="space-y-3 rounded-md border border-border p-3"
        >
          <Input
            required
            maxLength={200}
            value={contentTitle}
            onChange={(event) => setContentTitle(event.currentTarget.value)}
            placeholder="Content title"
            aria-label="Content title"
          />
          {editingContent?.contentType !== "file" && (
            <>
              <label className="block space-y-1.5 text-sm">
                <span className="text-muted-foreground">Content type</span>
                <select
                  value={contentType}
                  onChange={(event) =>
                    setContentType(event.currentTarget.value === "code" ? "code" : "text")
                  }
                  aria-label="Content type"
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="text">Text</option>
                  <option value="code">Code</option>
                </select>
              </label>
              {contentType === "code" && (
                <label className="block space-y-1.5 text-sm">
                  <span className="text-muted-foreground">Programming language</span>
                  <select
                    value={language}
                    onChange={(event) => {
                      const selected = CODE_LANGUAGES.find(
                        (item) => item.value === event.currentTarget.value,
                      );
                      if (selected) setLanguage(selected.value);
                    }}
                    aria-label="Programming language"
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {CODE_LANGUAGES.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <textarea
                required
                maxLength={1_000_000}
                value={contentBody}
                onChange={(event) => setContentBody(event.currentTarget.value)}
                placeholder={
                  contentType === "code"
                    ? "Paste or write code. Indentation and line breaks are preserved."
                    : "Add questions, answers or notes. Line breaks are preserved."
                }
                aria-label={contentType === "code" ? "Code content" : "Text content"}
                spellCheck={contentType !== "code"}
                className={`min-h-48 w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-sm leading-6 outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  contentType === "code" ? "font-mono" : ""
                }`}
              />
            </>
          )}
          {editingContent && (
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <input
                type="checkbox"
                checked={contentPublished}
                onChange={(event) => setContentPublished(event.currentTarget.checked)}
                className="accent-[#F47721]"
              />
              Published
            </label>
          )}
          <div className="flex gap-2">
            <Button
              type="submit"
              size="sm"
              disabled={
                saving ||
                !contentTitle.trim() ||
                (editingContent?.contentType !== "file" && !contentBody.trim())
              }
            >
              {saving ? (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {editingContent ? "Save Content" : "Add Content"}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={resetContentForm}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      {selectedFiles.length > 0 && (
        <div className="space-y-2 rounded-md border border-border p-3">
          <p className="text-sm font-medium">Selected files</p>
          <ul className="space-y-2">
            {selectedFiles.map((file, index) => (
              <li
                key={`${file.name}-${file.lastModified}-${index}`}
                className="flex items-center gap-2 text-xs"
              >
                <span className="min-w-0 flex-1 truncate">{file.name}</span>
                <span className="shrink-0 text-muted-foreground">
                  {fileType(file.name)} · {formatSize(file.size)}
                </span>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={`Remove ${file.name}`}
                  disabled={uploading}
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
          {uploading && (
            <div
              className="h-1.5 overflow-hidden rounded bg-secondary"
              aria-label="Upload progress"
            >
              <div
                className="h-full bg-primary transition-[width]"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          )}
          <Button type="button" size="sm" disabled={uploading} onClick={() => void uploadFiles()}>
            {uploading ? (
              <>
                <LoaderCircle className="h-4 w-4 animate-spin" />
                Uploading {uploadProgress}%
              </>
            ) : (
              <>
                <Upload className="h-4 w-4" />
                Upload Files
              </>
            )}
          </Button>
        </div>
      )}

      {page.contents.length ? (
        <div className="divide-y divide-border rounded-md border border-border">
          {page.contents.map((content, index) => (
            <article key={content.id} className="flex flex-wrap items-center gap-2 p-3">
              <div className="min-w-[160px] flex-1">
                <h4 className="truncate text-sm font-medium">{content.title}</h4>
                <p className="mt-1 text-xs text-muted-foreground">
                  {content.contentType === "file"
                    ? `${content.file?.originalName ?? "File"} · ${content.file ? formatSize(content.file.size) : ""}`
                    : content.contentType === "code"
                      ? `Code · ${CODE_LANGUAGES.find((item) => item.value === content.language)?.label ?? "Plain Text"}`
                      : "Text content"}
                  {" · "}
                  {content.isPublished ? "Published" : "Draft"}
                </p>
              </div>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label={`Move ${content.title} up`}
                disabled={saving || index === 0}
                onClick={() => void reorderContent(index, -1)}
              >
                <ArrowUp className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label={`Move ${content.title} down`}
                disabled={saving || index === page.contents.length - 1}
                onClick={() => void reorderContent(index, 1)}
              >
                <ArrowDown className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={saving}
                onClick={() => void toggleContent(content)}
              >
                {content.isPublished ? "Unpublish" : "Publish"}
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label={`Edit ${content.title}`}
                onClick={() => beginEdit(content)}
              >
                <Pencil className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="text-destructive hover:text-destructive"
                aria-label={`Delete ${content.title}`}
                disabled={saving}
                onClick={() => void deleteContent(content)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </article>
          ))}
        </div>
      ) : (
        <p className="rounded-md border border-dashed border-border px-3 py-5 text-sm text-muted-foreground">
          No content in this folder yet.
        </p>
      )}

      <Dialog
        open={bulkOpen}
        onOpenChange={(open) => {
          setBulkOpen(open);
          if (!open) {
            setBulkTitle("");
            setBulkText("");
            setBulkError("");
          }
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Bulk Import Questions</DialogTitle>
            <DialogDescription>
              Import into {page.folder.title} in {page.section.title}. Experiment headings may use a
              colon, hyphen or period; questions may use Q1., Q1: or 1.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(event) => void submitBulkImport(event)} className="space-y-3">
            <Input
              required
              maxLength={200}
              value={bulkTitle}
              onChange={(event) => setBulkTitle(event.currentTarget.value)}
              placeholder="Content title"
              aria-label="Imported content title"
            />
            <textarea
              required
              value={bulkText}
              onChange={(event) => setBulkText(event.currentTarget.value)}
              placeholder={
                "Experiment 1: Experiment Title\n\nQ1. Question text?\nAnswer text on one or more lines."
              }
              aria-label="Bulk import text"
              className="min-h-48 w-full resize-y rounded-md border border-input bg-background px-3 py-2 font-mono text-sm leading-6 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            {bulkText.trim() && (
              <div className="space-y-2 rounded-md border border-border p-3">
                <p className="text-sm font-medium">
                  Preview: {parsedImport.experiments.length} experiment(s),{" "}
                  {parsedImport.questions.length} question(s)
                </p>
                {parsedImport.errors.length ? (
                  <ul className="max-h-28 list-inside list-disc overflow-y-auto text-xs text-destructive">
                    {parsedImport.errors.map((message) => (
                      <li key={message}>{message}</li>
                    ))}
                  </ul>
                ) : null}
                {duplicateWarnings.length > 0 && (
                  <ul className="max-h-28 list-inside list-disc overflow-y-auto text-xs text-[#F47721]">
                    {duplicateWarnings.map(({ lineNumber, message }) => (
                      <li key={lineNumber}>{message}</li>
                    ))}
                  </ul>
                )}
                {parsedImport.experiments.length > 0 && (
                  <div className="max-h-56 space-y-3 overflow-y-auto text-sm">
                    {parsedImport.experiments.map((experiment, experimentIndex) => (
                      <section
                        key={`${experiment.title}-${experimentIndex}`}
                        className="border-l-2 border-primary pl-3"
                      >
                        <h4 className="font-semibold text-primary">
                          Experiment {experimentIndex + 1}: {experiment.title}
                        </h4>
                        <ol className="mt-1 list-inside list-decimal space-y-2">
                          {experiment.questions.map((question) => (
                            <li key={question.lineNumber}>
                              <span className="font-medium">{question.question}</span>
                              {duplicateLines.has(question.lineNumber) && (
                                <span className="ml-2 text-xs text-[#F47721]">
                                  Duplicate ·{" "}
                                  {duplicateChoice === "skip" ? "will skip" : "will import"}
                                </span>
                              )}
                              <p className="ml-5 whitespace-pre-wrap text-xs text-muted-foreground">
                                {question.answer}
                              </p>
                            </li>
                          ))}
                        </ol>
                      </section>
                    ))}
                  </div>
                )}
              </div>
            )}
            {duplicateWarnings.length > 0 && (
              <fieldset className="space-y-2 rounded-md border border-border p-3">
                <legend className="px-1 text-sm font-medium">Duplicate handling</legend>
                <label className="flex items-start gap-2 text-xs">
                  <input
                    type="radio"
                    name="duplicate-choice"
                    value="skip"
                    checked={duplicateChoice === "skip"}
                    onChange={() => setDuplicateChoice("skip")}
                    className="mt-0.5 accent-[#F47721]"
                  />
                  <span>
                    Skip duplicates ({importPlan.skippedCount} question(s) will be skipped)
                  </span>
                </label>
                <label className="flex items-start gap-2 text-xs">
                  <input
                    type="radio"
                    name="duplicate-choice"
                    value="import"
                    checked={duplicateChoice === "import"}
                    onChange={() => setDuplicateChoice("import")}
                    className="mt-0.5 accent-[#F47721]"
                  />
                  <span>Import all questions, including duplicates</span>
                </label>
              </fieldset>
            )}
            {duplicateChoice === "skip" &&
              duplicateWarnings.length > 0 &&
              importPlan.questionCount === 0 && (
                <p className="text-xs text-muted-foreground">
                  Every parsed question is a duplicate in this folder. Choose “Import all” to keep
                  these duplicates.
                </p>
              )}
            {bulkError && (
              <p role="alert" className="text-sm text-destructive">
                {bulkError}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setBulkOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  bulkSaving ||
                  !bulkTitle.trim() ||
                  importPlan.questionCount === 0 ||
                  parsedImport.errors.length > 0
                }
              >
                {bulkSaving ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  <FileUp className="h-4 w-4" />
                )}
                Import Questions
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
