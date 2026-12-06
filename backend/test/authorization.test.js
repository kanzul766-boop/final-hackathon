import test from "node:test";
import assert from "node:assert/strict";
import {
  canCustomerCancelBooking,
  canReadBooking,
  canReadCustomerResource,
  canSubmitProviderApplication,
  hasRequiredRole,
  isAssignedProvider,
  isVerifiedProvider,
  providerHasCategory,
} from "../src/domain/access-control.js";
import {
  canSelfRegister,
  createAuthToken,
  getAuthToken,
  hasValidAdminInvite,
  verifyAuthToken,
} from "../src/domain/auth.js";

test("self-registration permits customer and provider roles but not admin", () => {
  assert.equal(canSelfRegister("Customer"), true);
  assert.equal(canSelfRegister("Provider"), true);
  assert.equal(canSelfRegister("Admin"), false);
  assert.equal(canSelfRegister("admin"), false);
});

test("admin invite codes must match a configured non-empty code exactly", () => {
  assert.equal(hasValidAdminInvite("invite-code", "invite-code"), true);
  assert.equal(hasValidAdminInvite("wrong-code", "invite-code"), false);
  assert.equal(hasValidAdminInvite("invite-code", ""), false);
  assert.equal(hasValidAdminInvite(["invite-code"], "invite-code"), false);
});

test("bearer credentials take precedence over cookie credentials", () => {
  assert.equal(getAuthToken("Bearer header-token", "cookie-token"), "header-token");
  assert.equal(getAuthToken(undefined, "cookie-token"), "cookie-token");
  assert.equal(getAuthToken("Basic ignored", "cookie-token"), "cookie-token");
});

test("JWTs carry the user identity and role and reject invalid or expired tokens", () => {
  const secret = "safe-unit-test-secret-that-is-not-a-real-credential";
  const token = createAuthToken({ _id: "user-1", role: "Provider" }, secret, "1m");
  assert.deepEqual(
    (({ sub, role }) => ({ sub, role }))(verifyAuthToken(token, secret)),
    { sub: "user-1", role: "Provider" },
  );
  assert.throws(() => verifyAuthToken(token, "different-unit-test-secret"));
  const expiredToken = createAuthToken({ _id: "user-1", role: "Provider" }, secret, -1);
  assert.throws(() => verifyAuthToken(expiredToken, secret), /expired/i);
});

test("role checks deny missing and disallowed roles", () => {
  assert.equal(hasRequiredRole("Admin", ["Admin"]), true);
  assert.equal(hasRequiredRole("Customer", ["Admin"]), false);
  assert.equal(hasRequiredRole(undefined, ["Admin"]), false);
});

test("booking access is limited to admin, customer owner, or assigned provider", () => {
  const booking = {
    userId: "customer-1",
    customerId: "customer-1",
    providerId: "provider-1",
  };
  assert.equal(canReadBooking({ ...booking, role: "Customer" }), true);
  assert.equal(canReadBooking({ ...booking, role: "Provider", userId: "provider-1" }), true);
  assert.equal(canReadBooking({ ...booking, role: "Admin", userId: "admin-1" }), true);
  assert.equal(canReadBooking({ ...booking, role: "Customer", userId: "customer-2" }), false);
  assert.equal(canReadBooking({ ...booking, role: "Provider", userId: "provider-2" }), false);
});

test("receipt access is limited to the customer or admin", () => {
  assert.equal(canReadCustomerResource({ role: "Customer", userId: "customer-1", customerId: "customer-1" }), true);
  assert.equal(canReadCustomerResource({ role: "Admin", userId: "admin-1", customerId: "customer-1" }), true);
  assert.equal(canReadCustomerResource({ role: "Provider", userId: "provider-1", customerId: "customer-1" }), false);
});

test("customer cancellation requires ownership and a cancellable status", () => {
  const booking = { role: "Customer", userId: "customer-1", customerId: "customer-1" };
  assert.equal(canCustomerCancelBooking({ ...booking, status: "Requested" }), true);
  assert.equal(canCustomerCancelBooking({ ...booking, status: "Accepted" }), true);
  assert.equal(canCustomerCancelBooking({ ...booking, userId: "customer-2", status: "Requested" }), false);
  assert.equal(canCustomerCancelBooking({ ...booking, role: "Provider", status: "Requested" }), false);
  assert.equal(canCustomerCancelBooking({ ...booking, status: "In Progress" }), false);
});

test("provider application state and assignment gates reject unverified or unrelated actors", () => {
  assert.equal(canSubmitProviderApplication("Not applied"), true);
  assert.equal(canSubmitProviderApplication("Rejected"), true);
  assert.equal(canSubmitProviderApplication("Pending"), false);
  assert.equal(canSubmitProviderApplication("Verified"), false);
  assert.equal(isVerifiedProvider("Verified"), true);
  assert.equal(isVerifiedProvider("Pending"), false);
  assert.equal(providerHasCategory(["Home Services"], "Home Services"), true);
  assert.equal(providerHasCategory(undefined, "Home Services"), false);
  assert.equal(providerHasCategory(["Health"], "Home Services"), false);
  assert.equal(isAssignedProvider({ role: "Provider", userId: "provider-1", providerId: "provider-1" }), true);
  assert.equal(isAssignedProvider({ role: "Provider", userId: "provider-2", providerId: "provider-1" }), false);
  assert.equal(isAssignedProvider({ role: "Customer", userId: "provider-1", providerId: "provider-1" }), false);
});
