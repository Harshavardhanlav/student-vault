export interface ParsedVivaQuestion {
  experimentTitle: string;
  question: string;
  answer: string;
  order: number;
  lineNumber: number;
}

export interface ParsedVivaExperiment {
  title: string;
  questions: ParsedVivaQuestion[];
}

export interface VivaImportWarning {
  lineNumber: number;
  message: string;
}

export interface VivaImportResult {
  experiments: ParsedVivaExperiment[];
  questions: ParsedVivaQuestion[];
  errors: string[];
  warnings: VivaImportWarning[];
}

export function normalizeQuestionKey(question: string) {
  return question.toLowerCase().replace(/\s+/g, " ").trim();
}

export function findDuplicateVivaQuestions(
  questions: ParsedVivaQuestion[],
  existingFolderQuestions: string[] = [],
): VivaImportWarning[] {
  const existingQuestionKeys = new Set(
    existingFolderQuestions.map((question) => normalizeQuestionKey(question)),
  );
  const firstSeenQuestionLines = new Map<string, number>();
  const warnings: VivaImportWarning[] = [];

  for (const question of questions) {
    const normalized = normalizeQuestionKey(question.question);
    if (!normalized) continue;

    const firstLine = firstSeenQuestionLines.get(normalized);
    if (existingQuestionKeys.has(normalized)) {
      warnings.push({
        lineNumber: question.lineNumber,
        message: `Line ${question.lineNumber}: duplicate question in this folder: "${question.question}".`,
      });
    } else if (firstLine !== undefined) {
      warnings.push({
        lineNumber: question.lineNumber,
        message: `Line ${question.lineNumber}: duplicate question in this import (first seen on line ${firstLine}): "${question.question}".`,
      });
    } else {
      firstSeenQuestionLines.set(normalized, question.lineNumber);
    }
  }

  return warnings;
}

export function skipDuplicateVivaQuestions(
  experiments: ParsedVivaExperiment[],
  existingFolderQuestions: string[],
) {
  const seenQuestionKeys = new Set(
    existingFolderQuestions.map((question) => normalizeQuestionKey(question)),
  );
  let questionCount = 0;
  let skippedCount = 0;
  const filteredExperiments = experiments
    .map((experiment) => ({
      ...experiment,
      questions: experiment.questions.filter((question) => {
        const key = normalizeQuestionKey(question.question);
        if (key && seenQuestionKeys.has(key)) {
          skippedCount += 1;
          return false;
        }
        if (key) seenQuestionKeys.add(key);
        questionCount += 1;
        return true;
      }),
    }))
    .filter((experiment) => experiment.questions.length > 0);

  return {
    experiments: filteredExperiments,
    questionCount,
    skippedCount,
  };
}

export function serializeVivaImport(experiments: ParsedVivaExperiment[]) {
  return experiments
    .map((experiment, experimentIndex) => {
      const questions = experiment.questions
        .map((question, questionIndex) =>
          [`Q${questionIndex + 1}. ${question.question}`, question.answer].join("\n"),
        )
        .join("\n\n");
      return [`Experiment ${experimentIndex + 1}: ${experiment.title}`, questions].join("\n\n");
    })
    .join("\n\n");
}

const EXPERIMENT_LINE = /^\s*Experiment\s+\d+\s*[:.-]\s*(.*?)\s*$/i;
const QUESTION_LINE = /^\s*Q\s*\d+\s*[.:]\s*(.*?)\s*$/i;
const NUMBERED_QUESTION_LINE = /^\s*\d+\.\s*(.*?)\s*$/;
const MALFORMED_QUESTION_PREFIX = /^\s*Q\s*(?:\d+\b|[.:])/i;
const MAX_IMPORT_TEXT_LENGTH = 300_000;

