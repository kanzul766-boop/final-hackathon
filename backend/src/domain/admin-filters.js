import { HttpError } from "../utils/http.js";

function readQueryText(value, field, maxLength, trim = false) {
  if (value === undefined || value === "") return "";
  if (typeof value !== "string") throw new HttpError(400, `${field} must be a single text value`);
  const text = trim ? value.trim() : value;
  return text.slice(0, maxLength);
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function parseAdminBookingFilters(query, statuses, categories) {
  const status = readQueryText(query.status, "Status", 40);
  if (status && !statuses.includes(status)) throw new HttpError(400, "Invalid booking status filter");

  const category = readQueryText(query.category, "Category", 80);
  if (category && !categories.includes(category)) throw new HttpError(400, "Invalid booking category filter");

  const area = readQueryText(query.area, "Area", 100);
  const search = readQueryText(query.search, "Search", 80, true);

  return {
    status,
    category,
    areaRegex: area ? escapeRegex(area) : "",
    searchRegex: search ? escapeRegex(search) : "",
  };
}

export function parseAdminUserFilters(query, roles) {
  const role = readQueryText(query.role, "Role", 20);
  if (role && !roles.includes(role)) throw new HttpError(400, "Invalid user role filter");

  const search = readQueryText(query.search, "Search", 80, true);
  return {
    role,
    searchRegex: search ? escapeRegex(search) : "",
  };
}
