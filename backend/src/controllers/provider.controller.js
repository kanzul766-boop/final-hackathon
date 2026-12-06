import mongoose from "mongoose";
import Notification from "../models/notification.model.js";
import User from "../models/users.model.js";
import { SERVICE_CATEGORIES } from "../models/service.model.js";
import { canSubmitProviderApplication } from "../domain/access-control.js";
import { uploadDocument } from "../services/storage.service.js";
import { emitAdminEvent, syncVerifiedProviderSocket } from "../socket.js";
import { emitNotifications } from "../services/notifications.service.js";
import { HttpError } from "../utils/http.js";

export async function submitApplication(req, res) {
  const { categories, experienceYears, bio, phone, area } = req.body;
  if (typeof categories === "string") {
    try {
      req.body.categories = JSON.parse(categories);
    } catch {
      throw new HttpError(400, "Provider categories must be a valid list");
    }
  }
  const selectedCategories = req.body.categories;
  if (!Array.isArray(selectedCategories) || selectedCategories.length === 0
    || selectedCategories.some((category) => !SERVICE_CATEGORIES.includes(category))) {
    throw new HttpError(400, "Choose at least one valid service category");
  }
  const years = Number(experienceYears);
  if (!Number.isInteger(years) || years < 0 || years > 60) throw new HttpError(400, "Experience must be between 0 and 60 years");
  if ((bio !== undefined && typeof bio !== "string")
    || (phone !== undefined && typeof phone !== "string")
    || (area !== undefined && typeof area !== "string")) {
    throw new HttpError(400, "Bio, phone and area must be text");
  }
  if (!req.files?.length) throw new HttpError(400, "Upload at least one supporting document");
  if (req.files.length > 5) throw new HttpError(400, "You can upload at most 5 documents");
  const applicant = await User.findOne({ _id: req.user.id, role: "Provider" }).select("providerStatus");
  if (!applicant) throw new HttpError(404, "Provider account not found");
  if (!canSubmitProviderApplication(applicant.providerStatus)) {
    throw new HttpError(409, "Your application is already under review or verified");
  }
  const validSignature = (file) => {
    if (file.mimetype === "application/pdf") return file.buffer.subarray(0, 5).toString() === "%PDF-";
    if (file.mimetype === "image/jpeg") return file.buffer[0] === 0xff && file.buffer[1] === 0xd8 && file.buffer[2] === 0xff;
    if (file.mimetype === "image/png") return file.buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    return false;
  };
  if (req.files.some((file) => !validSignature(file))) throw new HttpError(400, "A document does not match its claimed file type");

  const uploads = await Promise.all(req.files.map(async (file) => {
    const stored = await uploadDocument(file, "sahulat/provider-documents");
    return { url: stored.secure_url, publicId: stored.public_id, name: file.originalname };
  }));
  const user = await User.findOneAndUpdate({
    _id: req.user.id,
    role: "Provider",
    providerStatus: applicant.providerStatus,
  }, {
    $set: {
      phone: phone?.trim() || "",
      area: area?.trim() || "",
      providerStatus: "Pending",
      "providerProfile.categories": selectedCategories,
      "providerProfile.experienceYears": years,
      "providerProfile.bio": bio?.trim() || "",
      "providerProfile.documents": uploads,
      "providerProfile.rejectionReason": "",
    },
  }, { new: true, runValidators: true });
  if (!user) throw new HttpError(409, "Your application status changed during submission. Refresh and retry.");

  emitAdminEvent("provider:application:new", {
    providerId: String(user._id),
    providerStatus: user.providerStatus,
  });
  return res.status(201).json({ message: "Application submitted for review", user });
}

export async function listApplications(_req, res) {
  const applications = await User.find({ role: "Provider", providerStatus: "Pending" })
    .sort({ updatedAt: 1 });
  return res.json({ applications });
}

export async function reviewApplication(req, res) {
  const { decision, reason } = req.body;
  if (!["Verified", "Rejected"].includes(decision)) throw new HttpError(400, "Decision must be Verified or Rejected");
  if (decision === "Rejected" && (typeof reason !== "string" || !reason.trim())) {
    throw new HttpError(400, "Provide a reason when rejecting an application");
  }

  const session = await mongoose.startSession();
  let user;
  let notification;
  try {
    await session.withTransaction(async () => {
      user = await User.findOneAndUpdate(
        { _id: req.params.providerId, role: "Provider", providerStatus: "Pending" },
        {
          $set: {
            providerStatus: decision,
            "providerProfile.rejectionReason": decision === "Rejected" ? reason.trim().slice(0, 500) : "",
          },
        },
        { new: true, runValidators: true, session },
      );
      if (!user) throw new HttpError(404, "Pending provider application not found");
      [notification] = await Notification.create([{
        recipient: user._id,
        title: `Provider application ${decision.toLowerCase()}`,
        message: decision === "Verified"
          ? "Your provider application has been approved. You can now manage eligible service requests."
          : `Your application needs changes: ${reason.trim().slice(0, 400)}`,
      }], { session });
    });
  } finally {
    await session.endSession();
  }
  emitNotifications([notification]);
  syncVerifiedProviderSocket(user._id, user.providerStatus);
  emitAdminEvent("provider:application:updated", {
    providerId: String(user._id),
    providerStatus: user.providerStatus,
  });
  return res.json({ user });
}
