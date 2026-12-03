import express from "express";
import mongoose from "mongoose";
import path from "path";
import { z } from "zod";

import AcademicFolder from "../models/AcademicFolder.js";
import AcademicSection from "../models/AcademicSection.js";
import FolderContent from "../models/FolderContent.js";
import { requireAdmin } from "../middleware/adminAuth.js";
import { upload } from "../middleware/uploadValidation.js";
import { getPublicBucket } from "../config/gridfs.js";
import { deleteObject, openDownloadStream, uploadBuffer } from "../services/gridfsService.js";

const publicRouter = express.Router();
const adminRouter = express.Router();
const objectIdPattern = /^[a-f\d]{24}$/i;

const createSectionSchema = z
  .object({
    title: z.string().trim().min(1).max(160),
    description: z.string().trim().max(1000).optional().default(""),
  })
  .strict();
const updateSectionSchema = z
  .object({
    title: z.string().trim().min(1).max(160).optional(),
    description: z.string().trim().max(1000).optional(),
    isPublished: z.boolean().optional(),
    isPinned: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0);
const folderSchema = z.object({ title: z.string().trim().min(1).max(160) }).strict();
const updateFolderSchema = z
  .object({
    title: z.string().trim().min(1).max(160).optional(),
    isPublished: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0);
const codeLanguageSchema = z.enum([
  "javascript",
  "python",
  "java",
  "c",
  "cpp",
  "html",
  "css",
  "json",
  "sql",
  "bash",
  "plain-text",
]);
const textContentSchema = z
  .object({
    contentType: z.literal("text").optional().default("text"),
    title: z.string().trim().min(1).max(200),
    textContent: z
      .string()
      .min(1)
      .max(1_000_000)
      .refine((value) => value.trim().length > 0),
    isPublished: z.boolean().optional().default(true),
    allowDuplicate: z.boolean().optional().default(false),
  })
  .strict();
const codeContentSchema = z
  .object({
    contentType: z.literal("code"),
    title: z.string().trim().min(1).max(200),
    codeContent: z
      .string()
      .min(1)
      .max(1_000_000)
      .refine((value) => value.trim().length > 0),
    language: codeLanguageSchema,
    isPublished: z.boolean().optional().default(true),
  })
  .strict();
const createContentSchema = z.union([textContentSchema, codeContentSchema]);
const updateContentSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    contentType: z.enum(["text", "code"]).optional(),
    textContent: z
      .string()
      .min(1)
      .max(1_000_000)
      .refine((value) => value.trim().length > 0)
      .optional(),
    codeContent: z
      .string()
      .min(1)
      .max(1_000_000)
      .refine((value) => value.trim().length > 0)
      .optional(),
    language: codeLanguageSchema.optional(),
    isPublished: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0);
const orderSchema = z.object({ ids: z.array(z.string().regex(objectIdPattern)) }).strict();

function slugFromTitle(title) {
  const slug = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 100)
    .replace(/-$/g, "");
  return slug || "academic-section";
}

async function uniqueSlug(title, excludeId) {
  const baseSlug = slugFromTitle(title);
  let slug = baseSlug;
  let suffix = 2;
  while (
    await AcademicSection.exists({
      slug,
      ...(excludeId ? { _id: { $ne: excludeId } } : {}),
    })
  ) {
    slug = `${baseSlug}-${suffix}`;
    suffix += 1;
  }
  return slug;
}

function validId(id) {
  return objectIdPattern.test(id);
}

function sectionSummary(section, folders = []) {
  return {
    id: String(section._id),
    title: section.title,
    description: section.description ?? "",
    slug: section.slug,
    isPublished: section.isPublished,
    isPinned: section.isPinned,
    displayOrder: section.displayOrder,
    createdAt: section.createdAt,
    updatedAt: section.updatedAt,
    folders: folders.map(folderSummary),
  };
}

function folderSummary(folder) {
  return {
    id: String(folder._id),
    sectionId: String(folder.sectionId),
    title: folder.title,
    isPublished: folder.isPublished,
    displayOrder: folder.displayOrder,
    createdAt: folder.createdAt,
    updatedAt: folder.updatedAt,
  };
}

function contentSummary(content) {
  const contentType = content.contentType ?? (content.file ? "file" : "text");
  return {
    id: String(content._id),
    contentType,
    title: content.title,
    ...(contentType === "text" ? { textContent: content.textContent ?? "" } : {}),
    ...(contentType === "code"
      ? {
          codeContent: content.codeContent ?? "",
          language: content.language ?? "plain-text",
        }
      : {}),
    ...(content.file
      ? {
          file: {
            originalName: content.file.originalName,
            fileType: content.file.fileType,
            mimeType: content.file.mimeType,
            size: content.file.size,
          },
        }
      : {}),
    isPublished: content.isPublished,
    displayOrder: content.displayOrder,
    createdAt: content.createdAt,
    updatedAt: content.updatedAt,
  };
}

