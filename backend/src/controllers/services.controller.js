import Service, { SERVICE_CATEGORIES } from "../models/service.model.js";
import User from "../models/users.model.js";
import { parseServicePrice } from "../domain/service.js";
import { HttpError } from "../utils/http.js";

async function includeVerifiedProviders(services) {
  const categories = [...new Set(services.map((service) => service.category))];
  const providers = await User.find({
    role: "Provider",
    providerStatus: "Verified",
    "providerProfile.categories": { $in: categories },
  }).select("name providerStatus providerProfile.categories");
  return services.map((service) => {
    if (!service.provider) {
      service.provider = providers.find((provider) => provider.providerProfile.categories.includes(service.category)) || null;
    }
    return service;
  });
}

export async function listServices(req, res) {
  const filter = { active: true, price: { $gte: 1 } };
  if (req.query.category) {
    if (!SERVICE_CATEGORIES.includes(req.query.category)) throw new HttpError(400, "Invalid service category");
    filter.category = req.query.category;
  }
  if (req.query.area) filter.area = { $in: [req.query.area, "All areas"] };
  if (req.query.search) {
    const term = String(req.query.search).trim().slice(0, 80);
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { name: { $regex: escaped, $options: "i" } },
      { description: { $regex: escaped, $options: "i" } },
    ];
  }
  const services = await Service.find(filter).populate("provider", "name providerStatus").sort({ category: 1, name: 1 }).limit(100);
  return res.json({ services: await includeVerifiedProviders(services), categories: SERVICE_CATEGORIES });
}

export async function getService(req, res) {
  const service = await Service.findOne({
    _id: req.params.serviceId,
    active: true,
    price: { $gte: 1 },
  }).populate("provider", "name providerStatus");
  if (!service) throw new HttpError(404, "Service not found");
  await includeVerifiedProviders([service]);
  return res.json({ service });
}

export async function createService(req, res) {
  const { name, description, category, price, area, durationMinutes, imageUrl, provider } = req.body;
  if (typeof name !== "string" || !name.trim()
    || typeof description !== "string" || !description.trim()
    || !SERVICE_CATEGORIES.includes(category)) {
    throw new HttpError(400, "Name, description and a valid category are required");
  }
  const numericPrice = parseServicePrice(price);
  if (numericPrice === null) throw new HttpError(400, "Price must be at least 1");
  if (provider) {
    const verifiedProvider = await User.findOne({
      _id: provider,
      role: "Provider",
      providerStatus: "Verified",
      "providerProfile.categories": category,
    }).select("_id");
    if (!verifiedProvider) throw new HttpError(400, "Assigned service provider must be verified for this service category");
  }
  if (area !== undefined && typeof area !== "string") throw new HttpError(400, "Area must be text");
  if (imageUrl !== undefined && typeof imageUrl !== "string") throw new HttpError(400, "Image URL must be text");
  const service = await Service.create({
    name: name.trim(),
    description: description.trim(),
    category,
    provider: provider || null,
    price: numericPrice,
    area: area?.trim() || "All areas",
    durationMinutes: Number(durationMinutes) || 60,
    imageUrl: imageUrl?.trim() || "",
  });
  return res.status(201).json({ service });
}

export async function updateService(req, res) {
  const service = await Service.findById(req.params.serviceId);
  if (!service) throw new HttpError(404, "Service not found");
  const fields = ["name", "description", "category", "area", "imageUrl", "active", "durationMinutes", "provider"];
  const nextCategory = req.body.category || service.category;
  for (const field of ["name", "description", "category", "area", "imageUrl"]) {
    if (req.body[field] !== undefined && typeof req.body[field] !== "string") {
      throw new HttpError(400, `${field} must be text`);
    }
  }
  const nextProvider = req.body.provider !== undefined ? req.body.provider : service.provider;
  if (nextProvider) {
    const verifiedProvider = await User.findOne({
      _id: nextProvider,
      role: "Provider",
      providerStatus: "Verified",
      "providerProfile.categories": nextCategory,
    }).select("_id");
    if (!verifiedProvider) throw new HttpError(400, "Assigned service provider must be verified for this service category");
  }
  for (const field of fields) if (req.body[field] !== undefined) service[field] = req.body[field];
  if (req.body.price !== undefined) {
    const price = parseServicePrice(req.body.price);
    if (price === null) throw new HttpError(400, "Price must be at least 1");
    service.price = price;
  }
  await service.save();
  return res.json({ service });
}
