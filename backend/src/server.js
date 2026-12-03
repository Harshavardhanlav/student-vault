import "dotenv/config";
import crypto from "crypto";
import { connectDatabase } from "./config/database.js";
import { initStorageBuckets } from "./config/gridfs.js";
import { createApp } from "./app.js";
import { startExpirationJob } from "./jobs/expirationJob.js";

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

const app = createApp();
const port = Number(process.env.PORT) || 5000;
startExpirationJob();

app.listen(port, () => {
  console.log(`Student Vault API listening on port ${port}`);
});
