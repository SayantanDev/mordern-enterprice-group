// Phone numbers are stored in mixed formats ("98765 43210", "09876543210", "+91 98765 43210").
// Shared by the server and the edit form so both agree on what counts as the same number.

/** Bare 10-digit number, or null when the text is not one complete mobile number. */
export function mobileKey(value: unknown): string | null {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (digits.length === 10) return digits;
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  return null;
}

/** Matches the 10-digit number in any stored format, including inside "number1, number2". */
export function mobileRegex(key: string): RegExp {
  return new RegExp(`(?:^|\\D)(?:0|91)?[\\s-]*${key.split('').join('[\\s-]*')}(?!\\d)`);
}

export function sameMobile(stored: unknown, typed: unknown): boolean {
  const a = String(stored ?? '').trim();
  const b = String(typed ?? '').trim();
  if (!a || !b) return false;
  if (a === b) return true;
  const key = mobileKey(b);
  return key !== null && mobileRegex(key).test(a);
}

/** The generic walk-in name, as opposed to a customer whose type is CASH. */
export const isCashName = (name: unknown): boolean => String(name ?? '').trim().toUpperCase() === 'CASH';
