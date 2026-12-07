import jwt from "jsonwebtoken";
import type { Types } from "mongoose";
import { requiredEnv } from "../config/env.js";

export function verifySessionToken(token: unknown) {
  if (typeof token !== "string") throw new Error("Missing session token");
  const claims = jwt.verify(token, requiredEnv("JWT_SECRET"), { algorithms: ["HS256"] });
  if (typeof claims === "string") throw new Error("Invalid session");
  const userId: unknown = claims.userId;
  return { userId, exp: claims.exp };
}

export function generateToken(userId: string | Types.ObjectId) {
  return jwt.sign({ userId }, requiredEnv("JWT_SECRET"), { expiresIn: "7d" });
}
