import express from "express";
import { createService, getService, listServices, updateService } from "../controllers/services.controller.js";
import { authenticateToken, requireRole } from "../middlewares/auth.middleware.js";
import { asyncHandler } from "../utils/http.js";

const router = express.Router();
router.get("/", asyncHandler(listServices));
router.get("/:serviceId", asyncHandler(getService));
router.post("/", authenticateToken, requireRole("Admin"), asyncHandler(createService));
router.patch("/:serviceId", authenticateToken, requireRole("Admin"), asyncHandler(updateService));

export default router;
