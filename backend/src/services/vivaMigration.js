import mongoose from "mongoose";

import AcademicFolder from "../models/AcademicFolder.js";
import AcademicSection from "../models/AcademicSection.js";
import FolderContent from "../models/FolderContent.js";
import VivaQuestion from "../models/VivaQuestion.js";

const SUBJECT_NAMES = {
  flutter: "Flutter",
  adsa: "ADSA",
  dwdm: "DWDM",
  fsd: "FSD",
};

function normalizeText(value) {
  return value.replace(/\s+/g, " ").trim();
}

function formatQuestions(questions) {
  const lines = [];
  let currentExperiment = null;
  let questionNumber = 0;
  let experimentNumber = 0;

  for (const question of questions) {
    const experimentTitle = question.experimentTitle?.trim() || "";
    if (experimentTitle !== currentExperiment) {
      if (lines.length) lines.push("");
      currentExperiment = experimentTitle;
      questionNumber = 0;
      if (experimentTitle) {
        experimentNumber += 1;
        lines.push(`Experiment ${experimentNumber}: ${experimentTitle}`, "");
      }
    }

    questionNumber += 1;
    lines.push(`Q${questionNumber}. ${question.question}`, question.answer, "");
  }

  return lines.join("\n").trim();
}

function subjectFromContent(content) {
  const storedSubject = content.legacySubject?.trim().toLowerCase();
  if (storedSubject && SUBJECT_NAMES[storedSubject]) return storedSubject;

  const title = content.title?.trim() ?? "";
  const match = /^(flutter|adsa|dwdm|fsd)(?:\b|$)/i.exec(title);
  return match?.[1]?.toLowerCase() ?? null;
}

async function ensureFolder(section, title, migrationKey, displayOrder) {
  let folder = await AcademicFolder.findOne({ migrationKey }).select("+migrationKey");
  if (folder) return folder;

  const escapedTitle = title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  folder = await AcademicFolder.findOne({
    sectionId: section._id,
    title: new RegExp(`^${escapedTitle}$`, "i"),
  });
  if (folder) {
    folder.migrationKey = migrationKey;
    await folder.save();
    return folder;
  }

  try {
    return await AcademicFolder.create({
      sectionId: section._id,
      title,
      isPublished: section.isPublished,
      displayOrder,
      migrationKey,
    });
  } catch (error) {
    if (error?.code !== 11000) throw error;
    folder = await AcademicFolder.findOne({ migrationKey }).select("+migrationKey");
    if (!folder) throw error;
    return folder;
  }
}

async function migrateExistingSectionContent() {
  const collection = mongoose.connection.db.collection("sectioncontents");
  const records = await collection
    .find({ folderId: { $exists: false }, sectionId: { $exists: true } })
    .toArray();
  let migratedRecords = 0;

  for (const record of records) {
    const section = await AcademicSection.findById(record.sectionId);
    if (!section) {
      throw new Error(
        `Cannot migrate section content ${record._id}: its parent section is missing.`,
      );
    }
    const subject = subjectFromContent(record);
    const folderTitle = subject ? SUBJECT_NAMES[subject] : "General";
    const migrationKey = `legacy-section:${section._id}:${subject ?? "general"}`;
    const displayOrder = subject
      ? Object.keys(SUBJECT_NAMES).indexOf(subject)
      : await AcademicFolder.countDocuments({ sectionId: section._id });
    const folder = await ensureFolder(section, folderTitle, migrationKey, displayOrder);

    const result = await collection.updateOne(
      { _id: record._id, folderId: { $exists: false } },
      {
        $set: { folderId: folder._id },
        $unset: { sectionId: "" },
      },
    );
    migratedRecords += result.modifiedCount;
  }

  return migratedRecords;
}

async function ensureLegacyVivaSection() {
  return AcademicSection.findOneAndUpdate(
    { slug: "lab-viva-questions" },
    {
      $setOnInsert: {
        title: "Lab Viva Questions",
        description: "Subject-wise lab external viva questions and answers.",
        slug: "lab-viva-questions",
        isPublished: true,
        isPinned: false,
        displayOrder: 0,
      },
    },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  );
}

async function migrateLegacyVivaQuestions() {
  const questions = await VivaQuestion.find({})
    .sort({ subject: 1, order: 1, _id: 1 })
    .select("subject experimentTitle question answer order")
    .lean();
  if (!questions.length) return { migratedSubjects: 0, migratedQuestions: 0 };

  const section = await ensureLegacyVivaSection();
  const grouped = new Map();
  let migratedSubjects = 0;
  let migratedQuestions = 0;
  for (const question of questions) {
    const subjectQuestions = grouped.get(question.subject) ?? [];
    subjectQuestions.push(question);
    grouped.set(question.subject, subjectQuestions);
  }

  for (const [subject, subjectQuestions] of grouped) {
    const title = SUBJECT_NAMES[subject] ?? subject.toUpperCase();
    const folder = await ensureFolder(
      section,
      title,
      `legacy-section:${section._id}:${subject}`,
      Object.keys(SUBJECT_NAMES).indexOf(subject),
    );
    const textContent = formatQuestions(subjectQuestions);
    const existing = await FolderContent.find({
      folderId: folder._id,
      contentType: "text",
    })
      .select("textContent +migrationKey")
      .lean();
    const matchingContent = existing.find(
      (content) => normalizeText(content.textContent ?? "") === normalizeText(textContent),
    );

    if (matchingContent) {
      if (!matchingContent.migrationKey) {
        await FolderContent.updateOne(
          { _id: matchingContent._id, migrationKey: { $exists: false } },
          { $set: { migrationKey: `legacy-viva:${subject}` } },
        );
      }
      continue;
    }

    await FolderContent.findOneAndUpdate(
      { migrationKey: `legacy-viva:${subject}` },
      {
        $setOnInsert: {
          folderId: folder._id,
          contentType: "text",
          title: `${title} Viva Questions`,
          textContent,
          isPublished: true,
          displayOrder: subjectQuestions[0]?.order ?? 0,
          migrationKey: `legacy-viva:${subject}`,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    migratedSubjects += 1;
    migratedQuestions += subjectQuestions.length;
  }

  return { migratedSubjects, migratedQuestions };
}

export async function migrateAcademicFolders() {
  const migratedExistingContent = await migrateExistingSectionContent();
  const viva = await migrateLegacyVivaQuestions();
  return { migratedExistingContent, ...viva };
}
