import express from "express";
import { getAdminUsers, getDashboard, listAdminBookings } from "../controllers/admin.controller.js";
import { authenticateToken, requireRole } from "../middlewares/auth.middleware.js";
import { asyncHandler } from "../utils/http.js";

const router = express.Router();
router.use(authenticateToken, requireRole("Admin"));
router.get("/dashboard", asyncHandler(getDashboard));
router.get("/bookings", asyncHandler(listAdminBookings));
router.get("/users", asyncHandler(getAdminUsers));

export default router;
