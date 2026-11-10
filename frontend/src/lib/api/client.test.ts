import { afterEach, expect, test, vi } from "vitest";
import type { components } from "./schema";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

test("shares one POST /api/auth/refresh between concurrent calls", async () => {
  const session: components["schemas"]["AuthResponse"] = {
    accessToken: "access-token",
    expiresIn: 900,
    user: {
      id: 1,
      email: "an@mail.com",
      fullName: "Nguyễn An",
      role: "CUSTOMER",
    },
  };
  const fetchMock = vi.fn().mockResolvedValue(Response.json(session));
  vi.stubGlobal("fetch", fetchMock);

  // Node's Request needs an origin; browsers resolve relative URLs themselves.
  const NativeRequest = globalThis.Request;
  vi.stubGlobal(
    "Request",
    class extends NativeRequest {
      constructor(input: RequestInfo | URL, init?: RequestInit) {
        super(
          typeof input === "string" ? new URL(input, "http://localhost") : input,
          init,
        );
      }
    },
  );

  const { refreshSession } = await import("./client");
  const first = refreshSession();
  const second = refreshSession();
  const [firstResult, secondResult] = await Promise.all([first, second]);

  expect(fetchMock).toHaveBeenCalledTimes(1);
  const request = fetchMock.mock.calls[0][0] as Request;
  expect(request.method).toBe("POST");
  expect(new URL(request.url).pathname).toBe("/api/auth/refresh");
  expect(firstResult).toEqual(session);
  expect(secondResult).toBe(firstResult);
});
