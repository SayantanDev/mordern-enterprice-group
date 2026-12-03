import { User } from '@/models/parties';

// Makes sure the login from .env exists with a usable password.
export async function ensureAdmin(log: (msg: string) => void = console.log): Promise<void> {
  const username = process.env.ADMIN_USERNAME || 'admin';
  const password = process.env.ADMIN_PASSWORD;
  if (!password) {
    log('  ADMIN_PASSWORD not set; skipping admin seed');
    return;
  }
  let u = await User.findOne({ username: new RegExp(`^${username}$`, 'i') }).select('+passwordHash');
  if (!u) u = new User({ username, fullName: 'ADMIN', role: 'ADMIN', permissionType: 'ALL' });
  if (!u.passwordHash) {
    await u.setPassword(password);
    u.role = 'ADMIN';
    await u.save();
    log(`  admin user "${username}" ready`);
  }
}
