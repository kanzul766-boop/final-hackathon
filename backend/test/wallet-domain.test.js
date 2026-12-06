import test from "node:test";
import assert from "node:assert/strict";
import {
  isValidBookingCharge,
  matchesPaymentReplay,
  parseTopUpAmount,
} from "../src/domain/wallet.js";

test("wallet top-up accepts integer amounts within the allowed range", () => {
  assert.equal(parseTopUpAmount(100), 100);
  assert.equal(parseTopUpAmount("100"), 100);
  assert.equal(parseTopUpAmount(100000), 100000);
});

test("wallet top-up rejects out-of-range, fractional and non-numeric inputs", () => {
  for (const value of [
    99,
    100001,
    100.5,
    "100.5",
    "",
    "  ",
    "not an amount",
    null,
    true,
    [100],
    Number.NaN,
    Number.POSITIVE_INFINITY,
  ]) {
    assert.equal(parseTopUpAmount(value), null, `expected ${String(value)} to be rejected`);
  }
});

test("booking payments require a finite positive stored charge", () => {
  assert.equal(isValidBookingCharge(1), true);
  assert.equal(isValidBookingCharge(2500.5), true);
  for (const amount of [0, -1, "2500", null, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(isValidBookingCharge(amount), false);
  }
});

test("idempotency replays must belong to the same user and payment target", () => {
  const payment = {
    customer: "customer-1",
    kind: "Booking",
    booking: "booking-1",
  };
  assert.equal(matchesPaymentReplay(payment, {
    userId: "customer-1",
    kind: "Booking",
    bookingId: "booking-1",
  }), true);
  assert.equal(matchesPaymentReplay(payment, {
    userId: "customer-2",
    kind: "Booking",
    bookingId: "booking-1",
  }), false);
  assert.equal(matchesPaymentReplay(payment, {
    userId: "customer-1",
    kind: "Wallet top-up",
  }), false);
  assert.equal(matchesPaymentReplay(payment, {
    userId: "customer-1",
    kind: "Booking",
    bookingId: "booking-2",
  }), false);
});
