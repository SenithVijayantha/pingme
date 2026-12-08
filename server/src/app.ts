import express from "express";

import userRouter from "./modules/user/user.routes.js";
import messageRouter from "./modules/message/message.routes.js";
import { handleBodyError, validateImageSize } from "./middleware/error.js";
import { allowedOrigins } from "./config/cors.js";
import cookieParser from "cookie-parser";
import cors from "cors";

/** Configured request pipeline shared by standalone and managed HTTP servers. */
export const app = express();

if (process.env.TRUSTED_PROXIES)
  app.set(
    "trust proxy",
    process.env.TRUSTED_PROXIES.split(",").map((value) => value.trim()),
  );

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
