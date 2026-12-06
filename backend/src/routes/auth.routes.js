import express from "express";
import rateLimit from "express-rate-limit";
import { currentUser, login, register, registerAdmin, updateProfile } from "../controllers/auth.controller.js";
import { authenticateToken } from "../middlewares/auth.middleware.js";
import { asyncHandler } from "../utils/http.js";

const router = express.Router();
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Too many authentication attempts. Please try again later." },
});

router.post("/register", authLimiter, asyncHandler(register));
router.post("/register-admin", authLimiter, asyncHandler(registerAdmin));
router.post("/login", authLimiter, asyncHandler(login));
router.get("/me", authenticateToken, asyncHandler(currentUser));
router.patch("/profile", authenticateToken, asyncHandler(updateProfile));

export default router;
