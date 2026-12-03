import "dotenv/config";
import crypto from "crypto";
import { connectDatabase } from "./config/database.js";
import { initStorageBuckets } from "./config/gridfs.js";
import { createApp } from "./app.js";
import { startExpirationJob } from "./jobs/expirationJob.js";
import AcademicFolder from "./models/AcademicFolder.js";
import AcademicSection from "./models/AcademicSection.js";
import FolderContent from "./models/FolderContent.js";
import { migrateAcademicFolders } from "./services/vivaMigration.js";

function validateEnvironment() {
  if (!process.env.MONGO_URI && !process.env.MONGODB_URI) {
    throw new Error("MONGO_URI or MONGODB_URI is required");
  }
  if (!process.env.JWT_SECRET) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("JWT_SECRET is required in production");
    }
    process.env.JWT_SECRET = crypto.randomBytes(48).toString("hex");
    console.warn("JWT_SECRET was not configured; using a development-only ephemeral secret");
  }
}

validateEnvironment();
await connectDatabase();
initStorageBuckets();
await Promise.all([AcademicSection.init(), AcademicFolder.init(), FolderContent.init()]);
const migrationResult = await migrateAcademicFolders();
if (migrationResult.migratedQuestions) {
  console.log(
    `Migrated ${migrationResult.migratedQuestions} legacy viva questions into ${migrationResult.migratedSubjects} academic folder(s).`,
  );
}
if (migrationResult.migratedExistingContent) {
  console.log(
    `Moved ${migrationResult.migratedExistingContent} existing academic content record(s) into folders.`,
  );
}

const app = createApp();
const port = Number(process.env.PORT) || 5000;
startExpirationJob();

app.listen(port, () => {
  console.log(`Student Vault API listening on port ${port}`);
});
