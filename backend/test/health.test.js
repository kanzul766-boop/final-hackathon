import test from "node:test";
import assert from "node:assert/strict";
import { getHealthStatus } from "../src/utils/health.js";

test("health endpoint reports ready only for a connected MongoDB connection", () => {
  assert.deepEqual(getHealthStatus(1), {
    statusCode: 200,
    body: { status: "ok", service: "sahulat-api" },
  });
  for (const readyState of [0, 2, 3]) {
    assert.deepEqual(getHealthStatus(readyState), {
      statusCode: 503,
      body: { status: "unavailable", service: "sahulat-api" },
    });
  }
});
