export function parseServicePrice(value) {
  const price = typeof value === "number"
    ? value
    : typeof value === "string" && value.trim()
      ? Number(value)
      : Number.NaN;

  return Number.isFinite(price) && price >= 1 ? price : null;
}
