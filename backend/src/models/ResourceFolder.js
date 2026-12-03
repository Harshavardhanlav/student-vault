import mongoose from "mongoose";

const resourceFolderSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  parentFolder: { type: mongoose.Schema.Types.ObjectId, ref: "ResourceFolder", default: null },
  branch: { type: String, default: "CSE", index: true },
  academicYear: String,
  semester: String,
  description: String,
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

resourceFolderSchema.index({ parentFolder: 1, name: 1 });

export default mongoose.model("ResourceFolder", resourceFolderSchema);
