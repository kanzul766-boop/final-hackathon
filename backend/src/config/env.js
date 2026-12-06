import dotenv from 'dotenv'
import { fileURLToPath } from 'node:url'

dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) })

export const MONGODB_URI = process.env.MONGODB_URI
export const JWT_SECRET = process.env.JWT_SECRET
export const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d'
export const ADMIN_INVITE_CODE = process.env.ADMIN_INVITE_CODE
export const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173'
export const CLOUDINARY_CLOUD_NAME = process.env.CLOUDINARY_CLOUD_NAME
export const CLOUDINARY_API_KEY = process.env.CLOUDINARY_API_KEY
export const CLOUDINARY_API_SECRET = process.env.CLOUDINARY_API_SECRET
export const PORT = Number(process.env.PORT || 3000)

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535')
}

export function validateEnvironment() {
  const missing = []
  if (!MONGODB_URI) missing.push('MONGODB_URI')
  if (!JWT_SECRET || JWT_SECRET.length < 32) missing.push('JWT_SECRET (at least 32 characters)')
  if (missing.length) {
    throw new Error(`Missing or invalid required environment variables: ${missing.join(', ')}`)
  }
}
