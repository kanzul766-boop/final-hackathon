import test from "node:test";
import assert from "node:assert/strict";
import Booking from "../src/models/booking.model.js";
import Service from "../src/models/service.model.js";
import { parseServicePrice } from "../src/domain/service.js";

test("service prices accept positive numbers and numeric strings", () => {
  assert.equal(parseServicePrice(1), 1);
  assert.equal(parseServicePrice(2500.5), 2500.5);
  assert.equal(parseServicePrice("2500"), 2500);
});

test("service prices reject zero, negative and non-numeric values", () => {
  for (const value of [0, -1, "", "  ", "not a price", null, true, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(parseServicePrice(value), null, `expected ${String(value)} to be rejected`);
  }
});

test("service and booking schemas reject zero-value charges", () => {
  const service = new Service({
    name: "Test service",
    description: "Test description",
    category: "Home Services",
    price: 0,
  });
  const booking = new Booking({
    trackingNumber: "SH-2026-0001",
    customer: "507f1f77bcf86cd799439011",
    service: "507f1f77bcf86cd799439012",
    area: "Lahore",
    address: "Test address",
    scheduledAt: new Date(),
    amount: 0,
  });

  assert.equal(service.validateSync().errors.price.kind, "min");
  assert.equal(booking.validateSync().errors.amount.kind, "min");
});
