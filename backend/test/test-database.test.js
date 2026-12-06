import test from "node:test";
import assert from "node:assert/strict";
import { validateTestDatabaseUri } from "./helpers/test-database.js";

const productionUri = "mongodb://production-host:27017/sahulat";

test("accepts a distinct test database", () => {
  assert.equal(
    validateTestDatabaseUri("mongodb://localhost:27017/sahulat_test", productionUri),
    "sahulat_test",
  );
});

test("requires both URIs", () => {
  assert.throws(() => validateTestDatabaseUri("", productionUri), /TEST_MONGODB_URI is required/);
  assert.throws(() => validateTestDatabaseUri("mongodb://localhost:27017/sahulat_test", ""), /MONGODB_URI is required/);
});

test("rejects the exact production URI", () => {
  assert.throws(() => validateTestDatabaseUri(productionUri, productionUri), /must not equal/);
});

test("rejects a test URI using the production database name", () => {
  const productionTestUri = "mongodb://localhost:27017/sahulat_test";
  assert.throws(
    () => validateTestDatabaseUri("mongodb://other-host:27017/sahulat_test", productionTestUri),
    /database name must differ/,
  );
});

test("requires the exact dedicated test database name", () => {
  for (const databaseName of ["sahulat", "sahulat_staging", "sahulat_test_extra", "Sahulat_test"]) {
    assert.throws(
      () => validateTestDatabaseUri(`mongodb://localhost:27017/${databaseName}`, productionUri),
      /must be exactly "sahulat_test"/,
    );
  }
});

test("rejects malformed or database-less URIs", () => {
  assert.throws(() => validateTestDatabaseUri("not-a-mongodb-uri", productionUri), /valid MongoDB URI/);
  assert.throws(() => validateTestDatabaseUri("mongodb://localhost:27017", productionUri), /include a database name/);
  assert.throws(
    () => validateTestDatabaseUri("mongodb://localhost:27017/sahulat_test/extra", productionUri),
    /exactly one database name/,
  );
});
