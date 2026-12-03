import express from "express";
import { z } from "zod";
import ResourceFolder from "../models/ResourceFolder.js";
import AcademicFile from "../models/File.js";
import Analytics from "../models/Analytics.js";
import PrivateFolder from "../models/PrivateFolder.js";
import PrivateFile from "../models/PrivateFile.js";
import { requireAdmin } from "../middleware/adminAuth.js";
import { upload } from "../middleware/uploadValidation.js";
import { getPublicBucket } from "../config/gridfs.js";
import { uploadBuffer, deleteObject, openDownloadStream } from "../services/gridfsService.js";

const router = express.Router();

router.get("/stats", async (req, res, next) => {
  try {
    const cseFolders = await ResourceFolder.find({ branch: "CSE" }).distinct("_id");
    const [
      academicFiles,
      resourceFolders,
      activePrivateFolders,
      recentUploads,
      downloads,
      views,
      academicBytes,
      privateBytes,
    ] = await Promise.all([
      AcademicFile.countDocuments({ folderId: { $in: cseFolders } }),
      cseFolders.length,
      PrivateFolder.countDocuments({ status: "active", expiresAt: { $gt: new Date() } }),
      AcademicFile.find({ folderId: { $in: cseFolders } })
        .sort({ uploadedAt: -1 })
        .limit(5)
        .lean(),
      Analytics.countDocuments({ eventType: "download", fileCategory: "academic" }),
      Analytics.countDocuments({ eventType: "view", fileCategory: "academic" }),
      AcademicFile.aggregate([
        { $match: { folderId: { $in: cseFolders } } },
        { $group: { _id: null, total: { $sum: "$size" } } },
      ]),
      PrivateFile.aggregate([{ $group: { _id: null, total: { $sum: "$size" } } }]),
    ]);
    res.json({
      academicFiles,
      resourceFolders,
      activePrivateFolders,
      storageBytes: (academicBytes[0]?.total || 0) + (privateBytes[0]?.total || 0),
      downloads,
      views,
      recentUploads: recentUploads.map((file) => ({
        id: String(file._id),
        name: file.displayName,
        kind: file.fileType,
        size: file.size,
        uploadedAt: file.uploadedAt,
        folderId: String(file.folderId),
      })),
    });
  } catch (error) {
    next(error);
  }
});

router.get("/tree", async (req, res, next) => {
  try {
    const folders = await ResourceFolder.find({ branch: "CSE" }).sort({ name: 1 });
    const folderMap = new Map(
      folders.map((folder) => [
        String(folder._id),
        {
          id: String(folder._id),
          name: folder.name,
          academicYear: folder.academicYear,
          semester: folder.semester,
          folders: [],
          files: [],
        },
      ]),
    );
    const root = { id: null, name: "Academic Resources", folders: [], files: [] };
    for (const folder of folders) {
      const node = folderMap.get(String(folder._id));
      if (folder.parentFolder && folderMap.has(String(folder.parentFolder))) {
        folderMap.get(String(folder.parentFolder)).folders.push(node);
      } else root.folders.push(node);
    }
    const files = await AcademicFile.find({}).sort({ uploadedAt: -1 });
    for (const file of files) {
      const node = folderMap.get(String(file.folderId));
      if (node)
        node.files.push({
          id: String(file._id),
          name: file.displayName,
          kind: file.fileType,
          size: file.size,
          uploaded: file.uploadedAt,
          modified: file.updatedAt,
          folderId: String(file.folderId),
          pinned: file.pinned,
        });
    }
    res.json({ tree: root });
  } catch (error) {
    next(error);
  }
});

router.get("/folders/:folderId", async (req, res, next) => {
  try {
    const folder = await ResourceFolder.findOne({ _id: req.params.folderId, branch: "CSE" });
    if (!folder) return res.status(404).json({ message: "Folder not found" });
    const [children, files] = await Promise.all([
      ResourceFolder.find({ parentFolder: folder._id }).sort({ name: 1 }),
      AcademicFile.find({ folderId: folder._id }).sort({ uploadedAt: -1 }),
    ]);
    res.json({ folder, children, files });
  } catch (error) {
    next(error);
  }
});

