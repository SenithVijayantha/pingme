import type { RequestHandler } from "express";
import {
  sessionUser,
  errorMessage,
  type Failure,
  type PublicUser,
} from "../../lib/http.js";
import type { MessageRecord } from "./message.model.js";
import mongoose from "mongoose";
import cloudinary from "../../config/cloudinary.js";
import Message from "./message.model.js";
import User from "../user/user.model.js";
import { io } from "../socket/socket.js";
import { userRoom } from "../socket/socket.presence.js";

const historyPageSize = 50;

type IdParams = { id: string };
type Sidebar = { users: PublicUser[]; unseenMessages: Record<string, number> };
type History = {
  messages: MessageRecord[];
  nextCursor: string | null;
  remainingUnread: number;
};
type Result<T> = Failure | ({ success: true } & T);

// Get all users (exclude logged in User)
export const getUsersForSidebar: RequestHandler<
  object,
  Result<Sidebar>
> = async (req, res) => {
  try {
    const userId = sessionUser(req)._id;
    const filteredUsers = await User.find({ _id: { $ne: userId } }).select(
      "-password",
    );

    const counts = await Message.aggregate<{
      _id: mongoose.Types.ObjectId;
      count: number;
    }>([
      { $match: { receiverId: userId, seen: false } },
      { $group: { _id: "$senderId", count: { $sum: 1 } } },
    ]);
    const unseenMessages = Object.fromEntries(
      counts.map(({ _id, count }) => [String(_id), count]),
    );

    return res
      .status(200)
      .json({ success: true, users: filteredUsers, unseenMessages });
  } catch (error) {
    if (process.env.NODE_ENV === "dev") {
      console.error("Error in getUsersForSidebar:", error);
    }
    return res.status(500).json({
      success: false,
      message: errorMessage(error),
    });
  }
};

// Load one conversation page, newest first in the database.
export const getMessages: RequestHandler<
  IdParams,
  Result<History>,
  unknown,
  { before?: unknown }
> = async (req, res) => {
  try {
    const { id: selectedUserId } = req.params;
    const myID = sessionUser(req)._id;

    const filter: mongoose.FilterQuery<MessageRecord> = {
      $or: [
        { senderId: myID, receiverId: selectedUserId },
        { senderId: selectedUserId, receiverId: myID },
      ],
    };
    const before = req.query.before;
    if (before !== undefined) {
      const cursor =
        typeof before === "string" &&
        /^(\d{1,15})-([a-f\d]{24})$/i.exec(before);
      if (!cursor)
        return res
          .status(400)
          .json({ success: false, message: "Invalid history cursor" });
      const time = new Date(Number(cursor[1]));
      filter.$and = [
        {
          $or: [
            { createdAt: { $lt: time } },
            { createdAt: time, _id: { $lt: cursor[2] } },
          ],
        },
      ];
    }
    const messages = await Message.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .limit(historyPageSize + 1);
    const hasMore = messages.length > historyPageSize;
    if (hasMore) messages.pop();
    messages.reverse();
    const oldest = messages[0];
    const nextCursor = hasMore
      ? `${oldest.createdAt.getTime()}-${oldest._id}`
      : null;

    const unread = messages.filter(
      (message) => !message.seen && String(message.receiverId) === String(myID),
    );
    if (unread.length) {
      await Message.updateMany(
        {
          _id: { $in: unread.map((message) => message._id) },
          receiverId: myID,
        },
        { seen: true },
      );
      for (const message of unread) message.seen = true;
    }

    const remainingUnread = await Message.countDocuments({
      senderId: selectedUserId,
      receiverId: myID,
      seen: false,
    });
    return res
      .status(200)
      .json({ success: true, messages, nextCursor, remainingUnread });
  } catch (error) {
    if (process.env.NODE_ENV === "dev") {
      console.error("Error in getMessages:", error);
    }
    return res.status(500).json({
      success: false,
      message: errorMessage(error),
    });
  }
};

// Mark messages as seen
export const markMessagesAsSeen: RequestHandler<
  IdParams,
  Failure | { success: true }
> = async (req, res) => {
  try {
    const { id } = req.params;
    const message = await Message.findOneAndUpdate(
      { _id: id, receiverId: sessionUser(req)._id },
      { seen: true },
    );
    if (!message)
      return res
        .status(404)
        .json({ success: false, message: "Message not found" });
    return res.status(200).json({ success: true });
  } catch (error) {
    if (process.env.NODE_ENV === "dev") {
      console.error("Error in markMessagesAsSeen:", error);
    }
    return res.status(500).json({
      success: false,
      message: errorMessage(error),
    });
  }
};

// Send message to a user
export const sendMessage: RequestHandler<
  IdParams,
  Result<{ newMessage: MessageRecord }>,
  { text?: unknown; image?: unknown }
> = async (req, res) => {
  try {
    const { text, image } = req.body ?? {};
    const receiverId = req.params.id;
    const senderId = sessionUser(req)._id;

    if (
      (text != null && typeof text !== "string") ||
      (image != null &&
        (typeof image !== "string" ||
          !/^data:image\/[\w.+-]+;base64,[a-z\d+/]+=*$/i.test(image))) ||
      (!text?.trim() && !image)
    ) {
      return res
        .status(400)
        .json({ success: false, message: "Provide text or an image" });
    }
    if (!mongoose.isObjectIdOrHexString(receiverId)) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid recipient" });
    }
    if (!(await User.exists({ _id: receiverId }))) {
      return res
        .status(404)
        .json({ success: false, message: "Recipient not found" });
    }
    let imageUrl;
    if (image) {
      const uploadResponse = await cloudinary.uploader.upload(image);
      imageUrl = uploadResponse.secure_url;
    }

    const newMessage = await Message.create({
      senderId,
      receiverId,
      text,
      image: imageUrl,
    });

    // Emit the new message to the receiver's socket
    io.to(userRoom(receiverId)).emit("newMessage", newMessage);

    return res.status(201).json({ success: true, newMessage });
  } catch (error) {
    console.error(
      "Message delivery failed",
      error instanceof Error ? error.name : undefined,
    );
    return res
      .status(500)
      .json({ success: false, message: "Could not send message" });
  }
};
