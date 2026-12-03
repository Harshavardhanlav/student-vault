import mongoose from "mongoose";

const privateFolderSchema = new mongoose.Schema({
  folderName: { type: String, required: true, trim: true },
  description: { type: String, default: "" },
  folderCode: { type: String, unique: true, index: true, select: false },
  pinHash: { type: String, select: false },
  accessPasscodeHash: { type: String, select: false },
  accessPasscodeLookupHash: { type: String, unique: true, sparse: true, select: false },
  ownerTokenHash: { type: String, required: true, select: false },
  viewerTokenHash: { type: String, required: true, select: false },
  expiresAt: { type: Date, required: true, index: true },
  status: { type: String, enum: ["active", "expired", "revoked"], default: "active", index: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
  shareEnabled: { type: Boolean, default: true },
});

export default mongoose.model("PrivateFolder", privateFolderSchema);
