import { requiredEnv } from "./env.js";
import mongoose from "mongoose";

export const connectDB = async () => {
  await mongoose.connect(requiredEnv("MONGO_URI"));
  console.log("Database Connected");
};
