import PrivateFolder from "../models/PrivateFolder.js";
import PrivateFile from "../models/PrivateFile.js";
import { getPrivateBucket } from "../config/gridfs.js";
import { deleteObject } from "../services/gridfsService.js";

export function startExpirationJob() {
  const interval = setInterval(runExpirationCleanup, 15 * 60 * 1000);
  interval.unref?.();
  return interval;
}

export async function runExpirationCleanup() {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const expired = await PrivateFolder.find({
    $or: [
      { expiresAt: { $lte: new Date() }, status: "active" },
      { status: "expired", expiresAt: { $lte: cutoff } },
    ],
  });
  for (const folder of expired) {
    if (folder.status === "active") {
      folder.status = "expired";
      await folder.save();
    }
    if (folder.expiresAt <= cutoff) {
      const files = await PrivateFile.find({ folderId: folder._id });
      await Promise.all(files.map((file) => deleteObject(getPrivateBucket(), file.storageKey)));
      await PrivateFile.deleteMany({ folderId: folder._id });
      await folder.deleteOne();
    }
  }
}
