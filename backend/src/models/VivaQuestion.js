import mongoose from "mongoose";
import { VIVA_SUBJECTS } from "../utils/vivaSubjects.js";

const vivaQuestionSchema = new mongoose.Schema(
  {
    subject: { type: String, enum: VIVA_SUBJECTS, required: true, index: true },
    experimentTitle: { type: String, trim: true, default: "", maxlength: 200 },
    question: { type: String, required: true, trim: true, maxlength: 500 },
    answer: { type: String, required: true, trim: true, maxlength: 20000 },
    order: { type: Number, required: true, min: 0 },
  },
  { timestamps: true },
);

vivaQuestionSchema.index({ subject: 1, order: 1 });

export default mongoose.model("VivaQuestion", vivaQuestionSchema);
