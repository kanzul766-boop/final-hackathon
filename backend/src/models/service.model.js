import mongoose from "mongoose";

export const SERVICE_CATEGORIES = ["Home Services", "Health", "Tutoring", "Bills"];

const serviceSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, required: true, trim: true, maxlength: 2000 },
  category: { type: String, required: true, enum: SERVICE_CATEGORIES },
  provider: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  price: { type: Number, required: true, min: 0 },
  durationMinutes: { type: Number, min: 15, default: 60 },
  area: { type: String, trim: true, default: "All areas" },
  imageUrl: { type: String, default: "" },
  active: { type: Boolean, default: true },
}, { timestamps: true });

serviceSchema.index({ category: 1, active: 1 });
export default mongoose.models.Service || mongoose.model("Service", serviceSchema);
