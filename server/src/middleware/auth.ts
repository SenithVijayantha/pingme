import type { RequestHandler } from "express";
import User from "../modules/user/user.model.js";
import { verifySessionToken } from "../lib/utils.js";

/**
 * Authentication middleware that protects routes by verifying the session token
 * and retrieving the associated user from the database.
 *
 * @param req - The incoming request containing the session token cookie.
 * @param res - The response object used to return authentication errors.
 * @param next - The callback used to proceed to the next middleware or
 * forward unexpected errors to the error-handling middleware.
 *
 * @remarks
 * Returns a 401 Unauthorized response if the session token is missing,
 * invalid, expired, contains an invalid user ID, or the user does not exist.
 * On successful authentication, attaches the user to `req.user`,
 * excluding the password field.
 */
export const protectRoute: RequestHandler = async (req, res, next) => {
  const unauthorized = () =>
    res.status(401).json({ success: false, message: "Please sign in again" });

  let userId;

  try {
    userId = verifySessionToken(req.cookies.token).userId;
  } catch {
    return unauthorized();
  }

  if (typeof userId !== "string") return unauthorized();

  try {
    const user = await User.findById(userId).select("-password");
    if (!user) return unauthorized();

    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
};