router.get("/recent", async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const cseFolders = await ResourceFolder.find({ branch: "CSE" }).distinct("_id");
  const [files, total] = await Promise.all([
    AcademicFile.find({ folderId: { $in: cseFolders } })
      .sort({ uploadedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    AcademicFile.countDocuments({ folderId: { $in: cseFolders } }),
  ]);
  res.json({ files, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
});

router.get("/pinned", async (req, res, next) => {
  try {
    const cseFolders = await ResourceFolder.find({ branch: "CSE" }).distinct("_id");
    const files = await AcademicFile.find({
      pinned: true,
      folderId: { $in: cseFolders },
    })
      .sort({ uploadedAt: -1 })
      .limit(50)
      .lean();
    res.json({
      files: files.map((file) => ({
        id: String(file._id),
        name: file.displayName,
        originalName: file.originalName,
        fileType: file.fileType,
        mimeType: file.mimeType,
        size: file.size,
        uploadedAt: file.uploadedAt,
        updatedAt: file.updatedAt,
        folderId: String(file.folderId),
        pinned: true,
      })),
    });
  } catch (error) {
    next(error);
  }
});

router.get("/search", async (req, res) => {
  const query = String(req.query.q || "").trim();
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const cseFolders = await ResourceFolder.find({ branch: "CSE" }).distinct("_id");
  const filter = {
    folderId: { $in: cseFolders },
    ...(query
      ? {
          $or: [
            { displayName: { $regex: query, $options: "i" } },
            { originalName: { $regex: query, $options: "i" } },
            { fileType: { $regex: query, $options: "i" } },
          ],
        }
      : {}),
  };
  const [files, total] = await Promise.all([
    AcademicFile.find(filter)
      .sort({ uploadedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    AcademicFile.countDocuments(filter),
  ]);
  res.json({ files, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
});

router.get("/files/:fileId/preview", async (req, res, next) => {
  try {
    const file = await AcademicFile.findById(req.params.fileId);
    if (!file) return res.status(404).json({ message: "File not found" });
    file.views += 1;
    await file.save();
    await Analytics.create({ eventType: "view", fileId: file._id, fileCategory: "academic" });
    res.setHeader("Content-Type", file.mimeType);
    res.setHeader(
      "Content-Disposition",
      `inline; filename="${encodeURIComponent(file.originalName)}"`,
    );
    openDownloadStream(getPublicBucket(), file.storageKey).on("error", next).pipe(res);
  } catch (error) {
    next(error);
  }
});

router.get("/files/:fileId/download", async (req, res, next) => {
  try {
    const file = await AcademicFile.findById(req.params.fileId);
    if (!file) return res.status(404).json({ message: "File not found" });
    file.downloads += 1;
    await file.save();
    await Analytics.create({ eventType: "download", fileId: file._id, fileCategory: "academic" });
    res.setHeader("Content-Type", file.mimeType);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${encodeURIComponent(file.originalName)}"`,
    );
    openDownloadStream(getPublicBucket(), file.storageKey).on("error", next).pipe(res);
  } catch (error) {
    next(error);
  }
});

router.post("/folders", requireAdmin, async (req, res, next) => {
  try {
    const schema = z.object({
      name: z.string().trim().min(1).max(120),
      parentFolder: z.string().nullable().optional(),
      branch: z.literal("CSE").optional(),
      academicYear: z.string().optional(),
      semester: z.string().optional(),
      description: z.string().optional(),
    });
    const data = schema.parse(req.body);
    if (data.parentFolder) {
      const parent = await ResourceFolder.findById(data.parentFolder);
      if (!parent) return res.status(400).json({ message: "Invalid parent folder" });
      if (parent.branch !== "CSE")
        return res.status(400).json({ message: "Only CSE resource folders are supported" });
    }
    const folder = await ResourceFolder.create({ ...data, branch: "CSE" });
    res.status(201).json({ folder });
  } catch (error) {
    if (error.name === "ZodError") return res.status(400).json({ message: "Invalid folder data" });
    next(error);
  }
});

router.patch("/folders/:id", requireAdmin, async (req, res, next) => {
  try {
    const folder = await ResourceFolder.findById(req.params.id);
    if (!folder) return res.status(404).json({ message: "Folder not found" });
    if (req.body.name) folder.name = req.body.name.trim();
    if ("parentFolder" in req.body) {
      if (String(req.body.parentFolder) === String(folder._id))
        return res.status(400).json({ message: "A folder cannot be its own parent" });
      folder.parentFolder = req.body.parentFolder || null;
    }
    folder.updatedAt = new Date();
    await folder.save();
    res.json({ folder });
  } catch (error) {
    next(error);
  }
});

router.delete("/folders/:id", requireAdmin, async (req, res, next) => {
  try {
    const folder = await ResourceFolder.findById(req.params.id);
    if (!folder) return res.status(404).json({ message: "Folder not found" });
    const [childCount, fileCount] = await Promise.all([
      ResourceFolder.countDocuments({ parentFolder: folder._id }),
      AcademicFile.countDocuments({ folderId: folder._id }),
    ]);
    if ((childCount || fileCount) && req.query.cascade !== "true")
      return res
        .status(409)
        .json({ message: "Folder is not empty. Use cascade=true to delete it safely." });
    if (req.query.cascade === "true") {
      const descendantIds = await collectDescendants(folder._id);
      const allIds = [folder._id, ...descendantIds];
      const files = await AcademicFile.find({ folderId: { $in: allIds } });
      await Promise.all(files.map((file) => deleteObject(getPublicBucket(), file.storageKey)));
      await AcademicFile.deleteMany({ folderId: { $in: allIds } });
      await ResourceFolder.deleteMany({ _id: { $in: allIds } });
    } else await folder.deleteOne();
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

async function collectDescendants(parentId) {
  const result = [];
  let frontier = [parentId];
  while (frontier.length) {
    const children = await ResourceFolder.find({ parentFolder: { $in: frontier } }).select("_id");
    frontier = children.map((child) => child._id);
    result.push(...frontier);
  }
  return result;
}

router.post("/files", requireAdmin, upload.array("files", 10), async (req, res, next) => {
  try {
    const folderId = req.body.folderId;
    if (!/^[a-f\d]{24}$/i.test(folderId || "")) {
      return res.status(400).json({ message: "Valid folderId is required" });
    }
    const folder = await ResourceFolder.findOne({ _id: folderId, branch: "CSE" });
    if (!folder) return res.status(400).json({ message: "A CSE resource folder is required." });
    if (!req.files?.length) {
      return res.status(400).json({ message: "Select at least one file to upload." });
    }
    const created = [];
    for (const file of req.files || []) {
      const storageKey = await uploadBuffer(getPublicBucket(), file);
      created.push(
        await AcademicFile.create({
          originalName: file.originalname,
          displayName: file.originalname,
          folderId,
          fileType: file.originalname.split(".").pop()?.toUpperCase() || "FILE",
          mimeType: file.mimetype,
          size: file.size,
          storageKey,
        }),
      );
    }
    res.status(201).json({ files: created });
  } catch (error) {
    next(error);
  }
});

router.patch("/files/:id", requireAdmin, upload.single("file"), async (req, res, next) => {
  try {
    const file = await AcademicFile.findById(req.params.id);
    if (!file) return res.status(404).json({ message: "File not found" });
    if (req.file) {
      const oldKey = file.storageKey;
      file.storageKey = await uploadBuffer(getPublicBucket(), req.file);
      file.originalName = req.file.originalname;
      file.displayName = req.file.originalname;
      file.fileType = req.file.originalname.split(".").pop()?.toUpperCase() || "FILE";
      file.mimeType = req.file.mimetype;
      file.size = req.file.size;
      await deleteObject(getPublicBucket(), oldKey);
    }
    if ("pinned" in req.body) {
      if (typeof req.body.pinned !== "boolean") {
        return res.status(400).json({ message: "Pinned status must be a boolean." });
      }
      file.pinned = req.body.pinned;
    }
    if (req.body.folderId) file.folderId = req.body.folderId;
    file.updatedAt = new Date();
    await file.save();
    res.json({ file });
  } catch (error) {
    next(error);
  }
});

router.delete("/files/:id", requireAdmin, async (req, res, next) => {
  try {
    const file = await AcademicFile.findById(req.params.id);
    if (!file) return res.status(404).json({ message: "File not found" });
    await deleteObject(getPublicBucket(), file.storageKey);
    await file.deleteOne();
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

export default router;
