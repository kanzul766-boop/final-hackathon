import { HttpError } from "../utils/http.js";

export function getCloudinaryConfiguration({ cloudName, apiKey, apiSecret }) {
  if (![cloudName, apiKey, apiSecret].every((value) => typeof value === "string" && value.trim())) {
    throw new HttpError(503, "Document uploads are unavailable because storage is not configured");
  }

  return {
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
  };
}