function deduplicateVisibleText(contents) {
  const seen = new Set();
  return contents.filter((content) => {
    if ((content.contentType ?? (content.file ? "file" : "text")) !== "text") return true;
    const normalized = (content.textContent ?? "").replace(/\s+/g, " ").trim();
    if (seen.has(normalized)) return false;
    seen.add(normalized);
    return true;
  });
}

async function populatedSections(query) {
  const sections = await query.sort({ displayOrder: 1, title: 1 }).lean();
  if (!sections.length) return [];
  const folders = await AcademicFolder.find({
    sectionId: { $in: sections.map(({ _id }) => _id) },
    ...(query.getFilter().isPublished === true ? { isPublished: true } : {}),
  })
    .sort({ displayOrder: 1, title: 1 })
    .lean();
  const bySection = new Map();
  for (const folder of folders) {
    const key = String(folder.sectionId);
    const items = bySection.get(key) ?? [];
    items.push(folder);
    bySection.set(key, items);
  }
  return sections.map((section) =>
    sectionSummary(section, bySection.get(String(section._id)) ?? []),
  );
}

async function orderedDocuments(Model, filter, ids, message) {
  const current = await Model.find(filter).select("_id").lean();
  const currentIds = new Set(current.map(({ _id }) => String(_id)));
  if (
    ids.length !== currentIds.size ||
    new Set(ids).size !== ids.length ||
    ids.some((id) => !currentIds.has(id))
  ) {
    const error = new Error(message);
    error.status = 400;
    throw error;
  }

  if (ids.length) {
    const updatedAt = new Date();
    await Model.bulkWrite(
      ids.map((id, displayOrder) => ({
        updateOne: {
          filter: { _id: new mongoose.Types.ObjectId(id), ...filter },
          update: { $set: { displayOrder, updatedAt } },
        },
      })),
    );
  }
  return Model.find(filter).sort({ displayOrder: 1, title: 1 }).lean();
}

async function removeFolderContent(folderId) {
  const contents = await FolderContent.find({ folderId }).select("+file.storageKey");
  for (const content of contents) {
    if (content.file?.storageKey) await deleteObject(getPublicBucket(), content.file.storageKey);
  }
  await FolderContent.deleteMany({ folderId });
}

publicRouter.get("/", async (req, res, next) => {
  try {
    res.json({ sections: await populatedSections(AcademicSection.find({ isPublished: true })) });
  } catch (error) {
    next(error);
  }
});

publicRouter.get("/:slug/folders/:folderId", async (req, res, next) => {
  try {
    if (!validId(req.params.folderId))
      return res.status(400).json({ message: "Invalid academic folder ID." });
    const section = await AcademicSection.findOne({
      slug: req.params.slug,
      isPublished: true,
    }).lean();
    if (!section) return res.status(404).json({ message: "Academic folder not found." });

    const folder = await AcademicFolder.findOne({
      _id: req.params.folderId,
      sectionId: section._id,
      isPublished: true,
    }).lean();
    if (!folder) return res.status(404).json({ message: "Academic folder not found." });

    const contents = await FolderContent.find({
      folderId: folder._id,
      isPublished: true,
    })
      .sort({ displayOrder: 1, createdAt: 1 })
      .lean();
    res.json({
      section: sectionSummary(section),
      folder: folderSummary(folder),
      contents: deduplicateVisibleText(contents).map(contentSummary),
    });
  } catch (error) {
    next(error);
  }
});

