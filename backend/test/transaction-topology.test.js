import test from "node:test";
import assert from "node:assert/strict";
import { supportsMongoTransactions } from "../src/db/transaction-topology.js";

test("accepts replica set and sharded MongoDB topologies", () => {
  assert.equal(supportsMongoTransactions({ setName: "sahulat-rs" }), true);
  assert.equal(supportsMongoTransactions({ msg: "isdbgrid" }), true);
});

test("rejects standalone or invalid MongoDB topology responses", () => {
  assert.equal(supportsMongoTransactions({ isWritablePrimary: true }), false);
  assert.equal(supportsMongoTransactions({ setName: "" }), false);
  assert.equal(supportsMongoTransactions(null), false);
});
