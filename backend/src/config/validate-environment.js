import jwt from "jsonwebtoken";

const cloudinaryVariables = [
  'CLOUDINARY_CLOUD_NAME',
  'CLOUDINARY_API_KEY',
  'CLOUDINARY_API_SECRET',
];

function validJwtExpiration(value) {
  try {
    const token = jwt.sign({ iat: 1000 }, "safe-configuration-validation-secret", {
      expiresIn: value,
    });
    const claims = jwt.decode(token);
    return typeof claims?.exp === "number" && claims.exp > 1000;
  } catch {
    return false;
  }
}

function isMongoUri(value) {
  if (typeof value !== 'string' || value !== value.trim()) return false;
  try {
    const uri = new URL(value);
    const pathSegments = uri.pathname.split('/').filter(Boolean);
    if (pathSegments.length > 1) return false;
    const databaseName = pathSegments[0] || uri.searchParams.get('dbName');
    if (typeof databaseName !== 'string' || !databaseName.trim()) return false;
    if (!decodeURIComponent(databaseName).trim()) return false;
    return ['mongodb:', 'mongodb+srv:'].includes(uri.protocol)
      && Boolean(uri.hostname)
      && (uri.protocol !== 'mongodb+srv:' || !uri.port)
      && !uri.hash;
  } catch {
    return false;
  }
}

function validClientOrigins(value, production) {
  if (typeof value !== 'string' || !value.trim()) return false;
  const origins = value.split(',').map((origin) => origin.trim());
  if (origins.some((origin) => !origin || origin === '*')) return false;

  return origins.every((origin) => {
    try {
      const url = new URL(origin);
      return ['http:', 'https:'].includes(url.protocol)
        && url.origin === origin
        && (!production || url.protocol === 'https:');
    } catch {
      return false;
    }
  });
}

export function validateEnvironmentConfig(config, nodeEnv = 'development') {
  const production = nodeEnv === 'production';
  const errors = [];

  if (!isMongoUri(config.MONGODB_URI)) {
    errors.push('MONGODB_URI must be a valid mongodb:// or mongodb+srv:// URI with a database name');
  }
  if (typeof config.JWT_SECRET !== 'string' || config.JWT_SECRET.trim().length < 32) {
    errors.push('JWT_SECRET must be at least 32 characters');
  }
  if (!validJwtExpiration(config.JWT_EXPIRES_IN ?? '7d')) {
    errors.push('JWT_EXPIRES_IN must be a positive valid JWT duration');
  }

  const configuredCloudinaryVariables = cloudinaryVariables
    .filter((name) => typeof config[name] === 'string' && config[name].trim());
  if (configuredCloudinaryVariables.length > 0
    && configuredCloudinaryVariables.length !== cloudinaryVariables.length) {
    errors.push('Cloudinary configuration requires CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET');
  } else if (production && configuredCloudinaryVariables.length !== cloudinaryVariables.length) {
    errors.push('Production requires CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET');
  }

  if (production) {
    if (typeof config.ADMIN_INVITE_CODE !== 'string' || config.ADMIN_INVITE_CODE.trim().length < 16) {
      errors.push('Production requires an ADMIN_INVITE_CODE of at least 16 characters');
    }
    if (!validClientOrigins(config.CLIENT_ORIGIN, true)) {
      errors.push('Production requires CLIENT_ORIGIN with one or more exact HTTPS origins');
    }
  } else if (config.CLIENT_ORIGIN && !validClientOrigins(config.CLIENT_ORIGIN, false)) {
    errors.push('CLIENT_ORIGIN must contain exact HTTP or HTTPS origins');
  }

  if (errors.length) {
    throw new Error(`Missing or invalid environment configuration: ${errors.join('; ')}`);
  }
}
