import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import Booking from "../src/models/booking.model.js";
import Payment from "../src/models/payment.model.js";
import User from "../src/models/users.model.js";
import { payForBooking, topUpWallet } from "../src/controllers/wallet.controller.js";

function createResponse() {
  return {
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
}

function createSession() {
  let active = false;
  return {
    get active() {
      return active;
    },
    async withTransaction(callback) {
      active = true;
      try {
        return await callback(this);
      } finally {
        active = false;
      }
    },
    async endSession() {
      this.ended = true;
    },
  };
}

test("wallet top-up uses one session for the balance increment and payment record", async () => {
  const originals = {
    paymentFindOne: Payment.findOne,
    paymentCreate: Payment.create,
    userFindByIdAndUpdate: User.findByIdAndUpdate,
    startSession: mongoose.startSession,
  };
  const session = createSession();
  let balanceSession;
  let paymentSession;

  try {
    Payment.findOne = async () => null;
    User.findByIdAndUpdate = async (_id, update, options) => {
      balanceSession = options.session;
      assert.equal(update.$inc.walletBalance, 1000);
      return { walletBalance: 1000 };
    };
    Payment.create = async ([payment], options) => {
      paymentSession = options.session;
      return [{ ...payment, _id: "payment-1" }];
    };
    mongoose.startSession = async () => session;

    const response = createResponse();
    await topUpWallet({
      body: { amount: 1000 },
      user: { id: "customer-1" },
      get: () => "topup-test-001",
    }, response);

    assert.equal(response.statusCode, 201);
    assert.equal(response.body.balance, 1000);
    assert.equal(balanceSession, session);
    assert.equal(paymentSession, session);
    assert.equal(session.ended, true);
    assert.equal(session.active, false);
  } finally {
    Payment.findOne = originals.paymentFindOne;
    Payment.create = originals.paymentCreate;
    User.findByIdAndUpdate = originals.userFindByIdAndUpdate;
    mongoose.startSession = originals.startSession;
  }
});

test("wallet top-up replay returns the prior payment without opening a transaction", async () => {
  const originals = {
    paymentFindOne: Payment.findOne,
    startSession: mongoose.startSession,
    userFindById: User.findById,
  };
  let transactionStarted = false;
  const previousPayment = {
    _id: "payment-1",
    customer: "customer-1",
    kind: "Wallet top-up",
    booking: null,
    amount: 1000,
  };

  try {
    Payment.findOne = async () => previousPayment;
    User.findById = () => ({
      select: async () => ({ walletBalance: 1000 }),
    });
    mongoose.startSession = async () => {
      transactionStarted = true;
      throw new Error("A replay must not start another transaction");
    };

    const response = createResponse();
    await topUpWallet({
      body: { amount: 1000 },
      user: { id: "customer-1" },
      get: () => "topup-test-001",
    }, response);

    assert.equal(response.body.replayed, true);
    assert.equal(response.body.payment, previousPayment);
    assert.equal(transactionStarted, false);
  } finally {
    Payment.findOne = originals.paymentFindOne;
    mongoose.startSession = originals.startSession;
    User.findById = originals.userFindById;
  }
});

test("booking payment shares one session across booking read, debit, ledger and paid flag", async () => {
  const originals = {
    bookingFindOne: Booking.findOne,
    paymentFindOne: Payment.findOne,
    paymentCreate: Payment.create,
    userFindOneAndUpdate: User.findOneAndUpdate,
    startSession: mongoose.startSession,
  };
  const session = createSession();
  const booking = {
    _id: "507f1f77bcf86cd799439012",
    amount: 2500,
    paid: false,
    save: async (options) => {
      bookingSaveSession = options.session;
      booking.paid = true;
    },
  };
  let bookingReadSession;
  let balanceSession;
  let paymentSession;
  let bookingSaveSession;

  try {
    Payment.findOne = async () => null;
    Booking.findOne = () => ({
      session(value) {
        bookingReadSession = value;
        return Promise.resolve(booking);
      },
    });
    User.findOneAndUpdate = async (_filter, update, options) => {
      balanceSession = options.session;
      assert.equal(update.$inc.walletBalance, -2500);
      return { walletBalance: 7500 };
    };
    Payment.create = async ([payment], options) => {
      paymentSession = options.session;
      return [{ ...payment, _id: "payment-2" }];
    };
    mongoose.startSession = async () => session;

    const response = createResponse();
    await payForBooking({
      body: {},
      params: { bookingId: booking._id },
      user: { id: "customer-1" },
      get: () => "booking-test-001",
    }, response);

    assert.equal(response.statusCode, 201);
    assert.equal(response.body.balance, 7500);
    assert.equal(booking.paid, true);
    assert.equal(bookingReadSession, session);
    assert.equal(balanceSession, session);
    assert.equal(paymentSession, session);
    assert.equal(bookingSaveSession, session);
    assert.equal(session.ended, true);
  } finally {
    Booking.findOne = originals.bookingFindOne;
    Payment.findOne = originals.paymentFindOne;
    Payment.create = originals.paymentCreate;
    User.findOneAndUpdate = originals.userFindOneAndUpdate;
    mongoose.startSession = originals.startSession;
  }
});

test("legacy zero-value bookings fail before any wallet debit or payment write", async () => {
  const originals = {
    bookingFindOne: Booking.findOne,
    paymentFindOne: Payment.findOne,
    paymentCreate: Payment.create,
    userFindOneAndUpdate: User.findOneAndUpdate,
    startSession: mongoose.startSession,
  };
  const session = createSession();
  let debitAttempted = false;
  let paymentAttempted = false;

  try {
    Payment.findOne = async () => null;
    Booking.findOne = () => ({
      session: async () => ({ _id: "507f1f77bcf86cd799439012", amount: 0 }),
    });
    User.findOneAndUpdate = async () => {
      debitAttempted = true;
      return { walletBalance: 1000 };
    };
    Payment.create = async () => {
      paymentAttempted = true;
      return [];
    };
    mongoose.startSession = async () => session;

    await assert.rejects(
      payForBooking({
        body: {},
        params: { bookingId: "507f1f77bcf86cd799439012" },
        user: { id: "customer-1" },
        get: () => "booking-test-002",
      }, createResponse()),
      (error) => error.status === 409,
    );
    assert.equal(debitAttempted, false);
    assert.equal(paymentAttempted, false);
    assert.equal(session.ended, true);
  } finally {
    Booking.findOne = originals.bookingFindOne;
    Payment.findOne = originals.paymentFindOne;
    Payment.create = originals.paymentCreate;
    User.findOneAndUpdate = originals.userFindOneAndUpdate;
    mongoose.startSession = originals.startSession;
  }
});
