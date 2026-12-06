import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { validateTestDatabaseUri } from "./helpers/test-database.js";

test("auth, provider review, booking lifecycle, sockets and wallet idempotency", {
  skip: !process.env.TEST_MONGODB_URI ? "TEST_MONGODB_URI is required for database integration tests" : false,
}, async () => {
  const uri = process.env.TEST_MONGODB_URI;

  const [
    { default: mongoose },
    { default: app },
    { initializeSocket },
    { default: User },
    { default: Service },
    { default: Booking },
    { default: Payment },
    { default: Notification },
    { ADMIN_INVITE_CODE, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET, CLOUDINARY_CLOUD_NAME, MONGODB_URI },
    { io: connectSocket },
  ] = await Promise.all([
    import("mongoose"),
    import("../src/app.js"),
    import("../src/socket.js"),
    import("../src/models/users.model.js"),
    import("../src/models/service.model.js"),
    import("../src/models/booking.model.js"),
    import("../src/models/payment.model.js"),
    import("../src/models/notification.model.js"),
    import("../src/config/env.js"),
    import("socket.io-client"),
  ]);
  validateTestDatabaseUri(uri, MONGODB_URI);
  assert.ok(ADMIN_INVITE_CODE, "Set ADMIN_INVITE_CODE for integration tests");

  const suffix = randomUUID();
  const password = `${randomUUID()}Aa1!`;
  const emails = {
    customer: `customer-${suffix}@example.test`,
    otherCustomer: `other-${suffix}@example.test`,
    provider: `provider-${suffix}@example.test`,
    admin: `admin-${suffix}@example.test`,
  };
  const createdUsers = [];
  let createdService;
  let createdBooking;
  let server;
  let socketServer;
  let customerSocket;
  let providerSocket;

  const call = async (baseUrl, path, { method = "GET", token, body, headers = {} } = {}) => {
    const requestHeaders = { ...headers };
    if (token) requestHeaders.Authorization = `Bearer ${token}`;
    if (body && !(body instanceof FormData)) requestHeaders["Content-Type"] = "application/json";
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: requestHeaders,
      body: body ? (body instanceof FormData ? body : JSON.stringify(body)) : undefined,
    });
    const data = await response.json();
    return { status: response.status, data };
  };
  const waitForEvent = (socket, eventName) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${eventName}`)), 5000);
    socket.once(eventName, (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
  const waitForConnection = (socket) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Timed out connecting test socket")), 5000);
    socket.once("connect", () => {
      clearTimeout(timer);
      resolve();
    });
    socket.once("connect_error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });

  await mongoose.connect(uri);
  try {
    server = createServer(app);
    socketServer = initializeSocket(server);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

    const register = async (name, email, role) => {
      const response = await call(baseUrl, "/auth/register", {
        method: "POST",
        body: { name, email, password, role },
      });
      assert.equal(response.status, 201);
      createdUsers.push(response.data.user._id);
      return response.data;
    };

    const customer = await register("Test Customer", emails.customer, "Customer");
    const otherCustomer = await register("Other Customer", emails.otherCustomer, "Customer");
    const provider = await register("Test Provider", emails.provider, "Provider");
    const badAdminSignup = await call(baseUrl, "/auth/register-admin", {
      method: "POST",
      body: { name: "Bad Admin", email: `bad-${suffix}@example.test`, password, inviteCode: "invalid" },
    });
    assert.equal(badAdminSignup.status, 403);
    const adminSignup = await call(baseUrl, "/auth/register-admin", {
      method: "POST",
      body: { name: "Test Admin", email: emails.admin, password, inviteCode: ADMIN_INVITE_CODE },
    });
    assert.equal(adminSignup.status, 201);
    createdUsers.push(adminSignup.data.user._id);

    const login = await call(baseUrl, "/auth/login", {
      method: "POST",
      body: { email: emails.customer, password },
    });
    assert.equal(login.status, 200);
    assert.equal(login.data.user.role, "Customer");
    const forbiddenAdmin = await call(baseUrl, "/admin/dashboard", { token: customer.token });
    assert.equal(forbiddenAdmin.status, 403);
    const forbiddenWallet = await call(baseUrl, "/wallet", { token: provider.token });
    assert.equal(forbiddenWallet.status, 403);

    if (CLOUDINARY_CLOUD_NAME && CLOUDINARY_API_KEY && CLOUDINARY_API_SECRET) {
      const form = new FormData();
      form.append("categories", JSON.stringify(["Home Services"]));
      form.append("experienceYears", "4");
      form.append("bio", "Synthetic integration test provider.");
      form.append("documents", new Blob(["%PDF-1.4\nSahulat test document"], { type: "application/pdf" }), "test-document.pdf");
      const application = await call(baseUrl, "/providers/application", {
        method: "POST",
        token: provider.token,
        body: form,
      });
      assert.equal(application.status, 201);
    } else {
      await User.updateOne({ _id: provider.user._id }, {
        $set: { providerStatus: "Pending", "providerProfile.categories": ["Home Services"] },
      });
    }

    const pending = await call(baseUrl, "/providers/applications", { token: adminSignup.data.token });
    assert.ok(pending.data.applications.some((item) => String(item._id) === provider.user._id));
    const reviewed = await call(baseUrl, `/providers/${provider.user._id}/review`, {
      method: "PATCH",
      token: adminSignup.data.token,
      body: { decision: "Verified" },
    });
    assert.equal(reviewed.status, 200);

    const serviceResponse = await call(baseUrl, "/services", {
      method: "POST",
      token: adminSignup.data.token,
      body: {
        name: `Integration service ${suffix}`,
        description: "Synthetic service for API integration checks.",
        category: "Home Services",
        price: 2500,
        provider: provider.user._id,
      },
    });
    assert.equal(serviceResponse.status, 201);
    createdService = serviceResponse.data.service._id;

    providerSocket = connectSocket(`http://127.0.0.1:${server.address().port}`, {
      auth: { token: provider.token },
      transports: ["websocket"],
    });
    await waitForConnection(providerSocket);
    const newJobEvent = waitForEvent(providerSocket, "booking:new");
    const bookingResponse = await call(baseUrl, "/bookings", {
      method: "POST",
      token: customer.token,
      body: {
        serviceId: createdService,
        area: "Test area",
        address: "Synthetic test address",
        scheduledAt: new Date(Date.now() + 86400000).toISOString(),
      },
    });
    assert.equal(bookingResponse.status, 201);
    createdBooking = bookingResponse.data.booking._id;
    assert.match(bookingResponse.data.booking.trackingNumber, /^SH-\d{4}-\d{4}$/);
    assert.equal(bookingResponse.data.booking.status, "Requested");
    const newJob = await newJobEvent;
    assert.equal(newJob.trackingNumber, bookingResponse.data.booking.trackingNumber);

    const ownershipDenied = await call(baseUrl, `/bookings/${createdBooking}`, { token: otherCustomer.token });
    assert.equal(ownershipDenied.status, 403);
    customerSocket = connectSocket(`http://127.0.0.1:${server.address().port}`, {
      auth: { token: customer.token },
      transports: ["websocket"],
    });
    await waitForConnection(customerSocket);
    customerSocket.emit("booking:join", createdBooking);

    const lifecycle = ["Accepted", "On the way", "In Progress", "Completed"];
    let updatedBooking;
    for (const status of lifecycle) {
      const liveUpdate = status === "Accepted" ? waitForEvent(customerSocket, "booking:updated") : null;
      const update = await call(baseUrl, `/bookings/${createdBooking}/status`, {
        method: "PATCH",
        token: provider.token,
        body: { status, statusHistory: [{ status: "tampered" }] },
      });
      assert.equal(update.status, 200);
      updatedBooking = update.data.booking;
      if (liveUpdate) assert.equal((await liveUpdate).status, "Accepted");
    }
    assert.deepEqual(updatedBooking.statusHistory.map((entry) => entry.status), [
      "Requested", "Accepted", "On the way", "In Progress", "Completed",
    ]);

    const revenueBefore = (await call(baseUrl, "/admin/dashboard", { token: adminSignup.data.token })).data.revenue.amount;
    const topUpHeaders = { "Idempotency-Key": `topup-${suffix}` };
    const topUp = await call(baseUrl, "/wallet/top-up", {
      method: "POST", token: customer.token, headers: topUpHeaders, body: { amount: 10000 },
    });
    assert.equal(topUp.status, 201);
    const topUpRetry = await call(baseUrl, "/wallet/top-up", {
      method: "POST", token: customer.token, headers: topUpHeaders, body: { amount: 10000 },
    });
    assert.equal(topUpRetry.data.replayed, true);
    assert.equal(topUpRetry.data.balance, 10000);

    const paymentHeaders = { "Idempotency-Key": `payment-${suffix}` };
    const payment = await call(baseUrl, `/bookings/${createdBooking}/pay`, {
      method: "POST", token: customer.token, headers: paymentHeaders,
    });
    assert.equal(payment.status, 201);
    const paymentRetry = await call(baseUrl, `/bookings/${createdBooking}/pay`, {
      method: "POST", token: customer.token, headers: paymentHeaders,
    });
    assert.equal(paymentRetry.data.replayed, true);
    assert.equal(paymentRetry.data.balance, 7500);

    const receipt = await call(baseUrl, `/bookings/${createdBooking}/receipt`, { token: customer.token });
    assert.equal(receipt.status, 200);
    const tracking = await call(baseUrl, `/bookings/track/${updatedBooking.trackingNumber}`);
    assert.equal(tracking.status, 200);
    assert.equal(tracking.data.booking.status, "Completed");
    assert.equal("address" in tracking.data.booking, false);

    const inbox = await call(baseUrl, "/notifications", { token: customer.token });
    assert.ok(inbox.data.unreadCount > 0);
    const bookingNotification = inbox.data.notifications.find((item) => String(item.booking) === createdBooking);
    assert.ok(bookingNotification);
    const markedRead = await call(baseUrl, `/notifications/${bookingNotification._id}/read`, {
      method: "PATCH",
      token: customer.token,
    });
    assert.equal(markedRead.data.notification.readAt === null, false);
    const adminDashboard = await call(baseUrl, "/admin/dashboard", { token: adminSignup.data.token });
    assert.equal(adminDashboard.status, 200);
    assert.equal(adminDashboard.data.revenue.amount, revenueBefore + 2500);
  } finally {
    customerSocket?.disconnect();
    providerSocket?.disconnect();
    if (socketServer) await new Promise((resolve) => socketServer.close(resolve));
    else if (server?.listening) await new Promise((resolve) => server.close(resolve));
    if (createdBooking) {
      await Promise.all([
        Booking.deleteOne({ _id: createdBooking }),
        Payment.deleteMany({ booking: createdBooking }),
        Notification.deleteMany({ booking: createdBooking }),
      ]);
    }
    if (createdService) await Service.deleteOne({ _id: createdService });
    if (createdUsers.length) {
      await Promise.all([
        User.deleteMany({ _id: { $in: createdUsers } }),
        Notification.deleteMany({ recipient: { $in: createdUsers } }),
      ]);
    }
    await mongoose.disconnect();
  }
});
