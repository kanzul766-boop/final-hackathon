import test from "node:test";
import assert from "node:assert/strict";

process.env.CLOUDINARY_CLOUD_NAME = "unit-test-cloud";
process.env.CLOUDINARY_API_KEY = "unit-test-api-key";
process.env.CLOUDINARY_API_SECRET = "unit-test-api-secret";

const [
  { submitApplication },
  { v2: cloudinary },
  { default: User },
] = await Promise.all([
  import("../src/controllers/provider.controller.js"),
  import("cloudinary"),
  import("../src/models/users.model.js"),
]);

const validApplication = () => ({
  body: {
    categories: ["Home Services"],
    experienceYears: "4",
    bio: "Test provider",
    phone: "0000000000",
    area: "Test area",
  },
  files: [{
    mimetype: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 test document"),
    originalname: "test-document.pdf",
  }],
  user: { id: "507f1f77bcf86cd799439011" },
});

function createResponse() {
  return {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test("provider application update only proceeds if the checked status is unchanged", async () => {
  const originals = {
    findOne: User.findOne,
    findOneAndUpdate: User.findOneAndUpdate,
    upload: cloudinary.uploader.upload,
  };
  let updateFilter;
  const user = { _id: "507f1f77bcf86cd799439011", providerStatus: "Pending" };

  try {
    User.findOne = () => ({
      select: async () => ({ providerStatus: "Rejected" }),
    });
    cloudinary.uploader.upload = async () => ({
      secure_url: "https://example.test/test-document.pdf",
      public_id: "unit-test-document",
    });
    User.findOneAndUpdate = async (filter) => {
      updateFilter = filter;
      return user;
    };

    const response = createResponse();
    await submitApplication(validApplication(), response);

    assert.deepEqual(updateFilter, {
      _id: "507f1f77bcf86cd799439011",
      role: "Provider",
      providerStatus: "Rejected",
    });
    assert.equal(response.statusCode, 201);
  } finally {
    User.findOne = originals.findOne;
    User.findOneAndUpdate = originals.findOneAndUpdate;
    cloudinary.uploader.upload = originals.upload;
  }
});

test("provider application does not overwrite a status changed during document upload", async () => {
  const originals = {
    findOne: User.findOne,
    findOneAndUpdate: User.findOneAndUpdate,
    upload: cloudinary.uploader.upload,
  };
  let updateFilter;

  try {
    User.findOne = () => ({
      select: async () => ({ providerStatus: "Rejected" }),
    });
    cloudinary.uploader.upload = async () => ({
      secure_url: "https://example.test/test-document.pdf",
      public_id: "unit-test-document",
    });
    User.findOneAndUpdate = async (filter) => {
      updateFilter = filter;
      return null;
    };

    await assert.rejects(
      submitApplication(validApplication(), createResponse()),
      (error) => error.status === 409,
    );
    assert.equal(updateFilter.providerStatus, "Rejected");
  } finally {
    User.findOne = originals.findOne;
    User.findOneAndUpdate = originals.findOneAndUpdate;
    cloudinary.uploader.upload = originals.upload;
  }
});
