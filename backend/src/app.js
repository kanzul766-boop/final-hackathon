import cors from "cors";
import cookieParser from "cookie-parser";
import express from "express";
import helmet from "helmet";
import mongoose from "mongoose";
import { CLIENT_ORIGIN } from "./config/env.js";
import { getHealthStatus } from "./utils/health.js";
import authRoutes from "./routes/auth.routes.js";
import serviceRoutes from "./routes/services.routes.js";
import providerRoutes from "./routes/providers.routes.js";
import bookingRoutes from "./routes/bookings.routes.js";
import walletRoutes from "./routes/wallet.routes.js";
import notificationRoutes from "./routes/notifications.routes.js";
import adminRoutes from "./routes/admin.routes.js";

const app = express();
const allowedOrigins = CLIENT_ORIGIN.split(",").map((origin) => origin.trim());
const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS || 0);
if (!Number.isInteger(trustProxyHops) || trustProxyHops < 0) {
  throw new Error("TRUST_PROXY_HOPS must be a non-negative integer");
}

app.disable("x-powered-by");
app.set("trust proxy", trustProxyHops);
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    const error = new Error("Origin is not allowed by CORS");
    error.status = 403;
    return callback(error);
  },
  credentials: true,
  allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key"],
}));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use((req, res, next) => {
  if (req.body === undefined) req.body = {};
  if (req.body === null || typeof req.body !== "object" || Array.isArray(req.body)) {
    return res.status(400).json({ message: "Request body must be a JSON object or form data" });
  }
  return next();
});

app.get("/api/health", (_req, res) => {
  const health = getHealthStatus(mongoose.connection.readyState);
  return res.status(health.statusCode).json(health.body);
});
app.use("/api/auth", authRoutes);
app.use("/api/services", serviceRoutes);
app.use("/api/providers", providerRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/wallet", walletRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/admin", adminRoutes);

app.use((_req, res) => res.status(404).json({ message: "API route not found" }));
app.use((error, _req, res, _next) => {
  if (error?.name === "MulterError") {
    return res.status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({ message: error.message });
  }
  if (error?.name === "ValidationError" || error?.name === "CastError" || error?.name === "SyntaxError") {
    return res.status(400).json({ message: error.message });
  }
  if (error?.code === 11000) return res.status(409).json({ message: "A record with that value already exists" });
  if (error?.status && Number.isInteger(error.status)) {
    return res.status(error.status).json({ message: error.message });
  }
  console.error("Unhandled API error:", error);
  return res.status(500).json({ message: "An unexpected server error occurred" });
});

export default app;
