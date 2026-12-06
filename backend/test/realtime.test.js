import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { io as connectSocket } from "socket.io-client";
import Booking from "../src/models/booking.model.js";
import Notification from "../src/models/notification.model.js";
import User from "../src/models/users.model.js";
import { JWT_SECRET } from "../src/config/env.js";
import { markNotificationRead } from "../src/controllers/notifications.controller.js";
import { updateBookingStatus } from "../src/controllers/bookings.controller.js";
import { emitBookingUpdate, emitNotifications } from "../src/services/notifications.service.js";
import { emitAdminEvent, initializeSocket, syncVerifiedProviderSocket } from "../src/socket.js";

function waitForEvent(socket, eventName, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${eventName}`)), timeoutMs);
    socket.once(eventName, (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

function connectClient(url, userId, role) {
  const token = jwt.sign({ sub: userId, role }, JWT_SECRET, { expiresIn: "1m" });
  return connectSocket(url, {
    auth: { token },
    transports: ["websocket"],
    reconnection: false,
  });
}

test("socket auth, private rooms, live events, unread counts, reconnect, and failed writes", async () => {
  const customerId = "507f1f77bcf86cd799439011";
  const providerId = "507f1f77bcf86cd799439012";
  const adminId = "507f1f77bcf86cd799439013";
  const unrelatedId = "507f1f77bcf86cd799439014";
  const bookingId = "507f1f77bcf86cd799439015";
  const originals = {
    userFindById: User.findById,
    bookingFindById: Booking.findById,
    bookingFindOneAndUpdate: Booking.findOneAndUpdate,
    notificationCount: Notification.countDocuments,
    notificationFindOneAndUpdate: Notification.findOneAndUpdate,
    notificationInsertMany: Notification.insertMany,
    startSession: mongoose.startSession,
  };
  const users = new Map([
    [customerId, { _id: customerId, role: "Customer", providerStatus: "Not applied" }],
    [providerId, { _id: providerId, role: "Provider", providerStatus: "Verified" }],
    [adminId, { _id: adminId, role: "Admin", providerStatus: "Not applied" }],
    [unrelatedId, { _id: unrelatedId, role: "Customer", providerStatus: "Not applied" }],
  ]);
  const unreadCounts = new Map([[customerId, 2]]);
  const httpServer = createServer();
  const io = initializeSocket(httpServer);
  const clients = [];

  try {
    User.findById = (id) => ({ select: async () => users.get(String(id)) || null });
    Booking.findById = () => ({
      select: async () => ({ customer: customerId, provider: providerId }),
    });
    Notification.countDocuments = async ({ recipient }) => unreadCounts.get(String(recipient)) || 0;
    await new Promise((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
    const url = `http://127.0.0.1:${httpServer.address().port}`;

    const customer = connectClient(url, customerId, "Customer");
    const provider = connectClient(url, providerId, "Provider");
    const admin = connectClient(url, adminId, "Admin");
    const unrelated = connectClient(url, unrelatedId, "Customer");
    const initialCountPromise = waitForEvent(customer, "notification:unread-count");
    clients.push(customer, provider, admin, unrelated);
    await Promise.all([
      waitForEvent(customer, "connect"),
      waitForEvent(provider, "connect"),
      waitForEvent(admin, "connect"),
      waitForEvent(unrelated, "connect"),
    ]);

    const initialCount = await initialCountPromise;
    assert.equal(initialCount.unreadCount, 2);
    const socketsInAdminRoom = await io.in("admins").fetchSockets();
    assert.equal(socketsInAdminRoom.length, 1);
    assert.equal((await io.in("providers:verified").fetchSockets()).length, 1);
    const spoofedAdmin = connectClient(url, customerId, "Admin");
    clients.push(spoofedAdmin);
    await waitForEvent(spoofedAdmin, "connect");
    assert.equal((await io.in("admins").fetchSockets()).length, 1);

    const unauthenticated = connectSocket(url, {
      transports: ["websocket"],
      reconnection: false,
      autoConnect: false,
    });
    clients.push(unauthenticated);
    const authenticationError = waitForEvent(unauthenticated, "connect_error");
    unauthenticated.connect();
    assert.match((await authenticationError).message, /Authentication required/);

    const join = (socket, id) => new Promise((resolve) => socket.emit("booking:join", id, resolve));
    assert.deepEqual(await join(customer, bookingId), { joined: true });
    assert.deepEqual(await join(provider, bookingId), { joined: true });
    assert.deepEqual(await join(admin, bookingId), { joined: true });
    assert.deepEqual(await join(unrelated, bookingId), { error: "You cannot join this booking room" });

    let customerUpdates = 0;
    customer.on("booking:updated", () => { customerUpdates += 1; });
    const providerUpdate = waitForEvent(provider, "booking:updated");
    const adminUpdate = waitForEvent(admin, "booking:updated");
    const updatePayload = { bookingId, trackingNumber: "SH-2026-0001", status: "Accepted" };
    emitBookingUpdate({ _id: bookingId, customer: customerId, provider: providerId }, updatePayload);
    assert.deepEqual(await providerUpdate, updatePayload);
    assert.deepEqual(await adminUpdate, updatePayload);
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(customerUpdates, 1, "overlapping user and booking rooms must not duplicate delivery");

    const adminApplicationEvent = waitForEvent(admin, "provider:application:new");
    let unauthorizedAdminEvent = false;
    unrelated.on("provider:application:new", () => { unauthorizedAdminEvent = true; });
    emitAdminEvent("provider:application:new", { providerId, providerStatus: "Pending" });
    assert.deepEqual(await adminApplicationEvent, { providerId, providerStatus: "Pending" });
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(unauthorizedAdminEvent, false);

    const providerStatusEvent = waitForEvent(provider, "provider:status-updated");
    syncVerifiedProviderSocket(providerId, "Rejected");
    assert.deepEqual(await providerStatusEvent, { providerStatus: "Rejected" });
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal((await io.in("providers:verified").fetchSockets()).length, 0);

    unreadCounts.set(customerId, 3);
    const newNotification = waitForEvent(customer, "notification:new");
    const updatedCount = waitForEvent(customer, "notification:unread-count");
    const notification = {
      _id: "507f1f77bcf86cd799439016",
      recipient: customerId,
      title: "Booking update",
      message: "Your booking was accepted.",
    };
    emitNotifications([notification]);
    assert.deepEqual(await newNotification, notification);
    assert.deepEqual(await updatedCount, { unreadCount: 3 });

    unreadCounts.set(customerId, 2);
    Notification.findOneAndUpdate = async () => ({ _id: notification._id, recipient: customerId, readAt: new Date() });
    const readCount = waitForEvent(customer, "notification:unread-count");
    await markNotificationRead({ params: { notificationId: notification._id }, user: { id: customerId } }, {
      json(body) {
        this.body = body;
        return this;
      },
    });
    assert.deepEqual(await readCount, { unreadCount: 2 });

    const failedBooking = {
      _id: bookingId,
      customer: customerId,
      provider: providerId,
      status: "Accepted",
      trackingNumber: "SH-2026-0001",
      statusHistory: [],
    };
    Booking.findById = async () => failedBooking;
    Booking.findOneAndUpdate = async () => {
      throw new Error("Status write must not run when transaction setup fails");
    };
    Notification.insertMany = async () => {
      throw new Error("Notification write must not run when transaction setup fails");
    };
    mongoose.startSession = async () => ({
      withTransaction: async () => { throw new Error("Synthetic transaction failure"); },
      endSession: async () => {},
    });
    let failedOperationEvents = 0;
    const countFailedEvent = () => { failedOperationEvents += 1; };
    customer.on("booking:updated", countFailedEvent);
    provider.on("booking:updated", countFailedEvent);
    admin.on("booking:updated", countFailedEvent);
    customer.on("notification:new", countFailedEvent);
    provider.on("notification:new", countFailedEvent);
    const response = { json(body) { this.body = body; return this; } };
    await assert.rejects(
      updateBookingStatus({
        body: { status: "On the way" },
        params: { bookingId },
        user: { id: providerId, role: "Provider" },
      }, response),
      /Synthetic transaction failure/,
    );
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(failedOperationEvents, 0);

    customer.disconnect();
    const reconnected = waitForEvent(customer, "connect");
    const reconnectCount = waitForEvent(customer, "notification:unread-count");
    customer.connect();
    await reconnected;
    assert.deepEqual(await reconnectCount, { unreadCount: 2 });
    const customerSockets = await io.in(`user:${customerId}`).fetchSockets();
    assert.ok(customerSockets.some((socket) => socket.id === customer.id));
  } finally {
    clients.forEach((client) => client.disconnect());
    await new Promise((resolve) => io.close(resolve));
    User.findById = originals.userFindById;
    Booking.findById = originals.bookingFindById;
    Booking.findOneAndUpdate = originals.bookingFindOneAndUpdate;
    Notification.countDocuments = originals.notificationCount;
    Notification.findOneAndUpdate = originals.notificationFindOneAndUpdate;
    Notification.insertMany = originals.notificationInsertMany;
    mongoose.startSession = originals.startSession;
  }
});
