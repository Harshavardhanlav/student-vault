import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import QRCode from "qrcode";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import PrivateFolder from "../models/PrivateFolder.js";
import PrivateFile from "../models/PrivateFile.js";
import { upload } from "../middleware/uploadValidation.js";
import { getPrivateBucket } from "../config/gridfs.js";
import { uploadBuffer, deleteObject, openDownloadStream } from "../services/gridfsService.js";
import {
  randomToken,
  hashToken,
  folderCode,
  generatePasscode,
  hashPasscode,
  normalizePasscode,
} from "../utils/tokens.js";

const router = express.Router();
const accessLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: true, legacyHeaders: false });

async function activateIfExpired(folder) {
  if (folder && folder.expiresAt <= new Date() && folder.status === "active") {
    folder.status = "expired";
    await folder.save();
  }
  return folder;
}

function publicFolder(folder, files = []) {
  return {
    id: String(folder._id),
    folderName: folder.folderName,
    description: folder.description,
    expiresAt: folder.expiresAt,
    status: folder.status,
    shareEnabled: folder.shareEnabled,
    files: files.map((file) => ({
      id: String(file._id),
      name: file.originalName,
      kind: file.fileType,
      size: file.size,
      uploaded: file.uploadedAt,
    })),
  };
}

router.post("/", upload.array("files", 10), async (req, res, next) => {
  try {
    const schema = z.object({
      folderName: z.string().trim().min(1).max(120),
      description: z.string().max(500).optional().default(""),
      expirySeconds: z.coerce.number().refine((value) => [3600, 86400, 604800, 2592000].includes(value)),
    });
    const data = schema.parse(req.body);
    const ownerToken = randomToken();
    const viewerToken = randomToken();
    let accessPasscode = generatePasscode();
    let accessPasscodeLookupHash = hashPasscode(accessPasscode);
    while (await PrivateFolder.exists({ accessPasscodeLookupHash })) {
      accessPasscode = generatePasscode();
      accessPasscodeLookupHash = hashPasscode(accessPasscode);
    }
    let code = folderCode();
    while (await PrivateFolder.exists({ folderCode: code })) code = folderCode();
    const folder = await PrivateFolder.create({
      folderName: data.folderName,
      description: data.description,
      folderCode: code,
      accessPasscodeHash: await bcrypt.hash(normalizePasscode(accessPasscode), 12),
      accessPasscodeLookupHash,
      ownerTokenHash: hashToken(ownerToken),
      viewerTokenHash: hashToken(viewerToken),
      expiresAt: new Date(Date.now() + data.expirySeconds * 1000),
      shareEnabled: true,
    });
    const files = [];
    for (const file of req.files || []) {
      const storageKey = await uploadBuffer(getPrivateBucket(), file);
      files.push(await PrivateFile.create({
        folderId: folder._id,
        originalName: file.originalname,
        fileType: file.originalname.split(".").pop()?.toUpperCase() || "FILE",
        mimeType: file.mimetype,
        size: file.size,
        storageKey,
      }));
    }
    const frontendUrl = req.get("origin") || process.env.FRONTEND_URL || "http://localhost:5173";
    const viewerLink = `${frontendUrl}/folder/${viewerToken}`;
    res.status(201).json({
      folder: publicFolder(folder, files),
      ownerManagementSecret: ownerToken,
      accessPasscode,
      viewerToken,
      viewerLink,
      qrImageData: await QRCode.toDataURL(viewerLink),
    });
  } catch (error) {
    if (error.name === "ZodError") return res.status(400).json({ message: "Invalid private folder data" });
    next(error);
  }
});

