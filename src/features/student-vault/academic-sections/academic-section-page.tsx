import { Link } from "@tanstack/react-router";
import { ArrowLeft, Download, FileText, LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  academicSectionService,
  type AcademicFolderPage as FolderPageData,
  type FolderContent,
} from "../services/academicSectionService";
import { CodeBlock } from "./CodeBlock";

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function supportsInlinePreview(content: FolderContent) {
  return Boolean(
    content.file &&
    (content.file.mimeType === "application/pdf" ||
      content.file.mimeType.startsWith("image/") ||
      content.file.mimeType === "text/plain"),
  );
}

function FormattedText({ text }: { text: string }) {
  const parts = text.replace(/\r\n?/g, "\n").split(/(```[\s\S]*?```)/g);

  return (
    <div className="break-words text-sm leading-6 text-[#F2F2F2]">
      {parts.map((part, partIndex) => {
        if (part.startsWith("```") && part.endsWith("```")) {
          const code = part.replace(/^```[^\n]*\n?/, "").replace(/\n?```$/, "");
          return (
            <pre
              key={`code-${partIndex}`}
              className="my-3 overflow-x-auto rounded-sm border border-border bg-background p-3 font-mono text-xs leading-5 text-[#F2F2F2]"
            >
              <code>{code}</code>
            </pre>
          );
        }

        return (
          <div key={`text-${partIndex}`} className="whitespace-pre-wrap">
            {part.split("\n").map((line, lineIndex) => {
              const isHeading = /^\s*Experiment\s+\d+\s*:/i.test(line);
              const isQuestion = /^\s*Q\d+\.\s*/i.test(line);
              if (!line) {
                return <span key={lineIndex} aria-hidden="true" className="block h-3" />;
              }
              if (isHeading || isQuestion) {
                return (
                  <strong key={lineIndex} className="block font-semibold text-[#F47721]">
                    {line}
                  </strong>
                );
              }
              return (
                <span key={lineIndex} className="block">
                  {line}
                </span>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

export function AcademicSectionPage({ slug, folderId }: { slug: string; folderId: string }) {
  const [page, setPage] = useState<FolderPageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    academicSectionService
      .folderDetail(slug, folderId)
      .then((result) => {
        if (active) setPage(result);
      })
      .catch((cause) => {
        if (active) {
          setPage(null);
          setError(cause instanceof Error ? cause.message : "Could not load this folder.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [folderId, retryKey, slug]);

  return (
    <main className="min-h-screen bg-background px-4 py-8 text-foreground sm:px-6 lg:px-10">
      <div className="mx-auto max-w-4xl">
        <Button
          asChild
          type="button"
          variant="ghost"
          size="sm"
          className="-ml-2 text-muted-foreground"
        >
          <Link to="/">
            <ArrowLeft className="h-4 w-4" />
            Dashboard
          </Link>
        </Button>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-20 text-sm text-muted-foreground">
            <LoaderCircle className="h-4 w-4 animate-spin" />
            Loading folder...
          </div>
        ) : error ? (
          <div role="alert" className="mt-8 rounded-md border border-destructive/40 bg-card p-4">
            <p className="text-sm">{error}</p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="mt-3"
              onClick={() => setRetryKey((key) => key + 1)}
            >
              Try again
            </Button>
          </div>
        ) : page ? (
          <>
            <header className="mt-7 border-b border-border pb-5">
              <p className="text-sm text-muted-foreground">{page.section.title}</p>
              <h1 className="mt-1 text-2xl font-semibold sm:text-3xl">{page.folder.title}</h1>
              {page.section.description && (
                <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
                  {page.section.description}
                </p>
              )}
            </header>

            {page.contents.length === 0 ? (
              <p className="mt-7 rounded-md border border-dashed border-border bg-card px-4 py-6 text-sm text-muted-foreground">
                No published content available in this folder yet.
              </p>
            ) : (
              <section aria-label={`${page.folder.title} content`} className="mt-5 space-y-3">
                {page.contents.map((content) => (
                  <article
                    key={content.id}
                    className="rounded-md border border-border bg-card p-4 sm:p-5"
                  >
                    {content.contentType === "text" ? (
                      <>
                        <h2 className="mb-3 text-sm font-semibold text-[#F47721]">
                          {content.title}
                        </h2>
                        <FormattedText text={content.textContent ?? ""} />
                      </>
                    ) : content.contentType === "code" ? (
                      <>
                        <h2 className="mb-3 text-sm font-semibold text-[#F47721]">
                          {content.title}
                        </h2>
                        <CodeBlock
                          code={content.codeContent ?? ""}
                          language={content.language ?? "plain-text"}
                        />
                      </>
                    ) : (
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-sm border border-primary/25 bg-primary/10 text-primary">
                          <FileText className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <h2 className="truncate text-sm font-medium">{content.title}</h2>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {content.file?.originalName} <span aria-hidden="true">·</span>{" "}
                            {content.file ? formatSize(content.file.size) : ""}{" "}
                            <span aria-hidden="true">·</span> {content.file?.fileType}
                          </p>
                        </div>
                        <div className="flex shrink-0 gap-2">
                          {supportsInlinePreview(content) && (
                            <Button asChild size="sm" variant="outline">
                              <a
                                href={academicSectionService.fileUrl(
                                  page.section.slug,
                                  page.folder.id,
                                  content.id,
                                )}
                                target="_blank"
                                rel="noreferrer"
                              >
                                Preview
                              </a>
                            </Button>
                          )}
                          <Button asChild size="sm" variant="outline">
                            <a
                              href={academicSectionService.fileUrl(
                                page.section.slug,
                                page.folder.id,
                                content.id,
                                true,
                              )}
                              download={content.file?.originalName}
                            >
                              <Download className="h-4 w-4" />
                              Download
                            </a>
                          </Button>
                        </div>
                      </div>
                    )}
                  </article>
                ))}
              </section>
            )}
          </>
        ) : (
          <p className="mt-8 rounded-md border border-border bg-card px-4 py-6 text-sm text-muted-foreground">
            Academic folder not found.
          </p>
        )}
      </div>
    </main>
  );
}
