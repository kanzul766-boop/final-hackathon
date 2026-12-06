import jwt from "jsonwebtoken";
import { JWT_SECRET } from "../config/env.js";

export function authenticateToken(req, res, next) {
  const authorization = req.get("authorization");
  const token = authorization?.startsWith("Bearer ")
    ? authorization.slice(7)
    : req.cookies?.token;

  if (!token) return res.status(401).json({ message: "Authentication required" });

  try {
    const claims = jwt.verify(token, JWT_SECRET);
    req.user = { id: claims.sub, role: claims.role };
    return next();
  } catch {
    return res.status(401).json({ message: "Invalid or expired token" });
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user?.role)) {
      return res.status(403).json({ message: "You do not have permission to perform this action" });
    }
    return next();
  };
}
