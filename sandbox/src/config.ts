import fs from 'node:fs';
import path from 'node:path';

export const ROOT = path.resolve(import.meta.dirname, '..', '..');
export const DATA_DIR = path.join(ROOT, 'data');
export const LOG_DIR = path.join(DATA_DIR, 'logs');
export const SETTLEMENT_DIR = path.join(DATA_DIR, 'settlement');
export const RELEASE_FILE = path.join(DATA_DIR, 'release.json');

export const PORT = Number(process.env.PORT ?? 4000);
export const HOST = process.env.HOST ?? '127.0.0.1';
export const BASE_URL = process.env.BASE_URL ?? `http://localhost:${PORT}`;
export const ADMIN_KEY = 'paylab-admin';

export function ensureDirs(): void {
  for (const dir of [DATA_DIR, LOG_DIR, SETTLEMENT_DIR]) fs.mkdirSync(dir, { recursive: true });
}

/**
 * Her ders, ürünün bir "release"idir. Release numarası data/release.json içinde tutulur
 * ve `npm run release -- <no>` ile değiştirilir.
 */
export function currentRelease(): number {
  try {
    const raw = JSON.parse(fs.readFileSync(RELEASE_FILE, 'utf8'));
    return Number(raw.release ?? 0);
  } catch {
    return 0;
  }
}

export function releaseVersion(release = currentRelease()): string {
  return `${release}.0.0`;
}

// ---------------------------------------------------------------------------
// KARA KUTU KURALI: Kursiyer bu dosyanın altını ve sandbox/src içeriğini okumaz.
// Bug'ları sadece API'yi test ederek bulur.
// ---------------------------------------------------------------------------
const DEFECTS: Record<string, number> = {
  'R1-A': 1,
  'R1-B': 1,
  'R1-C': 1,
};

/** Verilen kusur kimliği mevcut release'te aktif mi? */
export function defect(id: string): boolean {
  return DEFECTS[id] === currentRelease();
}
