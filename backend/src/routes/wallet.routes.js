import express from "express";
import { getWallet, topUpWallet } from "../controllers/wallet.controller.js";
import { authenticateToken, requireRole } from "../middlewares/auth.middleware.js";
import { asyncHandler } from "../utils/http.js";

const router = express.Router();
router.use(authenticateToken, requireRole("Customer"));
router.get("/", asyncHandler(getWallet));
router.post("/top-up", asyncHandler(topUpWallet));

export default router;
