import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import Booking from "./models/booking.model.js";
import Notification from "./models/notification.model.js";
import User from "./models/users.model.js";
import { CLIENT_ORIGIN, JWT_SECRET } from "./config/env.js";

let io;
const verifiedProvidersRoom = "providers:verified";

export function initializeSocket(httpServer) {
  io = new Server(httpServer, {
    cors: { origin: CLIENT_ORIGIN.split(",").map((origin) => origin.trim()), credentials: true },
    connectionStateRecovery: {
      maxDisconnectionDuration: 2 * 60 * 1000,
      skipMiddlewares: false,
    },
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error("Authentication required"));
      const claims = jwt.verify(token, JWT_SECRET);
      const user = await User.findById(claims.sub).select("_id role providerStatus");
      if (!user) return next(new Error("Account not found"));
      socket.data.user = { id: String(user._id), role: user.role, providerStatus: user.providerStatus };
      return next();
    } catch {
      return next(new Error("Invalid or expired token"));
    }
  });

  io.on("connection", (socket) => {
    const user = socket.data.user;
    socket.join(`user:${user.id}`);
    if (user.role === "Provider" && user.providerStatus === "Verified") socket.join(verifiedProvidersRoom);
    if (user.role === "Admin") socket.join("admins");
    Notification.countDocuments({ recipient: user.id, readAt: null })
      .then((unreadCount) => socket.emit("notification:unread-count", { unreadCount }))
      .catch((error) => {
        console.error("Failed to load socket unread count", {
          name: error?.name || "Error",
          code: error?.code,
        });
      });

    socket.on("booking:join", async (bookingId, acknowledge) => {
      const reply = typeof acknowledge === "function" ? acknowledge : () => {};
      if (typeof bookingId !== "string" || !mongoose.isValidObjectId(bookingId)) {
        reply({ error: "Invalid booking ID" });
        return;
      }
      try {
        const booking = await Booking.findById(bookingId).select("customer provider");
        if (!booking) {
          reply({ error: "Booking not found" });
          return;
        }
        const allowed = user.role === "Admin"
          || String(booking.customer) === user.id
          || String(booking.provider) === user.id;
        if (!allowed) {
          reply({ error: "You cannot join this booking room" });
          return;
        }
        await socket.join(`booking:${bookingId}`);
        reply({ joined: true });
      } catch (error) {
        console.error("Failed to authorize booking socket room:", error);
        reply({ error: "Unable to join booking room" });
      }
    });
  });

  return io;
}

export function syncVerifiedProviderSocket(providerId, providerStatus) {
  if (!io) return;
  const userRoom = `user:${providerId}`;
  if (providerStatus === "Verified") io.in(userRoom).socketsJoin(verifiedProvidersRoom);
  else io.in(userRoom).socketsLeave(verifiedProvidersRoom);
  io.to(userRoom).emit("provider:status-updated", { providerStatus });
}

export function emitAdminEvent(eventName, payload) {
  io?.to("admins").emit(eventName, payload);
}

export function getIO() {
  return io;
}
