import { apiRequest } from "@/lib/api";

export interface AnalyticsOverview {
  academicFiles: number;
  resourceFolders: number;
  activePrivateFolders: number;
  expiredPrivateFolders: number;
  academicDownloads: number;
  academicViews: number;
}

export const analyticsService = {
  overview: () => apiRequest<AnalyticsOverview>("/api/admin/analytics/overview"),
  downloads: () => apiRequest<{ data: unknown[] }>("/api/admin/analytics/downloads"),
  views: () => apiRequest<{ data: unknown[] }>("/api/admin/analytics/views"),
};