router.post("/access", accessLimiter, async (req, res, next) => {
  try {
    const schema = z.object({
      passcode: z.string().trim().min(1).max(64),
      viewerToken: z.string().trim().min(20).max(512).optional(),
    });
    const data = schema.parse(req.body);
    let folder = await PrivateFolder.findOne({
      accessPasscodeLookupHash: hashPasscode(data.passcode),
    }).select("+accessPasscodeHash");
    folder = await activateIfExpired(folder);
    let valid = Boolean(folder && folder.status === "active" && folder.accessPasscodeHash);
    if (valid) {
      valid = await bcrypt.compare(
        normalizePasscode(data.passcode),
        folder.accessPasscodeHash,
      );
    }
    if (!valid) {
      const legacyPasscode = /^VAULT-(\d{6}):(.+)$/i.exec(data.passcode);
      if (legacyPasscode) {
        folder = await PrivateFolder.findOne({
          folderCode: `VAULT-${legacyPasscode[1]}`,
        }).select("+pinHash");
        folder = await activateIfExpired(folder);
        valid = Boolean(folder && folder.status === "active" && folder.pinHash);
        if (valid) valid = await bcrypt.compare(legacyPasscode[2], folder.pinHash);
      }
    }
    if (!valid || !folder || folder.status !== "active") {
      return res.status(401).json({ message: "Invalid or expired folder passcode" });
    }
    if (data.viewerToken) {
      const linkedFolder = await PrivateFolder.findOne({
        viewerTokenHash: hashToken(data.viewerToken),
      });
      if (
        !linkedFolder ||
        String(linkedFolder._id) !== String(folder._id) ||
        !linkedFolder.shareEnabled
      ) {
        return res.status(401).json({ message: "This private-folder link is no longer active" });
      }
    }
    const viewerToken = jwt.sign(
      { type: "private-viewer", folderId: String(folder._id) },
      process.env.JWT_SECRET,
      { expiresIn: "1h" },
    );
    const files = await PrivateFile.find({ folderId: folder._id });
    res.json({ folder: publicFolder(folder, files), viewerToken });
  } catch (error) {
    if (error.name === "ZodError") return res.status(400).json({ message: "Invalid access data" });
    next(error);
  }
});

router.get("/view/:viewerToken", async (req, res, next) => {
  try {
    const token = req.params.viewerToken;
    let folder = await PrivateFolder.findOne({ viewerTokenHash: hashToken(token) });
    const isSharedLink = Boolean(folder);
    if (!isSharedLink) {
      try {
        const claims = jwt.verify(token, process.env.JWT_SECRET);
        if (typeof claims === "object" && claims.type === "private-viewer" && typeof claims.folderId === "string") {
          folder = await PrivateFolder.findById(claims.folderId);
        }
      } catch {
        folder = null;
      }
    }
    folder = await activateIfExpired(folder);
    if (!folder || folder.status !== "active") {
      return res.status(404).json({ message: "Folder not found or sharing disabled" });
    }
    if (isSharedLink) {
      if (!folder.shareEnabled) {
        return res.status(404).json({ message: "Folder not found or sharing disabled" });
      }
      return res.status(401).json({ message: "Folder passcode required" });
    }
    const files = await PrivateFile.find({ folderId: folder._id });
    res.json({ folder: publicFolder(folder, files) });
  } catch (error) { next(error); }
});

async function findOwner(req, res) {
  let folder = await PrivateFolder.findOne({ ownerTokenHash: hashToken(req.params.ownerToken) });
  folder = await activateIfExpired(folder);
  if (!folder || folder.status !== "active") {
    res.status(404).json({ message: "Folder not found" });
    return null;
  }
  return folder;
}

router.get("/owner/:ownerToken", async (req, res, next) => {
  try {
    const folder = await findOwner(req, res);
    if (!folder) return;
    const files = await PrivateFile.find({ folderId: folder._id });
    res.json({ folder: publicFolder(folder, files) });
  } catch (error) { next(error); }
});

router.post("/owner/:ownerToken/files", upload.array("files", 10), async (req, res, next) => {
  try {
    const folder = await findOwner(req, res);
    if (!folder) return;
    const files = [];
    for (const file of req.files || []) {
      const storageKey = await uploadBuffer(getPrivateBucket(), file);
      files.push(await PrivateFile.create({
        folderId: folder._id,
        originalName: file.originalname,
        fileType: file.originalname.split(".").pop()?.toUpperCase() || "FILE",
        mimeType: file.mimetype,
        size: file.size,
        storageKey,
      }));
    }
    res.status(201).json({ files });
  } catch (error) { next(error); }
});

