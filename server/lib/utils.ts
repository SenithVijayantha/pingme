import jwt from "jsonwebtoken";
import type { Types } from "mongoose";
import { requiredEnv } from "../config/env.js";

/**
 * Verifies a JWT session token and extracts its user ID and expiration time.
 *
 * @param token - The session token to verify.
 * @returns An object containing the user ID and token expiration timestamp.
 * @throws {Error} If the token is not a string or the decoded payload is invalid.
 * @throws {JsonWebTokenError} If the token is malformed or its signature is invalid.
 * @throws {TokenExpiredError} If the token has expired.
 * @throws {NotBeforeError} If the token is not yet active.
 */
export function verifySessionToken(token: unknown) {
  if (typeof token !== "string") throw new Error("Missing session token");

  const claims = jwt.verify(token, requiredEnv("JWT_SECRET"), {
    algorithms: ["HS256"],
  });
  if (typeof claims === "string") throw new Error("Invalid session");
  const userId: unknown = claims.userId;

  return { userId, exp: claims.exp };
}

/**
 * Generates a signed JWT session token for the specified user.
 *
 * @param userId - The user's unique identifier as a string or MongoDB ObjectId.
 * @returns A signed JWT that expires after 7 days.
 * @throws {Error} If the JWT secret is missing or token signing fails.
 */
export function generateToken(userId: string | Types.ObjectId) {
  return jwt.sign({ userId }, requiredEnv("JWT_SECRET"), { expiresIn: "7d" });
}
