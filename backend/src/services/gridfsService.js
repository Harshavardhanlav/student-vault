import crypto from "crypto";

export async function uploadBuffer(bucket, file) {
  const storageKey = `${Date.now()}-${crypto.randomBytes(12).toString("hex")}-${file.originalname}`;
  await new Promise((resolve, reject) => {
    const stream = bucket.openUploadStream(storageKey, {
      contentType: file.mimetype,
      metadata: { originalName: file.originalname, size: file.size },
    });
    stream.on("error", reject);
    stream.on("finish", resolve);
    stream.end(file.buffer);
  });
  return storageKey;
}

export async function deleteObject(bucket, storageKey) {
  const files = await bucket.find({ filename: storageKey }).toArray();
  await Promise.all(files.map((file) => bucket.delete(file._id)));
}

export function openDownloadStream(bucket, storageKey) {
  return bucket.openDownloadStreamByName(storageKey);
}
