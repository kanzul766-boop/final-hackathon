import express from "express";
import { listNotifications, markAllRead, markNotificationRead } from "../controllers/notifications.controller.js";
import { authenticateToken } from "../middlewares/auth.middleware.js";
import { asyncHandler } from "../utils/http.js";

const router = express.Router();
router.use(authenticateToken);
router.get("/", asyncHandler(listNotifications));
router.patch("/read-all", asyncHandler(markAllRead));
router.patch("/:notificationId/read", asyncHandler(markNotificationRead));

export default router;
