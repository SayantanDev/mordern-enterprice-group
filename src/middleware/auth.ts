import jwt, { type SignOptions } from 'jsonwebtoken';
import type { NextRequest } from 'next/server';
import { User, type UserDocument } from '@/models/parties';
import { escapeRx, HttpError } from '@/utils/http';

const SECRET = () => process.env.JWT_SECRET || 'change-me';

export const AUTH_COOKIE_NAME = 'meg_token';

export const sign = (user: { _id: number; role: string }, expiresIn?: string): string =>
  jwt.sign(
    { sub: user._id, role: user.role },
    SECRET(),
    { expiresIn: (expiresIn || process.env.JWT_EXPIRES_IN || '24h') as SignOptions['expiresIn'] }
  );

export async function authenticate(req: NextRequest): Promise<UserDocument> {
  const h = req.headers.get('authorization') || '';
  const headerToken = h.startsWith('Bearer ') ? h.slice(7).trim() : null;
  const cookieToken = req.cookies.get(AUTH_COOKIE_NAME)?.value?.trim() || null;
  const token = headerToken && headerToken !== 'demo-jwt-token' ? headerToken : cookieToken;

  // Optional dev bypass only when explicitly opted in via ALLOW_DEV_AUTH_BYPASS=true
  if (!token && process.env.NODE_ENV === 'development' && process.env.ALLOW_DEV_AUTH_BYPASS === 'true') {
    const adminUsername = process.env.ADMIN_USERNAME || 'admin';
    const devAdmin =
      (await User.findOne({ username: new RegExp(`^${escapeRx(adminUsername)}$`, 'i'), isDeleted: { $ne: true }, isActive: true })) ||
      (await User.findOne({ role: 'ADMIN', isDeleted: { $ne: true }, isActive: true }));
    if (devAdmin) return devAdmin;
  }

  if (!token) throw new HttpError(401, 'Login required');

  try {
    const payload = jwt.verify(token, SECRET()) as unknown as { sub: number | string; role?: string };
    const user = await User.findById(payload.sub);
    if (!user || user.isDeleted || !user.isActive) throw new HttpError(401, 'Account disabled');
    return user;
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(401, 'Invalid or expired token');
  }
}

// Checks the user's access list (ADMIN and permissionType ALL pass everything)
export function requirePermission(user: UserDocument, ...areas: string[]): void {
  if (!areas.some((a) => user.can(a))) {
    throw new HttpError(403, `No access to ${areas.join('/')}`);
  }
}

export function requireAdmin(user: UserDocument): void {
  if (user.role !== 'ADMIN') {
    throw new HttpError(403, 'Admin only');
  }
}

