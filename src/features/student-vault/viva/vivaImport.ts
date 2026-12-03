export interface ParsedVivaQuestion {
  experimentTitle: string;
  question: string;
  answer: string;
  order: number;
}

export interface ParsedVivaExperiment {
  title: string;
  questions: ParsedVivaQuestion[];
}

export interface VivaImportResult {
  experiments: ParsedVivaExperiment[];
  questions: ParsedVivaQuestion[];
  errors: string[];
}

const EXPERIMENT_LINE = /^\s*Experiment\s+\d+\s*:\s*(.*?)\s*$/i;
const QUESTION_LINE = /^\s*Q\d+\.\s*(.*?)\s*$/i;
const MAX_IMPORT_TEXT_LENGTH = 300_000;

export function parseVivaImport(text: string): VivaImportResult {
  if (text.length > MAX_IMPORT_TEXT_LENGTH) {
    return {
      experiments: [],
      questions: [],
      errors: [`Import text cannot exceed ${MAX_IMPORT_TEXT_LENGTH} characters.`],
    };
  }

  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const experiments: ParsedVivaExperiment[] = [];
  const questions: ParsedVivaQuestion[] = [];
  const errors: string[] = [];
  let currentExperiment: ParsedVivaExperiment | null = null;
  let currentQuestion: { question: string; answerLines: string[]; line: number } | null = null;

  function finishQuestion() {
    if (!currentQuestion) return;
    const answer = currentQuestion.answerLines.join("\n").trim();
    if (!answer) {
      errors.push(`Line ${currentQuestion.line}: answer is missing.`);
    }
    if (answer.length > 20000) {
      errors.push(`Line ${currentQuestion.line}: answer exceeds 20000 characters.`);
    }
    if (currentExperiment) {
      const parsedQuestion: ParsedVivaQuestion = {
        experimentTitle: currentExperiment.title,
        question: currentQuestion.question,
        answer,
        order: questions.length,
      };
      currentExperiment.questions.push(parsedQuestion);
      questions.push(parsedQuestion);
    }
    currentQuestion = null;
  }

  for (const [index, line] of lines.entries()) {
    const lineNumber = index + 1;
    const experimentMatch = EXPERIMENT_LINE.exec(line);
    if (experimentMatch) {
      finishQuestion();
      if (currentExperiment && currentExperiment.questions.length === 0) {
        errors.push(
          `Line ${lineNumber}: experiment "${currentExperiment.title}" has no questions.`,
        );
      }
      const title = experimentMatch[1]?.trim() ?? "";
      if (!title) errors.push(`Line ${lineNumber}: experiment title is missing.`);
      if (title.length > 200)
        errors.push(`Line ${lineNumber}: experiment title exceeds 200 characters.`);
      currentExperiment = { title, questions: [] };
      experiments.push(currentExperiment);
      continue;
    }

    if (/^\s*Experiment\b/i.test(line)) {
      finishQuestion();
      errors.push(`Line ${lineNumber}: use "Experiment number: Title" for experiment headings.`);
      currentExperiment = null;
      continue;
    }

    const questionMatch = QUESTION_LINE.exec(line);
    if (questionMatch) {
      finishQuestion();
      if (!currentExperiment) {
        errors.push(`Line ${lineNumber}: question is not under a valid experiment heading.`);
        continue;
      }
      const question = questionMatch[1]?.trim() ?? "";
      if (!question) errors.push(`Line ${lineNumber}: question text is missing.`);
      if (question.length > 500)
        errors.push(`Line ${lineNumber}: question exceeds 500 characters.`);
      currentQuestion = { question, answerLines: [], line: lineNumber };
      continue;
    }

    if (/^\s*Q\d*\b/i.test(line)) {
      finishQuestion();
      errors.push(`Line ${lineNumber}: questions must start with "Qnumber. Question text".`);
      continue;
    }

    if (!line.trim()) {
      if (currentQuestion) currentQuestion.answerLines.push("");
      continue;
    }

    if (currentQuestion) {
      currentQuestion.answerLines.push(line);
    } else {
      errors.push(
        `Line ${lineNumber}: expected an experiment heading or a question with its answer.`,
      );
    }
  }

  finishQuestion();
  if (currentExperiment && currentExperiment.questions.length === 0) {
    errors.push(`Experiment "${currentExperiment.title}" has no questions.`);
  }
  if (experiments.length === 0 && !errors.length) {
    errors.push('No experiments found. Add an "Experiment number: Title" heading.');
  }
  if (questions.length > 500) errors.push("Import is limited to 500 questions at a time.");

  const seenQuestions = new Set<string>();
  for (const question of questions) {
    const normalized = question.question.toLowerCase().replace(/\s+/g, " ").trim();
    if (!normalized) continue;
    if (seenQuestions.has(normalized)) {
      errors.push(`Duplicate question found: "${question.question}".`);
    }
    seenQuestions.add(normalized);
  }

  return { experiments, questions, errors: [...new Set(errors)] };
}
