import {
  ArrowDown,
  ArrowUp,
  FileUp,
  LoaderCircle,
  Pencil,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { vivaService } from "../services/vivaService";
import { VIVA_SUBJECTS, type VivaQuestion, type VivaSubjectSlug } from "./types";
import { parseVivaImport } from "./vivaImport";

export function VivaAdminManager({ onSessionExpired }: { onSessionExpired: () => void }) {
  const [subject, setSubject] = useState<VivaSubjectSlug>("flutter");
  const [questions, setQuestions] = useState<VivaQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [questionText, setQuestionText] = useState("");
  const [answerText, setAnswerText] = useState("");
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkSubject, setBulkSubject] = useState<VivaSubjectSlug>("flutter");
  const [bulkText, setBulkText] = useState("");
  const [bulkSaving, setBulkSaving] = useState(false);
  const [bulkError, setBulkError] = useState("");
  const parsedImport = useMemo(() => parseVivaImport(bulkText), [bulkText]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setNotice("");
    setEditingId(null);
    setQuestionText("");
    setAnswerText("");

    vivaService
      .list(subject)
      .then(({ questions: result }) => {
        if (active) setQuestions(result);
      })
      .catch((cause) => {
        if (active) {
          setQuestions([]);
          setError(cause instanceof Error ? cause.message : "Could not load viva questions.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [subject]);

  async function refreshQuestions() {
    const result = await vivaService.list(subject);
    setQuestions(result.questions);
  }

  function requestError(cause: unknown, fallback: string) {
    const message = cause instanceof Error ? cause.message : fallback;
    if (/401|authentication|required|expired/i.test(message)) {
      onSessionExpired();
      return "Your admin session has expired. Please sign in again.";
    }
    return message;
  }

  async function retryLoading() {
    setLoading(true);
    setError("");
    try {
      await refreshQuestions();
    } catch (cause) {
      setError(requestError(cause, "Could not reload viva questions."));
    } finally {
      setLoading(false);
    }
  }

  async function submitQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const data = { question: questionText.trim(), answer: answerText.trim() };
      if (editingId) await vivaService.update(subject, editingId, data);
      else await vivaService.create(subject, data);
      await refreshQuestions();
      setEditingId(null);
      setQuestionText("");
      setAnswerText("");
      setNotice(editingId ? "Question updated." : "Question added.");
    } catch (cause) {
      setError(requestError(cause, "Could not save the question."));
    } finally {
      setSaving(false);
    }
  }

  function startEditing(question: VivaQuestion) {
    setEditingId(question.id);
    setQuestionText(question.question);
    setAnswerText(question.answer);
    setError("");
    setNotice("");
  }

  function cancelEditing() {
    setEditingId(null);
    setQuestionText("");
    setAnswerText("");
  }

  async function deleteQuestion(question: VivaQuestion) {
    if (!window.confirm(`Delete "${question.question}"?`)) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await vivaService.remove(subject, question.id);
      setQuestions((current) => current.filter((item) => item.id !== question.id));
      if (editingId === question.id) cancelEditing();
      setNotice("Question deleted.");
    } catch (cause) {
      setError(requestError(cause, "Could not delete the question."));
    } finally {
      setSaving(false);
    }
  }

  async function moveQuestion(index: number, offset: -1 | 1) {
    const targetIndex = index + offset;
    if (targetIndex < 0 || targetIndex >= questions.length) return;
    const reordered = [...questions];
    const currentQuestion = reordered[index];
    const adjacentQuestion = reordered[targetIndex];
    if (!currentQuestion || !adjacentQuestion) return;
    reordered[index] = adjacentQuestion;
    reordered[targetIndex] = currentQuestion;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const result = await vivaService.reorder(
        subject,
        reordered.map((question) => question.id),
      );
      setQuestions(result.questions);
      setNotice("Question order saved.");
    } catch (cause) {
      setError(requestError(cause, "Could not reorder questions."));
      try {
        await refreshQuestions();
      } catch (reloadCause) {
        setError(
          (message) =>
            `${message} ${requestError(reloadCause, "The saved order could not be reloaded.")}`,
        );
      }
    } finally {
      setSaving(false);
    }
  }

  async function submitBulkImport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (parsedImport.errors.length || parsedImport.questions.length === 0) return;

    setBulkSaving(true);
    setBulkError("");
    setError("");
    setNotice("");
    try {
      const current = await vivaService.list(bulkSubject);
      const replace = current.questions.length > 0;
      if (
        replace &&
        !window.confirm(
          `${bulkSubject.toUpperCase()} already has ${current.questions.length} question(s). Replace all existing questions with this import?`,
        )
      ) {
        return;
      }

      const result = await vivaService.bulkImport(bulkSubject, {
        replace,
        questions: parsedImport.questions.map(({ experimentTitle, question, answer }) => ({
          experimentTitle,
          question,
          answer,
        })),
      });

      setBulkOpen(false);
      setBulkText("");
      if (bulkSubject !== subject) {
        setQuestions(result.questions);
        setSubject(bulkSubject);
        setNotice(
          `Imported ${result.questions.length} question(s) for ${bulkSubject.toUpperCase()}.`,
        );
        return;
      }
      try {
        const refreshed = await vivaService.list(bulkSubject);
        setQuestions(refreshed.questions);
        setNotice(
          `Imported ${result.questions.length} question(s) for ${bulkSubject.toUpperCase()}.`,
        );
      } catch (cause) {
        setError(
          `Import succeeded, but the refreshed questions could not be loaded: ${requestError(
            cause,
            "Could not reload viva questions.",
          )}`,
        );
      }
    } catch (cause) {
      setBulkError(requestError(cause, "Could not import viva questions."));
    } finally {
      setBulkSaving(false);
    }
  }

  const activeSubject = VIVA_SUBJECTS.find((item) => item.slug === subject);

  return (
    <section className="space-y-4 rounded-lg border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.12em] text-primary">
            Viva question management
          </p>
          <h3 className="mt-1 text-lg font-semibold">Lab External Viva Questions</h3>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Select value={subject} onValueChange={(value) => setSubject(value as VivaSubjectSlug)}>
            <SelectTrigger
              aria-label="Select viva subject"
              className="h-9 w-full border-border bg-background sm:w-44"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {VIVA_SUBJECTS.map((item) => (
                <SelectItem key={item.slug} value={item.slug}>
                  {item.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            size="sm"
            className="h-9"
            onClick={() => {
              setBulkSubject(subject);
              setBulkText("");
              setBulkError("");
              setBulkOpen(true);
            }}
          >
            <FileUp className="h-4 w-4" />
            Bulk Import
          </Button>
        </div>
      </div>

      <form
        onSubmit={submitQuestion}
        className="space-y-3 rounded-md border border-border bg-background p-3 sm:p-4"
      >
        <h4 className="text-sm font-medium">
          {editingId
            ? `Edit ${activeSubject?.name} question`
            : `Add ${activeSubject?.name} question`}
        </h4>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium">Question</span>
          <textarea
            required
            maxLength={500}
            rows={2}
            value={questionText}
            onChange={(event) => setQuestionText(event.target.value)}
            className="w-full resize-y rounded-md border border-border bg-card px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium">Answer</span>
          <textarea
            required
            maxLength={20000}
            rows={5}
            value={answerText}
            onChange={(event) => setAnswerText(event.target.value)}
            className="w-full resize-y rounded-md border border-border bg-card px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="sm" disabled={saving}>
            {saving ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : editingId ? (
              <Save className="h-4 w-4" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            {editingId ? "Save changes" : "Add question"}
          </Button>
          {editingId && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={saving}
              onClick={cancelEditing}
            >
              <X className="h-4 w-4" />
              Cancel
            </Button>
          )}
        </div>
      </form>

      {error && (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-background p-3 text-sm"
        >
          {error}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="ml-2"
            onClick={() => void retryLoading()}
          >
            Retry
          </Button>
        </div>
      )}
      {notice && (
        <p role="status" className="text-sm text-primary">
          {notice}
        </p>
      )}

      {loading ? (
        <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
          <LoaderCircle className="h-4 w-4 animate-spin" />
          Loading {activeSubject?.name} questions...
        </div>
      ) : questions.length === 0 ? (
        <p className="rounded-md border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          No viva questions available yet.
        </p>
      ) : (
        <ol className="space-y-2">
          {questions.map((question, index) => (
            <li
              key={question.id}
              className="flex gap-2 rounded-md border border-border bg-background p-3"
            >
              <div className="min-w-0 flex-1">
                {question.experimentTitle && (
                  <p className="mb-1 text-xs font-medium text-primary">
                    {question.experimentTitle}
                  </p>
                )}
                <p className="text-sm font-medium">
                  {index + 1}. {question.question}
                </p>
                <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-xs leading-5 text-muted-foreground">
                  {question.answer}
                </p>
              </div>
              <div className="flex shrink-0 flex-col gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label={`Move question ${index + 1} up`}
                  disabled={saving || index === 0}
                  onClick={() => void moveQuestion(index, -1)}
                >
                  <ArrowUp className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label={`Move question ${index + 1} down`}
                  disabled={saving || index === questions.length - 1}
                  onClick={() => void moveQuestion(index, 1)}
                >
                  <ArrowDown className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label={`Edit question ${index + 1}`}
                  disabled={saving}
                  onClick={() => startEditing(question)}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-destructive hover:text-destructive"
                  aria-label={`Delete question ${index + 1}`}
                  disabled={saving}
                  onClick={() => void deleteQuestion(question)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </li>
          ))}
        </ol>
      )}

      <Dialog
        open={bulkOpen}
        onOpenChange={(open) => {
          if (!bulkSaving) setBulkOpen(open);
        }}
      >
        <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto border-border bg-card text-foreground">
          <DialogHeader>
            <DialogTitle>Bulk import viva questions</DialogTitle>
            <DialogDescription>
              Paste experiment headings, questions, and their answers. Review the parsed preview
              before importing.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={submitBulkImport} className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium">Subject</span>
              <Select
                value={bulkSubject}
                onValueChange={(value) => setBulkSubject(value as VivaSubjectSlug)}
              >
                <SelectTrigger
                  aria-label="Select import subject"
                  className="border-border bg-background"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {VIVA_SUBJECTS.map((item) => (
                    <SelectItem key={item.slug} value={item.slug}>
                      {item.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium">Experiments, questions, and answers</span>
              <textarea
                required
                maxLength={300_000}
                rows={12}
                value={bulkText}
                onChange={(event) => {
                  setBulkText(event.target.value);
                  setBulkError("");
                }}
                placeholder={
                  "Experiment 1: Experiment Title\n\nQ1. Question text?\nAnswer text.\n\nQ2. Question text?\nAnswer text.\n\nExperiment 2: Experiment Title\n\nQ1. Question text?\nAnswer text."
                }
                className="w-full resize-y rounded-md border border-border bg-background px-3 py-2 text-sm leading-6 outline-none focus-visible:ring-2 focus-visible:ring-primary"
              />
            </label>

            {parsedImport.errors.length > 0 && bulkText.trim() && (
              <div
                role="alert"
                className="rounded-md border border-destructive/40 bg-background p-3 text-sm"
              >
                <p className="font-medium">Fix these format issues before importing:</p>
                <ul className="mt-2 list-inside list-disc space-y-1 text-muted-foreground">
                  {parsedImport.errors.map((message, index) => (
                    <li key={`${index}-${message}`}>{message}</li>
                  ))}
                </ul>
              </div>
            )}

            {parsedImport.experiments.length > 0 && (
              <section className="space-y-2 rounded-md border border-border bg-background p-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h4 className="text-sm font-semibold">Import preview</h4>
                  <p className="text-xs text-muted-foreground">
                    {parsedImport.experiments.length} experiment(s), {parsedImport.questions.length}{" "}
                    question(s)
                  </p>
                </div>
                <div className="max-h-64 space-y-3 overflow-y-auto pr-1">
                  {parsedImport.experiments.map((experiment, experimentIndex) => (
                    <div
                      key={`${experimentIndex}-${experiment.title}`}
                      className="rounded-md border border-border p-3"
                    >
                      <h5 className="text-sm font-semibold text-primary">
                        {experiment.title || "Untitled experiment"}
                      </h5>
                      <ol className="mt-2 space-y-2">
                        {experiment.questions.map((question, questionIndex) => (
                          <li
                            key={`${question.order}-${question.question}`}
                            className="border-l-2 border-primary/40 pl-3"
                          >
                            <p className="text-sm font-medium">
                              {questionIndex + 1}. {question.question || "Missing question"}
                            </p>
                            <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-foreground">
                              {question.answer || "Missing answer"}
                            </p>
                          </li>
                        ))}
                      </ol>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {bulkError && (
              <p role="alert" className="rounded-md border border-destructive/40 p-3 text-sm">
                {bulkError}
              </p>
            )}

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                disabled={bulkSaving}
                onClick={() => setBulkOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  bulkSaving ||
                  !bulkText.trim() ||
                  parsedImport.errors.length > 0 ||
                  parsedImport.questions.length === 0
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