router.delete("/owner/:ownerToken/files/:fileId", async (req, res, next) => {
  try {
    const folder = await findOwner(req, res);
    if (!folder) return;
    const file = await PrivateFile.findOne({ _id: req.params.fileId, folderId: folder._id });
    if (!file) return res.status(404).json({ message: "File not found" });
    await deleteObject(getPrivateBucket(), file.storageKey);
    await file.deleteOne();
    res.json({ success: true });
  } catch (error) { next(error); }
});

router.delete("/owner/:ownerToken", async (req, res, next) => {
  try {
    const folder = await findOwner(req, res);
    if (!folder) return;
    const files = await PrivateFile.find({ folderId: folder._id });
    await Promise.all(files.map((file) => deleteObject(getPrivateBucket(), file.storageKey)));
    await PrivateFile.deleteMany({ folderId: folder._id });
    await folder.deleteOne();
    res.json({ success: true });
  } catch (error) { next(error); }
});

router.patch("/owner/:ownerToken/sharing", async (req, res, next) => {
  try {
    const folder = await findOwner(req, res);
    if (!folder) return;
    const schema = z.object({ shareEnabled: z.boolean().optional(), rotateViewerToken: z.boolean().optional() });
    const data = schema.parse(req.body);
    if (typeof data.shareEnabled === "boolean") folder.shareEnabled = data.shareEnabled;
    let viewerToken;
    if (data.rotateViewerToken) {
      viewerToken = randomToken();
      folder.viewerTokenHash = hashToken(viewerToken);
    }
    folder.updatedAt = new Date();
    await folder.save();
    const frontendUrl = req.get("origin") || process.env.FRONTEND_URL || "http://localhost:5173";
    const viewerLink = viewerToken ? `${frontendUrl}/folder/${viewerToken}` : undefined;
    res.json({
      success: true,
      shareEnabled: folder.shareEnabled,
      ...(viewerToken ? { viewerToken, viewerLink, qrImageData: await QRCode.toDataURL(viewerLink) } : {}),
    });
  } catch (error) {
    if (error.name === "ZodError") return res.status(400).json({ message: "Invalid sharing options" });
    next(error);
  }
});

async function servePrivateFile(req, res, next) {
  try {
    let folder = await PrivateFolder.findById(req.params.folderId).select("+ownerTokenHash");
    folder = await activateIfExpired(folder);
    if (!folder || folder.status !== "active") return res.status(404).json({ message: "File not found" });
    const file = await PrivateFile.findOne({ _id: req.params.fileId, folderId: folder._id });
    if (!file) return res.status(404).json({ message: "File not found" });
    const ownerToken = req.headers["x-owner-token"];
    const authorized = typeof ownerToken === "string" && hashToken(ownerToken) === folder.ownerTokenHash;
    const viewerToken = req.headers["x-viewer-token"];
    let viewerAuthorized = false;
    if (typeof viewerToken === "string") {
      try {
        const claims = jwt.verify(viewerToken, process.env.JWT_SECRET);
        viewerAuthorized = typeof claims === "object" && claims.type === "private-viewer" && claims.folderId === String(folder._id);
      } catch {
        viewerAuthorized = false;
      }
    }
    if (!authorized && !viewerAuthorized) return res.status(403).json({ message: "Private file access denied" });
    res.setHeader("Content-Type", file.mimeType);
    const disposition = req.params.action === "download" ? "attachment" : "inline";
    res.setHeader("Content-Disposition", `${disposition}; filename="${encodeURIComponent(file.originalName)}"`);
    openDownloadStream(getPrivateBucket(), file.storageKey).on("error", next).pipe(res);
  } catch (error) { next(error); }
}

router.get("/:folderId/files/:fileId/preview", (req, res, next) => {
  req.params.action = "preview";
  servePrivateFile(req, res, next);
});
router.get("/:folderId/files/:fileId/download", (req, res, next) => {
  req.params.action = "download";
  servePrivateFile(req, res, next);
});

export default router;
