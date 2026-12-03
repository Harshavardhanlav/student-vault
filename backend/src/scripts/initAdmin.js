import "dotenv/config";
import bcrypt from "bcryptjs";
import { connectDatabase } from "../config/database.js";
import Admin from "../models/Admin.js";

await connectDatabase();
const username = process.env.ADMIN_USERNAME;
const password = process.env.ADMIN_INITIAL_PASSWORD;
if (!username || !password) throw new Error("ADMIN_USERNAME and ADMIN_INITIAL_PASSWORD are required");
const count = await Admin.countDocuments();
if (count > 0) {
  console.log("An admin account already exists; no changes made.");
  process.exit(0);
}
await Admin.create({ username, passwordHash: await bcrypt.hash(password, 12) });
console.log(`Initial admin "${username}" created.`);
process.exit(0);
