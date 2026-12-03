import express from "express";
import { z } from "zod";
import mongoose from "mongoose";
import VivaQuestion from "../models/VivaQuestion.js";
import { requireAdmin } from "../middleware/adminAuth.js";
import { isVivaSubject } from "../utils/vivaSubjects.js";

const router = express.Router();
const questionSchema = z
  .object({
    experimentTitle: z.string().trim().max(200).optional(),
    question: z.string().trim().min(1).max(500),
    answer: z.string().trim().min(1).max(20000),
  })
  .strict();
const bulkQuestionSchema = z
  .object({
    replace: z.boolean(),
    questions: z
      .array(
        z
          .object({
            experimentTitle: z.string().trim().min(1).max(200),
            question: z.string().trim().min(1).max(500),
            answer: z.string().trim().min(1).max(20000),
          })
          .strict(),
      )
      .min(1)
      .max(500),
  })
  .strict();
const editQuestionSchema = questionSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, "Provide a question or answer to update");
const reorderSchema = z
  .object({
    questionIds: z.array(z.string().regex(/^[a-f\d]{24}$/i)),
  })
  .strict();

router.use(requireAdmin);

router.post("/:subject/bulk", async (req, res, next) => {
  try {
    if (!isVivaSubject(req.params.subject)) {
      return res.status(404).json({ message: "Viva subject not found" });
    }
    const data = bulkQuestionSchema.parse(req.body);
    const normalizedQuestions = data.questions.map(({ question }) =>
      question.toLowerCase().replace(/\s+/g, " ").trim(),
    );
    if (new Set(normalizedQuestions).size !== normalizedQuestions.length) {
      return res.status(400).json({ message: "The import contains duplicate questions." });
    }
    const contentLength = data.questions.reduce(
      (total, question) =>
        total + question.experimentTitle.length + question.question.length + question.answer.length,
      0,
    );
    if (contentLength > 400_000) {
      return res
        .status(400)
        .json({ message: "The import content exceeds the supported request size." });
    }

    const existingCount = await VivaQuestion.countDocuments({ subject: req.params.subject });
    if (existingCount > 0 && !data.replace) {
      return res.status(409).json({
        message: "This subject already has questions. Confirm replacement before importing.",
      });
    }

    const documents = data.questions.map((question, order) => ({
      ...question,
      subject: req.params.subject,
      order,
    }));
    let importedQuestions;

    if (data.replace) {
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          await VivaQuestion.deleteMany({ subject: req.params.subject }, { session });
          importedQuestions = await VivaQuestion.insertMany(documents, { session, ordered: true });
        });
      } finally {
        await session.endSession();
      }
    } else {
      importedQuestions = await VivaQuestion.insertMany(documents, { ordered: true });
    }

    res.status(201).json({
      subject: req.params.subject,
      questions: importedQuestions.map((question) => ({
        id: String(question._id),
        subject: question.subject,
        experimentTitle: question.experimentTitle ?? "",
        question: question.question,
        answer: question.answer,
        order: question.order,
        createdAt: question.createdAt,
        updatedAt: question.updatedAt,
      })),
    });
  } catch (error) {
    if (error.name === "ZodError") {
      return res.status(400).json({
        message:
          "Each import item needs an experiment title, question, and answer within the allowed lengths.",
      });
    }
    next(error);
  }
});

router.post("/:subject", async (req, res, next) => {
  try {
    if (!isVivaSubject(req.params.subject)) {
      return res.status(404).json({ message: "Viva subject not found" });
    }
    const data = questionSchema.parse(req.body);
    const lastQuestion = await VivaQuestion.findOne({ subject: req.params.subject })
      .sort({ order: -1 })
      .select("order")
      .lean();
    const question = await VivaQuestion.create({
      ...data,
      subject: req.params.subject,
      order: (lastQuestion?.order ?? -1) + 1,
    });
    res.status(201).json({ question });
  } catch (error) {
    if (error.name === "ZodError") {
      return res.status(400).json({
        message: "Question and answer are required and must be within the allowed length.",
      });
    }
    next(error);
  }
});

router.patch("/:subject/reorder", async (req, res, next) => {
  try {
    if (!isVivaSubject(req.params.subject)) {
      return res.status(404).json({ message: "Viva subject not found" });
    }
    const { questionIds } = reorderSchema.parse(req.body);
    const currentQuestions = await VivaQuestion.find({ subject: req.params.subject })
      .select("_id")
      .lean();
    const currentIds = new Set(currentQuestions.map((question) => String(question._id)));
    if (
      questionIds.length !== currentIds.size ||
      new Set(questionIds).size !== questionIds.length ||
      questionIds.some((id) => !currentIds.has(id))
    ) {
      return res
        .status(400)
        .json({ message: "Provide every question for this subject exactly once." });
    }
    if (questionIds.length) {
      const updatedAt = new Date();
      await VivaQuestion.bulkWrite(
        questionIds.map((id, order) => ({
          updateOne: {
            filter: { _id: new mongoose.Types.ObjectId(id), subject: req.params.subject },
            update: { $set: { order, updatedAt } },
          },
        })),
      );
    }
    const questions = await VivaQuestion.find({ subject: req.params.subject })
      .sort({ order: 1, _id: 1 })
      .select("experimentTitle question answer order createdAt updatedAt")
      .lean();
    res.json({
      questions: questions.map((question) => ({
        id: String(question._id),
        question: question.question,
        experimentTitle: question.experimentTitle ?? "",
        answer: question.answer,
        order: question.order,
        createdAt: question.createdAt,
        updatedAt: question.updatedAt,
      })),
    });
  } catch (error) {
    if (error.name === "ZodError") {
      return res.status(400).json({ message: "Invalid question order." });
    }
    next(error);
  }
});

router.patch("/:subject/:questionId", async (req, res, next) => {
  try {
    if (!isVivaSubject(req.params.subject)) {
      return res.status(404).json({ message: "Viva subject not found" });
    }
    if (!/^[a-f\d]{24}$/i.test(req.params.questionId)) {
      return res.status(400).json({ message: "Invalid question ID" });
    }
    const data = editQuestionSchema.parse(req.body);
    const question = await VivaQuestion.findOneAndUpdate(
      { _id: req.params.questionId, subject: req.params.subject },
      { $set: data },
      { new: true, runValidators: true },
    );
    if (!question) return res.status(404).json({ message: "Viva question not found" });
    res.json({ question });
  } catch (error) {
    if (error.name === "ZodError") {
      return res
        .status(400)
        .json({ message: "Question and answer must be within the allowed length." });
    }
    next(error);
  }
});

router.delete("/:subject/:questionId", async (req, res, next) => {
  try {
    if (!isVivaSubject(req.params.subject)) {
      return res.status(404).json({ message: "Viva subject not found" });
    }
    if (!/^[a-f\d]{24}$/i.test(req.params.questionId)) {
      return res.status(400).json({ message: "Invalid question ID" });
    }
    const question = await VivaQuestion.findOneAndDelete({
      _id: req.params.questionId,
      subject: req.params.subject,
    });
    if (!question) return res.status(404).json({ message: "Viva question not found" });
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

export default router;
