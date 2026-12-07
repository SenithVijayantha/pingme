import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { io as connect, type Socket } from "socket.io-client";
import test from "node:test";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import User from "../src/modules/user/user.model.js";
import Message from "../src/modules/message/message.model.js";
import { generateToken } from "../src/lib/utils.js";

test(
  "socket admission and private delivery use the session cookie",
  { timeout: 10000 },
  async (t) => {
    process.env.JWT_SECRET = randomBytes(32).toString("hex");
    process.env.MONGO_URI = "mongodb://127.0.0.1/pingme-test";
    process.env.NODE_ENV = "test";
    const sender = new mongoose.Types.ObjectId().toString();
    const recipient = new mongoose.Types.ObjectId().toString();
    const accounts = new Set([sender, recipient]);
    t.mock.method(mongoose, "connect", async () => mongoose);
    t.mock.method(User, "exists", async ({ _id }: { _id: string }) =>
      accounts.has(_id) ? { _id } : null,
    );
    t.mock.method(Message, "create", async (message: Record<string, unknown>) => message);

    const { default: server, io } = await import("../src/server.js");
    t.mock.method(User, "findById", (id: string) => ({
      select: async () => accounts.has(id) ? { _id: id } : null,
    }));
    type DeliveredMessage = { receiverId: string; text?: string };
    type ClientSocket = Socket<{
      getOnlineUsers: (users: string[]) => void;
      newMessage: (message: DeliveredMessage) => void;
    }>;
    const clients: ClientSocket[] = [];
    t.after(async () => {
      for (const client of clients) client.close();
      await io.close();
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address === "object");
    const url = "http://127.0.0.1:" + address.port;

    function client(
      token: string | undefined,
      transport = "websocket",
      origin = "http://localhost:5173",
    ) {
      const headers: Record<string, string> = { Origin: origin };
      if (token) headers.Cookie = "token=" + token;
      const socket: ClientSocket = connect(url, {
        transports: [transport],
        extraHeaders: headers,
        reconnection: false,
        forceNew: true,
      });
      clients.push(socket);
      return socket;
    }

    function connected(socket: ClientSocket) {
      return new Promise<void>((resolve) => socket.once("connect", resolve));
    }
    function rejected(socket: ClientSocket) {
      return new Promise<Error>((resolve) => socket.once("connect_error", resolve));
    }
    function presenceUpdate(socket: ClientSocket) {
      return new Promise<string[]>((resolve) => socket.once("getOnlineUsers", resolve));
    }

    const expired = jwt.sign({ userId: sender }, process.env.JWT_SECRET, {
      expiresIn: -1,
    });
    const removed = generateToken(new mongoose.Types.ObjectId());
    for (const token of [undefined, "invalid", expired, removed]) {
      const error = await rejected(client(token));
      assert.equal(error.message, "Unauthorized");
    }
    await rejected(
      client(generateToken(sender), "websocket", "https://untrusted.invalid"),
    );
    assert.equal(io.sockets.sockets.size, 0);

    const senderSocket = client(generateToken(sender));
    await connected(senderSocket);
    const recipientSocket = client(generateToken(recipient), "polling");
    await connected(recipientSocket);
    const secondTab = client(generateToken(recipient));
    await connected(secondTab);
    const presence = presenceUpdate(senderSocket);
    secondTab.disconnect();
    const online = await presence;
    assert.ok(online.includes(recipient));

    const received = new Promise<DeliveredMessage>((resolve) => recipientSocket.once("newMessage", resolve));
    const senderEvents: DeliveredMessage[] = [];
    senderSocket.on("newMessage", (message) => senderEvents.push(message));
    const response = await fetch(url + "/api/messages/send/" + recipient, {
      method: "POST",
      headers: { Cookie: "token=" + generateToken(sender), "Content-Type": "application/json" },
      body: JSON.stringify({ text: "hello" }),
    });
    assert.equal(response.status, 201);
    const message = await received;
    assert.equal(message.text, "hello");
    assert.equal(message.receiverId, recipient);
    // A later event on the same connection acts as a delivery barrier.
    const barrier = presenceUpdate(senderSocket);
    io.emit("getOnlineUsers", [sender, recipient]);
    await barrier;
    assert.deepEqual(senderEvents, []);
  },
);
