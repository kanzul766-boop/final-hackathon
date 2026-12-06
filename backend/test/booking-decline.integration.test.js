import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { validateTestDatabaseUri } from "./helpers/test-database.js";

test("provider decline API authorizes the assigned verified provider and persists history", {
  skip: !process.env.TEST_MONGODB_URI ? "TEST_MONGODB_URI is required for database integration tests" : false,
}, async () => {
  const uri = process.env.TEST_MONGODB_URI;
  const [
    { default: mongoose },
    { default: app },
    { default: Booking },
    { default: Notification },
    { default: Service },
    { default: User },
    { MONGODB_URI },
  ] = await Promise.all([
    import("mongoose"),
    import("../src/app.js"),
    import("../src/models/booking.model.js"),
    import("../src/models/notification.model.js"),
    import("../src/models/service.model.js"),
    import("../src/models/users.model.js"),
    import("../src/config/env.js"),
  ]);

  validateTestDatabaseUri(uri, MONGODB_URI);

  const suffix = randomUUID();
  const password = `${randomUUID()}Aa1!`;
  const createdUserIds = [];
  const createdBookingIds = [];
  let createdServiceId;
  let server;
  let connected = false;

  const call = async (baseUrl, path, { token, body } = {}) => {
    const response = await fetch(`${baseUrl}${path}`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    return { status: response.status, data: await response.json() };
  };

  try {
    await mongoose.connect(uri);
    connected = true;
    server = createServer(app);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

    const registerProvider = async (name) => {
      const response = await fetch(`${baseUrl}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email: `${name.toLowerCase().replaceAll(" ", "-")}-${suffix}@example.test`,
          password,
          role: "Provider",
        }),
      });
      const data = await response.json();
      assert.equal(response.status, 201);
      createdUserIds.push(data.user._id);
      return data;
    };

    const customerResponse = await fetch(`${baseUrl}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Decline Test Customer",
        email: `customer-${suffix}@example.test`,
        password,
        role: "Customer",
      }),
    });
    const customerData = await customerResponse.json();
    assert.equal(customerResponse.status, 201);
    createdUserIds.push(customerData.user._id);

    const assignedProvider = await registerProvider("Assigned Provider");
    const unrelatedProvider = await registerProvider("Unrelated Provider");
    const unverifiedProvider = await registerProvider("Unverified Provider");
    await User.updateOne(
      { _id: assignedProvider.user._id },
      { $set: { providerStatus: "Verified", "providerProfile.categories": ["Home Services"] } },
    );
    await User.updateOne(
      { _id: unrelatedProvider.user._id },
      { $set: { providerStatus: "Verified", "providerProfile.categories": ["Home Services"] } },
    );

    const service = await Service.create({
      name: `Decline test service ${suffix}`,
      description: "Synthetic service for provider-decline API test.",
      category: "Home Services",
      provider: assignedProvider.user._id,
      price: 2500,
    });
    createdServiceId = service._id;

    const createRequestedBooking = async () => {
      const booking = await Booking.create({
        trackingNumber: `SH-${new Date().getFullYear()}-${randomUUID().replaceAll("-", "").slice(0, 12)}`,
        customer: customerData.user._id,
        service: service._id,
        area: "Test area",
        address: "Synthetic test address",
        scheduledAt: new Date(Date.now() + 86400000),
        amount: service.price,
        status: "Requested",
        statusHistory: [{
          status: "Requested",
          changedBy: customerData.user._id,
          note: "Booking requested",
        }],
      });
      createdBookingIds.push(booking._id);
      return booking;
    };

    const validBooking = await createRequestedBooking();
    const unrelatedBooking = await createRequestedBooking();
    const unverifiedBooking = await createRequestedBooking();

    const acceptedDecline = await call(baseUrl, `/bookings/${validBooking._id}/status`, {
      token: assignedProvider.token,
      body: { status: "Cancelled" },
    });
    assert.equal(acceptedDecline.status, 200);
    assert.equal(acceptedDecline.data.booking.status, "Cancelled");
    assert.equal(acceptedDecline.data.booking.statusHistory.at(-1).status, "Cancelled");
    assert.equal(acceptedDecline.data.booking.statusHistory.at(-1).note, "Provider declined");
    assert.equal(String(acceptedDecline.data.booking.statusHistory.at(-1).changedBy), assignedProvider.user._id);

    const persistedBooking = await Booking.findById(validBooking._id).lean();
    assert.equal(persistedBooking.status, "Cancelled");
    assert.equal(persistedBooking.statusHistory.at(-1).note, "Provider declined");

    const unrelatedDecline = await call(baseUrl, `/bookings/${unrelatedBooking._id}/status`, {
      token: unrelatedProvider.token,
      body: { status: "Cancelled" },
    });
    assert.equal(unrelatedDecline.status, 403);
    const unchangedUnrelatedBooking = await Booking.findById(unrelatedBooking._id).lean();
    assert.equal(unchangedUnrelatedBooking.status, "Requested");
    assert.equal(unchangedUnrelatedBooking.statusHistory.length, 1);

    const unverifiedDecline = await call(baseUrl, `/bookings/${unverifiedBooking._id}/status`, {
      token: unverifiedProvider.token,
      body: { status: "Cancelled" },
    });
    assert.equal(unverifiedDecline.status, 403);
    const unchangedUnverifiedBooking = await Booking.findById(unverifiedBooking._id).lean();
    assert.equal(unchangedUnverifiedBooking.status, "Requested");
    assert.equal(unchangedUnverifiedBooking.statusHistory.length, 1);
  } finally {
    if (server?.listening) await new Promise((resolve) => server.close(resolve));
    if (connected) {
      if (createdBookingIds.length) {
        await Promise.all([
          Booking.deleteMany({ _id: { $in: createdBookingIds } }),
          Notification.deleteMany({ booking: { $in: createdBookingIds } }),
        ]);
      }
      if (createdServiceId) await Service.deleteOne({ _id: createdServiceId });
      if (createdUserIds.length) await User.deleteMany({ _id: { $in: createdUserIds } });
      await mongoose.disconnect();
    }
  }
});
