import { describe, expect, it } from "vitest";

import { parseVivaImport } from "./vivaImport";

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
      result.questions.map(({ experimentTitle, order, question, answer }) => ({
        experimentTitle,
        order,
        question,
        answer,
      })),
    ).toEqual([
      {
        experimentTitle: "First experiment",
        order: 0,
        question: "First question?",
        answer: "First answer.\nContinued answer.",
      },
      {
        experimentTitle: "First experiment",
        order: 1,
        question: "Second question?",
        answer: "Second answer.",
      },
      {
        experimentTitle: "Second experiment",
        order: 2,
        question: "Third question?",
        answer: "Third answer.",
      },
    ]);
  });

  it("reports missing titles, questions, answers, and invalid formats", () => {
    const result = parseVivaImport(
      ["Experiment 1:", "Q1.", "Experiment two: Invalid heading", "Unexpected text"].join("\n"),
    );

    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining("experiment title is missing"),
        expect.stringContaining("question text is missing"),
        expect.stringContaining("answer is missing"),
        expect.stringContaining('use "Experiment number: Title"'),
        expect.stringContaining("expected an experiment heading or a question"),
      ]),
    );
  });

  it("rejects duplicate questions within an import", () => {
    const result = parseVivaImport(
      [
        "Experiment 1: First",
        "Q1. Same question?",
        "First answer.",
        "Q2.  Same   question?",
        "Second answer.",
      ].join("\n"),
    );

    expect(result.errors).toContain('Duplicate question found: "Same   question?".');
  });

  it("rejects text above the supported request size", () => {
    const result = parseVivaImport("x".repeat(300_001));

    expect(result.errors).toEqual(["Import text cannot exceed 300000 characters."]);
  });
});
