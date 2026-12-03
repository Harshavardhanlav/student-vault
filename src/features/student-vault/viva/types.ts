export const VIVA_SUBJECTS = [
  { slug: "flutter", name: "Flutter" },
  { slug: "adsa", name: "ADSA" },
  { slug: "dwdm", name: "DWDM" },
  { slug: "fsd", name: "FSD" },
] as const;

export type VivaSubjectSlug = (typeof VIVA_SUBJECTS)[number]["slug"];

export interface VivaQuestion {
  id: string;
  experimentTitle: string;
  question: string;
  answer: string;
  order: number;
  createdAt: string;
  updatedAt: string;
}
