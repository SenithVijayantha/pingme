import type { Request } from "express";
import type { UserRecord } from "../models/userModel.js";

export type PublicUser = Omit<UserRecord, "password">;
export type Failure = { success: false; message?: string };

declare module "express-serve-static-core" {
  interface Request {
    user?: PublicUser;
  }
}

export function sessionUser(req: Pick<Request, "user">) {
  if (!req.user) throw new Error("Authenticated user missing");
  return req.user;
}

export function errorMessage(error: unknown) {
  if (typeof error === "object" && error !== null && "message" in error && typeof error.message === "string") {
    return error.message;
  }
}
