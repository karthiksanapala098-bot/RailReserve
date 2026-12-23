import type { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { store } from '../services/store.ts';
import { generateId, sanitizeUser } from '../services/helpers.ts';
import {
  clearAuthCookie,
  setAuthCookie,
  signAuthToken,
  type AuthenticatedRequest,
} from '../middleware/auth.ts';

const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(80),
  email: z.string().trim().email('Enter a valid email address.').max(120),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(100),
  phone: z.string().trim().max(20).optional().default(''),
});

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

const profileSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  phone: z.string().trim().max(20).optional().default(''),
  preferredStationCode: z.string().trim().max(8).optional().default(''),
  idDocumentType: z.enum(['Passport', 'National ID', 'Driver License', '']).optional().default(''),
});

export async function register(req: Request, res: Response): Promise<void> {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data.' });
    return;
  }

  try {
    const email = parsed.data.email.toLowerCase();
    const existing = await store.findUserByEmail(email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const created = await store.createUser({
      id: generateId('usr'),
      fullName: parsed.data.fullName,
      email,
      passwordHash,
      phone: parsed.data.phone,
      role: 'customer',
      active: true,
    });

    const safe = sanitizeUser(created);
    const token = signAuthToken(safe);
    setAuthCookie(res, token);
    res.status(201).json({ user: safe, token });
  } catch (err) {
    if ((err as Error).message === 'EMAIL_EXISTS') {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    res.status(500).json({ error: 'Unable to create account right now.' });
  }
}

export async function login(req: Request, res: Response): Promise<void> {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid login details.' });
    return;
  }

  try {
    const user = await store.findUserByEmail(parsed.data.email);
    if (!user) {
      res.status(401).json({ error: 'Incorrect email or password.' });
      return;
    }
    if (!user.active) {
      res.status(403).json({ error: 'Your account has been deactivated. Contact support.' });
      return;
    }
    const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Incorrect email or password.' });
      return;
    }

    const safe = sanitizeUser(user);
    const token = signAuthToken(safe);
    setAuthCookie(res, token);
    res.json({ user: safe, token });
  } catch {
    res.status(500).json({ error: 'Unable to sign in right now.' });
  }
}

export async function logout(_req: Request, res: Response): Promise<void> {
  clearAuthCookie(res);
  res.json({ ok: true });
}

export async function me(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Not authenticated.' });
    return;
  }
  res.json({ user: req.user });
}

export async function updateProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile data.' });
    return;
  }
  const updated = await store.updateUser(req.user.id, {
    fullName: parsed.data.fullName,
    phone: parsed.data.phone,
    preferredStationCode: parsed.data.preferredStationCode.toUpperCase(),
    idDocumentType: parsed.data.idDocumentType,
  });
  if (!updated) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  res.json({ user: sanitizeUser(updated) });
}

export async function getAdminBootstrapStatus(_req: Request, res: Response): Promise<void> {
  const adminCount = await store.countAdmins();
  const envConfigured = Boolean(process.env.ADMIN_EMAIL?.trim() && process.env.ADMIN_PASSWORD?.trim());
  res.json({
    adminConfigured: adminCount > 0 || envConfigured,
    canClaimFirstAdmin: adminCount === 0 && !envConfigured,
  });
}

export async function claimFirstAdmin(req: Request, res: Response): Promise<void> {
  const envConfigured = Boolean(process.env.ADMIN_EMAIL?.trim() && process.env.ADMIN_PASSWORD?.trim());
  if (envConfigured) {
    res.status(403).json({ error: 'Administrator credentials are configured by environment variables.' });
    return;
  }

  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid admin setup details.' });
    return;
  }

  try {
    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const created = await store.claimFirstAdminAtomically({
      id: generateId('usr'),
      fullName: parsed.data.fullName,
      email: parsed.data.email.toLowerCase(),
      passwordHash,
      phone: parsed.data.phone,
      active: true,
    });

    await store.addAdminLog({
      adminId: created.id,
      adminEmail: created.email,
      action: 'ADMIN_BOOTSTRAP',
      entityType: 'Auth',
      entityId: created.id,
      summary: `Initial administrator account claimed for ${created.email}.`,
    });

    const safe = sanitizeUser(created);
    const token = signAuthToken(safe);
    setAuthCookie(res, token);
    res.status(201).json({ user: safe, token });
  } catch (err) {
    const msg = (err as Error).message;
    if (msg === 'ADMIN_ALREADY_CLAIMED') {
      res.status(403).json({ error: 'An administrator account already exists. Please sign in.' });
      return;
    }
    if (msg === 'EMAIL_EXISTS') {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    res.status(500).json({ error: 'Unable to complete administrator setup.' });
  }
}
