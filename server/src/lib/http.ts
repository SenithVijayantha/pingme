import type { Request } from "express";
import type { UserRecord } from "../modules/user/user.model.js";

export type PublicUser = Omit<UserRecord, "password">;
export type Failure = { success: false; message?: string };

declare module "express-serve-static-core" {
  interface Request {
    user?: PublicUser;
  }
}

/**
 * Retrieves the authenticated user from the request.
 *
 * @param req - The request object containing the authenticated user.
 * @returns The authenticated user associated with the current request.
 * @throws {Error} If the authenticated user is missing from the request.
 */
export function sessionUser(req: Pick<Request, "user">) {
  if (!req.user) throw new Error("Authenticated user missing");
  return req.user;
}

/**
 * Extracts the error message from an unknown error value.
 *
 * @param error - The error value to inspect.
 * @returns The error message if it exists and is a string; otherwise, undefined.
 */
export function errorMessage(error: unknown) {
  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    return error.message;
  }
}
