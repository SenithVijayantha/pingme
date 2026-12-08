import type { Server, Socket } from "socket.io";
import type { MessageRecord } from "../message/message.model.js";

/** Browser notifications published by the API and the presence handlers. */
type ServerEvents = {
  newMessage: (message: MessageRecord) => void;
  getOnlineUsers: (users: string[]) => void;
  sessionExpired: () => void;
};

/** Identity and expiration (Unix milliseconds) established during authentication. */
type SocketSession = { userId: string; expiresAt: number };

/** PingMe accepts no application events from clients or peer servers. */
type NoEvents = Record<string, never>;

/** Server used for broadcasting presence and delivering private messages. */
export type ChatServer = Server<
  NoEvents,
  ServerEvents,
  NoEvents,
  SocketSession
>;

/** A connection carrying PingMe's session data and browser event contract. */
export type ChatSocket = Socket<
  NoEvents,
  ServerEvents,
  NoEvents,
  SocketSession
>;
