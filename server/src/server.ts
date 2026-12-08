import "dotenv/config";
import http from "node:http";
import { pathToFileURL } from "node:url";
import mongoose from "mongoose";
import { app } from "./app.js";
import { connectDB } from "./config/db.js";
import { initializeSocket, io } from "./modules/socket/socket.js";

export { io };

const port = process.env.PORT || 5001;
const server = http.createServer(app);
initializeSocket(server);

if (!process.env.JWT_SECRET?.trim()) throw new Error("JWT_SECRET is required");
await connectDB();

// Managed runtimes import the server. A standalone process owns its listener.
const standalone =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (standalone || process.env.NODE_ENV === "dev") {
  server.listen(port, () => console.log("Server started on PORT:", port));

  /** Drain Socket.IO and HTTP before releasing the database connection. */
  async function shutdown() {
    await io.close();
    await mongoose.disconnect();
  }
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
}

// Export server for Vercel
export default server;
