import Booking, { BOOKING_STATUSES } from "../models/booking.model.js";
import Payment from "../models/payment.model.js";
import Service, { SERVICE_CATEGORIES } from "../models/service.model.js";
import User from "../models/users.model.js";
import { parseAdminBookingFilters, parseAdminUserFilters } from "../domain/admin-filters.js";

const USER_ROLES = ["Customer", "Provider", "Admin"];

export async function getDashboard(req, res) {
  const [customers, providers, pendingProviders, totalBookings, byStatus, byCategory, byArea, revenue] = await Promise.all([
    User.countDocuments({ role: "Customer" }),
    User.countDocuments({ role: "Provider" }),
    User.countDocuments({ role: "Provider", providerStatus: "Pending" }),
    Booking.countDocuments(),
    Booking.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    Booking.aggregate([
      { $lookup: { from: "services", localField: "service", foreignField: "_id", as: "serviceInfo" } },
      { $unwind: "$serviceInfo" },
      { $group: { _id: "$serviceInfo.category", count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    Booking.aggregate([{ $group: { _id: "$area", count: { $sum: 1 } } }, { $sort: { count: -1 } }, { $limit: 12 }]),
    Payment.aggregate([{ $match: { kind: "Booking", status: "Completed" } }, { $group: { _id: null, total: { $sum: "$amount" }, count: { $sum: 1 } } }]),
  ]);
  return res.json({
    totals: { customers, providers, pendingProviders, totalBookings },
    byStatus,
    byCategory,
    byArea,
    revenue: { simulated: true, amount: revenue[0]?.total || 0, payments: revenue[0]?.count || 0 },
  });
}

export async function listAdminBookings(req, res) {
  const filter = {};
  const { status, category, areaRegex, searchRegex } = parseAdminBookingFilters(
    req.query,
    BOOKING_STATUSES,
    SERVICE_CATEGORIES,
  );
  if (status) filter.status = status;
  if (areaRegex) filter.area = { $regex: areaRegex, $options: "i" };
  if (category) {
    const services = await Service.find({ category }).select("_id");
    filter.service = { $in: services.map((service) => service._id) };
  }
  if (searchRegex) {
    const matchingCustomers = await User.find({
      role: "Customer",
      $or: [
        { name: { $regex: searchRegex, $options: "i" } },
        { email: { $regex: searchRegex, $options: "i" } },
      ],
    }).select("_id");
    filter.$or = [
      { trackingNumber: { $regex: searchRegex, $options: "i" } },
      { customer: { $in: matchingCustomers.map((user) => user._id) } },
    ];
  }
  const bookings = await Booking.find(filter)
    .populate("customer", "name email")
    .populate("service", "name category")
    .populate("provider", "name")
    .sort({ createdAt: -1 })
    .limit(100);
  return res.json({ bookings });
}

export async function getAdminUsers(req, res) {
  const { role, searchRegex } = parseAdminUserFilters(req.query, USER_ROLES);
  const filter = {};
  if (role) filter.role = role;
  if (searchRegex) {
    filter.$or = [
      { name: { $regex: searchRegex, $options: "i" } },
      { email: { $regex: searchRegex, $options: "i" } },
    ];
  }
  const users = await User.find(filter).sort({ createdAt: -1 }).limit(100);
  return res.json({ users });
}

