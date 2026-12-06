import express from "express";
import { listApplications, reviewApplication, submitApplication } from "../controllers/provider.controller.js";
import { authenticateToken, requireRole } from "../middlewares/auth.middleware.js";
import upload from "../middlewares/upload.middleware.js";
import { asyncHandler } from "../utils/http.js";

const router = express.Router();
router.post(
  "/application",
  authenticateToken,
  requireRole("Provider"),
  upload.array("documents", 5),
  asyncHandler(submitApplication),
);
router.get("/applications", authenticateToken, requireRole("Admin"), asyncHandler(listApplications));
router.patch("/:providerId/review", authenticateToken, requireRole("Admin"), asyncHandler(reviewApplication));

export default router;
