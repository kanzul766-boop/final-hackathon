import test from "node:test";
import assert from "node:assert/strict";
import { canProviderDeclineBooking, canTransition, formatTrackingNumber } from "../src/domain/booking.js";

test("tracking numbers use the Sahulat year and padded sequence format", () => {
  assert.equal(formatTrackingNumber(2026, 1), "SH-2026-0001");
  assert.equal(formatTrackingNumber(2026, 12345), "SH-2026-12345");
});

test("booking lifecycle permits only the defined forward transitions", () => {
  assert.equal(canTransition("Requested", "Accepted"), true);
  assert.equal(canTransition("Accepted", "On the way"), true);
  assert.equal(canTransition("On the way", "In Progress"), true);
  assert.equal(canTransition("In Progress", "Completed"), true);
  assert.equal(canTransition("Requested", "Completed"), false);
  assert.equal(canTransition("Completed", "Cancelled"), false);
  assert.equal(canTransition("Cancelled", "Accepted"), false);
  assert.equal(canTransition("Cancelled", "On the way"), false);
});

test("only the verified service-assigned provider can decline a requested booking", () => {
  const booking = {
    actorRole: "Provider",
    providerStatus: "Verified",
    assignedProviderId: "provider-1",
    providerId: "provider-1",
    bookingStatus: "Requested",
    bookingProviderId: null,
  };
  assert.equal(canProviderDeclineBooking(booking), true);
  assert.equal(canProviderDeclineBooking({ ...booking, actorRole: "Customer" }), false);
  assert.equal(canProviderDeclineBooking({ ...booking, providerId: "provider-2" }), false);
  assert.equal(canProviderDeclineBooking({ ...booking, providerStatus: "Pending" }), false);
  assert.equal(canProviderDeclineBooking({ ...booking, bookingStatus: "Accepted" }), false);
  assert.equal(canProviderDeclineBooking({ ...booking, bookingProviderId: "provider-1" }), false);
  assert.equal(canProviderDeclineBooking({ ...booking, assignedProviderId: null }), false);
});
