import mongoose from "mongoose";

const fileSchema = new mongoose.Schema(
  {
    originalName: { type: String, required: true },
    storageKey: { type: String, required: true, select: false },
    fileType: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const folderContentSchema = new mongoose.Schema(
  {
    folderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AcademicFolder",
      required: true,
    },
    contentType: { type: String, required: true, enum: ["text", "file"] },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    textContent: { type: String, default: "", maxlength: 12_000_000 },
    file: { type: fileSchema, default: undefined },
    isPublished: { type: Boolean, default: true },
    displayOrder: { type: Number, required: true, min: 0, default: 0 },
    legacySubject: { type: String, select: false },
    migrationKey: { type: String, select: false },
  },
  { timestamps: true, collection: "sectioncontents" },
);

folderContentSchema.index({ folderId: 1, isPublished: 1, displayOrder: 1 });
folderContentSchema.index(
  { folderId: 1, legacySubject: 1 },
  { unique: true, partialFilterExpression: { legacySubject: { $type: "string" } } },
);
folderContentSchema.index(
  { migrationKey: 1 },
  { unique: true, partialFilterExpression: { migrationKey: { $type: "string" } } },
);

export default mongoose.model("FolderContent", folderContentSchema);
