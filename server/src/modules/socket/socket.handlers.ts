import {
  getOnlineUsers,
  markOnline,
  removeIfOffline,
  userRoom,
} from "./socket.presence.js";
import type { ChatServer } from "./socket.types.js";

/**
 * Register the lifetime of each authenticated connection, including session expiry.
 * @param io - Initialized transport that owns the private rooms and presence broadcasts.
 */
export function registerSocketHandlers(io: ChatServer) {
  io.on("connection", (socket) => {
    const { userId, expiresAt } = socket.data;

    const expiryTimer = setTimeout(() => {
      socket.emit("sessionExpired");
      socket.disconnect(true);
    }, expiresAt - Date.now());

    console.log("User connected", userId);
    
    // Connected users are added to io.sockets.adapter.rooms automatically by Socket.IO
    socket.join(userRoom(userId));
    markOnline(userId);
    io.emit("getOnlineUsers", getOnlineUsers());

    socket.on("disconnect", () => {
      clearTimeout(expiryTimer);
      console.log("User Disconnected", userId);
      removeIfOffline(userId, io.sockets.adapter.rooms);
      io.emit("getOnlineUsers", getOnlineUsers());
    });
  });
}
