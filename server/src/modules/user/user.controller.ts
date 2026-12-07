import type { RequestHandler } from "express";
import {
  errorMessage,
  sessionUser,
  type PublicUser,
  type Failure,
} from "../../lib/http.js";
import bcrypt from "bcryptjs";

import { generateToken } from "../../lib/utils.js";
import User from "./user.model.js";
import cloudinary from "../../config/cloudinary.js";

const isProduction = process.env.NODE_ENV === "production";

type Credentials = { email: string; password: string };
type Profile = { fullName?: string; bio?: string; profilePic?: string };
type AccountResponse =
  | Failure
  | { success: true; userData: PublicUser; message: string };
type ProfileResponse =
  | Failure
  | { success: true; user: PublicUser; message?: string };

function publicUser({
  _id,
  email,
  fullName,
  bio,
  profilePic,
  createdAt,
  updatedAt,
}: PublicUser) {
  return { _id, email, fullName, bio, profilePic, createdAt, updatedAt };
}

// Sign up
export const signup: RequestHandler<
  object,
  AccountResponse,
  Credentials & Profile
> = async (req, res) => {
  const { fullName, email, password, bio } = req.body;

  try {
    if (!fullName || !email || !password || !bio) {
      return res
        .status(400)
        .json({ success: false, message: "Missing details" });
    }

    if (typeof password !== "string" || password.length < 6) {
      return res
        .status(400)
        .json({
          success: false,
          message: "Use at least 6 characters for your password",
        });
    }

    const user = await User.findOne({ email });

    if (user) {
      return res
        .status(400)
        .json({ success: false, message: "Account already exists" });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const newUser = await User.create({
      fullName,
      email,
      password: hashedPassword,
      bio,
    });

    const token = generateToken(newUser._id);

    res.cookie("token", token, {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? "none" : "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return res.status(201).json({
      success: true,
      userData: publicUser(newUser),
      message: "Account created successfully",
    });
  } catch (error) {
    if (process.env.NODE_ENV === "dev") {
      console.error("Error in signup controller", error);
    }
    return res.status(500).json({
      success: false,
      message: errorMessage(error),
    });
  }
};

// Login
export const login: RequestHandler<
  object,
  AccountResponse,
  Credentials
> = async (req, res) => {
  try {
    const { email, password } = req.body;
    const userData = await User.findOne({ email });

    if (!userData) {
      return res
        .status(400)
        .json({ success: false, message: "User not found" });
    }

    const isPasswordCorrect = await bcrypt.compare(password, userData.password);

    if (!isPasswordCorrect) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid password" });
    }

    const token = generateToken(userData._id);

    res.cookie("token", token, {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? "none" : "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return res.status(200).json({
      success: true,
      userData: publicUser(userData),
      message: "User Logged in successfully",
    });
  } catch (error) {
    if (process.env.NODE_ENV === "dev") {
      console.error("Error in login controller", error);
    }
    return res.status(500).json({
      success: false,
      message: errorMessage(error),
    });
  }
};

// logout
export const logout: RequestHandler<
  object,
  { success: true; message: string }
> = (req, res) => {
  res.cookie("token", "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    expires: new Date(0),
  });

  return res
    .status(200)
    .json({ success: true, message: "Logged out successfully" });
};

// Checks if user is authenticated
export const checkAuth: RequestHandler<object, ProfileResponse> = (
  req,
  res,
) => {
  res.status(200).json({ success: true, user: publicUser(sessionUser(req)) });
};

// Updates user profile
export const updateProfile: RequestHandler<
  object,
  ProfileResponse,
  Profile
> = async (req, res) => {
  try {
    const { profilePic, bio, fullName } = req.body;
    const userId = sessionUser(req)._id;
    let updatedUser;

    if (!profilePic) {
      updatedUser = await User.findByIdAndUpdate(
        userId,
        { bio, fullName },
        { new: true },
      );
    } else {
      const upload = await cloudinary.uploader.upload(profilePic);
      updatedUser = await User.findByIdAndUpdate(
        userId,
        { profilePic: upload.secure_url, bio, fullName },
        { new: true },
      );
    }
    if (!updatedUser) throw new Error("User missing after profile update");
    return res.json({
      success: true,
      user: publicUser(updatedUser),
      message: "Profile updated successfully",
    });
  } catch (error) {
    if (process.env.NODE_ENV === "dev") {
      console.error("Error in updateProfile", error);
    }
    return res.status(500).json({
      success: false,
    });
  }
};
