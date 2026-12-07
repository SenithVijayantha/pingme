import express from "express";
import "dotenv/config";
import cors from "cors";
import cookieParser from "cookie-parser";
import { pathToFileURL } from "node:url";
import http from "node:http";
import { Server } from "socket.io";

import { connectDB } from "./src/config/db.js";
import { verifySessionToken } from "./src/lib/utils.js";
import type { MessageRecord } from "./src/models/messageModel.js";
import User from "./src/models/userModel.js";
import userRouter from "./src/routes/userRoutes.js";
import messageRouter from "./src/routes/messageRoutes.js";
import { handleBodyError, validateImageSize } from "./src/middleware/error.js";

const app = express();

if (process.env.TRUSTED_PROXIES)
  app.set(
    "trust proxy",
    process.env.TRUSTED_PROXIES.split(",").map((value) => value.trim()),
  );

const port = process.env.PORT || 5001;

const allowedOrigins = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "https://ping-me-liyw.vercel.app", // no trailing slash
];

// Middleware
app.use(cookieParser());
app.use(
  cors({
    origin: allowedOrigins, // frontend origin
    credentials: true, // allow cookies to be sent
  }),
);

// Allow room for base64 encoding and the surrounding JSON.
app.use(express.json({ limit: "5mb" }));
app.use(handleBodyError);
app.use(validateImageSize);

// routes
app.get("/api/status", (req, res) => {
  res.send("Server is listening");
});
app.use("/api/auth", userRouter);
app.use("/api/messages", messageRouter);

// create HTTP server
const server = http.createServer(app);

// Setup Socket.IO
type ServerEvents = {
  newMessage: (message: MessageRecord) => void;
  getOnlineUsers: (users: string[]) => void;
  sessionExpired: () => void;
};
type SocketSession = { userId: string; expiresAt: number };

export const io = new Server<
  Record<string, never>,
  ServerEvents,
  Record<string, never>,
  SocketSession
>(server, {
  cors: {
    origin: allowedOrigins,
    credentials: true,
  },
  allowRequest: (req, callback) => {
    const origin = req.headers.origin;
    callback(null, origin === undefined || allowedOrigins.includes(origin));
  },
});

io.engine.use(cookieParser());
io.use(async (socket, next) => {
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
});

// store online users
const onlineUsers = new Set<string>();

// Socket.io connection handler
io.on("connection", (socket) => {
  const { userId, expiresAt } = socket.data;
  const expiryTimer = setTimeout(() => {
    socket.emit("sessionExpired");
    socket.disconnect(true);
  }, expiresAt - Date.now());
  console.log("User connected", userId);

  socket.join(`user:${userId}`);
  onlineUsers.add(userId);

  // Emit online users to all connected clients
  io.emit("getOnlineUsers", [...onlineUsers]);

  socket.on("disconnect", () => {
    clearTimeout(expiryTimer);
    console.log("User Disconnected", userId);
    if (!io.sockets.adapter.rooms.has(`user:${userId}`))
      onlineUsers.delete(userId);
    io.emit("getOnlineUsers", [...onlineUsers]);
  });
});

// connect DB and start server
if (!process.env.JWT_SECRET?.trim()) throw new Error("JWT_SECRET is required");
await connectDB();

// Managed runtimes import the server. A standalone process owns its listener.
const standalone =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (standalone || process.env.NODE_ENV === "dev") {
  server.listen(port, () => console.log("Server started on PORT:", port));
}

// Export server for Vercel
export default server;
