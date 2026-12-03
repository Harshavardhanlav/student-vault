import mongoose from "mongoose";

const privateFileSchema = new mongoose.Schema({
  folderId: { type: mongoose.Schema.Types.ObjectId, ref: "PrivateFolder", required: true, index: true },
  originalName: { type: String, required: true },
  fileType: { type: String, required: true },
  mimeType: { type: String, required: true },
  size: { type: Number, required: true },
  storageKey: { type: String, required: true },
  uploadedAt: { type: Date, default: Date.now },
});

export default mongoose.model("PrivateFile", privateFileSchema);
