import mongoose from "mongoose";
import Booking from "../models/booking.model.js";
import Counter from "../models/counter.model.js";
import Notification from "../models/notification.model.js";
import Service from "../models/service.model.js";
import User from "../models/users.model.js";
import {
  buildStatusNotificationRecipients,
  canProviderDeclineBooking,
  canTransition,
  formatStatusHistoryNote,
  formatTrackingNumber,
  isStatusNoteWithinLimit,
} from "../domain/booking.js";
import {
  canCustomerCancelBooking,
  canReadBooking,
  isAssignedProvider,
  isVerifiedProvider,
  providerHasCategory,
} from "../domain/access-control.js";
import { emitBookingUpdate, emitNotifications } from "../services/notifications.service.js";
import { getIO } from "../socket.js";
import { HttpError } from "../utils/http.js";

const bookingFields = "trackingNumber customer service provider area address scheduledAt notes amount status statusHistory paid createdAt";

export async function createBooking(req, res) {
  const { serviceId, area, address, scheduledAt, notes } = req.body;
  if (!mongoose.isValidObjectId(serviceId)) throw new HttpError(400, "Invalid service");
  if (typeof area !== "string" || !area.trim()
    || typeof address !== "string" || !address.trim() || !scheduledAt) {
    throw new HttpError(400, "Service area, address and requested time are required");
  }
  if (notes !== undefined && typeof notes !== "string") throw new HttpError(400, "Booking notes must be text");
  const date = new Date(scheduledAt);
  if (!Number.isFinite(date.getTime()) || date.getTime() < Date.now()) {
    throw new HttpError(400, "Choose a valid future date and time");
  }
  const service = await Service.findOne({ _id: serviceId, active: true, price: { $gte: 1 } });
  if (!service) throw new HttpError(404, "Service is not available");

  const year = new Date().getFullYear();
  const session = await mongoose.startSession();
  let booking;
  let providers = [];
  let storedNotifications = [];
  try {
    await session.withTransaction(async () => {
      const counter = await Counter.findOneAndUpdate(
        { _id: `booking-${year}` },
        { $inc: { sequence: 1 } },
        { upsert: true, new: true, setDefaultsOnInsert: true, session },
      );
      const trackingNumber = formatTrackingNumber(year, counter.sequence);
      [booking] = await Booking.create([{
        trackingNumber,
        customer: req.user.id,
        service: service._id,
        area: area.trim(),
        address: address.trim(),
        scheduledAt: date,
        notes: notes?.trim() || "",
        amount: service.price,
        statusHistory: [{ status: "Requested", changedBy: req.user.id, note: "Booking requested" }],
      }], { session });

      const providerFilter = service.provider
        ? { _id: service.provider, role: "Provider", providerStatus: "Verified" }
        : {
          role: "Provider",
          providerStatus: "Verified",
          "providerProfile.categories": service.category,
        };
      providers = await User.find(providerFilter).select("_id").session(session);
      if (providers.length) {
        const notifications = providers.map(({ _id }) => ({
          recipient: _id,
          booking: booking._id,
          title: "New service request",
          message: `${service.name} is requested in ${booking.area}.`,
        }));
        storedNotifications = await Notification.insertMany(notifications, { session });
      }
      booking = await Booking.findById(booking._id)
        .session(session)
        .populate({ path: "service", select: "name category price", options: { session } });
    });
  } finally {
    await session.endSession();
  }

  const newJob = {
    _id: booking._id,
    trackingNumber: booking.trackingNumber,
    service: { name: service.name, category: service.category },
    area: booking.area,
    scheduledAt: booking.scheduledAt,
    amount: booking.amount,
  };
  const io = getIO();
  if (io) {
    const rooms = ["admins", `user:${booking.customer}`];
    if (providers.length) {
      rooms.push(service.provider ? `user:${service.provider}` : "providers:verified");
    }
    io.to(rooms).emit("booking:new", newJob);
  }
  emitNotifications(storedNotifications);

  return res.status(201).json({ booking });
}

export async function listBookings(req, res) {
  const filter = {};
  if (req.user.role === "Customer") filter.customer = req.user.id;
  if (req.user.role === "Provider") {
    const user = await User.findById(req.user.id).select("providerStatus providerProfile.categories");
    if (!isVerifiedProvider(user?.providerStatus)) throw new HttpError(403, "Provider verification is required to manage jobs");
    filter.$or = [{ provider: req.user.id }];
    const assignedServices = await Service.find({ provider: req.user.id }).select("_id");
    const unassignedServices = await Service.find({
      provider: null,
      category: { $in: user.providerProfile.categories },
    }).select("_id");
    filter.$or.push({
      provider: null,
      status: "Requested",
      service: { $in: [...assignedServices, ...unassignedServices].map(({ _id }) => _id) },
    });
  }
  const bookings = await Booking.find(filter)
    .select(bookingFields)
    .populate("customer", "name email phone")
    .populate("service", req.user.role === "Provider" ? "name category price provider" : "name category price")
    .populate("provider", "name phone providerStatus")
    .sort({ createdAt: -1 })
    .limit(100);
  return res.json({ bookings });
}

