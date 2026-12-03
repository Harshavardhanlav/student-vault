import express from "express";
import VivaQuestion from "../models/VivaQuestion.js";
import { isVivaSubject } from "../utils/vivaSubjects.js";

const router = express.Router();

router.get("/:subject", async (req, res, next) => {
  try {
    if (!isVivaSubject(req.params.subject)) {
      return res.status(404).json({ message: "Viva subject not found" });
    }

    const questions = await VivaQuestion.find({ subject: req.params.subject })
      .sort({ order: 1, _id: 1 })
      .select("experimentTitle question answer order createdAt updatedAt")
      .lean();

    res.json({
      subject: req.params.subject,
      questions: questions.map((question) => ({
        id: String(question._id),
        experimentTitle: question.experimentTitle ?? "",
        question: question.question,
        answer: question.answer,
        order: question.order,
        createdAt: question.createdAt,
        updatedAt: question.updatedAt,
      })),
    });
  } catch (error) {
    next(error);
  }
});

export default router;
