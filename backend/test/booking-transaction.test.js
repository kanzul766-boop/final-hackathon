import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import Booking from "../src/models/booking.model.js";
import Counter from "../src/models/counter.model.js";
import Service from "../src/models/service.model.js";
import User from "../src/models/users.model.js";
import { createBooking } from "../src/controllers/bookings.controller.js";

test("booking creation persists and populates inside its transaction", async () => {
  const originals = {
    bookingCreate: Booking.create,
    bookingFindById: Booking.findById,
    counterFindOneAndUpdate: Counter.findOneAndUpdate,
    serviceFindOne: Service.findOne,
    userFind: User.find,
    startSession: mongoose.startSession,
  };
  const service = {
    _id: "507f1f77bcf86cd799439022",
    name: "Test service",
    category: "Home Services",
    price: 2500,
    provider: null,
  };
  const createdBooking = {
    _id: "507f1f77bcf86cd799439023",
    trackingNumber: `SH-${new Date().getFullYear()}-0001`,
    area: "Lahore",
    scheduledAt: new Date(Date.now() + 86400000),
    amount: 2500,
  };
  let transactionActive = false;
  let counterSession;
  let createSession;
  let providerReadSession;
  let populateReadSession;
  let populateReadDuringTransaction = false;
  let populateReadCount = 0;
  const session = {
    withTransaction: async (callback) => {
      transactionActive = true;
      try {
        return await callback();
      } finally {
        transactionActive = false;
      }
    },
    endSession: async () => {},
  };

  try {
    Service.findOne = async () => service;
    Counter.findOneAndUpdate = async (_filter, _update, options) => {
      counterSession = options.session;
      return { sequence: 1 };
    };
    Booking.create = async (_documents, options) => {
      createSession = options.session;
      return [createdBooking];
    };
    User.find = () => ({
      select() {
        return this;
      },
      session(value) {
        providerReadSession = value;
        return Promise.resolve([]);
      },
    });
    Booking.findById = () => {
      populateReadCount += 1;
      return {
        session(value) {
          populateReadSession = value;
          populateReadDuringTransaction = transactionActive;
          return this;
        },
        populate() {
          return this;
        },
        then(resolve, reject) {
          return Promise.resolve(createdBooking).then(resolve, reject);
        },
      };
    };
    mongoose.startSession = async () => session;

    const response = {
      statusCode: 200,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(body) {
        this.body = body;
        return this;
      },
    };
    await createBooking({
      body: {
        serviceId: service._id,
        area: "Lahore",
        address: "Test address",
        scheduledAt: new Date(Date.now() + 86400000).toISOString(),
      },
      user: { id: "507f1f77bcf86cd799439011" },
    }, response);

    assert.equal(response.statusCode, 201);
    assert.equal(response.body.booking, createdBooking);
    assert.equal(counterSession, session);
    assert.equal(createSession, session);
    assert.equal(providerReadSession, session);
    assert.equal(populateReadSession, session);
    assert.equal(populateReadDuringTransaction, true);
    assert.equal(populateReadCount, 1);
    assert.equal(transactionActive, false);
  } finally {
    Booking.create = originals.bookingCreate;
    Booking.findById = originals.bookingFindById;
    Counter.findOneAndUpdate = originals.counterFindOneAndUpdate;
    Service.findOne = originals.serviceFindOne;
    User.find = originals.userFind;
    mongoose.startSession = originals.startSession;
  }
});