publicRouter.get("/:slug/folders/:folderId/content/:contentId/file", async (req, res, next) => {
  try {
    if (!validId(req.params.folderId) || !validId(req.params.contentId))
      return res.status(400).json({ message: "Invalid folder file ID." });
    const section = await AcademicSection.findOne({
      slug: req.params.slug,
      isPublished: true,
    }).select("_id");
    if (!section) return res.status(404).json({ message: "Academic section not found." });
    const folder = await AcademicFolder.findOne({
      _id: req.params.folderId,
      sectionId: section._id,
      isPublished: true,
    }).select("_id");
    if (!folder) return res.status(404).json({ message: "Academic folder not found." });
    const content = await FolderContent.findOne({
      _id: req.params.contentId,
      folderId: folder._id,
      contentType: "file",
      isPublished: true,
    }).select("+file.storageKey");
    if (!content?.file) return res.status(404).json({ message: "Folder file not found." });

    res.setHeader("Content-Type", content.file.mimeType);
    res.setHeader(
      "Content-Disposition",
      `${req.query.download === "1" ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(content.file.originalName)}`,
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    openDownloadStream(getPublicBucket(), content.file.storageKey).on("error", next).pipe(res);
  } catch (error) {
    next(error);
  }
});

adminRouter.use(requireAdmin);

adminRouter.get("/", async (req, res, next) => {
  try {
    res.json({ sections: await populatedSections(AcademicSection.find({})) });
  } catch (error) {
    next(error);
  }
});

adminRouter.get("/folders/:folderId", async (req, res, next) => {
  try {
    if (!validId(req.params.folderId))
      return res.status(400).json({ message: "Invalid academic folder ID." });
    const folder = await AcademicFolder.findById(req.params.folderId).lean();
    if (!folder) return res.status(404).json({ message: "Academic folder not found." });
    const section = await AcademicSection.findById(folder.sectionId).lean();
    if (!section) return res.status(404).json({ message: "Academic section not found." });
    const contents = await FolderContent.find({ folderId: folder._id })
      .sort({ displayOrder: 1, createdAt: 1 })
      .lean();
    res.json({
      section: sectionSummary(section),
      folder: folderSummary(folder),
      contents: contents.map(contentSummary),
    });
  } catch (error) {
    next(error);
  }
});

adminRouter.post("/", async (req, res, next) => {
  try {
    const data = createSectionSchema.parse(req.body);
    const section = await AcademicSection.create({
      ...data,
      slug: await uniqueSlug(data.title),
      displayOrder: await AcademicSection.countDocuments(),
    });
    res.status(201).json({ section: sectionSummary(section) });
  } catch (error) {
    if (error.name === "ZodError")
      return res.status(400).json({ message: "Provide a valid section title and description." });
    if (error.code === 11000)
      return res.status(409).json({ message: "A section with that title already exists." });
    next(error);
  }
});

adminRouter.patch("/reorder", async (req, res, next) => {
  try {
    const { ids } = orderSchema.parse(req.body);
    const sections = await orderedDocuments(
      AcademicSection,
      {},
      ids,
      "Provide every section exactly once.",
    );
    res.json({ sections: sections.map(sectionSummary) });
  } catch (error) {
    if (error.name === "ZodError")
      return res.status(400).json({ message: "Invalid academic section order." });
    next(error);
  }
});

adminRouter.patch("/:sectionId/folders/reorder", async (req, res, next) => {
  try {
    if (!validId(req.params.sectionId))
      return res.status(400).json({ message: "Invalid academic section ID." });
    const { ids } = orderSchema.parse(req.body);
    const folders = await orderedDocuments(
      AcademicFolder,
      { sectionId: req.params.sectionId },
      ids,
      "Provide every folder in this section exactly once.",
    );
    res.json({ folders: folders.map(folderSummary) });
  } catch (error) {
    if (error.name === "ZodError")
      return res.status(400).json({ message: "Invalid folder order." });
    next(error);
  }
});

adminRouter.post("/:sectionId/folders", async (req, res, next) => {
  try {
    if (!validId(req.params.sectionId))
      return res.status(400).json({ message: "Invalid academic section ID." });
    const { title } = folderSchema.parse(req.body);
    const section = await AcademicSection.findById(req.params.sectionId).select("_id");
    if (!section) return res.status(404).json({ message: "Academic section not found." });
    const lastFolder = await AcademicFolder.findOne({ sectionId: section._id })
      .sort({ displayOrder: -1 })
      .select("displayOrder")
      .lean();
    const folder = await AcademicFolder.create({
      sectionId: section._id,
      title,
      isPublished: false,
      displayOrder: (lastFolder?.displayOrder ?? -1) + 1,
    });
    res.status(201).json({ folder: folderSummary(folder) });
  } catch (error) {
    if (error.name === "ZodError")
      return res.status(400).json({ message: "Provide a valid folder name." });
    next(error);
  }
});

adminRouter.patch("/:sectionId/folders/:folderId", async (req, res, next) => {
  try {
    if (!validId(req.params.sectionId) || !validId(req.params.folderId))
      return res.status(400).json({ message: "Invalid academic folder ID." });
    const data = updateFolderSchema.parse(req.body);
    const folder = await AcademicFolder.findOne({
      _id: req.params.folderId,
      sectionId: req.params.sectionId,
    });
    if (!folder) return res.status(404).json({ message: "Academic folder not found." });
    Object.assign(folder, data);
    await folder.save();
    res.json({ folder: folderSummary(folder) });
  } catch (error) {
    if (error.name === "ZodError")
      return res.status(400).json({ message: "Invalid folder update." });
    next(error);
  }
});

adminRouter.delete("/:sectionId/folders/:folderId", async (req, res, next) => {
  try {
    if (!validId(req.params.sectionId) || !validId(req.params.folderId))
      return res.status(400).json({ message: "Invalid academic folder ID." });
    const folder = await AcademicFolder.findOne({
      _id: req.params.folderId,
      sectionId: req.params.sectionId,
    });
    if (!folder) return res.status(404).json({ message: "Academic folder not found." });
    await removeFolderContent(folder._id);
    await folder.deleteOne();
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

adminRouter.patch("/:sectionId", async (req, res, next) => {
  try {
    if (!validId(req.params.sectionId))
      return res.status(400).json({ message: "Invalid academic section ID." });
    const data = updateSectionSchema.parse(req.body);
    const section = await AcademicSection.findById(req.params.sectionId);
    if (!section) return res.status(404).json({ message: "Academic section not found." });
    if (data.title !== undefined) {
      section.title = data.title;
      section.slug = await uniqueSlug(data.title, section._id);
    }
    if (data.description !== undefined) section.description = data.description;
    if (data.isPublished !== undefined) section.isPublished = data.isPublished;
    if (data.isPinned !== undefined) section.isPinned = data.isPinned;
    await section.save();
    res.json({ section: sectionSummary(section) });
  } catch (error) {
    if (error.name === "ZodError")
      return res.status(400).json({ message: "Invalid section update." });
    if (error.code === 11000)
      return res.status(409).json({ message: "A section with that title already exists." });
    next(error);
  }
});

adminRouter.delete("/:sectionId", async (req, res, next) => {
  try {
    if (!validId(req.params.sectionId))
      return res.status(400).json({ message: "Invalid academic section ID." });
    const section = await AcademicSection.findById(req.params.sectionId);
    if (!section) return res.status(404).json({ message: "Academic section not found." });
    const folders = await AcademicFolder.find({ sectionId: section._id }).select("_id");
    for (const folder of folders) await removeFolderContent(folder._id);
    await AcademicFolder.deleteMany({ sectionId: section._id });
    await section.deleteOne();
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

adminRouter.post("/folders/:folderId/content", async (req, res, next) => {
  try {
    if (!validId(req.params.folderId))
      return res.status(400).json({ message: "Invalid academic folder ID." });
    const parsedContent = createContentSchema.parse(req.body);
    const allowDuplicate = parsedContent.contentType === "text" && parsedContent.allowDuplicate;
    const data = { ...parsedContent };
    if (data.contentType === "text") delete data.allowDuplicate;
    const folder = await AcademicFolder.findById(req.params.folderId).select("_id");
    if (!folder) return res.status(404).json({ message: "Academic folder not found." });
    if (data.contentType === "text" && !allowDuplicate) {
      const duplicate = await FolderContent.exists({
        folderId: folder._id,
        $or: [{ contentType: "text" }, { contentType: { $exists: false } }],
        title: data.title,
        textContent: data.textContent,
      });
      if (duplicate)
        return res.status(409).json({ message: "This text content already exists in the folder." });
    }
    const lastContent = await FolderContent.findOne({ folderId: folder._id })
      .sort({ displayOrder: -1 })
      .select("displayOrder")
      .lean();
    const content = await FolderContent.create({
      ...data,
      folderId: folder._id,
      displayOrder: (lastContent?.displayOrder ?? -1) + 1,
    });
    res.status(201).json({ content: contentSummary(content) });
  } catch (error) {
    if (error.name === "ZodError")
      return res.status(400).json({ message: "Provide a valid content type, title and body." });
    next(error);
  }
});

adminRouter.patch("/folders/:folderId/content/reorder", async (req, res, next) => {
  try {
    if (!validId(req.params.folderId))
      return res.status(400).json({ message: "Invalid academic folder ID." });
    const { ids } = orderSchema.parse(req.body);
    const contents = await orderedDocuments(
      FolderContent,
      { folderId: req.params.folderId },
      ids,
      "Provide every content block in this folder exactly once.",
    );
    res.json({ contents: contents.map(contentSummary) });
  } catch (error) {
    if (error.name === "ZodError")
      return res.status(400).json({ message: "Invalid content order." });
    next(error);
  }
});

adminRouter.patch("/folders/:folderId/content/:contentId", async (req, res, next) => {
  try {
    if (!validId(req.params.folderId) || !validId(req.params.contentId))
      return res.status(400).json({ message: "Invalid folder content ID." });
    const data = updateContentSchema.parse(req.body);
    const content = await FolderContent.findOne({
      _id: req.params.contentId,
      folderId: req.params.folderId,
    });
    if (!content) return res.status(404).json({ message: "Folder content not found." });
    const currentType = content.contentType ?? (content.file ? "file" : "text");
    const nextType = data.contentType ?? currentType;
    if (
      currentType === "file" &&
      (data.contentType !== undefined ||
        data.textContent !== undefined ||
        data.codeContent !== undefined ||
        data.language !== undefined)
    ) {
      return res.status(400).json({ message: "File content type cannot be changed." });
    }
    if (nextType === "code" && currentType !== "code" && data.codeContent === undefined)
      return res.status(400).json({ message: "Code content is required when changing to Code." });
    if (nextType === "text" && currentType !== "text" && data.textContent === undefined)
      return res.status(400).json({ message: "Text content is required when changing to Text." });
    if (nextType === "code" && data.language === undefined && currentType !== "code")
      return res.status(400).json({ message: "Choose a programming language for Code content." });
    if (nextType === "text" && data.codeContent !== undefined)
      return res.status(400).json({ message: "Text content cannot include code content." });
    if (nextType === "code" && data.textContent !== undefined)
      return res.status(400).json({ message: "Code content cannot include text content." });
    if (currentType !== nextType) {
      content.contentType = nextType;
      if (nextType === "code") content.textContent = "";
      else {
        content.codeContent = undefined;
        content.language = undefined;
      }
    }
    Object.assign(content, data);
    await content.save();
    res.json({ content: contentSummary(content) });
  } catch (error) {
    if (error.name === "ZodError")
      return res.status(400).json({ message: "Invalid folder content update." });
    next(error);
  }
});

adminRouter.delete("/folders/:folderId/content/:contentId", async (req, res, next) => {
  try {
    if (!validId(req.params.folderId) || !validId(req.params.contentId))
      return res.status(400).json({ message: "Invalid folder content ID." });
    const content = await FolderContent.findOne({
      _id: req.params.contentId,
      folderId: req.params.folderId,
    }).select("+file.storageKey");
    if (!content) return res.status(404).json({ message: "Folder content not found." });
    if (content.file?.storageKey) await deleteObject(getPublicBucket(), content.file.storageKey);
    await content.deleteOne();
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

adminRouter.post("/folders/:folderId/files", upload.array("files", 10), async (req, res, next) => {
  const storageKeys = [];
  const contentIds = [];
  try {
    if (!validId(req.params.folderId))
      return res.status(400).json({ message: "Invalid academic folder ID." });
    const folder = await AcademicFolder.findById(req.params.folderId).select("_id");
    if (!folder) return res.status(404).json({ message: "Academic folder not found." });
    if (!req.files?.length)
      return res.status(400).json({ message: "Choose at least one file to upload." });
    if (req.files.some((file) => file.originalname.length > 255))
      return res.status(400).json({ message: "File names cannot exceed 255 characters." });

    const lastContent = await FolderContent.findOne({ folderId: folder._id })
      .sort({ displayOrder: -1 })
      .select("displayOrder")
      .lean();
    let displayOrder = (lastContent?.displayOrder ?? -1) + 1;
    const contents = [];
    for (const file of req.files) {
      const storageKey = await uploadBuffer(getPublicBucket(), file);
      storageKeys.push(storageKey);
      const content = await FolderContent.create({
        folderId: folder._id,
        contentType: "file",
        title:
          path.basename(file.originalname, path.extname(file.originalname)) || file.originalname,
        file: {
          originalName: file.originalname,
          storageKey,
          fileType: path.extname(file.originalname).slice(1).toUpperCase(),
          mimeType: file.mimetype,
          size: file.size,
        },
        isPublished: true,
        displayOrder,
      });
      displayOrder += 1;
      contentIds.push(content._id);
      contents.push(content);
    }
    res.status(201).json({ contents: contents.map(contentSummary) });
  } catch (error) {
    const cleanupErrors = [];
    if (contentIds.length) {
      try {
        await FolderContent.deleteMany({ _id: { $in: contentIds } });
      } catch (cleanupError) {
        cleanupErrors.push(cleanupError);
      }
    }
    for (const storageKey of storageKeys) {
      try {
        await deleteObject(getPublicBucket(), storageKey);
      } catch (cleanupError) {
        cleanupErrors.push(cleanupError);
      }
    }
    if (cleanupErrors.length) {
      next(
        new AggregateError([error, ...cleanupErrors], "Upload failed and cleanup was incomplete."),
      );
      return;
    }
    next(error);
  }
});

export { adminRouter as adminAcademicSectionRoutes };
export default publicRouter;
