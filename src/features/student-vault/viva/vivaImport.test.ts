import { describe, expect, it } from "vitest";

import {
  findDuplicateVivaQuestions,
  parseVivaImport,
  skipDuplicateVivaQuestions,
  serializeVivaImport,
} from "./vivaImport";

describe("parseVivaImport", () => {
  it("parses ordered experiments with multiline answers", () => {
    const result = parseVivaImport(
      [
        "Experiment 1: First experiment",
        "",
        "Q1. First question?",
        "First answer.",
        "Continued answer.",
        "",
        "Q2. Second question?",
        "Second answer.",
        "",
        "Experiment 2: Second experiment",
        "Q1. Third question?",
        "Third answer.",
      ].join("\n"),
    );

    expect(result.errors).toEqual([]);
    expect(result.experiments.map(({ title }) => title)).toEqual([
      "First experiment",
      "Second experiment",
    ]);
    expect(
      result.questions.map(({ experimentTitle, order, question, answer, lineNumber }) => ({
        experimentTitle,
        order,
        question,
        answer,
        lineNumber,
      })),
    ).toEqual([
      {
        experimentTitle: "First experiment",
        order: 0,
        lineNumber: 3,
        question: "First question?",
        answer: "First answer.\nContinued answer.",
      },
      {
        experimentTitle: "First experiment",
        order: 1,
        lineNumber: 7,
        question: "Second question?",
        answer: "Second answer.",
      },
      {
        experimentTitle: "Second experiment",
        order: 2,
        lineNumber: 11,
        question: "Third question?",
        answer: "Third answer.",
      },
    ]);
  });

  it("serializes the parsed structure for a dynamic text block without losing line breaks", () => {
    const parsed = parseVivaImport(
      ["Experiment 1: Setup", "Q1. What is step one?", "First line.", "Second line."].join("\n"),
    );

    expect(serializeVivaImport(parsed.experiments)).toBe(
      "Experiment 1: Setup\n\nQ1. What is step one?\nFirst line.\nSecond line.",
    );
  });

  it("reports missing titles, questions, answers, and invalid formats", () => {
    const result = parseVivaImport(
      [
        "Experiment 1: Valid heading",
        "Q1.",
        "Experiment 2:",
        "Experiment two: Invalid heading",
        "Unexpected text",
      ].join("\n"),
    );

    expect(result.errors).toEqual(
      expect.arrayContaining([
        "Line 2: question text is missing.",
        "Line 2: answer is missing.",
        "Line 3: experiment title is missing.",
        expect.stringContaining(
          'Line 4: invalid experiment heading; use "Experiment number: Title"',
        ),
        "Line 5: text is outside an experiment or question answer.",
      ]),
    );
  });

  it("reports duplicate questions as warnings without invalidating the import", () => {
    const result = parseVivaImport(
      [
        "Experiment 1: First",
        "Q1. Same question?",
        "First answer.",
        "Q2.  Same   question?",
        "Second answer.",
      ].join("\n"),
    );

    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([
      {
        lineNumber: 4,
        message:
          'Line 4: duplicate question in this import (first seen on line 2): "Same   question?".',
      },
    ]);
  });

  it("checks duplicate questions only against the supplied destination folder", () => {
    const questions = parseVivaImport(
      ["Experiment 1: Database", "Q1. What is MongoDB?", "A document database."].join("\n"),
    ).questions;

    expect(findDuplicateVivaQuestions(questions, ["What is MongoDB?"])).toEqual([
      {
        lineNumber: 2,
        message: 'Line 2: duplicate question in this folder: "What is MongoDB?".',
      },
    ]);
    expect(findDuplicateVivaQuestions(questions, ["What is useState()?"])).toEqual([]);
  });

  it("skips existing and repeated questions only when preparing the skip-duplicates choice", () => {
    const parsed = parseVivaImport(
      [
        "Experiment 1: Database",
        "Q1. What is MongoDB?",
        "A document database.",
        "Q2: What is MongoDB?",
        "A repeated question.",
        "Q3. What is a collection?",
        "A group of documents.",
        "Experiment 2: Frontend",
        "1. What is a component?",
        "A reusable UI element.",
      ].join("\n"),
    );
    const plan = skipDuplicateVivaQuestions(parsed.experiments, ["What is MongoDB?"]);

    expect(plan.questionCount).toBe(2);
    expect(plan.skippedCount).toBe(2);
    expect(plan.experiments.map(({ title, questions }) => [title, questions.length])).toEqual([
      ["Database", 1],
      ["Frontend", 1],
    ]);
  });

  it("parses all 12 FSD-style experiments, heading variants, question formats, and multiline answers", () => {
    const duplicateQuestions = new Map([
      ["1:1", "What is a single-page application?"],
      ["5:2", "What is a single-page application?"],
      ["2:1", "What is useState()?"],
      ["6:2", "What is useState()?"],
      ["3:1", "What is MongoDB?"],
      ["7:2", "What is MongoDB?"],
    ]);
    const blocks: string[] = [];

    for (let experiment = 1; experiment <= 12; experiment += 1) {
      const heading = ["colon", "hyphen", "period"][(experiment - 1) % 3];
      const title = `FSD experiment ${experiment}`;
      blocks.push(
        heading === "colon"
          ? `Experiment ${experiment}: ${title}`
          : heading === "hyphen"
            ? `Experiment ${experiment} - ${title}`
            : `Experiment ${experiment}. ${title}`,
      );

      for (let questionNumber = 1; questionNumber <= 2; questionNumber += 1) {
        const duplicate = duplicateQuestions.get(`${experiment}:${questionNumber}`);
        const question =
          duplicate ?? `What does FSD experiment ${experiment} question ${questionNumber} cover?`;
        const marker = (experiment + questionNumber) % 3;
        const numberedQuestion =
          marker === 0
            ? `Q${questionNumber}. ${question}`
            : marker === 1
              ? `Q${questionNumber}: ${question}`
              : `${questionNumber}. ${question}`;
        blocks.push(
          numberedQuestion,
          `Answer for experiment ${experiment}, question ${questionNumber}.`,
          "",
          "This second answer line is preserved.",
        );
      }
      blocks.push("");
    }

    const result = parseVivaImport(blocks.join("\n"));

    expect(result.errors).toEqual([]);
    expect(result.experiments).toHaveLength(12);
    expect(result.questions).toHaveLength(24);
    expect(result.questions.every(({ answer }) => answer.includes("\n"))).toBe(true);
    expect(result.warnings).toHaveLength(3);
    expect(result.questions[0]?.experimentTitle).toBe("FSD experiment 1");
    expect(result.questions[23]?.experimentTitle).toBe("FSD experiment 12");
  });

  it("supports colon questions, numbered questions, and ignores blank answer lines", () => {
    const result = parseVivaImport(
      [
        "  Experiment 1 :   Whitespace test   ",
        "  Q1 : First question?  ",
        "First answer line. ",
        "",
        "Second answer line. ",
        "2. Second question?",
        "Second answer.",
      ].join("\n"),
    );

    expect(result.errors).toEqual([]);
    expect(result.questions.map(({ question, answer }) => ({ question, answer }))).toEqual([
      {
        question: "First question?",
        answer: "First answer line.\nSecond answer line.",
      },
      { question: "Second question?", answer: "Second answer." },
    ]);
  });

  it("rejects text above the supported request size", () => {
    const result = parseVivaImport("x".repeat(300_001));

    expect(result.errors).toEqual(["Import text cannot exceed 300000 characters."]);
    expect(result.warnings).toEqual([]);
  });
});
