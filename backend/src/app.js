import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import adminRoutes from "./routes/adminRoutes.js";
import resourceRoutes from "./routes/resourceRoutes.js";
import privateFolderRoutes from "./routes/privateFolderRoutes.js";
import academicSectionRoutes, {
  adminAcademicSectionRoutes,
} from "./routes/academicSectionRoutes.js";
import { notFound, errorHandler } from "./middleware/errorHandler.js";

export function createApp() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  app.use(cors({
    origin(origin, callback) {
      const configuredOrigins = (process.env.FRONTEND_URL || "http://localhost:5173,http://localhost:8080")
        .split(",")
        .map((value) => value.trim());
      const devOrigins = process.env.NODE_ENV === "production"
        ? []
        : ["http://localhost:5173", "http://localhost:8080", "http://127.0.0.1:5173", "http://127.0.0.1:8080"];
      if (!origin || configuredOrigins.includes(origin) || devOrigins.includes(origin)) return callback(null, true);
      callback(new Error("Origin is not allowed by CORS"));
    },
    credentials: true,
  }));
  app.use(cookieParser());
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true, limit: "1mb" }));

  app.get("/api/health", (req, res) => res.json({ status: "ok" }));
  app.use("/api/admin", adminRoutes);
  app.use("/api/admin/resources", resourceRoutes);
  app.use("/api/resources", resourceRoutes);
  app.use("/api/private-folders", privateFolderRoutes);
  app.use("/api/academic-sections", academicSectionRoutes);
  app.use("/api/admin/academic-sections", adminAcademicSectionRoutes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
