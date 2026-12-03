import { User } from '@/models';
import { sign } from '@/middleware/auth';
import { bad, escapeRx, HttpError } from '@/utils/http';
import type { ApiContext } from '@/utils/route';

export async function login(ctx: ApiContext) {
  const { username, password } = (ctx.body || {}) as { username?: string; password?: string };
  if (!username || !password) throw bad('username and password are required');
  const user = await User.findOne({
    username: new RegExp(`^${escapeRx(username)}$`, 'i'),
    isDeleted: { $ne: true },
  }).select('+passwordHash');
  if (!user || !(await user.checkPassword(password))) {
    throw new HttpError(401, 'Invalid username or password');
  }
  if (!user.isActive) throw new HttpError(403, 'Account is deactivated');
  return { token: sign(user), user, message: `WELCOME ${user.fullName}` };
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
