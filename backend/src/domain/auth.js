import jwt from "jsonwebtoken";

export function canSelfRegister(role) {
  return role === "Customer" || role === "Provider";
}

export function hasValidAdminInvite(suppliedCode, configuredCode) {
  return typeof suppliedCode === "string"
    && typeof configuredCode === "string"
    && configuredCode.length > 0
    && suppliedCode === configuredCode;
}

export function getAuthToken(authorization, cookieToken) {
  return typeof authorization === "string" && authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : cookieToken;
}

export function createAuthToken(user, secret, expiresIn) {
  return jwt.sign({ role: user.role }, secret, {
    subject: String(user._id),
    expiresIn,
  });
}

export function verifyAuthToken(token, secret) {
  return jwt.verify(token, secret);
}
