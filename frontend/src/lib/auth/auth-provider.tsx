"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api, refreshSession, setAccessToken } from "../api/client";
import type { components } from "../api/schema";
import type { LoginInput, RegisterInput } from "./schemas";

type AuthState = {
  user: components["schemas"]["UserResponse"] | null;
  status: "loading" | "authenticated" | "guest";
};

type AuthContextValue = AuthState & {
  login(input: LoginInput): Promise<void>;
  register(input: RegisterInput): Promise<void>;
  logout(): Promise<void>;
};

export class ApiError extends Error {
  readonly errors: Record<string, string> = {};

  constructor(readonly status: number, problem: unknown) {
    super(
      typeof problem === "object" &&
        problem !== null &&
        "detail" in problem &&
        typeof problem.detail === "string"
        ? problem.detail
        : "Không thể thực hiện yêu cầu. Vui lòng thử lại.",
    );
    this.name = "ApiError";

    if (
      typeof problem === "object" &&
      problem !== null &&
      "errors" in problem &&
      typeof problem.errors === "object" &&
      problem.errors !== null
    ) {
      for (const [field, message] of Object.entries(problem.errors)) {
        if (typeof message === "string") this.errors[field] = message;
      }
    }
  }
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ user: null, status: "loading" });

  useEffect(() => {
    let active = true;

    void refreshSession().then((session) => {
      if (active) {
        setState({
          user: session?.user ?? null,
          status: session ? "authenticated" : "guest",
        });
      }
    });

    return () => {
      active = false;
    };
  }, []);

  async function login(input: LoginInput): Promise<void> {
    const { data, error, response } = await api.POST("/api/auth/login", {
      body: input,
    });
    if (!response.ok || !data) throw new ApiError(response.status, error);

    setAccessToken(data.accessToken);
    setState({ user: data.user, status: "authenticated" });
  }

  async function register(input: RegisterInput): Promise<void> {
    const { email, password, fullName } = input;
    const { data, error, response } = await api.POST("/api/auth/register", {
      body: { email, password, fullName },
    });
    if (!response.ok || !data) throw new ApiError(response.status, error);

    setAccessToken(data.accessToken);
    setState({ user: data.user, status: "authenticated" });
  }

  async function logout(): Promise<void> {
    try {
      await api.POST("/api/auth/logout");
    } finally {
      setAccessToken(null);
      setState({ user: null, status: "guest" });
    }
  }

  return (
    <AuthContext.Provider value={{ ...state, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth phải được dùng trong AuthProvider");
  return context;
}
