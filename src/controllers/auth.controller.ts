import { NextResponse } from 'next/server';
import { User } from '@/models';
import { AUTH_COOKIE_NAME, sign } from '@/middleware/auth';
import { bad, escapeRx, HttpError } from '@/utils/http';
import type { ApiContext } from '@/utils/route';

function isHttpsRequest(ctx: ApiContext): boolean {
  const proto = ctx.req.headers.get('x-forwarded-proto');
  if (proto) return proto.split(',')[0].trim() === 'https';
  return ctx.req.nextUrl?.protocol === 'https:';
}

export async function login(ctx: ApiContext) {
  const { username, password, rememberMe } = (ctx.body || {}) as {
    username?: string;
    password?: string;
    rememberMe?: boolean;
  };
  if (!username || !password) throw bad('username and password are required');

  const user = await User.findOne({
    username: new RegExp(`^${escapeRx(username.trim())}$`, 'i'),
    isDeleted: { $ne: true },
  }).select('+passwordHash');

  if (!user || !(await user.checkPassword(password))) {
    throw new HttpError(401, 'Invalid username or password');
  }
  if (!user.isActive) throw new HttpError(403, 'Account is deactivated');

  const expiresIn = rememberMe ? '7d' : process.env.JWT_EXPIRES_IN || '24h';
  const maxAgeSeconds = rememberMe ? 7 * 24 * 60 * 60 : 24 * 60 * 60;
  const token = sign(user, expiresIn);

  const res = NextResponse.json({ token, user, message: `WELCOME ${user.fullName}` });
  res.cookies.set(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: isHttpsRequest(ctx),
    maxAge: maxAgeSeconds,
  });
  return res;
}

export async function logout(ctx: ApiContext) {
  const res = NextResponse.json({ ok: true, message: 'Logged out' });
  res.cookies.delete(AUTH_COOKIE_NAME);
  res.cookies.set(AUTH_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: isHttpsRequest(ctx),
    maxAge: 0,
    expires: new Date(0),
  });
  return res;
}

export function me(ctx: ApiContext) {
  return ctx.user;
}

export async function changePassword(ctx: ApiContext) {
  const { currentPassword, newPassword } = (ctx.body || {}) as {
    currentPassword?: string;
    newPassword?: string;
  };
  if (!newPassword || String(newPassword).length < 6) {
    throw bad('newPassword must be at least 6 characters');
  }
  const user = await User.findById(ctx.user!._id).select('+passwordHash');
  if (!user) throw new HttpError(404, 'User not found');
  if (user.passwordHash && !(await user.checkPassword(currentPassword || ''))) {
    throw bad('Current password is incorrect');
  }
  await user.setPassword(newPassword);
  await user.save();
  return { message: 'Password changed' };
}
