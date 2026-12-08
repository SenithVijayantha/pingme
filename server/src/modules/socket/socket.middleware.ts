import { verifySessionToken } from "../../lib/utils.js";
import User from "../user/user.model.js";
import type { ChatSocket } from "./socket.types.js";

/**
 * Admit an existing account with a valid, unexpired session cookie.
 * @param socket - Incoming connection after Engine.IO has parsed its cookies.
 * @param next - Continue admission or reject with the public authentication error.
 */
export async function authenticateSocket(
  socket: ChatSocket,
  next: (error?: Error) => void,
) {
  try {
    const cookies =
      "cookies" in socket.request ? socket.request.cookies : undefined;
    if (!cookies || typeof cookies !== "object" || !("token" in cookies)) {
      return next(new Error("Unauthorized"));
    }

    const session = verifySessionToken(cookies.token);
    if (typeof session.userId !== "string")
      return next(new Error("Unauthorized"));

    const account = await User.exists({ _id: session.userId });
    if (
      !account ||
      typeof session.exp !== "number" ||
      !Number.isFinite(session.exp) ||
      session.exp * 1000 <= Date.now()
    ) {
      return next(new Error("Unauthorized"));
    }

    socket.data.userId = account._id.toString();
    socket.data.expiresAt = session.exp * 1000;
  } catch {
    return next(new Error("Unauthorized"));
  }
  next();
}
