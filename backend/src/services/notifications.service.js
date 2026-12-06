import { getIO } from "../socket.js";

export function emitBookingUpdate(booking, payload) {
  const io = getIO();
  if (!io) return;
  const customerId = booking.customer?._id || booking.customer;
  const providerId = booking.provider?._id || booking.provider;
  io.to(`user:${customerId}`).emit("booking:updated", payload);
  if (providerId) io.to(`user:${providerId}`).emit("booking:updated", payload);
  io.to(`booking:${booking._id}`).emit("booking:updated", payload);
}
