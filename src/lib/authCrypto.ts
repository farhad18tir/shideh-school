import crypto from 'crypto';
import { promisify } from 'util';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { userSessions } from '../db/schema.ts';

const scryptAsync = promisify(crypto.scrypt);
const SCRYPT_KEY_LEN = 64;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function normalizeUsername(raw: string): string {
  return String(raw || '').trim().toLowerCase();
}

export function isValidUsername(username: string): boolean {
  return /^[a-z0-9._-]{3,32}$/.test(username);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = (await scryptAsync(password, salt, SCRYPT_KEY_LEN)) as Buffer;
  return `scrypt:${salt}:${derived.toString('hex')}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const [, salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = (await scryptAsync(password, salt, expected.length)) as Buffer;
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function createSessionForUser(userId: number): Promise<string> {
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.insert(userSessions).values({
    userId,
    tokenHash,
    expiresAt,
  });

  return token;
}

export async function revokeSessionToken(token: string): Promise<void> {
  const tokenHash = hashSessionToken(token);
  await db.delete(userSessions).where(eq(userSessions.tokenHash, tokenHash));
}

export async function revokeAllUserSessions(userId: number): Promise<void> {
  await db.delete(userSessions).where(eq(userSessions.userId, userId));
}
