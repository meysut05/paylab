import crypto from 'node:crypto';

export class ApiError extends Error {
  status: number;
  code: string;
  details?: { field: string; message: string }[];

  constructor(status: number, code: string, message: string, details?: { field: string; message: string }[]) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

export function newId(prefix: string, len = 16): string {
  const bytes = crypto.randomBytes(len);
  let s = '';
  for (const b of bytes) s += ALPHABET[b % ALPHABET.length];
  return `${prefix}_${s}`;
}

export function randomDigits(len: number): string {
  let s = '';
  for (const b of crypto.randomBytes(len)) s += String(b % 10);
  return s;
}

export function nowIso(): string {
  return new Date().toISOString();
}

/** İş günü (Europe/Istanbul) — YYYY-MM-DD */
export function businessDate(d = new Date()): string {
  return d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' });
}

export function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function sha256(s: string): string {
  return crypto.createHash('sha256').update(s).digest('hex');
}

export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