export async function getBooking(req, res) {
  const booking = await Booking.findById(req.params.bookingId)
    .select(bookingFields)
    .populate("customer", "name email phone")
    .populate("service", "name category price")
    .populate("provider", "name phone providerStatus")
    .populate("statusHistory.changedBy", "name role");
  if (!booking) throw new HttpError(404, "Booking not found");
  if (!canReadBooking({
    role: req.user.role,
    userId: req.user.id,
    customerId: booking.customer._id,
    providerId: booking.provider?._id,
  })) throw new HttpError(403, "You cannot access this booking");
  return res.json({ booking });
}

export async function updateBookingStatus(req, res) {
  const { status, note } = req.body;
  if (!["Accepted", "On the way", "In Progress", "Completed", "Cancelled"].includes(status)) {
    throw new HttpError(400, "Invalid next booking status");
  }
  if (note !== undefined && typeof note !== "string") throw new HttpError(400, "Status note must be text");
  if (note !== undefined && !isStatusNoteWithinLimit(note)) {
    throw new HttpError(400, "Status note must be 500 characters or fewer");
  }
  const booking = await Booking.findById(req.params.bookingId);
  if (!booking) throw new HttpError(404, "Booking not found");
  if (!canTransition(booking.status, status)) throw new HttpError(409, `Cannot move a booking from ${booking.status} to ${status}`);

  let newProvider = booking.provider;
  let providerDecline = false;
  if (status === "Accepted") {
    if (req.user.role !== "Provider" || booking.provider) throw new HttpError(403, "Only a verified provider can accept an unassigned request");
    const provider = await User.findById(req.user.id).select("providerStatus providerProfile.categories");
    if (!isVerifiedProvider(provider?.providerStatus)) throw new HttpError(403, "Provider verification is required");
    const service = await Service.findById(booking.service).select("provider category");
    if (!service) throw new HttpError(409, "The service for this booking is no longer available");
    if (!providerHasCategory(provider.providerProfile?.categories, service.category)) {
      throw new HttpError(403, "This job is outside your verified service categories");
    }
    if (service?.provider && String(service.provider) !== req.user.id) {
      throw new HttpError(403, "This service request is assigned to another provider");
    }
    newProvider = req.user.id;
  } else if (status === "Cancelled" && req.user.role === "Customer") {
    if (!canCustomerCancelBooking({
      role: req.user.role,
      userId: req.user.id,
      customerId: booking.customer,
      status: booking.status,
    })) {
      throw new HttpError(403, "You can only cancel your own booking before work begins");
    }
  } else if (status === "Cancelled" && req.user.role === "Provider" && booking.status === "Requested") {
    const [service, provider] = await Promise.all([
      Service.findById(booking.service).select("provider"),
      User.findById(req.user.id).select("providerStatus"),
    ]);
    if (!service) throw new HttpError(409, "The service for this booking is no longer available");
    if (!canProviderDeclineBooking({
      actorRole: req.user.role,
      providerStatus: provider?.providerStatus,
      assignedProviderId: service.provider,
      providerId: req.user.id,
      bookingStatus: booking.status,
      bookingProviderId: booking.provider,
    })) {
      throw new HttpError(403, "Only the verified provider assigned to this service can decline this request");
    }
    providerDecline = true;
  } else {
    if (!isAssignedProvider({
      role: req.user.role,
      userId: req.user.id,
      providerId: booking.provider,
    })) {
      throw new HttpError(403, "Only the assigned provider can change this job status");
    }
  }

  const query = { _id: booking._id, status: booking.status, provider: booking.provider || null };
  const actor = req.user.role === "Customer" ? "Customer" : "Provider";
  const historyNote = formatStatusHistoryNote(note, providerDecline);
  const session = await mongoose.startSession();
  let updatedRecord;
  let storedNotifications = [];
  try {
    await session.withTransaction(async () => {
      updatedRecord = await Booking.findOneAndUpdate(query, {
        $set: { status, provider: newProvider },
        $push: { statusHistory: { status, changedBy: req.user.id, note: historyNote } },
      }, { new: true, runValidators: true, session });
      if (!updatedRecord) throw new HttpError(409, "Booking changed while you were updating it. Refresh and retry.");

      storedNotifications = await Notification.insertMany(
        buildStatusNotificationRecipients({ booking: updatedRecord, status, actor }),
        { session },
      );
      updatedRecord = await Booking.findById(updatedRecord._id)
        .session(session)
        .populate({ path: "service", select: "name category price", options: { session } })
        .populate({ path: "provider", select: "name phone", options: { session } })
        .populate({ path: "customer", select: "name", options: { session } });
    });
  } finally {
    await session.endSession();
  }
  emitNotifications(storedNotifications);
  const payload = {
    bookingId: String(updatedRecord._id),
    trackingNumber: updatedRecord.trackingNumber,
    status: updatedRecord.status,
    statusHistory: updatedRecord.statusHistory,
  };
  emitBookingUpdate(updatedRecord, payload);
  return res.json({ booking: updatedRecord });
}

export async function trackPublicBooking(req, res) {
  const booking = await Booking.findOne({ trackingNumber: req.params.trackingNumber.toUpperCase() })
    .populate("service", "name category")
    .select("trackingNumber service area status statusHistory createdAt");
  if (!booking) throw new HttpError(404, "No booking found for that tracking number");
  return res.json({
    booking: {
      trackingNumber: booking.trackingNumber,
      service: booking.service,
      area: booking.area,
      status: booking.status,
      statusHistory: booking.statusHistory.map(({ status, createdAt }) => ({ status, createdAt })),
      createdAt: booking.createdAt,
    },
  });
}
