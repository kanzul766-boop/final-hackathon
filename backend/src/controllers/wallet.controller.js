import mongoose from "mongoose";
import Booking from "../models/booking.model.js";
import Payment from "../models/payment.model.js";
import User from "../models/users.model.js";
import {
  isValidBookingCharge,
  matchesPaymentReplay,
  parseTopUpAmount,
} from "../domain/wallet.js";
import { canReadCustomerResource } from "../domain/access-control.js";
import { HttpError } from "../utils/http.js";

function getIdempotencyKey(req) {
  const supplied = req.get("Idempotency-Key");
  if (!supplied || supplied.length < 8 || supplied.length > 120) {
    throw new HttpError(400, "Send an Idempotency-Key header between 8 and 120 characters");
  }
  return `${req.user.id}:${supplied}`;
}

async function findReplay(key, userId, kind, bookingId = null) {
  const previous = await Payment.findOne({ idempotencyKey: key });
  if (!previous) return null;
  if (!matchesPaymentReplay(previous, { userId, kind, bookingId })) {
    throw new HttpError(409, "This idempotency key was already used for a different payment");
  }
  return previous;
}

async function runWalletTransaction(work) {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(() => work(session));
  } finally {
    await session.endSession();
  }
}

export async function getWallet(req, res) {
  const user = await User.findById(req.user.id).select("walletBalance");
  if (!user) throw new HttpError(404, "Account not found");
  const payments = await Payment.find({ customer: req.user.id }).sort({ createdAt: -1 }).limit(20);
  return res.json({ balance: user.walletBalance, payments });
}

export async function topUpWallet(req, res) {
  const key = getIdempotencyKey(req);
  const amount = parseTopUpAmount(req.body.amount);
  if (amount === null) {
    throw new HttpError(400, "Top-up must be a whole amount between Rs 100 and Rs 100,000");
  }
  const replay = await findReplay(key, req.user.id, "Wallet top-up");
  if (replay) {
    const user = await User.findById(req.user.id).select("walletBalance");
    return res.json({ payment: replay, balance: user.walletBalance, replayed: true });
  }

  try {
    const payment = await runWalletTransaction(async (session) => {
      const user = await User.findByIdAndUpdate(
        req.user.id,
        { $inc: { walletBalance: amount } },
        { new: true, session },
      );
      if (!user) throw new HttpError(404, "Account not found");
      const [created] = await Payment.create([{
        customer: req.user.id,
        idempotencyKey: key,
        kind: "Wallet top-up",
        amount,
      }], { session });
      return { payment: created, balance: user.walletBalance };
    });
    return res.status(201).json(payment);
  } catch (error) {
    if (error?.code === 11000) {
      const previous = await findReplay(key, req.user.id, "Wallet top-up");
      if (previous) {
        const user = await User.findById(req.user.id).select("walletBalance");
        return res.json({ payment: previous, balance: user.walletBalance, replayed: true });
      }
    }
    throw error;
  }
}

export async function payForBooking(req, res) {
  const key = getIdempotencyKey(req);
  const bookingId = req.params.bookingId;
  if (!mongoose.isValidObjectId(bookingId)) throw new HttpError(400, "Invalid booking");
  const replay = await findReplay(key, req.user.id, "Booking", bookingId);
  if (replay) {
    const booking = await Booking.findById(bookingId);
    const user = await User.findById(req.user.id).select("walletBalance");
    return res.json({ payment: replay, balance: user.walletBalance, booking, replayed: true });
  }

  try {
    const result = await runWalletTransaction(async (session) => {
      const booking = await Booking.findOne({
        _id: bookingId,
        customer: req.user.id,
        paid: false,
        status: { $ne: "Cancelled" },
      }).session(session);
      if (!booking) throw new HttpError(404, "Unpaid booking not found");
      if (!isValidBookingCharge(booking.amount)) {
        throw new HttpError(409, "This booking does not have a valid amount to pay");
      }

      const user = await User.findOneAndUpdate(
        { _id: req.user.id, walletBalance: { $gte: booking.amount } },
        { $inc: { walletBalance: -booking.amount } },
        { new: true, session },
      );
      if (!user) throw new HttpError(402, "Insufficient wallet balance");
      const [payment] = await Payment.create([{
        customer: req.user.id,
        booking: booking._id,
        idempotencyKey: key,
        kind: "Booking",
        amount: booking.amount,
      }], { session });
      booking.paid = true;
      await booking.save({ session });
      return { payment, balance: user.walletBalance, booking };
    });
    return res.status(201).json(result);
  } catch (error) {
    if (error?.code === 11000) {
      const previous = await findReplay(key, req.user.id, "Booking", bookingId);
      if (previous) {
        const booking = await Booking.findById(bookingId);
        const user = await User.findById(req.user.id).select("walletBalance");
        return res.json({ payment: previous, balance: user.walletBalance, booking, replayed: true });
      }
    }
    throw error;
  }
}

export async function getReceipt(req, res) {
  const booking = await Booking.findById(req.params.bookingId)
    .populate("service", "name category")
    .populate("customer", "name email");
  if (!booking) throw new HttpError(404, "Booking not found");
  if (!canReadCustomerResource({
    role: req.user.role,
    userId: req.user.id,
    customerId: booking.customer._id,
  })) {
    throw new HttpError(403, "You cannot access this receipt");
  }
  const payment = await Payment.findOne({ booking: booking._id, kind: "Booking" });
  if (!payment) throw new HttpError(404, "This booking has not been paid");
  return res.json({ booking, payment });
}