export function parseVivaImport(text: string): VivaImportResult {
  if (text.length > MAX_IMPORT_TEXT_LENGTH) {
    return {
      experiments: [],
      questions: [],
      errors: [`Import text cannot exceed ${MAX_IMPORT_TEXT_LENGTH} characters.`],
      warnings: [],
    };
  }

  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const experiments: ParsedVivaExperiment[] = [];
  const questions: ParsedVivaQuestion[] = [];
  const errors: string[] = [];
  let currentExperiment: ParsedVivaExperiment | null = null;
  let currentExperimentLine = 0;
  let currentQuestion: {
    question: string;
    answerLines: string[];
    lineNumber: number;
  } | null = null;

  function finishQuestion() {
    if (!currentQuestion) return;
    const answer = currentQuestion.answerLines.join("\n").trim();
    if (!answer) {
      errors.push(`Line ${currentQuestion.lineNumber}: answer is missing.`);
    }
    if (answer.length > 20000) {
      errors.push(`Line ${currentQuestion.lineNumber}: answer exceeds 20000 characters.`);
    }
    if (currentExperiment) {
      const parsedQuestion: ParsedVivaQuestion = {
        experimentTitle: currentExperiment.title,
        question: currentQuestion.question,
        answer,
        order: questions.length,
        lineNumber: currentQuestion.lineNumber,
      };
      currentExperiment.questions.push(parsedQuestion);
      questions.push(parsedQuestion);
    }
    currentQuestion = null;
  }

  function finishExperiment() {
    if (currentExperiment && currentExperiment.questions.length === 0) {
      errors.push(
        `Line ${currentExperimentLine}: experiment "${currentExperiment.title}" has no questions.`,
      );
    }
    currentExperiment = null;
    currentExperimentLine = 0;
  }

  for (const [index, rawLine] of lines.entries()) {
    const lineNumber = index + 1;
    const line = rawLine.trim();
    const experimentMatch = EXPERIMENT_LINE.exec(rawLine);
    if (experimentMatch) {
      finishQuestion();
      finishExperiment();
      const title = experimentMatch[1]?.trim() ?? "";
      if (!title) {
        errors.push(`Line ${lineNumber}: experiment title is missing.`);
        continue;
      }
      if (title.length > 200) {
        errors.push(`Line ${lineNumber}: experiment title exceeds 200 characters.`);
        continue;
      }
      currentExperiment = { title, questions: [] };
      currentExperimentLine = lineNumber;
      experiments.push(currentExperiment);
      continue;
    }

    if (/^\s*Experiment\b/i.test(rawLine)) {
      finishQuestion();
      finishExperiment();
      errors.push(
        `Line ${lineNumber}: invalid experiment heading; use "Experiment number: Title", "Experiment number - Title", or "Experiment number. Title".`,
      );
      continue;
    }

    const questionMatch = QUESTION_LINE.exec(rawLine);
    const numberedMatch = NUMBERED_QUESTION_LINE.exec(rawLine);
    const numberedQuestion =
      numberedMatch && (/\?\s*$/.test(numberedMatch[1] ?? "") || currentQuestion === null);
    if (questionMatch || numberedQuestion) {
      finishQuestion();
      if (!currentExperiment) {
        errors.push(`Line ${lineNumber}: question appears before a valid experiment heading.`);
        continue;
      }
      const question = (questionMatch?.[1] ?? numberedMatch?.[1] ?? "").trim();
      if (!question) errors.push(`Line ${lineNumber}: question text is missing.`);
      if (question.length > 500) {
        errors.push(`Line ${lineNumber}: question exceeds 500 characters.`);
      }
      currentQuestion = { question, answerLines: [], lineNumber };
      continue;
    }

    if (MALFORMED_QUESTION_PREFIX.test(rawLine)) {
      finishQuestion();
      errors.push(
        `Line ${lineNumber}: invalid question heading; use "Qnumber. Question", "Qnumber: Question", or "number. Question?".`,
      );
      continue;
    }

    if (!line) continue;

    if (currentQuestion) {
      currentQuestion.answerLines.push(rawLine.replace(/[ \t]+$/, ""));
    } else if (currentExperiment) {
      errors.push(
        `Line ${lineNumber}: text appears before a question and cannot be assigned as an answer.`,
      );
    } else {
      errors.push(`Line ${lineNumber}: text is outside an experiment or question answer.`);
    }
  }

  finishQuestion();
  finishExperiment();

  if (experiments.length === 0 && errors.length === 0) {
    errors.push("Line 1: no experiment heading found.");
  }
  if (questions.length > 500) {
    errors.push(`Line ${questions[500]?.lineNumber ?? 1}: import is limited to 500 questions.`);
  }

  return {
    experiments,
    questions,
    errors: [...new Set(errors)],
    warnings: findDuplicateVivaQuestions(questions),
  };
}
