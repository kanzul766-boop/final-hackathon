import mongoose from "mongoose";
import { MONGODB_URI } from "../config/env.js";
import { supportsMongoTransactions } from "./transaction-topology.js";

async function failStartup(message) {
  try {
    await mongoose.disconnect();
  } catch {
    throw new Error(`${message}; MongoDB connection cleanup also failed`);
  }
  throw new Error(message);
}

async function connectDB() {
  if (!MONGODB_URI) throw new Error("MONGODB_URI is required");
  try {
    await mongoose.connect(MONGODB_URI);
  } catch {
    await failStartup("Unable to connect to MongoDB");
  }

  let topology;
  try {
    topology = await mongoose.connection.db.admin().command({ hello: 1 });
  } catch {
    await failStartup("Unable to verify MongoDB transaction support");
  }

  if (!supportsMongoTransactions(topology)) {
    await failStartup("MongoDB transactions require a replica set or sharded cluster");
  }

  console.info("Connected to transaction-capable MongoDB");
}

export default connectDB;
