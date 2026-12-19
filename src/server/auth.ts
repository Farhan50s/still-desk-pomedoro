import crypto from 'node:crypto';
import type { PublicUser, UserRecord } from './types.ts';

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed.length > 160 || !EMAIL_RE.test(trimmed)) return null;
  return trimmed;
}

export function normalizeDisplayName(raw: unknown, emailFallback: string): string {
  if (typeof raw === 'string') {
    const trimmed = raw.trim().slice(0, 60);
    if (trimmed) return trimmed;
  }
  const localPart = emailFallback.split('@')[0] || 'Friend';
  return localPart.slice(0, 40);
}

export function validatePassword(raw: unknown): string | null {
  if (typeof raw !== 'string') return 'Password is required.';
  if (raw.length < 8) return 'Password must be at least 8 characters.';
  if (raw.length > 128) return 'Password must be 128 characters or fewer.';
  return null;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto
    .scryptSync(password, salt, SCRYPT_KEYLEN, {
      N: SCRYPT_N,
      r: SCRYPT_R,
      p: SCRYPT_P,
    })
    .toString('hex');
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!password || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const salt = parts[4];
  const expectedHex = parts[5];
  if (!Number.isFinite(n) || !Number.isFinite(r) || !Number.isFinite(p) || !salt || !expectedHex) {
    return false;
  }
  try {
    const derived = crypto.scryptSync(password, salt, expectedHex.length / 2, { N: n, r, p });
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function generateOpaqueToken(prefix = 'sd_'): string {
  return `${prefix}${crypto.randomBytes(32).toString('base64url')}`;
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

export function formatTokenHint(token: string): string {
  const tail = token.slice(-4);
  const prefix = token.startsWith('sd_mcp_') ? 'sd_mcp_' : 'sd_';
  return `${prefix}••••••••${tail}`;
}

export function safeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    createdAt: user.createdAt,
    mcpTokenHint: user.mcpTokenHint,
    mcpTokenCreatedAt: user.mcpTokenCreatedAt,
  };
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const rawVal = part.slice(eq + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(rawVal);
    } catch {
      out[key] = rawVal;
    }
  }
  return out;
}

export function isRequestCsrfSafe(getHeader: (name: string) => string | undefined): boolean {
  const customHeader = (getHeader('x-requested-with') ?? '').trim();
  if (customHeader) return true;

  const origin = (getHeader('origin') ?? '').trim();
  if (!origin) return true;

  const host = (getHeader('x-forwarded-host') ?? getHeader('host') ?? '').trim().split(',')[0]?.trim();
  if (!host) return false;

  try {
    const parsedOrigin = new URL(origin);
    return parsedOrigin.host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}

export type CookieSameSite = 'lax' | 'none';

export function resolveSessionCookiePolicy(options: {
  isProduction: boolean;
  isSecureRequest: boolean;
  configuredSameSite?: string;
}): { secure: boolean; sameSite: CookieSameSite } {
  const override = (options.configuredSameSite ?? '').trim().toLowerCase();
  if (override === 'none') {
    return { secure: true, sameSite: 'none' };
  }
  if (override === 'lax') {
    return { secure: options.isProduction || options.isSecureRequest, sameSite: 'lax' };
  }
  if (options.isProduction) {
    return { secure: true, sameSite: 'lax' };
  }
  if (options.isSecureRequest) {
    return { secure: true, sameSite: 'none' };
  }
  return { secure: false, sameSite: 'lax' };
}

export function buildSessionCookieHeader(
  cookieName: string,
  value: string,
  maxAgeSeconds: number,
  isSecureContext: boolean,
  sameSite: CookieSameSite = 'lax',
): string {
  const encoded = encodeURIComponent(value);
  if (sameSite === 'none') {
    return `${cookieName}=${encoded}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; Secure; SameSite=None; Partitioned`;
  }
  const secureAttr = isSecureContext ? '; Secure' : '';
  return `${cookieName}=${encoded}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly${secureAttr}; SameSite=Lax`;
}

export function buildClearSessionCookieHeader(
  cookieName: string,
  isSecureContext: boolean,
  sameSite: CookieSameSite = 'lax',
): string {
  if (sameSite === 'none') {
    return `${cookieName}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`;
  }
  const secureAttr = isSecureContext ? '; Secure' : '';
  return `${cookieName}=; Path=/; Max-Age=0; HttpOnly${secureAttr}; SameSite=Lax`;
}
