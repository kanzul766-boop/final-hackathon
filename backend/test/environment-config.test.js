import test from "node:test";
import assert from "node:assert/strict";
import { validateEnvironmentConfig } from "../src/config/validate-environment.js";
import { getCloudinaryConfiguration } from "../src/services/storage-config.js";

const localConfig = {
  MONGODB_URI: "mongodb://localhost:27017/sahulat",
  JWT_SECRET: "dummy-jwt-secret-value-with-at-least-32-characters",
};

const productionConfig = {
  ...localConfig,
  ADMIN_INVITE_CODE: "dummy-admin-invite-code-1234",
  CLOUDINARY_CLOUD_NAME: "dummy-cloud",
  CLOUDINARY_API_KEY: "dummy-api-key",
  CLOUDINARY_API_SECRET: "dummy-api-secret",
  CLIENT_ORIGIN: "https://sahulat.example",
};

test("local configuration permits intentionally disabled Cloudinary and uses default origin", () => {
  assert.doesNotThrow(() => validateEnvironmentConfig(localConfig, "development"));
});

test("MongoDB URI and JWT secret are required and validated in every environment", () => {
  assert.throws(
    () => validateEnvironmentConfig({ ...localConfig, MONGODB_URI: "not-a-mongo-uri" }),
    /MONGODB_URI must be a valid/,
  );
  for (const MONGODB_URI of [
    "mongodb://localhost:27017",
    "mongodb+srv://cluster.example.test",
    "mongodb://localhost:27017/sahulat/extra",
  ]) {
    assert.throws(
      () => validateEnvironmentConfig({ ...localConfig, MONGODB_URI }),
      /MONGODB_URI must be a valid/,
    );
  }
  assert.doesNotThrow(() => validateEnvironmentConfig({
    ...localConfig,
    MONGODB_URI: "mongodb+srv://cluster.example.test/?dbName=sahulat",
  }));
  assert.throws(
    () => validateEnvironmentConfig({ ...localConfig, JWT_SECRET: "short" }),
    /JWT_SECRET must be at least 32 characters/,
  );
});

test("JWT expiration is validated before account creation can persist", () => {
  assert.doesNotThrow(() => validateEnvironmentConfig({
    ...localConfig,
    JWT_EXPIRES_IN: "1h",
  }));
  for (const JWT_EXPIRES_IN of ["not-a-duration", "0s", "-1d", ""]) {
    assert.throws(
      () => validateEnvironmentConfig({ ...localConfig, JWT_EXPIRES_IN }),
      /JWT_EXPIRES_IN must be a positive valid JWT duration/,
    );
  }
});

test("production requires admin invite, all Cloudinary settings, and HTTPS origins", () => {
  assert.doesNotThrow(() => validateEnvironmentConfig(productionConfig, "production"));
  for (const key of ["ADMIN_INVITE_CODE", "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET", "CLIENT_ORIGIN"]) {
    const config = { ...productionConfig };
    delete config[key];
    assert.throws(() => validateEnvironmentConfig(config, "production"), new RegExp(key));
  }
});

test("production rejects weak invite codes and malformed or insecure origins", () => {
  assert.throws(
    () => validateEnvironmentConfig({ ...productionConfig, ADMIN_INVITE_CODE: "short" }, "production"),
    /ADMIN_INVITE_CODE of at least 16 characters/,
  );
  for (const CLIENT_ORIGIN of ["*", "https://sahulat.example/path", "http://sahulat.example"]) {
    assert.throws(
      () => validateEnvironmentConfig({ ...productionConfig, CLIENT_ORIGIN }, "production"),
      /exact HTTPS origins/,
    );
  }
});

test("partial Cloudinary configuration is rejected locally without requiring the service", () => {
  assert.throws(
    () => validateEnvironmentConfig({
      ...localConfig,
      CLOUDINARY_CLOUD_NAME: "dummy-cloud",
    }),
    /requires CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET/,
  );
});

test("missing Cloudinary configuration produces a secret-free HTTP 503", () => {
  assert.throws(
    () => getCloudinaryConfiguration({ cloudName: "", apiKey: "", apiSecret: "" }),
    (error) => error.status === 503
      && error.message.includes("Document uploads are unavailable")
      && !error.message.includes("dummy"),
  );
});

test("invalid MongoDB errors do not disclose the supplied URI", () => {
  const dummyUri = "mongodb://dummy-user:dummy-password@/sahulat";
  assert.throws(
    () => validateEnvironmentConfig({ ...localConfig, MONGODB_URI: dummyUri }),
    (error) => !error.message.includes(dummyUri) && !error.message.includes("dummy-password"),
  );
});
