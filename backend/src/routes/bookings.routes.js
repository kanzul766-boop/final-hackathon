import express from "express";
import { createBooking, getBooking, listBookings, trackPublicBooking, updateBookingStatus } from "../controllers/bookings.controller.js";
import { getReceipt, payForBooking } from "../controllers/wallet.controller.js";
import { authenticateToken, requireRole } from "../middlewares/auth.middleware.js";
import { asyncHandler } from "../utils/http.js";

const router = express.Router();
router.get("/track/:trackingNumber", asyncHandler(trackPublicBooking));
router.post("/", authenticateToken, requireRole("Customer"), asyncHandler(createBooking));
router.get("/", authenticateToken, requireRole("Customer", "Provider", "Admin"), asyncHandler(listBookings));
router.get("/:bookingId/receipt", authenticateToken, requireRole("Customer", "Admin"), asyncHandler(getReceipt));
router.post("/:bookingId/pay", authenticateToken, requireRole("Customer"), asyncHandler(payForBooking));
router.patch("/:bookingId/status", authenticateToken, requireRole("Customer", "Provider"), asyncHandler(updateBookingStatus));
router.get("/:bookingId", authenticateToken, requireRole("Customer", "Provider", "Admin"), asyncHandler(getBooking));

export default router;
