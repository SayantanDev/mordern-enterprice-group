import type { AuthUser } from './permissions';

const TOKEN_KEY = 'meg_auth_token';
const USER_KEY = 'meg_auth_user';
const LEGACY_KEYS = ['meg_demo_token', 'meg_demo_user'];

export function getClientToken(): string | null {
  if (typeof window === 'undefined') return null;
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token || token === 'demo-jwt-token') return null;
  return token;
}

export function getStoredUser(): AuthUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export function setClientSession(token: string, user: AuthUser): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  for (const key of LEGACY_KEYS) localStorage.removeItem(key);
  document.cookie = 'meg_demo_auth=; path=/; max-age=0';
}

export function clearClientSession(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  for (const key of LEGACY_KEYS) localStorage.removeItem(key);
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.toLowerCase().includes('token') || key.toLowerCase().includes('auth')) {
        localStorage.removeItem(key);
      }
    }
    sessionStorage.clear();
  } catch {
    // ignore storage access failure
  }
  document.cookie = 'meg_demo_auth=; path=/; max-age=0';
  document.cookie = 'meg_token=; path=/; max-age=0';
}

export async function logoutClient(): Promise<void> {
  clearClientSession();
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
    });
  } catch {
    // ignore network failure during logout cleanup
  }
}

let warmUpStarted = false;

// Wakes the server and its database connection before the user needs them.
export function warmUpServer(): void {
  if (typeof window === 'undefined' || warmUpStarted) return;
  warmUpStarted = true;
  fetch('/api/health', { cache: 'no-store' }).catch(() => {
    warmUpStarted = false;
  });
}

export function getClientAuthHeaders(): HeadersInit {
  const token = getClientToken();
  if (token) {
    return { Authorization: `Bearer ${token}` };
  }
  return {};
}

export function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
