# PayLab — Fintech Yazılım Test Uzmanlığı

Kendi kendine, uygulamalı bir fintech QA kursu. Ödeme sistemlerini **gerçek gibi çalışan bir sandbox** üzerinde test ederek öğreniyorsun.

PayLab, hayali bir ödeme kuruluşunun sanal POS API'si. Her ders, ürünün **yeni bir release'i**. Her release'te yeni özellikler ve sana söylenmeyen **gizli bug'lar** var. Görevin, bir QA uzmanı gibi bu bug'ları bulmak, raporlamak ve testlerini otomatize etmek.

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

## Hızlı başlangıç

```powershell
npm install
npm run release -- 0     # sandbox'ı Ders 0 sürümüne al
npm start                # http://localhost:4000
```

Ayrıntılar: [Ders 0 — Ortam kurulumu](lessons/00-kurulum/README.md)

## Klasörler

| Klasör | İçerik |
|---|---|
| `lessons/` | Dersler: konu anlatımı, lab, ödev, quiz |
| `docs/` | API sözleşmesi, test kartları, şablonlar — **test ettiğin sistemin resmi dokümanı** |
| `postman/` | Postman koleksiyonu ve ortam dosyası |
| `submissions/` | **Senin çalışmaların** (test case'ler, bug raporları, ödevler) |
| `sandbox/` | PayLab ödeme sistemi (test edilen ürün) |
| `instructor/` | Eğitmen notları ve cevap anahtarı |
| `data/` | Çalışma zamanı verisi: veritabanı, loglar, gün sonu dosyaları (git'e girmez) |

## Kara kutu kuralı ⚫

Gerçek hayatta QA, test ettiği sistemin kaynak koduna çoğu zaman bakmaz. Burada da:

- `sandbox/src/` ve `instructor/` klasörlerini **açma**.
- Cursor'daki yapay zekâya bu klasörlerle ilgili soru sorma (`.cursorignore` ile AI'dan gizlendi).
- Bug'ları sadece **API'yi, dokümanı, logları ve veritabanını** kullanarak bul.

## Bir ders nasıl tamamlanır?

1. `npm run release -- <ders no>` ile sandbox'ı o dersin sürümüne geçir.
2. Dersin `README.md` dosyasını oku, lab adımlarını uygula.
3. Ödevleri `submissions/ders-XX/` klasörüne yaz.
4. Quiz'i çöz.
5. Commit + push et, sonra Claude'a "**Ders X teslim**" de. Eğitmen değerlendirmesi ve cevap anahtarı gelir.
