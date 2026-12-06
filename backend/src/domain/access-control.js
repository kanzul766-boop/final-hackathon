function sameId(left, right) {
  return left !== null && left !== undefined
    && right !== null && right !== undefined
    && String(left) === String(right);
}

export function hasRequiredRole(role, allowedRoles) {
  return Array.isArray(allowedRoles) && allowedRoles.includes(role);
}

export function isVerifiedProvider(status) {
  return status === "Verified";
}

export function providerHasCategory(categories, category) {
  return Array.isArray(categories) && categories.includes(category);
}

export function canSubmitProviderApplication(status) {
  return status !== "Pending" && status !== "Verified";
}

export function canReadBooking({ role, userId, customerId, providerId }) {
  return role === "Admin"
    || sameId(userId, customerId)
    || sameId(userId, providerId);
}

export function canReadCustomerResource({ role, userId, customerId }) {
  return role === "Admin" || sameId(userId, customerId);
}

export function canCustomerCancelBooking({ role, userId, customerId, status }) {
  return role === "Customer"
    && sameId(userId, customerId)
    && ["Requested", "Accepted"].includes(status);
}

export function isAssignedProvider({ role, userId, providerId }) {
  return role === "Provider" && sameId(userId, providerId);
}
