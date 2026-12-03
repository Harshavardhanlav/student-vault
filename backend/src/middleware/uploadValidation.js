import multer from "multer";
import path from "path";

const allowedMimeTypesByExtension = new Map([
  [".pdf", new Set(["application/pdf"])],
  [".doc", new Set(["application/msword", "application/octet-stream"])],
  [
    ".docx",
    new Set([
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/octet-stream",
    ]),
  ],
  [".ppt", new Set(["application/vnd.ms-powerpoint", "application/octet-stream"])],
  [
    ".pptx",
    new Set([
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      "application/octet-stream",
    ]),
  ],
  [".xls", new Set(["application/vnd.ms-excel", "application/octet-stream"])],
  [
    ".xlsx",
    new Set([
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/octet-stream",
    ]),
  ],
  [".txt", new Set(["text/plain"])],
  [".jpg", new Set(["image/jpeg"])],
  [".jpeg", new Set(["image/jpeg"])],
  [".png", new Set(["image/png"])],
  [".webp", new Set(["image/webp"])],
  [".zip", new Set(["application/zip", "application/x-zip-compressed"])],
  [".rar", new Set(["application/x-rar-compressed", "application/vnd.rar"])],
  [".py", new Set(["text/x-python", "text/plain", "application/octet-stream"])],
  [".java", new Set(["text/x-java-source", "text/plain", "application/octet-stream"])],
  [
    ".js",
    new Set([
      "text/javascript",
      "application/javascript",
      "text/plain",
      "application/octet-stream",
    ]),
  ],
  [".cpp", new Set(["text/x-c", "text/plain", "application/octet-stream"])],
  [".c", new Set(["text/x-c", "text/plain", "application/octet-stream"])],
]);

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024, files: 10 },
  fileFilter(req, file, callback) {
    const extension = path.extname(file.originalname).toLowerCase();
    const allowedMimeTypes = allowedMimeTypesByExtension.get(extension);
    if (!allowedMimeTypes || !allowedMimeTypes.has(file.mimetype.toLowerCase())) {
      return callback(
        Object.assign(
          new Error("Unsupported file type or MIME type does not match the extension"),
          {
            status: 400,
          },
        ),
      );
    }
    callback(null, true);
  },
});
