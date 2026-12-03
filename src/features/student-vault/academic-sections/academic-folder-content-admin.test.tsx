import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  contents: [] as Array<Record<string, unknown>>,
  adminFolderDetail: vi.fn(),
  createContent: vi.fn(),
  createText: vi.fn(),
  updateContent: vi.fn(),
  removeContent: vi.fn(),
  reorderContent: vi.fn(),
  uploadFiles: vi.fn(),
}));

vi.mock("../services/academicSectionService", () => ({
  CODE_LANGUAGES: [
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
  ],
  academicSectionService: {
    adminFolderDetail: mocks.adminFolderDetail,
    createContent: mocks.createContent,
    createText: mocks.createText,
    updateContent: mocks.updateContent,
    removeContent: mocks.removeContent,
    reorderContent: mocks.reorderContent,
    uploadFiles: mocks.uploadFiles,
  },
}));

import { AcademicFolderContentAdmin } from "./academic-folder-content-admin";

describe("AcademicFolderContentAdmin content types", () => {
  beforeEach(() => {
    mocks.contents.length = 0;
    vi.clearAllMocks();
    mocks.adminFolderDetail.mockImplementation(async () => ({
      section: {
        id: "section-1",
        title: "Examples",
        description: "",
        slug: "examples",
        isPublished: true,
        isPinned: false,
        displayOrder: 0,
        createdAt: "",
        updatedAt: "",
      },
      folder: {
        id: "folder-1",
        sectionId: "section-1",
        title: "Programs",
        isPublished: true,
        displayOrder: 0,
        createdAt: "",
        updatedAt: "",
      },
      contents: mocks.contents.map((content) => ({ ...content })),
    }));
    mocks.createContent.mockImplementation(async (_folderId, data) => {
      const content = {
        ...data,
        id: `content-${mocks.contents.length + 1}`,
        isPublished: true,
        displayOrder: mocks.contents.length,
      };
      mocks.contents.push(content);
      return { content };
    });
    mocks.updateContent.mockImplementation(async (_folderId, contentId, data) => {
      const index = mocks.contents.findIndex((content) => content["id"] === contentId);
      const content = { ...mocks.contents[index], ...data };
      mocks.contents[index] = content;
      return { content };
    });
  });

  it("adds text content without code controls and preserves line breaks", async () => {
    render(
      <AcademicFolderContentAdmin
        folderId="folder-1"
        onBack={vi.fn()}
        onSessionExpired={vi.fn()}
      />,
    );

    await screen.findByRole("heading", { name: "Programs" });
    fireEvent.click(screen.getByRole("button", { name: "Add Content" }));
    expect(screen.getByLabelText("Content type")).toHaveValue("text");
    expect(screen.queryByLabelText("Programming language")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Content title"), {
      target: { value: "Notes" },
    });
    fireEvent.change(screen.getByLabelText("Text content"), {
      target: { value: "First line\n  indented line" },
    });
    fireEvent.click(screen.getAllByRole("button", { name: "Add Content" })[1]!);

    await waitFor(() =>
      expect(mocks.createContent).toHaveBeenCalledWith("folder-1", {
        contentType: "text",
        title: "Notes",
        textContent: "First line\n  indented line",
      }),
    );
  });

  it("adds and edits code while preserving exact whitespace and language", async () => {
    render(
      <AcademicFolderContentAdmin
        folderId="folder-1"
        onBack={vi.fn()}
        onSessionExpired={vi.fn()}
      />,
    );

    await screen.findByRole("heading", { name: "Programs" });
    fireEvent.click(screen.getByRole("button", { name: "Add Content" }));
    fireEvent.change(screen.getByLabelText("Content type"), {
      target: { value: "code" },
    });
    fireEvent.change(screen.getByLabelText("Programming language"), {
      target: { value: "python" },
    });
    fireEvent.change(screen.getByLabelText("Content title"), {
      target: { value: "Greeting" },
    });
    const originalCode = "def greet():\n    print('hello')\n";
    fireEvent.change(screen.getByLabelText("Code content"), {
      target: { value: originalCode },
    });
    fireEvent.click(screen.getAllByRole("button", { name: "Add Content" })[1]!);

    await waitFor(() =>
      expect(mocks.createContent).toHaveBeenCalledWith("folder-1", {
        contentType: "code",
        title: "Greeting",
        codeContent: originalCode,
        language: "python",
      }),
    );
    fireEvent.click(await screen.findByRole("button", { name: "Edit Greeting" }));

    const editedCode = "def greet(name):\n    return f'hello, {name}'\n";
    fireEvent.change(screen.getByLabelText("Code content"), {
      target: { value: editedCode },
    });
    fireEvent.change(screen.getByLabelText("Programming language"), {
      target: { value: "python" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Content" }));

    await waitFor(() =>
      expect(mocks.updateContent).toHaveBeenCalledWith("folder-1", "content-1", {
        title: "Greeting",
        contentType: "code",
        codeContent: editedCode,
        language: "python",
        isPublished: true,
      }),
    );
  });
});
