import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import Booking from "../src/models/booking.model.js";
import Notification from "../src/models/notification.model.js";
import Service from "../src/models/service.model.js";
import User from "../src/models/users.model.js";
import { updateBookingStatus } from "../src/controllers/bookings.controller.js";

const assignedProviderId = "507f1f77bcf86cd799439011";

test("provider decline persists Cancelled and a Provider declined history entry", async () => {
  const originals = {
    bookingFindById: Booking.findById,
    bookingFindOneAndUpdate: Booking.findOneAndUpdate,
    notificationInsertMany: Notification.insertMany,
    serviceFindById: Service.findById,
    userFindById: User.findById,
    startSession: mongoose.startSession,
  };
  const booking = {
    _id: "507f1f77bcf86cd799439020",
    customer: "507f1f77bcf86cd799439021",
    service: "507f1f77bcf86cd799439022",
    provider: null,
    status: "Requested",
    trackingNumber: "SH-2026-0001",
    statusHistory: [{ status: "Requested", changedBy: "507f1f77bcf86cd799439021" }],
  };
  let update;
  let updatedRecord;
  let bookingReads = 0;
  let activeSession;
  let session;
  let statusWriteSession;
  let notificationSession;
  let populateReadSession;
  let populateReadDuringTransaction;

  try {
    Booking.findById = () => {
      bookingReads += 1;
      if (bookingReads === 1) return booking;
      return {
        session(value) {
          populateReadSession = value;
          populateReadDuringTransaction = activeSession === session;
          return this;
        },
        populate() {
          return this;
        },
        then(resolve, reject) {
          return Promise.resolve(updatedRecord).then(resolve, reject);
        },
      };
    };
    Booking.findOneAndUpdate = async (_filter, updateDocument, options) => {
      update = updateDocument;
      statusWriteSession = options.session;
      updatedRecord = {
        ...booking,
        ...updateDocument.$set,
        statusHistory: [...booking.statusHistory, updateDocument.$push.statusHistory],
      };
      return updatedRecord;
    };
    Service.findById = () => ({
      select: async () => ({ provider: assignedProviderId }),
    });
    User.findById = () => ({
      select: async () => ({ providerStatus: "Verified" }),
    });
    Notification.insertMany = async (_notifications, options) => {
      notificationSession = options.session;
      return [];
    };
    session = {
      withTransaction: async (callback) => {
        activeSession = session;
        try {
          return await callback();
        } finally {
          activeSession = null;
        }
      },
      endSession: async () => {},
    };
    mongoose.startSession = async () => session;

    const response = {
      json(body) {
        this.body = body;
        return this;
      },
    };
    await updateBookingStatus({
      body: { status: "Cancelled" },
      params: { bookingId: booking._id },
      user: { id: assignedProviderId, role: "Provider" },
    }, response);

    assert.equal(update.$set.status, "Cancelled");
    assert.equal(update.$push.statusHistory.status, "Cancelled");
    assert.equal(update.$push.statusHistory.changedBy, assignedProviderId);
    assert.equal(update.$push.statusHistory.note, "Provider declined");
    assert.equal(response.body.booking.status, "Cancelled");
    assert.equal(response.body.booking.statusHistory.at(-1).note, "Provider declined");
    assert.equal(statusWriteSession, session);
    assert.equal(notificationSession, session);
    assert.equal(populateReadSession, session);
    assert.equal(populateReadDuringTransaction, true);
    assert.equal(activeSession, null);
  } finally {
    Booking.findById = originals.bookingFindById;
    Booking.findOneAndUpdate = originals.bookingFindOneAndUpdate;
    Notification.insertMany = originals.notificationInsertMany;
    Service.findById = originals.serviceFindById;
    User.findById = originals.userFindById;
    mongoose.startSession = originals.startSession;
  }
});

test("booking status rejects overlong history notes before a database lookup", async () => {
  const originalFindById = Booking.findById;
  let bookingLookupAttempted = false;
  Booking.findById = () => {
    bookingLookupAttempted = true;
    throw new Error("Booking lookup should not run");
  };

  try {
    await assert.rejects(
      updateBookingStatus({
        body: { status: "Cancelled", note: "x".repeat(501) },
        params: { bookingId: "507f1f77bcf86cd799439020" },
        user: { id: "507f1f77bcf86cd799439011", role: "Customer" },
      }, {}),
      (error) => error.status === 400,
    );
    assert.equal(bookingLookupAttempted, false);
  } finally {
    Booking.findById = originalFindById;
  }
});
