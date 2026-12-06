import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true, select: false },
  role: { type: String, enum: ["Customer", "Provider", "Admin"], required: true },
  phone: { type: String, trim: true, maxlength: 30, default: "" },
  area: { type: String, trim: true, maxlength: 100, default: "" },
  walletBalance: { type: Number, min: 0, default: 0 },
  providerStatus: {
    type: String,
    enum: ["Not applied", "Pending", "Verified", "Rejected"],
    default: "Not applied",
  },
  providerProfile: {
    categories: [{ type: String, trim: true }],
    experienceYears: { type: Number, min: 0, max: 60, default: 0 },
    bio: { type: String, trim: true, maxlength: 1000, default: "" },
    documents: [{ url: String, publicId: String, name: String }],
    rejectionReason: { type: String, trim: true, maxlength: 500, default: "" },
  },
}, { timestamps: true });

userSchema.set("toJSON", {
  transform(_doc, value) {
    delete value.password;
    delete value.__v;
    return value;
  },
});

export default mongoose.models.User || mongoose.model("User", userSchema);
