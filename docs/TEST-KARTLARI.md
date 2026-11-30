# Test Kartları

Tüm kartlar için son kullanma tarihi geleceğe ait herhangi bir tarih (ör. `12/2030`), CVV herhangi 3 hane olabilir.

| # | Kart numarası | Marka | Tip | Ülke | Davranış |
|---|---|---|---|---|---|
| 1 | `4155650100416111` | Visa | Kredi | TR | ✅ Onay |
| 2 | `5400610000000019` | Mastercard | Kredi | TR | ✅ Onay |
| 3 | `9792000000000011` | Troy | Banka kartı | TR | ✅ Onay |
| 4 | `5400610000000829` | Mastercard | Banka kartı | TR | ✅ Onay |
| 5 | `4111110000000500` | Visa | Kredi | TR | ✅ Onay — **limiti 500,00 TL** (üstü `51`) |
| 6 | `4000056655665556` | Visa | Kredi | **US** | ✅ Onay — yurt dışı kart |
| 7 | `4155650000000056` | Visa | Kredi | TR | ❌ `51` Yetersiz bakiye |
| 8 | `5400610000000506` | Mastercard | Kredi | TR | ❌ `05` İşlem onaylanmadı |
| 9 | `4155650000000437` | Visa | Kredi | TR | ❌ `43` Çalıntı kart |
| 10 | `4155650000000544` | Visa | Kredi | TR | ❌ `54` Süresi dolmuş kart |
| 11 | `4155650000000916` | Visa | Kredi | TR | ⏱️ `91` Banka yanıt vermiyor (**5 sn gecikme**) |
| 12 | `5400610000003336` | Mastercard | Kredi | TR | 🔐 3DS doğrulaması her zaman başarısız |

## Özel değerler

| Değer | Sonuç |
|---|---|
| CVV `000` | `82` CVV hatalı |
| 3DS şifresi `123456` | Doğrulama başarılı |
| 3DS şifresi başka bir değer | Hatalı şifre (3 hak) |
| Listede olmayan ama Luhn'u geçerli kart (ör. `4000000000000002`) | `14` Geçersiz kart |
| Luhn'u geçersiz kart (ör. `4155650100416112`) | `400 VALIDATION_ERROR` |
