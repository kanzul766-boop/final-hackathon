import Notification from "../models/notification.model.js";
import { HttpError } from "../utils/http.js";

export async function listNotifications(req, res) {
  const [notifications, unreadCount] = await Promise.all([
    Notification.find({ recipient: req.user.id }).sort({ createdAt: -1 }).limit(50),
    Notification.countDocuments({ recipient: req.user.id, readAt: null }),
  ]);
  return res.json({ notifications, unreadCount });
}

export async function markNotificationRead(req, res) {
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.notificationId, recipient: req.user.id },
    { $set: { readAt: new Date() } },
    { new: true },
  );
  if (!notification) throw new HttpError(404, "Notification not found");
  return res.json({ notification });
}

export async function markAllRead(req, res) {
  const result = await Notification.updateMany(
    { recipient: req.user.id, readAt: null },
    { $set: { readAt: new Date() } },
  );
  return res.json({ modifiedCount: result.modifiedCount });
}
