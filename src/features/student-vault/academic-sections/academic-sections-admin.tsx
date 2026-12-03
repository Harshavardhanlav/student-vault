import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  Folder,
  LoaderCircle,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";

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
  academicSectionService,
  type AcademicFolder,
  type AcademicSection,
} from "../services/academicSectionService";
import { AcademicFolderContentAdmin } from "./academic-folder-content-admin";

export function AcademicSectionsAdmin({
  onSessionExpired,
  onSectionsChanged,
}: {
  onSessionExpired: () => void;
  onSectionsChanged: () => void;
}) {
  const [sections, setSections] = useState<AcademicSection[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [editingSectionId, setEditingSectionId] = useState("");
  const [sectionTitle, setSectionTitle] = useState("");
  const [sectionDescription, setSectionDescription] = useState("");
  const [addingFolderTo, setAddingFolderTo] = useState("");
  const [folderTitle, setFolderTitle] = useState("");
  const [editingFolderId, setEditingFolderId] = useState("");
  const [editingFolderTitle, setEditingFolderTitle] = useState("");
  const [openedFolderId, setOpenedFolderId] = useState("");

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

  const refreshSections = useCallback(async () => {
    const result = await academicSectionService.adminList();
    setSections(result.sections);
    onSectionsChanged();
  }, [onSectionsChanged]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    academicSectionService
      .adminList()
      .then(({ sections: result }) => {
        if (active) setSections(result);
      })
      .catch((cause) => {
        if (active) setError(failureMessage(cause, "Could not load academic sections."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [failureMessage]);

  async function submitSection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await academicSectionService.create({
        title: sectionTitle.trim(),
        description: sectionDescription.trim(),
      });
      setSectionTitle("");
      setSectionDescription("");
      setCreateOpen(false);
      await refreshSections();
      setNotice("Section created.");
    } catch (cause) {
      setError(failureMessage(cause, "Could not create this section."));
    } finally {
      setSaving(false);
    }
  }

  async function saveSection(event: FormEvent<HTMLFormElement>, sectionId: string) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await academicSectionService.update(sectionId, {
        title: sectionTitle.trim(),
        description: sectionDescription.trim(),
      });
      setEditingSectionId("");
      await refreshSections();
      setNotice("Section updated.");
    } catch (cause) {
      setError(failureMessage(cause, "Could not update this section."));
    } finally {
      setSaving(false);
    }
  }

  async function updateSection(section: AcademicSection, data: Partial<AcademicSection>) {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await academicSectionService.update(section.id, data);
      await refreshSections();
      setNotice("Section updated.");
    } catch (cause) {
      setError(failureMessage(cause, "Could not update this section."));
    } finally {
      setSaving(false);
    }
  }

  async function deleteSection(section: AcademicSection) {
    if (!window.confirm(`Delete "${section.title}" and all its folders, content and files?`))
      return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await academicSectionService.remove(section.id);
      await refreshSections();
      setNotice("Section and its folders deleted.");
    } catch (cause) {
      setError(failureMessage(cause, "Could not delete this section."));
    } finally {
      setSaving(false);
    }
  }

  async function reorderSections(index: number, offset: -1 | 1) {
    const target = index + offset;
    if (target < 0 || target >= sections.length) return;
    const reordered = [...sections];
    [reordered[index], reordered[target]] = [reordered[target]!, reordered[index]!];
    setSaving(true);
    setError("");
    try {
      await academicSectionService.reorder(reordered.map(({ id }) => id));
      await refreshSections();
      setNotice("Section order saved.");
    } catch (cause) {
      setError(failureMessage(cause, "Could not reorder sections."));
    } finally {
      setSaving(false);
    }
  }

  async function createFolder(event: FormEvent<HTMLFormElement>, sectionId: string) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await academicSectionService.createFolder(sectionId, folderTitle.trim());
      setFolderTitle("");
      setAddingFolderTo("");
      await refreshSections();
      setNotice("Folder created.");
    } catch (cause) {
      setError(failureMessage(cause, "Could not create this folder."));
    } finally {
      setSaving(false);
    }
  }

  async function updateFolder(
    sectionId: string,
    folder: AcademicFolder,
    data: Partial<Pick<AcademicFolder, "title" | "isPublished">>,
  ) {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await academicSectionService.updateFolder(sectionId, folder.id, data);
      setEditingFolderId("");
      await refreshSections();
      setNotice("Folder updated.");
    } catch (cause) {
      setError(failureMessage(cause, "Could not update this folder."));
    } finally {
      setSaving(false);
    }
  }

  async function deleteFolder(sectionId: string, folder: AcademicFolder) {
    if (!window.confirm(`Delete "${folder.title}" and all its content/files?`)) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await academicSectionService.removeFolder(sectionId, folder.id);
      await refreshSections();
      setNotice("Folder and its content deleted.");
    } catch (cause) {
      setError(failureMessage(cause, "Could not delete this folder."));
    } finally {
      setSaving(false);
    }
  }

  async function reorderFolders(section: AcademicSection, index: number, offset: -1 | 1) {
    const folders = section.folders;
    const target = index + offset;
    if (target < 0 || target >= folders.length) return;
    const reordered = [...folders];
    [reordered[index], reordered[target]] = [reordered[target]!, reordered[index]!];
    setSaving(true);
    setError("");
    try {
      await academicSectionService.reorderFolders(
        section.id,
        reordered.map(({ id }) => id),
      );
      await refreshSections();
      setNotice("Folder order saved.");
    } catch (cause) {
      setError(failureMessage(cause, "Could not reorder folders."));
    } finally {
      setSaving(false);
    }
  }

  if (openedFolderId) {
    return (
      <AcademicFolderContentAdmin
        folderId={openedFolderId}
        onBack={() => {
          setOpenedFolderId("");
          void refreshSections().catch((cause) =>
            setError(failureMessage(cause, "Could not refresh academic sections.")),
          );
        }}
        onSessionExpired={onSessionExpired}
      />
    );
  }

  return (
    <section className="space-y-4 rounded-lg border border-border bg-card p-4 sm:p-5">
      <header>
        <p className="text-xs font-medium uppercase tracking-[0.12em] text-primary">
          Admin management
        </p>
        <h3 className="mt-1 text-lg font-semibold">Academic Sections Management</h3>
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

      {loading ? (
        <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
          <LoaderCircle className="h-4 w-4 animate-spin" />
          Loading sections...
        </div>
      ) : sections.length ? (
        <div className="space-y-3">
          {sections.map((section, sectionIndex) => (
            <article key={section.id} className="rounded-md border border-border p-3">
              <header className="flex flex-wrap items-center gap-2">
                <div className="min-w-[180px] flex-1">
                  <h4 className="flex items-center gap-2 text-sm font-semibold">
                    {section.title}
                    {section.isPinned && (
                      <Pin aria-label="Pinned" className="h-3.5 w-3.5 text-primary" />
                    )}
                  </h4>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {section.isPublished ? "Published" : "Draft"}
                    {section.description ? ` · ${section.description}` : ""}
                  </p>
                </div>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={`Move ${section.title} up`}
                  disabled={saving || sectionIndex === 0}
                  onClick={() => void reorderSections(sectionIndex, -1)}
                >
                  <ArrowUp className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={`Move ${section.title} down`}
                  disabled={saving || sectionIndex === sections.length - 1}
                  onClick={() => void reorderSections(sectionIndex, 1)}
                >
                  <ArrowDown className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  title={section.isPinned ? "Unpin section" : "Pin section"}
                  aria-label={section.isPinned ? `Unpin ${section.title}` : `Pin ${section.title}`}
                  disabled={saving}
                  onClick={() => void updateSection(section, { isPinned: !section.isPinned })}
                >
                  {section.isPinned ? (
                    <PinOff className="h-4 w-4 text-primary" />
                  ) : (
                    <Pin className="h-4 w-4" />
                  )}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={section.isPublished ? "outline" : "default"}
                  disabled={saving}
                  onClick={() => void updateSection(section, { isPublished: !section.isPublished })}
                >
                  {section.isPublished ? "Unpublish" : "Publish"}
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={`Edit ${section.title}`}
                  onClick={() => {
                    setEditingSectionId(section.id);
                    setSectionTitle(section.title);
                    setSectionDescription(section.description);
                  }}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="text-destructive hover:text-destructive"
                  aria-label={`Delete ${section.title}`}
                  disabled={saving}
                  onClick={() => void deleteSection(section)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </header>

              {editingSectionId === section.id && (
                <form
                  onSubmit={(event) => void saveSection(event, section.id)}
                  className="mt-3 grid gap-2 sm:grid-cols-[1fr_1.5fr_auto_auto]"
                >
                  <Input
                    required
                    maxLength={160}
                    value={sectionTitle}
                    onChange={(event) => setSectionTitle(event.currentTarget.value)}
                    aria-label="Section name"
                  />
                  <Input
                    maxLength={1000}
                    value={sectionDescription}
                    onChange={(event) => setSectionDescription(event.currentTarget.value)}
                    placeholder="Optional description"
                    aria-label="Section description"
                  />
                  <Button type="submit" size="sm" disabled={saving || !sectionTitle.trim()}>
                    <Save className="h-4 w-4" />
                    Save
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    aria-label="Cancel section edit"
                    onClick={() => setEditingSectionId("")}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </form>
              )}

              {section.folders.length ? (
                <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {section.folders.map((folder, folderIndex) => (
                    <div
                      key={folder.id}
                      className="rounded-sm border border-border bg-secondary/20 p-2.5"
                    >
                      {editingFolderId === folder.id ? (
                        <form
                          onSubmit={(event) => {
                            event.preventDefault();
                            void updateFolder(section.id, folder, {
                              title: editingFolderTitle.trim(),
                            });
                          }}
                          className="flex gap-2"
                        >
                          <Input
                            required
                            maxLength={160}
                            value={editingFolderTitle}
                            onChange={(event) => setEditingFolderTitle(event.currentTarget.value)}
                            aria-label="Folder name"
                          />
                          <Button type="submit" size="icon" disabled={saving}>
                            <Save className="h-4 w-4" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            aria-label="Cancel folder edit"
                            onClick={() => setEditingFolderId("")}
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </form>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="flex w-full min-w-0 items-center gap-2 text-left"
                            onClick={() => setOpenedFolderId(folder.id)}
                          >
                            <Folder className="h-4 w-4 shrink-0 text-primary" />
                            <span className="min-w-0 flex-1 truncate text-sm font-medium">
                              {folder.title}
                            </span>
                            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                          </button>
                          <div className="mt-2 flex items-center justify-between gap-1">
                            <span className="text-[11px] text-muted-foreground">
                              {folder.isPublished ? "Published" : "Draft"}
                            </span>
                            <div className="flex items-center">
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                aria-label={`Move ${folder.title} up`}
                                disabled={saving || folderIndex === 0}
                                onClick={() => void reorderFolders(section, folderIndex, -1)}
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                aria-label={`Move ${folder.title} down`}
                                disabled={saving || folderIndex === section.folders.length - 1}
                                onClick={() => void reorderFolders(section, folderIndex, 1)}
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                disabled={saving}
                                onClick={() =>
                                  void updateFolder(section.id, folder, {
                                    isPublished: !folder.isPublished,
                                  })
                                }
                              >
                                {folder.isPublished ? "Unpublish" : "Publish"}
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                aria-label={`Edit ${folder.title}`}
                                onClick={() => {
                                  setEditingFolderId(folder.id);
                                  setEditingFolderTitle(folder.title);
                                }}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="text-destructive hover:text-destructive"
                                aria-label={`Delete ${folder.title}`}
                                disabled={saving}
                                onClick={() => void deleteFolder(section.id, folder)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-xs text-muted-foreground">No folders added yet.</p>
              )}

              {addingFolderTo === section.id ? (
                <form
                  onSubmit={(event) => void createFolder(event, section.id)}
                  className="mt-3 flex max-w-lg gap-2"
                >
                  <Input
                    required
                    maxLength={160}
                    value={folderTitle}
                    onChange={(event) => setFolderTitle(event.currentTarget.value)}
                    placeholder="Folder name"
                    aria-label={`Folder name for ${section.title}`}
                  />
                  <Button type="submit" size="sm" disabled={saving || !folderTitle.trim()}>
                    <Plus className="h-4 w-4" />
                    Add
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    aria-label="Cancel add folder"
                    onClick={() => {
                      setAddingFolderTo("");
                      setFolderTitle("");
                    }}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </form>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="mt-3"
                  onClick={() => {
                    setAddingFolderTo(section.id);
                    setFolderTitle("");
                  }}
                >
                  <Plus className="h-4 w-4" />
                  Add Folder
                </Button>
              )}
            </article>
          ))}
        </div>
      ) : (
        <p className="rounded-md border border-dashed border-border px-3 py-5 text-sm text-muted-foreground">
          No sections yet.
        </p>
      )}

      <Button
        type="button"
        onClick={() => {
          setEditingSectionId("");
          setSectionTitle("");
          setSectionDescription("");
          setCreateOpen(true);
        }}
      >
        <Plus className="h-4 w-4" />
        Create Section
      </Button>

      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) {
            setSectionTitle("");
            setSectionDescription("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Section</DialogTitle>
            <DialogDescription>
              Enter the section name and an optional description.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(event) => void submitSection(event)} className="space-y-3">
            <Input
              required
              maxLength={160}
              value={sectionTitle}
              onChange={(event) => setSectionTitle(event.currentTarget.value)}
              placeholder="Section name"
              aria-label="Section name"
            />
            <Input
              maxLength={1000}
              value={sectionDescription}
              onChange={(event) => setSectionDescription(event.currentTarget.value)}
              placeholder="Optional description"
              aria-label="Section description"
            />
            <Button type="submit" disabled={saving || !sectionTitle.trim()}>
              {saving ? (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Create Section
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
