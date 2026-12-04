import jwt, { type SignOptions } from 'jsonwebtoken';
import type { NextRequest } from 'next/server';
import { User, type UserDocument } from '@/models/parties';
import { HttpError } from '@/utils/http';

const SECRET = () => process.env.JWT_SECRET || 'change-me';

export const sign = (user: { _id: number; role: string }): string =>
  jwt.sign(
    { sub: user._id, role: user.role },
    SECRET(),
    { expiresIn: (process.env.JWT_EXPIRES_IN || '12h') as SignOptions['expiresIn'] }
  );

export async function authenticate(req: NextRequest): Promise<UserDocument> {
  const h = req.headers.get('authorization') || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;

  // In development mode, allow testing APIs in Postman without a login token.
  // Production (NODE_ENV !== 'development') always requires a valid Bearer JWT.
  if (!token && process.env.NODE_ENV === 'development') {
    const devAdmin =
      (await User.findOne({ role: 'ADMIN', isDeleted: { $ne: true }, isActive: true })) ||
      (await User.findOne({ isDeleted: { $ne: true }, isActive: true }));
    if (devAdmin) return devAdmin;

    return {
      _id: 1,
      username: 'admin',
      fullName: 'ADMIN',
      role: 'ADMIN',
      permissionType: 'ALL',
      isActive: true,
      isDeleted: false,
      can: () => true,
    } as unknown as UserDocument;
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
