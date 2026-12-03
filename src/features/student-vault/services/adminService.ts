import { apiRequest } from "@/lib/api";

export const adminService = {
  login: (username: string, password: string) =>
    apiRequest<{ admin: { username: string } }>("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    }),
  session: () => apiRequest<{ admin: { username: string } | null }>("/api/admin/session"),
  logout: () => apiRequest<{ success: boolean }>("/api/admin/logout", { method: "POST" }),
  overview: () => apiRequest<Record<string, number>>("/api/admin/analytics/overview"),
};
