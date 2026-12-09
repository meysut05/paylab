// Sandbox, Node'un yerleşik TypeScript ve SQLite desteğini kullanır: Node 22.18+ gerekir.
// Bu dosya bilerek .mjs: eski Node sürümleri .ts dosyasını çalıştıramadığı için kontrol burada yapılır.
const [major, minor] = process.versions.node.split('.').map(Number);
const ok = major > 22 || (major === 22 && minor >= 18);

if (!ok) {
  console.error('');
  console.error(`  PayLab, Node.js 22.18 veya üstünü gerektirir. Senin sürümün: v${process.versions.node}`);
  console.error('  Node 24 LTS önerilir: https://nodejs.org');
  console.error('');
  process.exit(1);
}
