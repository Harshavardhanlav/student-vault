import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  folderDetail: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: unknown }) => children,
}));

vi.mock("../services/academicSectionService", () => ({
  academicSectionService: {
    folderDetail: mocks.folderDetail,
  },
}));

import { AcademicSectionPage } from "./academic-section-page";

describe("AcademicSectionPage content rendering", () => {
  beforeEach(() => {
    mocks.folderDetail.mockResolvedValue({
      section: {
        id: "section-1",
        title: "Lab Viva Questions",
        description: "",
        slug: "lab-viva-questions",
        isPublished: true,
        isPinned: false,
        displayOrder: 0,
        createdAt: "",
        updatedAt: "",
      },
      folder: {
        id: "folder-1",
        sectionId: "section-1",
        title: "FSD",
        isPublished: true,
        displayOrder: 0,
        createdAt: "",
        updatedAt: "",
      },
      contents: [
        {
          id: "text-1",
          contentType: "text",
          title: "Viva questions",
          textContent: "Experiment 1: Setup\nQ1. What is HTML?\nIt structures web pages.",
          isPublished: true,
          displayOrder: 0,
          createdAt: "",
          updatedAt: "",
        },
        {
          id: "code-1",
          contentType: "code",
          title: "JavaScript example",
          codeContent: "const answer = 42;\n",
          language: "javascript",
          isPublished: true,
          displayOrder: 1,
          createdAt: "",
          updatedAt: "",
        },
        {
          id: "code-2",
          contentType: "code",
          title: "Python example",
          codeContent: "def answer():\n    return 42\n",
          language: "python",
          isPublished: true,
          displayOrder: 2,
          createdAt: "",
          updatedAt: "",
        },
      ],
    });
  });

  it("keeps text formatting and gives each code block its own copy action", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    render(<AcademicSectionPage slug="lab-viva-questions" folderId="folder-1" />);

    await screen.findByRole("heading", { name: "FSD" });
    const articles = screen.getAllByRole("article");
    const textArticle = articles[0]!;
    expect(within(textArticle).getByText("Experiment 1: Setup")).toBeInTheDocument();
    expect(within(textArticle).getByText("It structures web pages.")).toBeInTheDocument();
    expect(
      within(textArticle).queryByRole("button", { name: "Copy Code" }),
    ).not.toBeInTheDocument();

    const copyButtons = screen.getAllByRole("button", { name: "Copy Code" });
    expect(copyButtons).toHaveLength(2);
    fireEvent.click(copyButtons[1]!);
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("def answer():\n    return 42\n"));
    expect(await screen.findAllByRole("button", { name: "Copied" })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Copy Code" })).toHaveLength(1);
    const keywords = Array.from(document.querySelectorAll(".token.keyword")).map(
      (token) => token.textContent,
    );
    expect(keywords).toContain("def");
  });
});
