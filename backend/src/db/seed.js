import bcrypt from "bcryptjs";
import { validateEnvironment } from "../config/env.js";
import connectDB from "./db.js";
import User from "../models/users.model.js";
import Service from "../models/service.model.js";

const demoAccounts = [
  { role: "Customer", email: process.env.SEED_CUSTOMER_EMAIL, password: process.env.SEED_CUSTOMER_PASSWORD, name: "Demo Customer" },
  { role: "Provider", email: process.env.SEED_PROVIDER_EMAIL, password: process.env.SEED_PROVIDER_PASSWORD, name: "Demo Provider" },
  { role: "Admin", email: process.env.SEED_ADMIN_EMAIL, password: process.env.SEED_ADMIN_PASSWORD, name: "Demo Admin" },
];

const sampleServices = [
  { name: "Home deep cleaning", description: "A thorough room-by-room clean for a fresh, comfortable home.", category: "Home Services", price: 3500, durationMinutes: 180 },
  { name: "Electrician visit", description: "Book a qualified professional for common household electrical repairs.", category: "Home Services", price: 1800, durationMinutes: 90 },
  { name: "Plumbing repair", description: "Help with leaking taps, blocked drains and everyday plumbing issues.", category: "Home Services", price: 2200, durationMinutes: 90 },
  { name: "Doctor consultation", description: "Schedule a general health consultation at a time that suits you.", category: "Health", price: 2500, durationMinutes: 45 },
  { name: "Physiotherapy session", description: "One-to-one physiotherapy support for mobility and recovery.", category: "Health", price: 3000, durationMinutes: 60 },
  { name: "Mathematics tutoring", description: "A focused one-hour lesson for school-level mathematics.", category: "Tutoring", price: 1500, durationMinutes: 60 },
  { name: "English tutoring", description: "Personal tutoring to practise English language and writing skills.", category: "Tutoring", price: 1500, durationMinutes: 60 },
  { name: "Utility bill assistance", description: "Get guided help understanding and paying a household utility bill.", category: "Bills", price: 500, durationMinutes: 30 },
];

async function seed() {
  validateEnvironment();
  for (const account of demoAccounts) {
    if (!account.email || !account.password || account.password.length < 8) {
      throw new Error(`Set a valid ${account.role} seed email and password in the environment first.`);
    }
  }
  await connectDB();

  const users = await Promise.all(demoAccounts.map(async (account) => {
    const user = await User.findOneAndUpdate(
      { email: account.email.trim().toLowerCase() },
      {
        $set: {
          name: account.name,
          email: account.email.trim().toLowerCase(),
          password: await bcrypt.hash(account.password, 12),
          role: account.role,
          ...(account.role === "Customer" ? { walletBalance: 15000 } : {}),
          ...(account.role === "Provider" ? {
            providerStatus: "Verified",
            "providerProfile.categories": ["Home Services", "Health", "Tutoring", "Bills"],
            "providerProfile.experienceYears": 5,
            "providerProfile.bio": "Synthetic demo provider account.",
          } : {}),
        },
      },
      { upsert: true, new: true, runValidators: true },
    );
    return user;
  }));
  const verifiedProvider = users.find((user) => user.role === "Provider");
  if (!verifiedProvider) throw new Error("Unable to create the demo provider.");

  for (const definition of sampleServices) {
    await Service.findOneAndUpdate(
      { name: definition.name },
      { $set: { ...definition, area: "All areas", active: true, provider: null } },
      { upsert: true, new: true, runValidators: true },
    );
  }

  console.info(`Seeded demo roles and ${sampleServices.length} Sahulat services.`);
  await (await import("mongoose")).default.disconnect();
}

seed().catch(async (error) => {
  console.error("Seed failed:", error.message);
  const mongoose = (await import("mongoose")).default;
  await mongoose.disconnect();
  process.exitCode = 1;
});
