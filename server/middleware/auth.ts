import type { RequestHandler } from "express";
import User from "../models/userModel.js";
import { verifySessionToken } from "../lib/utils.js";

export const protectRoute: RequestHandler = async (req, res, next) => {
  const unauthorized = () => res.status(401).json({ success: false, message: "Please sign in again" });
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
