import mongoose from "mongoose";
import { MONGODB_URI } from "../config/env.js";

async function connectDB() {
  if (!MONGODB_URI) throw new Error("MONGODB_URI is required");
  await mongoose.connect(MONGODB_URI);
  console.info("Connected to MongoDB");
}

export default connectDB;
