import { rateLimit } from "express-rate-limit";

/**
 * Creates rate-limiting middleware for authentication endpoints.
 *
 * @param limit - The maximum number of requests allowed per client IP
 * within a 15-minute window.
 * @returns Express middleware that enforces the configured rate limit.
 *
 * @remarks
 * Uses an in-memory store to track request counts. Returns a
 * 429 Too Many Requests response when the limit is exceeded.
 * Includes standardized rate-limit headers and disables legacy headers.
 */
export function limitAuthAttempts(limit: number) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: {
      success: false,
      message: "Too many attempts. Try again later.",
    },
  });
}
