// Only import this module from server code.
import createClient from "openapi-fetch";
import type { paths } from "./schema";

export const serverApi = createClient<paths>({
  baseUrl: process.env.BACKEND_URL ?? "http://localhost:8081",
});
