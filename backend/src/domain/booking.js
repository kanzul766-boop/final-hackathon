export const NEXT_STATUSES = {
  Requested: ["Accepted", "Cancelled"],
  Accepted: ["On the way", "Cancelled"],
  "On the way": ["In Progress", "Cancelled"],
  "In Progress": ["Completed"],
  Completed: [],
  Cancelled: [],
};

export function canTransition(from, to) {
  return NEXT_STATUSES[from]?.includes(to) ?? false;
}

export function canProviderDeclineBooking({
  actorRole,
  providerStatus,
  assignedProviderId,
  providerId,
  bookingStatus,
  bookingProviderId,
}) {
  return actorRole === "Provider"
    && providerStatus === "Verified"
    && bookingStatus === "Requested"
    && (bookingProviderId === null || bookingProviderId === undefined)
    && assignedProviderId !== null
    && assignedProviderId !== undefined
    && String(assignedProviderId) === String(providerId);
}

export function formatTrackingNumber(year, sequence) {
  return `SH-${year}-${String(sequence).padStart(4, "0")}`;
}
