import createClient from "openapi-fetch";
import type { components, paths } from "./schema";

type AuthResponse = components["schemas"]["AuthResponse"];

let accessToken: string | null = null;
let refreshPromise: Promise<AuthResponse | null> | null = null;

export const api = createClient<paths>({ baseUrl: "" });

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function refreshSession(): Promise<AuthResponse | null> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const { data, response } = await api.POST("/api/auth/refresh");
      if (!response.ok || !data) {
        setAccessToken(null);
        return null;
      }

      setAccessToken(data.accessToken);
      return data;
    } catch {
      setAccessToken(null);
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

const retryRequests = new WeakMap<Request, Request>();

api.use({
  onRequest({ request, schemaPath }) {
    if (accessToken) {
      request.headers.set("Authorization", `Bearer ${accessToken}`);
    }

    if (!schemaPath.startsWith("/api/auth/")) {
      // Clone before fetch consumes the body so a retry can preserve it.
      retryRequests.set(request, request.clone());
    }
  },
  async onResponse({ request, response, schemaPath, options }) {
    const retry = retryRequests.get(request);
    retryRequests.delete(request);

    if (response.status !== 401 || schemaPath.startsWith("/api/auth/") || !retry) {
      return;
    }

    const session = await refreshSession();
    if (!session) return;

    retry.headers.set("Authorization", `Bearer ${session.accessToken}`);
    // Fetch directly so another 401 cannot enter the refresh middleware again.
    return options.fetch(retry);
  },
});
