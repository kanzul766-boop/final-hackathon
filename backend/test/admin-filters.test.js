import test from "node:test";
import assert from "node:assert/strict";
import { parseAdminBookingFilters, parseAdminUserFilters } from "../src/domain/admin-filters.js";

const statuses = ["Requested", "Accepted", "On the way", "In Progress", "Completed", "Cancelled"];
const categories = ["Home Services", "Health", "Tutoring", "Bills"];
const roles = ["Customer", "Provider", "Admin"];

test("admin booking filters accept known values and escape regex input", () => {
  assert.deepEqual(
    parseAdminBookingFilters({
      status: "Requested",
      category: "Home Services",
      area: "Lahore.*",
      search: " SH-2026.* ",
    }, statuses, categories),
    {
      status: "Requested",
      category: "Home Services",
      areaRegex: "Lahore\\.\\*",
      searchRegex: "SH-2026\\.\\*",
    },
  );
});

test("admin booking filters reject invalid enums and structured query values", () => {
  for (const query of [
    { status: "Unknown" },
    { status: { $ne: "Cancelled" } },
    { category: "Unknown" },
    { category: ["Health"] },
    { area: { $regex: ".*" } },
    { search: ["SH-2026"] },
  ]) {
    assert.throws(
      () => parseAdminBookingFilters(query, statuses, categories),
      (error) => error.status === 400,
    );
  }
});

test("admin user filters validate roles and bound escaped search input", () => {
  assert.deepEqual(
    parseAdminUserFilters({ role: "Provider", search: "  demo.* " }, roles),
    { role: "Provider", searchRegex: "demo\\.\\*" },
  );
  assert.throws(
    () => parseAdminUserFilters({ role: { $ne: "Admin" } }, roles),
    (error) => error.status === 400,
  );
  assert.throws(
    () => parseAdminUserFilters({ role: "Unknown" }, roles),
    (error) => error.status === 400,
  );
});
