import { requiredEnv } from "./env.js";

export const allowedOrigins = requiredEnv("CORS_ORIGINS")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
