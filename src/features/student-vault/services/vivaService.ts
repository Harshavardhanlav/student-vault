import { apiRequest } from "@/lib/api";
import type { VivaQuestion, VivaSubjectSlug } from "../viva/types";

type QuestionList = { subject: VivaSubjectSlug; questions: VivaQuestion[] };
type BulkImportResponse = { subject: VivaSubjectSlug; questions: VivaQuestion[] };
type BulkImportData = {
  replace: boolean;
  questions: Array<Pick<VivaQuestion, "experimentTitle" | "question" | "answer">>;
};

export const vivaService = {
  list: (subject: VivaSubjectSlug) => apiRequest<QuestionList>(`/api/viva/${subject}`),

  create: (subject: VivaSubjectSlug, data: Pick<VivaQuestion, "question" | "answer">) =>
    apiRequest<{ question: VivaQuestion }>(`/api/admin/viva/${subject}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),

  update: (
    subject: VivaSubjectSlug,
    questionId: string,
    data: Partial<Pick<VivaQuestion, "question" | "answer">>,
  ) =>
    apiRequest<{ question: VivaQuestion }>(`/api/admin/viva/${subject}/${questionId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),

  remove: (subject: VivaSubjectSlug, questionId: string) =>
    apiRequest<{ success: boolean }>(`/api/admin/viva/${subject}/${questionId}`, {
      method: "DELETE",
    }),

  reorder: (subject: VivaSubjectSlug, questionIds: string[]) =>
    apiRequest<{ questions: VivaQuestion[] }>(`/api/admin/viva/${subject}/reorder`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionIds }),
    }),

  bulkImport: (subject: VivaSubjectSlug, data: BulkImportData) =>
    apiRequest<BulkImportResponse>(`/api/admin/viva/${subject}/bulk`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
};
