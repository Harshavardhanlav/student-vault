import mongoose from "mongoose";

const fileSchema = new mongoose.Schema({
  originalName: { type: String, required: true },
  displayName: { type: String, required: true, trim: true },
  folderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ResourceFolder",
    required: true,
    index: true,
  },
  fileType: { type: String, required: true },
  mimeType: { type: String, required: true },
  size: { type: Number, required: true },
  storageKey: { type: String, required: true },
  uploadedAt: { type: Date, default: Date.now, index: true },
  updatedAt: { type: Date, default: Date.now },
  downloads: { type: Number, default: 0 },
  views: { type: Number, default: 0 },
  pinned: { type: Boolean, default: false },
});

fileSchema.index({ name: "text", fileType: "text" });
fileSchema.index({ pinned: 1, uploadedAt: -1 });

export default mongoose.model("File", fileSchema);
