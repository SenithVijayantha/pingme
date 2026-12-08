import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { io as connect, type Socket } from "socket.io-client";
import test from "node:test";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import User from "../src/modules/user/user.model.js";
import Message from "../src/modules/message/message.model.js";
import { generateToken } from "../src/lib/utils.js";

test(
  "socket admission and private delivery use the session cookie",
  { timeout: 20000 },
  async (t) => {
    process.env.JWT_SECRET = randomBytes(32).toString("hex");
    process.env.MONGO_URI = "mongodb://127.0.0.1/pingme-test";
    process.env.NODE_ENV = "test";
    process.env.CORS_ORIGINS = "http://localhost:5173";
    const sender = new mongoose.Types.ObjectId().toString();
    const recipient = new mongoose.Types.ObjectId().toString();
    const accounts = new Set([sender, recipient]);
    const connectDB = t.mock.method(mongoose, "connect", async () => mongoose);
    t.mock.method(User, "exists", async ({ _id }: { _id: string }) =>
      accounts.has(_id) ? { _id } : null,
    );
    t.mock.method(Message, "create", async (message: Record<string, unknown>) => message);

    await import("../src/app.js");
    const { initializeSocket, io } = await import("../src/modules/socket/socket.js");
    assert.equal(connectDB.mock.callCount(), 0);
    assert.equal(io.httpServer, undefined);
    const { default: server } = await import("../src/server.js");
    assert.equal(connectDB.mock.callCount(), 1);
    assert.equal(server.listening, false);
    const handlers = io.sockets.listenerCount("connection");
    initializeSocket(server);
    assert.equal(io.sockets.listenerCount("connection"), handlers);
    assert.throws(() => initializeSocket(createServer()), /already attached/);
    t.mock.method(User, "findById", (id: string) => ({
      select: async () => accounts.has(id) ? { _id: id } : null,
    }));
    type DeliveredMessage = { receiverId: string; text?: string };
    type ClientSocket = Socket<{
      getOnlineUsers: (users: string[]) => void;
      newMessage: (message: DeliveredMessage) => void;
      sessionExpired: () => void;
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

    const lastTabClosed = presenceUpdate(senderSocket);
    recipientSocket.disconnect();
    assert.deepEqual(await lastTabClosed, [sender]);

    const shortSession = jwt.sign({ userId: recipient }, process.env.JWT_SECRET, {
      expiresIn: 3,
    });
    const joined = presenceUpdate(senderSocket);
    const expiring = client(shortSession);
    const expiredEvent = new Promise<void>((resolve) => expiring.once("sessionExpired", resolve));
    const disconnected = new Promise<string>((resolve) => expiring.once("disconnect", resolve));
    assert.deepEqual(await joined, [sender, recipient]);

    // Closing a tab before the shared deadline must cancel its own expiry callback.
    const tabJoined = presenceUpdate(senderSocket);
    const earlyTab = client(shortSession);
    await Promise.all([connected(earlyTab), tabJoined]);
    const earlyConnection = io.sockets.sockets.get(earlyTab.id ?? "");
    assert.ok(earlyConnection);
    const earlyEmit = t.mock.method(earlyConnection, "emit");
    const tabClosed = presenceUpdate(senderSocket);
    earlyTab.disconnect();
    assert.deepEqual(await tabClosed, [sender, recipient]);

    const expiredPresence = presenceUpdate(senderSocket);
    await expiredEvent;
    assert.equal(await disconnected, "io server disconnect");
    assert.deepEqual(await expiredPresence, [sender]);
    assert.ok(earlyEmit.mock.calls.every(({ arguments: [event] }) => event !== "sessionExpired"));
  },
);
