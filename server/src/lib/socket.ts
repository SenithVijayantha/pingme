import { Server } from "socket.io";
import { allowedOrigins } from "../config/cors.js";
import type { MessageRecord } from "../modules/message/message.model.js";

type ServerEvents = {
  newMessage: (message: MessageRecord) => void;
  getOnlineUsers: (users: string[]) => void;
  sessionExpired: () => void;
};
type SocketSession = { userId: string; expiresAt: number };

/** Shared transport for presence and private delivery, attached during HTTP startup. */
export const io = new Server<
  Record<string, never>,
  ServerEvents,
  Record<string, never>,
  SocketSession
>({
  cors: {
    origin: allowedOrigins,
    credentials: true,
  },
  allowRequest: (req, callback) => {
    const origin = req.headers.origin;
    callback(null, origin === undefined || allowedOrigins.includes(origin));
  },
});
