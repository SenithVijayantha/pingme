import type { Server as HttpServer } from "node:http";
import cookieParser from "cookie-parser";
import { Server } from "socket.io";
import { allowedOrigins } from "../../config/cors.js";
import { registerSocketHandlers } from "./socket.handlers.js";
import { authenticateSocket } from "./socket.middleware.js";
import type { ChatServer } from "./socket.types.js";

/** Shared transport for presence and private delivery, attached during HTTP startup. */
export const io: ChatServer = new Server({
  cors: {
    origin: allowedOrigins,
    credentials: true,
  },
  allowRequest: (req, callback) => {
    const origin = req.headers.origin;
    callback(null, origin === undefined || allowedOrigins.includes(origin));
  },
});

/**
 * Attach the shared transport and register handlers once for this HTTP server.
 * @param server - HTTP listener shared with Express.
 * @throws If the transport already belongs to another HTTP server.
 */
export function initializeSocket(server: HttpServer) {
  if (io.httpServer === server) return;
  if (io.httpServer)
    throw new Error("Socket.IO is already attached to another HTTP server");

  io.attach(server);
  io.engine.use(cookieParser());
  io.use(authenticateSocket);
  registerSocketHandlers(io);
}
