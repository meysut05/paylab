# ⚠️ EĞİTMEN NOTLARI — CEVAP ANAHTARI

> 🛑 **SPOILER — Açık kitap.** Bu dosya her dersin gizli bug'larını ve doğru cevaplarını içerir.
> Ödevini **bitirmeden** okuma; bug'ı kodda ya da burada okumak, kursun asıl kazanımını (bulma becerisini) elinden alır.

## Release 1 (Ders 1)

### Gizli kusurlar

| ID | Kusur | Tetikleme | Beklenen (API.md) | Gerçekleşen | Önerilen severity |
|---|---|---|---|---|---|
| R1-A | `VOIDED` ödemeye tekrar void yapılabiliyor | `VOIDED` × void | `409 INVALID_STATE`, kayıt yok | `200`, durum `VOIDED` kalır ama **ikinci bir `VOID` transaction** eklenir | Major/Critical: mükerrer iptal kaydı, mutabakat ve muhasebe tarafında çift ters kayıt. İptal butonuna çift tıklama ya da retry ile kolayca tetiklenir → P1 |
| R1-B | Gün sonu kapanmamış provizyonları da takasa alıyor | `AUTHORIZED` × gün sonu | Ödeme `AUTHORIZED` kalır, dosyaya girmez | Ödeme `SETTLED` olur, dosyaya provizyon tutarıyla `SALE` satırı yazılır | **Critical / P1**: müşteriden kapanmamış (onaylanmamış) tutar çekilir, işyerine ödenir. Kısmi kapama senaryolarında fazla tahsilat |
| R1-C | `FAILED` ödeme iptal edilebiliyor | `FAILED` × void | `409 INVALID_STATE` | `200`, durum `VOIDED`, `VOID` kaydı (tutarlı) eklenir | Major / P2: hiç çekilmemiş para için ters kayıt oluşur; raporlar "iptal edildi" der, çağrı merkezi ve müşteri yanlış bilgilendirilir; red istatistikleri bozulur |

R1-B'nin ek etkisi: `SETTLED` olan ödemenin `capturedAmount` değeri `0` kalır, `refund` → `422` (iade edilebilir tutar 0). Bunu yakalayan kursiyere ek puan.

### Doğru matris

`—` = durum değişmez, kayıt eklenmez.

| Durum | capture | void | refund `{}` | 3DS OTP `123456` | gün sonu |
|---|---|---|---|---|---|
| PENDING_3DS | 409 | 409 | 409 | 200 → `CAPTURED` (+THREEDS, +SALE) | — |
| AUTHORIZED | 200 → `CAPTURED` (+CAPTURE) | 200 → `VOIDED` (+VOID) | 409 | 409 | — **(R1-B)** |
| CAPTURED | 409 | 200 → `VOIDED` (+VOID) | 409 ("iptal kullanın") | 409 | → `SETTLED` |
| SETTLED | 409 | 409 ("iade kullanın") | 201 → `REFUNDED` (+REFUND) | 409 | — |
| VOIDED | 409 | 409 **(R1-A)** | 409 | 409 | — |
| PARTIALLY_REFUNDED | 409 | 409 | 201 → `REFUNDED` (+REFUND) | 409 | — (iade satırı dosyaya girer, durum değişmez) |
| REFUNDED | 409 | 409 | 409 | 409 | — |
| FAILED | 409 | 409 **(R1-C)** | 409 | 409 | — |

### Değerlendirme kriterleri

- **Matris (40 puan):** Beklenen sütunu dokümandan doğru çıkarılmış mı (oracle), gerçekleşenler test edilmiş mi, hazırlık reçeteleri doğru mu.
- **Bug raporları (40 puan):** 3 bug bulundu mu; adımlar tekrar üretilebilir mi; kanıt (requestId, transactions) var mı; severity/priority gerekçeli mi; iş etkisi doğru mu. R1-B en kritik olanı. Severity'yi düşük vermek önemli bir eksik.
- **İptal vs iade yazısı (10 puan):** Teknik terim kullanmadan, doğru.
- **Ekstra (10 puan):** Dokümandaki belirsizlikleri fark etmek (ör. `PENDING_3DS` zaman aşımı yok, `PARTIALLY_REFUNDED` sonrası gün sonu davranışı), R1-B'nin iade etkisi, gün sonu dosyasındaki fazla satır.
