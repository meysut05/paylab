// Kullanım: npm run gunsonu
// Çalışan sandbox'a gün sonu isteği gönderir ve özeti yazdırır.
import { ADMIN_KEY, BASE_URL } from '../src/config.ts';

try {
  const res = await fetch(`${BASE_URL}/admin/settlement`, { method: 'POST', headers: { 'X-Admin-Key': ADMIN_KEY } });
  console.log(JSON.stringify(await res.json(), null, 2));
} catch {
  console.error(`Sandbox'a ulaşılamadı (${BASE_URL}). Önce başka bir terminalde "npm start" çalıştır.`);
  process.exit(1);
}
