import mongoose from "mongoose";
import { supportsMongoTransactions } from "../src/db/transaction-topology.js";
import { validateTestDatabaseUri } from "../test/helpers/test-database.js";

const testUri = process.env.TEST_MONGODB_URI;

try {
  validateTestDatabaseUri(testUri, process.env.MONGODB_URI);
  await mongoose.connect(testUri, { serverSelectionTimeoutMS: 10000 });
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });

  if (!supportsMongoTransactions(hello)) {
    console.error("The test MongoDB is reachable but is not a replica set or sharded cluster.");
    process.exitCode = 1;
  } else {
    const topology = hello.msg === "isdbgrid" ? "sharded cluster" : "replica set";
    console.info(`TEST_MONGODB_URI supports transactions (${topology}).`);
  }
} catch {
  console.error("Test MongoDB validation failed; check the test URI, access rules, and deployment topology.");
  process.exitCode = 1;
} finally {
  if (mongoose.connection.readyState !== 0) {
    try {
      await mongoose.disconnect();
    } catch {
      console.error("Unable to close the test MongoDB connection cleanly.");
      process.exitCode = 1;
    }
  }
}
