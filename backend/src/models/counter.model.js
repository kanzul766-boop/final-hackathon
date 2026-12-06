import mongoose from "mongoose";

const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  sequence: { type: Number, required: true, default: 0 },
});

export default mongoose.models.Counter || mongoose.model("Counter", counterSchema);
