import mongoose from "mongoose";

const analyticsSchema = new mongoose.Schema({
  eventType: { type: String, enum: ["view", "download"], required: true, index: true },
  fileId: { type: mongoose.Schema.Types.ObjectId, required: true },
  fileCategory: { type: String, enum: ["academic", "private"], required: true },
  createdAt: { type: Date, default: Date.now, index: true },
});

export default mongoose.model("Analytics", analyticsSchema);
