import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { io as connectSocket } from "socket.io-client";
import Notification from "../src/models/notification.model.js";
import User from "../src/models/users.model.js";
import { reviewApplication } from "../src/controllers/provider.controller.js";
import { JWT_SECRET } from "../src/config/env.js";
import { initializeSocket, syncVerifiedProviderSocket } from "../src/socket.js";

function waitForEvent(socket, eventName) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${eventName}`)), 3000);
    socket.once(eventName, (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

test("approval promotes an already-connected provider socket and refreshes its status", async () => {
  const providerId = "507f1f77bcf86cd799439011";
  const originals = {
    findById: User.findById,
    findOneAndUpdate: User.findOneAndUpdate,
    notificationCreate: Notification.create,
    notificationCount: Notification.countDocuments,
    startSession: mongoose.startSession,
  };
  const session = {
    withTransaction: async (callback) => callback(),
    endSession: async () => {
      session.ended = true;
    },
  };
  let providerUpdateSession;
  let notificationSession;
  User.findById = () => ({
    select: async () => ({ _id: providerId, role: "Provider", providerStatus: "Pending" }),
  });
  User.findOneAndUpdate = async (_filter, _update, options) => {
    providerUpdateSession = options.session;
    return { _id: providerId, providerStatus: "Verified" };
  };
  Notification.create = async ([notification], options) => {
    notificationSession = options.session;
    return [{ ...notification, _id: "507f1f77bcf86cd799439012" }];
  };
  Notification.countDocuments = async () => 1;
  mongoose.startSession = async () => session;

  const httpServer = createServer();
  const socketServer = initializeSocket(httpServer);
  let client;

  try {
    await new Promise((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
    const token = jwt.sign({ sub: providerId, role: "Provider" }, JWT_SECRET, { expiresIn: "1m" });
    client = connectSocket(`http://127.0.0.1:${httpServer.address().port}`, {
      auth: { token },
      transports: ["websocket"],
      reconnection: false,
    });
    const initialUnreadCount = waitForEvent(client, "notification:unread-count");
    await waitForEvent(client, "connect");
    await initialUnreadCount;

    assert.equal((await socketServer.in("providers:verified").fetchSockets()).length, 0);

    syncVerifiedProviderSocket(providerId, "Pending");
    assert.equal((await socketServer.in("providers:verified").fetchSockets()).length, 0);

    const statusUpdate = waitForEvent(client, "provider:status-updated");
    const newNotification = waitForEvent(client, "notification:new");
    const updatedUnreadCount = waitForEvent(client, "notification:unread-count");
    const response = {
      statusCode: 200,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(body) {
        this.body = body;
        return this;
      },
    };
    await reviewApplication({
      body: { decision: "Verified" },
      params: { providerId },
    }, response);
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.user.providerStatus, "Verified");
    await newNotification;
    await statusUpdate;
    await updatedUnreadCount;

    assert.equal(providerUpdateSession, session);
    assert.equal(notificationSession, session);
    assert.equal(session.ended, true);
    const promotedSockets = await socketServer.in("providers:verified").fetchSockets();
    assert.equal(promotedSockets.length, 1);
    assert.equal(promotedSockets[0].data.user.id, providerId);

    const newBooking = waitForEvent(client, "booking:new");
    socketServer.to("providers:verified").emit("booking:new", { trackingNumber: "SH-2026-TEST" });
    assert.deepEqual(await newBooking, { trackingNumber: "SH-2026-TEST" });
  } finally {
    client?.disconnect();
    await new Promise((resolve) => socketServer.close(resolve));
    User.findById = originals.findById;
    User.findOneAndUpdate = originals.findOneAndUpdate;
    Notification.create = originals.notificationCreate;
    Notification.countDocuments = originals.notificationCount;
    mongoose.startSession = originals.startSession;
  }
});
