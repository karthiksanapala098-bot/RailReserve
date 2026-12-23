import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { store } from '../services/store.ts';
import type { SafeUser } from '../types.ts';
import { sanitizeUser } from '../services/helpers.ts';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

export function getJwtSecret(): string {
  return process.env.JWT_SECRET?.trim() || EPHEMERAL_SECRET;
}

export const AUTH_COOKIE_NAME = 'rr_session';

export interface AuthTokenPayload {
  sub: string;
  role: 'customer' | 'admin';
  email: string;
}

export interface AuthenticatedRequest extends Request {
  user?: SafeUser;
  authViaCookie?: boolean;
}

export function signAuthToken(user: SafeUser): string {
  const payload: AuthTokenPayload = {
    sub: user.id,
    role: user.role,
    email: user.email,
  };
  return jwt.sign(payload, getJwtSecret(), { expiresIn: '7d' });
}

export function setAuthCookie(res: Response, token: string): void {
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

export function clearAuthCookie(res: Response): void {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/',
  });
}

function extractToken(req: Request): { token: string | null; viaCookie: boolean } {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const t = authHeader.slice(7).trim();
    if (t) return { token: t, viaCookie: false };
  }
  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return { token: cookieToken, viaCookie: true };
  }
  return { token: null, viaCookie: false };
}

function passesCsrfCheck(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  if (req.headers['x-requested-with'] === 'RailReserve') return true;
  const origin = req.headers.origin;
  if (!origin) return false;
  try {
    const originHost = new URL(origin).host;
    const forwardedHost = (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0]?.trim();
    const expectedHost = forwardedHost || req.headers.host;
    return Boolean(expectedHost && originHost === expectedHost);
  } catch {
    return false;
  }
}

export async function optionalAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction): Promise<void> {
  try {
    const { token, viaCookie } = extractToken(req);
    if (!token) {
      next();
      return;
    }
    const decoded = jwt.verify(token, getJwtSecret()) as AuthTokenPayload;
    const found = await store.findUserById(decoded.sub);
    if (found && found.active) {
      req.user = sanitizeUser(found);
      req.authViaCookie = viaCookie;
    }
  } catch {
    // Invalid or expired token treated as anonymous
  }
  next();
}

export async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  const { token, viaCookie } = extractToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
    return;
  }
  if (viaCookie && !passesCsrfCheck(req)) {
    res.status(403).json({ error: 'Request verification failed. Please retry from the RailReserve app.' });
    return;
  }
  try {
    const decoded = jwt.verify(token, getJwtSecret()) as AuthTokenPayload;
    const found = await store.findUserById(decoded.sub);
    if (!found) {
      res.status(401).json({ error: 'Session is no longer valid. Please sign in again.' });
      return;
    }
    if (!found.active) {
      res.status(403).json({ error: 'This account has been deactivated. Contact support.' });
      return;
    }
    req.user = sanitizeUser(found);
    req.authViaCookie = viaCookie;
    next();
  } catch {
    res.status(401).json({ error: 'Your session expired. Please sign in again.' });
  }
}

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Administrator sign-in required.' });
    return;
  }
  if (req.user.role !== 'admin') {
    res.status(403).json({ error: 'You do not have permission to access the admin operations portal.' });
    return;
  }
  next();
}
