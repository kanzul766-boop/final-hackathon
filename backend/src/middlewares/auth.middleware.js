import { JWT_SECRET } from "../config/env.js";
import { getAuthToken, verifyAuthToken } from "../domain/auth.js";
import { hasRequiredRole } from "../domain/access-control.js";

export function authenticateToken(req, res, next) {
  const authorization = req.get("authorization");
  const token = getAuthToken(authorization, req.cookies?.token);

  if (!token) return res.status(401).json({ message: "Authentication required" });

  try {
    const claims = verifyAuthToken(token, JWT_SECRET);
    req.user = { id: claims.sub, role: claims.role };
    return next();
  } catch {
    return res.status(401).json({ message: "Invalid or expired token" });
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!hasRequiredRole(req.user?.role, roles)) {
      return res.status(403).json({ message: "You do not have permission to perform this action" });
    }
    return next();
  };
}
