import express from "express";

import {
  checkAuth,
  login,
  logout,
  signup,
  updateProfile,
} from "../controllers/userController.js";
import { limitAuthAttempts } from "../middleware/authRateLimit.js";
import { protectRoute } from "../middleware/auth.js";

const userRouter = express.Router();

userRouter.post("/signup", limitAuthAttempts("signup", 5), signup);
userRouter.post("/login", limitAuthAttempts("login", 20), login);
userRouter.post("/logout", logout);
userRouter.put("/update-profile", protectRoute, updateProfile);
userRouter.get("/check", protectRoute, checkAuth);

export default userRouter;
