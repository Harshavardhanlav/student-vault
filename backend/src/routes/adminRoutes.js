import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import rateLimit from "express-rate-limit";
import Admin from "../models/Admin.js";
import Analytics from "../models/Analytics.js";
import ResourceFolder from "../models/ResourceFolder.js";
import AcademicFile from "../models/File.js";
import PrivateFolder from "../models/PrivateFolder.js";
import { requireAdmin } from "../middleware/adminAuth.js";

const router = express.Router();
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
});

router.post("/login", loginLimiter, async (req, res, next) => {
  try {
    const { username, password } = req.body;
    const admin = await Admin.findOne({ username: String(username || "").trim() });
    if (!admin || !(await bcrypt.compare(String(password || ""), admin.passwordHash))) {
      return res.status(401).json({ message: "Invalid username or password" });
    }
    admin.lastLogin = new Date();
    await admin.save();
    const token = jwt.sign({ sub: String(admin._id), role: "admin" }, process.env.JWT_SECRET, {
      expiresIn: "8h",
    });
    res.cookie("admin_token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
      maxAge: 8 * 60 * 60 * 1000,
    });
    res.json({ admin: { username: admin.username } });
  } catch (error) {
    next(error);
  }
});

router.post("/logout", (req, res) => {
  res.clearCookie("admin_token");
  res.json({ success: true });
});

router.get("/session", async (req, res, next) => {
  const token = req.cookies?.admin_token;
  if (!token) return res.json({ admin: null });
  try {
    const claims = jwt.verify(token, process.env.JWT_SECRET);
    if (claims.role !== "admin" || typeof claims.sub !== "string") {
      res.clearCookie("admin_token");
      return res.json({ admin: null });
    }
    const admin = await Admin.findById(claims.sub).select("username");
    if (!admin) res.clearCookie("admin_token");
    return res.json({ admin });
  } catch (error) {
    if (error.name === "JsonWebTokenError" || error.name === "TokenExpiredError") {
      res.clearCookie("admin_token");
      return res.json({ admin: null });
    }
    return next(error);
  }
});

router.get("/analytics/overview", requireAdmin, async (req, res) => {
  const [academicFiles, resourceFolders, activePrivate, expiredPrivate, downloads, views] =
    await Promise.all([
      AcademicFile.countDocuments(),
      ResourceFolder.countDocuments(),
      PrivateFolder.countDocuments({ status: "active", expiresAt: { $gt: new Date() } }),
      PrivateFolder.countDocuments({
        $or: [{ status: "expired" }, { expiresAt: { $lte: new Date() } }],
      }),
      Analytics.countDocuments({ eventType: "download", fileCategory: "academic" }),
      Analytics.countDocuments({ eventType: "view", fileCategory: "academic" }),
    ]);
  res.json({
    academicFiles,
    resourceFolders,
    activePrivateFolders: activePrivate,
    expiredPrivateFolders: expiredPrivate,
    academicDownloads: downloads,
    academicViews: views,
  });
});

router.get("/analytics/downloads", requireAdmin, async (req, res) => {
  const data = await Analytics.find({ eventType: "download" }).sort({ createdAt: -1 }).limit(100);
  res.json({ data });
});

router.get("/analytics/views", requireAdmin, async (req, res) => {
  const data = await Analytics.find({ eventType: "view" }).sort({ createdAt: -1 }).limit(100);
  res.json({ data });
});

export default router;
