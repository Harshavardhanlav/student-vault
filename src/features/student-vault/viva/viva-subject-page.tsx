import { Link } from "@tanstack/react-router";
import { ArrowLeft, BookOpen, LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { vivaService } from "../services/vivaService";
import { VIVA_SUBJECTS, type VivaQuestion } from "./types";

export function VivaSubjectPage({ subjectSlug }: { subjectSlug: string }) {
  const subject = VIVA_SUBJECTS.find(({ slug }) => slug === subjectSlug);
  const [questions, setQuestions] = useState<VivaQuestion[]>([]);
  const [loading, setLoading] = useState(Boolean(subject));
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (!subject) return;
    let active = true;
    setLoading(true);
    setError("");

    vivaService
      .list(subject.slug)
      .then(({ questions: result }) => {
        if (active) setQuestions(result);
      })
      .catch((cause) => {
        if (active) {
          setError(cause instanceof Error ? cause.message : "Could not load viva questions.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [subject, retryKey]);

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

        {subject ? (
          <>
            <header className="mt-7 border-b border-border pb-5">
              <p className="text-xs font-medium uppercase tracking-[0.12em] text-primary">
                Lab External Viva Questions
              </p>
              <h1 className="mt-2 text-2xl font-semibold sm:text-3xl">{subject.name}</h1>
            </header>

            {loading ? (
              <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
                <LoaderCircle className="h-4 w-4 animate-spin" />
                Loading viva questions...
              </div>
            ) : error ? (
              <div
                role="alert"
                className="mt-6 rounded-md border border-destructive/40 bg-card p-4"
              >
                <p className="text-sm">{error}</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  onClick={() => setRetryKey((key) => key + 1)}
                >
                  Try again
                </Button>
              </div>
            ) : questions.length === 0 ? (
              <p className="mt-8 rounded-md border border-border bg-card px-4 py-6 text-sm text-muted-foreground">
                No viva questions available yet.
              </p>
            ) : (
              <section
                aria-label={`${subject.name} questions and answers`}
                className="mt-6 space-y-3"
              >
                {questions.map((item, index) => (
                  <article
                    key={item.id}
                    className="rounded-md border border-border bg-card p-4 sm:p-5"
                  >
                    {item.experimentTitle &&
                      item.experimentTitle !== questions[index - 1]?.experimentTitle && (
                        <h2 className="mb-2 text-sm font-semibold text-primary">
                          {item.experimentTitle}
                        </h2>
                      )}
                    <h3 className="flex gap-3 text-sm font-semibold leading-6 text-primary">
                      <span className="shrink-0">Q{index + 1}.</span>
                      <span>{item.question}</span>
                    </h3>
                    <p className="mt-2 whitespace-pre-wrap pl-6 text-sm leading-6 text-foreground">
                      {item.answer}
                    </p>
                  </article>
                ))}
              </section>
            )}
          </>
        ) : (
          <section className="mt-8 rounded-md border border-border bg-card p-6">
            <BookOpen className="h-5 w-5 text-primary" />
            <h1 className="mt-3 text-lg font-semibold">Subject not found</h1>
          </section>
        )}
      </div>
    </main>
  );
}
