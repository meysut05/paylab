# PayLab — Fintech Yazılım Test Uzmanlığı

Kendi kendine, uygulamalı bir fintech QA kursu. Ödeme sistemlerini **gerçek gibi çalışan bir sandbox** üzerinde test ederek öğreniyorsun.

PayLab, hayali bir ödeme kuruluşunun sanal POS API'si: satış, provizyon/kapama, 3D Secure, taksit, iptal, iade, gün sonu ve mutabakat dosyası. Her ders ürünün **yeni bir release'i**. Her release'te yeni özellikler ve sana söylenmeyen **gizli bug'lar** var. Görevin, bir QA uzmanı gibi bu bug'ları bulmak, raporlamak ve testlerini otomatize etmek.

> ⚠️ **Açık kitap uyarısı:** Bu repo herkese açık olduğu için cevap anahtarı da burada (`instructor/` klasörü ve `sandbox/src/` kaynak kodu).
> Bir dersin ödevlerini bitirmeden bu klasörleri **açma**. Bug'ı kodda okuyarak değil, sistemi test ederek bulmak bu kursun asıl amacı.

## Gereksinimler

| Araç | Not |
|---|---|
| **Node.js 22.18+** | Node 24 LTS önerilir. Sandbox, Node'un yerleşik TypeScript ve SQLite desteğiyle çalışır; başka bağımlılık yok. |
| **Git** | |
| **Postman** (veya Postman koleksiyonu açabilen bir araç, ör. Bruno) | API testleri için |

Windows, macOS ve Linux'ta çalışır.

## Kurulum

```bash
git clone https://github.com/meysut05/paylab.git
cd paylab
npm install              # sadece editör için tip tanımları
npm run release -- 0     # sandbox'ı Ders 0 sürümüne al
npm start                # http://localhost:4000
```

<http://localhost:4000/health> adresinde `"status": "UP"` görüyorsan hazırsın. Devamı: [Ders 0 — Ortam kurulumu](lessons/00-kurulum/README.md)

> Kendi çalışmalarını saklamak istiyorsan önce repoyu **fork**'la ve kendi fork'unu klonla.

### Port değiştirmek

`localhost` herkes için kendi bilgisayarıdır, değiştirmen gerekmez. Sandbox varsayılan olarak **4000** portunu kullanır. Bu port bilgisayarında başka bir programdaysa:

1. Proje klasöründeki `.env.example` dosyasını `.env` adıyla kopyala ve `PORT=4000` değerini değiştir (ör. `PORT=4100`).
2. Postman'de **PayLab Local** ortamındaki `baseUrl` değerini aynı porta güncelle: `http://localhost:4100`.
3. Sandbox'ı yeniden başlat. `npm start`, `npm run release` ve `npm run gunsonu` bu ayarı otomatik okur.

Dokümanlarda `localhost:4000` geçen her yerde kendi portunu kullan.

## Müfredat

| # | Ders | Durum |
|---|---|---|
| 0 | [Ortam kurulumu](lessons/00-kurulum/README.md) | ✅ Hazır |
| 1 | [Ödeme ekosistemi ve işlem yaşam döngüsü](lessons/01-ekosistem-ve-yasam-dongusu/README.md) | ✅ Hazır |
| 2 | Test tasarım teknikleri (EP, BVA, karar tablosu, durum geçişi) | ⏳ |
| 3 | API temelleri ve Postman (auth, doğrulama, test script'leri) | ⏳ |
| 4 | Ödeme akışları: provizyon/kapama, 3D Secure, taksit | ⏳ |
| 5 | İptal ve iade senaryoları | ⏳ |
| 6 | Webhook ve asenkron işlemler | ⏳ |
| 7 | Edge case'ler: timeout, idempotency, mükerrer işlem, race condition | ⏳ |
| 8 | Hata analizi ve bug raporlama (log, correlation id, kök neden) | ⏳ |
| 9 | SQL ve mutabakat | ⏳ |
| 10 | API test otomasyonu (Playwright) | ⏳ |
| 11 | UI test otomasyonu (Playwright, checkout) | ⏳ |
| 12 | CI/CD, regression suite ve performans testi | ⏳ |
| 13 | Final atölyesi: bug avı ve test raporu | ⏳ |

## Bir ders nasıl tamamlanır?

1. `npm run release -- <ders no>` ile sandbox'ı o dersin sürümüne geçir.
2. Dersin `README.md` dosyasını oku, lab adımlarını uygula.
3. Ödevleri `submissions/ders-XX/` klasörüne yaz.
4. Quiz'i çöz.
5. Değerlendirme için iki yol var:
   - **Claude ile:** Repoyu [Claude Code](https://claude.com/claude-code) ile aç ve "**Ders X teslim**" yaz. Repodaki `CLAUDE.md` sayesinde Claude eğitmen gibi davranır: teslimden önce bug'ları söylemez, teslimden sonra ödevini değerlendirir.
   - **Kendin:** Ödevi bitirdikten sonra `instructor/ANSWER-KEY.md` dosyasıyla karşılaştır.

## Klasörler

| Klasör | İçerik |
|---|---|
| `lessons/` | Dersler: konu anlatımı, lab, ödev, quiz |
| `docs/` | API sözleşmesi, test kartları, şablonlar — **test ettiğin sistemin resmi dokümanı** |
| `postman/` | Postman koleksiyonu ve ortam dosyası |
| `submissions/` | Ödev şablonları; senin çalışmaların buraya |
| `sandbox/` | PayLab ödeme sistemi (test edilen ürün) — 🔒 kaynak kodu açık kitap |
| `instructor/` | Eğitmen notları ve cevap anahtarı — 🔒 açık kitap |
| `data/` | Çalışma zamanı verisi: veritabanı, loglar, gün sonu dosyaları (git'e girmez) |

## Kara kutu kuralı ⚫

Gerçek hayatta QA, test ettiği sistemin kaynak koduna çoğu zaman bakmaz. Burada da:

- `sandbox/src/` ve `instructor/` klasörlerini ödevi bitirmeden açma.
- Cursor kullanıyorsan bu klasörler `.cursorignore` ile yapay zekâdan gizli; AI asistanına bug'ları sorma.
- Bug'ları sadece **API'yi, dokümanı, logları, veritabanını ve gün sonu dosyalarını** kullanarak bul.

## Lisans

[MIT](LICENSE) — dilediğin gibi kullan, değiştir, paylaş.
