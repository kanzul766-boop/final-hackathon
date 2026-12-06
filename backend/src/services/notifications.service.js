import Notification from "../models/notification.model.js";
import { getIO } from "../socket.js";

export function emitBookingUpdate(booking, payload) {
  const io = getIO();
  if (!io) return;
  const customerId = booking.customer?._id || booking.customer;
  const providerId = booking.provider?._id || booking.provider;
  const rooms = new Set([`user:${customerId}`, `booking:${booking._id}`, "admins"]);
  if (providerId) rooms.add(`user:${providerId}`);
  io.to([...rooms]).emit("booking:updated", payload);
}

async function publishUnreadCounts(recipientIds) {
  const io = getIO();
  if (!io) return;
  const counts = await Promise.all(recipientIds.map(async (recipientId) => ({
    recipientId,
    unreadCount: await Notification.countDocuments({ recipient: recipientId, readAt: null }),
  })));
  counts.forEach(({ recipientId, unreadCount }) => {
    io.to(`user:${recipientId}`).emit("notification:unread-count", { unreadCount });
  });
}

function scheduleUnreadCounts(recipientIds) {
  void publishUnreadCounts(recipientIds).catch((error) => {
    console.error("Failed to publish socket unread counts", {
      name: error?.name || "Error",
      code: error?.code,
    });
  });
}

export function emitNotifications(notifications) {
  const io = getIO();
  if (!io || !notifications?.length) return;
  const recipients = new Set();
  notifications.forEach((notification) => {
    const recipientId = notification.recipient?._id || notification.recipient;
    if (!recipientId) return;
    const id = String(recipientId);
    recipients.add(id);
    io.to(`user:${id}`).emit("notification:new", notification);
  });
  if (recipients.size) scheduleUnreadCounts([...recipients]);
}

export function emitUnreadCount(recipientId) {
  const id = String(recipientId);
  scheduleUnreadCounts([id]);
}
