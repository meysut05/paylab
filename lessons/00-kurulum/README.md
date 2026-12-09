# Ders 0 — Ortam Kurulumu

**Süre:** ~30 dk · **Release:** 0

Bu derste test ortamını ayağa kaldıracak, ilk API çağrını yapacak ve kursun nasıl işlediğini göreceksin.

## Hedefler

- PayLab sandbox'ı kendi bilgisayarında çalıştırmak
- Postman ile ilk ödemeyi göndermek
- Veritabanını, logları ve gün sonu dosyasını nerede bulacağını bilmek

## 1. Araçlar

| Araç | Neden | Kontrol |
|---|---|---|
| **Node.js 24** | Sandbox bununla çalışır | `node -v` → `v24.x` |
| **Git** | Çalışmalarını versiyonlamak ve GitHub'a göndermek | `git --version` |
| **Postman** (masaüstü) | API testleri | [postman.com/downloads](https://www.postman.com/downloads/) |
| **Cursor** | Dosyaları okumak, ödev yazmak | — |
| **SQLite Viewer** eklentisi (Cursor) | Veritabanına bakmak (Ders 9'da SQL'e geçeceğiz) | Cursor → Extensions → "SQLite Viewer" |

> Postman giriş yapmanı isteyebilir. Ücretsiz hesap yeterli. Şirket politikası engellerse alternatif olarak **Bruno** (usebruno.com) Postman koleksiyonlarını içe aktarabilir.

## 2. Sandbox'ı çalıştır

Proje klasöründe bir terminal aç (Cursor → Terminal → New Terminal):

```powershell
npm install                # sadece tip tanımları için; sandbox bağımlılıksız çalışır
npm run release -- 0       # Ders 0 sürümü, temiz veritabanı
npm start
```

Şunu görmelisin:

```
  PayLab Sandbox 0.0.0 (release 0) çalışıyor
  → http://localhost:4000
```

Tarayıcıda <http://localhost:4000/health> aç. `"status": "UP"` görüyorsan sandbox ayakta.

> **"Port 4000 zaten kullanımda" hatası alırsan:** Bilgisayarında 4000 portunu başka bir program kullanıyor. `.env.example` dosyasını `.env` adıyla kopyala, içindeki `PORT` değerini değiştir (ör. `4100`) ve bu dersteki tüm `4000`'leri kendi portunla değiştir. Ayrıntı: [README → Port değiştirmek](../../README.md#port-değiştirmek)

> **Dikkat:** Sandbox çalıştığı sürece terminalde komut satırı (`PS C:\...>`) **geri gelmez**. Komut satırı geri geldiyse sandbox durmuş demektir. Bu terminalde **Ctrl+C'ye basma**, sandbox'ı durdurur. Terminalden metin kopyalamak için metni seçip sağ tıkla ya da Cursor'da `Ctrl+Shift+C` kullan.

> **Not:** `npm start` çalışan terminali kapatma. Diğer komutlar (`npm run release`, `npm run gunsonu`) için **ikinci bir terminal** aç. Release değiştirdiğinde sandbox'ı yeniden başlatmana gerek yok.

## 3. Postman'i bağla

1. Postman → **Import** → `postman/PayLab.postman_collection.json` ve `postman/PayLab-Local.postman_environment.json` dosyalarını seç.
2. Sağ üstteki ortam seçicisinden **PayLab Local**'i seç. Farklı bir port kullanıyorsan **Environments → PayLab Local** içindeki `baseUrl` değerini güncelle.
3. `00 - Sağlık / Health` isteğini gönder → `200 OK`.
4. `01 - Satış / Satış (tek çekim)` isteğini gönder → `201 Created`, `"status": "CAPTURED"`.
5. `01 - Satış / Ödeme sorgula` isteğini gönder. Koleksiyon, son oluşturulan ödemenin `id`'sini otomatik olarak `{{paymentId}}` değişkenine kaydeder.

## 4. Kanıtın izini sür

Fintech QA'da "API 201 döndü" yeterli değildir. Bir işlemin **gerçekten** doğru kaydedildiğini birden fazla kaynaktan doğrularsın. Sandbox'ta üç kaynak var:

| Kaynak | Yer | Ne görürsün |
|---|---|---|
| **API yanıtı** | Postman | Ödemenin anlık durumu |
| **Log** | `data/logs/paylab.log` | Her isteğin JSON satırı: `requestId`, HTTP durumu, süre, maskelenmiş istek/yanıt |
| **Veritabanı** | `data/paylab.db` | `payments` ve `transactions` tabloları |

Şimdi dene:

1. Postman'de son yanıtın **Headers** sekmesinden `X-Request-Id` değerini kopyala.
2. `data/logs/paylab.log` dosyasını Cursor'da aç, `Ctrl+F` ile bu değeri ara. İsteğin kaydını bul. Kart numarasının **maskelendiğini** (`415565******6111`) gör.
3. `data/paylab.db` dosyasına Cursor'da tıkla (SQLite Viewer açılır). `payments` tablosunda ödemeyi, `transactions` tablosunda `SALE` kaydını bul.

## 5. İlk gün sonu

İkinci terminalde:

```powershell
npm run gunsonu
```

Çıktıdaki `fileName` dosyasını aç (`data/settlement/stl_....csv`). Ödemen bir `SALE` satırı olarak orada. `commission_amount` ve `net_amount` kolonlarına bak. 150,00 TL'lik satıştan ne kadar komisyon kesildi?

## 6. Git ve GitHub

```powershell
git add .
git commit -m "Ders 0: ortam kuruldu"
git push
```

## ✅ Ders 0 tamam sayılır, eğer:

- [ ] `/health` → `UP`
- [ ] Postman'den başarılı bir satış yaptın
- [ ] Aynı işlemi logda ve veritabanında buldun
- [ ] Gün sonu dosyasında ödemeni gördün
- [ ] Repo GitHub'da

Sıradaki: [Ders 1 — Ödeme ekosistemi ve işlem yaşam döngüsü](../01-ekosistem-ve-yasam-dongusu/README.md)
