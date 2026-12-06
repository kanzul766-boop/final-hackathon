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

export function isStatusNoteWithinLimit(note) {
  return typeof note === "string" && note.length <= 500;
}

export function formatStatusHistoryNote(note, providerDeclined = false) {
  const normalizedNote = note?.trim() || "";
  return providerDeclined
    ? `Provider declined${normalizedNote ? `: ${normalizedNote}` : ""}`.slice(0, 500)
    : normalizedNote;
}

export function buildStatusNotificationRecipients({ booking, status, actor }) {
  const recipients = [{
    recipient: booking.customer,
    title: "Booking update",
    message: `${booking.trackingNumber} is now ${status}.`,
    booking: booking._id,
  }];
  if (booking.provider && String(booking.provider) !== String(booking.customer)) {
    recipients.push({
      recipient: booking.provider,
      title: "Job update",
      message: `${actor} updated the booking to ${status}.`,
      booking: booking._id,
    });
  }
  return recipients;
}
