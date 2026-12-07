import { type ErrorRequestHandler } from "express";
import type { RequestHandler } from "express";
import { MAX_IMAGE_SIZE } from "../constants/index.js";

/**
 * Error-handling middleware that handles oversized request bodies.
 *
 * @param error - The error received from preceding middleware.
 * @param _req - The incoming request, unused by this middleware.
 * @param res - The response object used to return the error response.
 * @param next - The callback used to forward unhandled errors.
 *
 * @remarks
 * Returns a 413 Payload Too Large response when the request body exceeds
 * the configured size limit. All other errors are forwarded to the next
 * error-handling middleware.
 */
export const handleBodyError: ErrorRequestHandler = (
  error: unknown,
  _req,
  res,
  next,
) => {
  if (
    typeof error === "object" &&
    error !== null &&
    "type" in error &&
    error.type === "entity.too.large"
  ) {
    return res.status(413).json({
      success: false,
      message: "Request body must be 5 MiB or smaller.",
    });
  }
  next(error);
};

/**
 * Middleware that enforces a maximum decoded image size of 3 MiB
 * for Base64-encoded image fields in the request body.
 *
 * @remarks
 * Inspects the `image` and `profilePic` fields, skipping missing values
 * and strings that are not data URLs.
 * Returns a 413 Payload Too Large response if an image exceeds
 * the configured size limit. Otherwise, proceeds to the next middleware.
 */
export const validateImageSize: RequestHandler = (req, res, next) => {
  for (const image of [req.body?.image, req.body?.profilePic]) {
    if (typeof image !== "string" || !image.startsWith("data:")) continue;

    const payload = image.slice(image.indexOf(",") + 1);

    if (Buffer.byteLength(payload, "base64") > MAX_IMAGE_SIZE) {
      return res.status(413).json({
        success: false,
        message: "Images must be 3 MiB or smaller.",
      });
    }
  }

  next();
};
