// Kullanım: npm run release -- <ders no>
// Sandbox'ı ilgili dersin release'ine geçirir ve verileri sıfırlar.
import fs from 'node:fs';
import path from 'node:path';
import { RELEASE_FILE, SETTLEMENT_DIR, LOG_DIR, ensureDirs, releaseVersion } from '../src/config.ts';

const RELEASE_NOTES: Record<number, string[]> = {
  0: ['Temiz kurulum sürümü (Ders 0)'],
  1: [
    'Satış (capture=true) ve provizyon (capture=false)',
    'Kapama (capture), iptal (void), tam ve kısmi iade (refund)',
    '3D Secure (ACS simülatörü) ve taksit',
    'Gün sonu (settlement) ve mutabakat dosyası',
    'Idempotency-Key desteği',
  ],
};

const MAX_RELEASE = Math.max(...Object.keys(RELEASE_NOTES).map(Number));
const arg = process.argv[2];
const release = Number(arg);

if (arg === undefined || !Number.isInteger(release) || release < 0 || release > MAX_RELEASE) {
  console.error(`Kullanım: npm run release -- <0-${MAX_RELEASE}>`);
  process.exit(1);
}

ensureDirs();
fs.writeFileSync(RELEASE_FILE, JSON.stringify({ release, deployedAt: new Date().toISOString() }, null, 2));

const { resetDb } = await import('../src/db.ts');
resetDb();

for (const dir of [SETTLEMENT_DIR, LOG_DIR]) {
  for (const f of fs.readdirSync(dir)) fs.rmSync(path.join(dir, f), { force: true });
}

console.log('');
console.log(`  PayLab ${releaseVersion(release)} yayında (release ${release})`);
console.log('  Veriler sıfırlandı. Bu sürümdeki özellikler:');
for (const n of RELEASE_NOTES[release]) console.log(`   • ${n}`);
console.log('');
console.log('  Sandbox açıksa yeniden başlatmana gerek yok; değişiklik anında geçerli.');
console.log('');
