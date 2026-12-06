import mongoose from "mongoose";

export const BOOKING_STATUSES = [
  "Requested",
  "Accepted",
  "On the way",
  "In Progress",
  "Completed",
  "Cancelled",
];

const historySchema = new mongoose.Schema({
  status: { type: String, enum: BOOKING_STATUSES, required: true },
  changedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  note: { type: String, trim: true, maxlength: 500, default: "" },
  createdAt: { type: Date, default: Date.now, immutable: true },
}, { _id: false });

const bookingSchema = new mongoose.Schema({
  trackingNumber: { type: String, unique: true, required: true, index: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  service: { type: mongoose.Schema.Types.ObjectId, ref: "Service", required: true },
  provider: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
  area: { type: String, required: true, trim: true, maxlength: 100 },
  address: { type: String, required: true, trim: true, maxlength: 300 },
  scheduledAt: { type: Date, required: true },
  notes: { type: String, trim: true, maxlength: 1000, default: "" },
  amount: { type: Number, required: true, min: 1 },
  status: { type: String, enum: BOOKING_STATUSES, default: "Requested", required: true },
  statusHistory: { type: [historySchema], default: [] },
  paid: { type: Boolean, default: false },
}, { timestamps: true });

bookingSchema.index({ customer: 1, createdAt: -1 });
bookingSchema.index({ provider: 1, status: 1, createdAt: -1 });
export default mongoose.models.Booking || mongoose.model("Booking", bookingSchema);
