import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/users.model.js";
import { ADMIN_INVITE_CODE, JWT_EXPIRES_IN, JWT_SECRET } from "../config/env.js";
import { HttpError } from "../utils/http.js";

function issueToken(user) {
  return jwt.sign({ role: user.role }, JWT_SECRET, {
    subject: String(user._id),
    expiresIn: JWT_EXPIRES_IN,
  });
}

async function createAccount({ name, email, password, role }) {
  if (typeof name !== "string" || !name.trim()
    || typeof email !== "string" || !email.trim()
    || typeof password !== "string" || password.length < 8) {
    throw new HttpError(400, "Name, email and a password of at least 8 characters are required");
  }
  const normalizedEmail = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new HttpError(400, "Enter a valid email address");
  }
  if (await User.exists({ email: normalizedEmail })) {
    throw new HttpError(409, "An account with this email already exists");
  }

  const user = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    password: await bcrypt.hash(password, 12),
    role,
  });
  return { user, token: issueToken(user) };
}

export async function register(req, res) {
  const role = req.body.role || "Customer";
  if (!["Customer", "Provider"].includes(role)) {
    throw new HttpError(400, "Choose Customer or Provider. Admin accounts require an invite code.");
  }
  const result = await createAccount({ ...req.body, role });
  return res.status(201).json(result);
}

export async function registerAdmin(req, res) {
  if (!ADMIN_INVITE_CODE) throw new HttpError(503, "Admin registration is not configured");
  if (typeof req.body.inviteCode !== "string" || req.body.inviteCode !== ADMIN_INVITE_CODE) {
    throw new HttpError(403, "Invalid admin invite code");
  }
  const result = await createAccount({ ...req.body, role: "Admin" });
  return res.status(201).json(result);
}

export async function login(req, res) {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = req.body.password;
  if (!email || typeof password !== "string") throw new HttpError(400, "Email and password are required");
  const user = await User.findOne({ email }).select("+password");
  if (!user || !(await bcrypt.compare(password, user.password))) {
    throw new HttpError(401, "Invalid email or password");
  }
  return res.json({ user, token: issueToken(user) });
}

export async function currentUser(req, res) {
  const user = await User.findById(req.user.id);
  if (!user) throw new HttpError(401, "Account no longer exists");
  return res.json({ user });
}

export async function updateProfile(req, res) {
  const { name, phone, area } = req.body;
  if (typeof name !== "string" || !name.trim()) throw new HttpError(400, "Name is required");
  if ((phone !== undefined && typeof phone !== "string") || (area !== undefined && typeof area !== "string")) {
    throw new HttpError(400, "Phone and area must be text");
  }
  const user = await User.findByIdAndUpdate(req.user.id, {
    $set: { name: name.trim(), phone: phone?.trim() || "", area: area?.trim() || "" },
  }, { new: true, runValidators: true });
  if (!user) throw new HttpError(404, "Account not found");
  return res.json({ user });
}
