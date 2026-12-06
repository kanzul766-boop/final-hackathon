import mongoose from "mongoose";

const paymentSchema = new mongoose.Schema({
  customer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  booking: { type: mongoose.Schema.Types.ObjectId, ref: "Booking", default: null, index: true },
  idempotencyKey: { type: String, required: true, unique: true },
  kind: { type: String, enum: ["Booking", "Wallet top-up"], required: true },
  amount: { type: Number, required: true, min: 1 },
  status: { type: String, enum: ["Completed"], default: "Completed" },
  createdAt: { type: Date, default: Date.now, immutable: true },
}, { timestamps: false });

export default mongoose.models.Payment || mongoose.model("Payment", paymentSchema);
