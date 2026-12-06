export function parseTopUpAmount(value) {
  const amount = typeof value === "number"
    ? value
    : typeof value === "string" && value.trim()
      ? Number(value)
      : Number.NaN;

  return Number.isInteger(amount) && amount >= 100 && amount <= 100000 ? amount : null;
}

export function isValidBookingCharge(amount) {
  return typeof amount === "number" && Number.isFinite(amount) && amount >= 1;
}

export function matchesPaymentReplay(previous, { userId, kind, bookingId = null }) {
  return String(previous.customer) === String(userId)
    && previous.kind === kind
    && String(previous.booking || "") === String(bookingId || "");
}
