import mongoose from "mongoose";

const academicFolderSchema = new mongoose.Schema(
  {
    sectionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AcademicSection",
      required: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    isPublished: { type: Boolean, default: false },
    displayOrder: { type: Number, required: true, min: 0, default: 0 },
    migrationKey: { type: String, select: false },
  },
  { timestamps: true },
);

academicFolderSchema.index({ sectionId: 1, isPublished: 1, displayOrder: 1 });
academicFolderSchema.index(
  { migrationKey: 1 },
  { unique: true, partialFilterExpression: { migrationKey: { $type: "string" } } },
);

export default mongoose.model("AcademicFolder", academicFolderSchema);
