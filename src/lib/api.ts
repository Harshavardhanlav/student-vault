export const API_BASE_URL = import.meta.env["VITE_API_BASE_URL"] || "http://localhost:5000";

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    const requestOptions: RequestInit = { ...options, credentials: "include" };
    if (options.headers) requestOptions.headers = options.headers;
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...requestOptions,
    });
  } catch (error) {
    console.error(`API request failed: ${path}`, error);
    throw new Error(
      `Backend unavailable at ${API_BASE_URL}. Check that the API server is running.`,
    );
  }
  const contentType = response.headers.get("content-type") || "";
  const body = contentType.includes("application/json") ? await response.json() : null;
  if (!response.ok) throw new Error(body?.message || `Request failed (${response.status})`);
  return body as T;
}

export function apiDownloadUrl(path: string) {
  return `${API_BASE_URL}${path}`;
}

export async function apiFileRequest(path: string, token: string, role: "owner" | "viewer") {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      headers: { [role === "owner" ? "x-owner-token" : "x-viewer-token"]: token },
    });
  } catch (error) {
    console.error(`File request failed: ${path}`, error);
    throw new Error(
      `Backend unavailable at ${API_BASE_URL}. Check that the API server is running.`,
    );
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.message || `File request failed (${response.status})`);
  }
  return URL.createObjectURL(await response.blob());
}
