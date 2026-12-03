import mongoose from "mongoose";

const academicSectionSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, trim: true, default: "", maxlength: 1000 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    isPublished: { type: Boolean, default: false },
    isPinned: { type: Boolean, default: false },
    displayOrder: { type: Number, required: true, min: 0, default: 0 },
  },
  { timestamps: true },
);

academicSectionSchema.index({ isPublished: 1, displayOrder: 1 });

export default mongoose.model("AcademicSection", academicSectionSchema);
