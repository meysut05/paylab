# Ders 1 — Durum × İşlem Matrisi

**Release:** 1.0.0 · **Tarih:** <YYYY-MM-DD>

## A. Hazırlık reçeteleri

Her durum için, bir ödemeyi o duruma getiren adımları yaz.

| Durum | Hazırlık adımları |
|---|---|
| PENDING_3DS | |
| AUTHORIZED | |
| CAPTURED | |
| SETTLED | |
| VOIDED | |
| PARTIALLY_REFUNDED | |
| REFUNDED | |
| FAILED | |

## B. Matris

Her hücreye **beklenen** (API.md'ye göre) ve **gerçekleşen** sonucu yaz.
Biçim önerisi: `HTTP kodu · yeni durum · yeni transaction kaydı var mı?`
Örnek: `409 · değişmedi · yok` veya `200 · VOIDED · VOID`

İşlemler:
- **capture** → `POST /v1/payments/{id}/capture`
- **void** → `POST /v1/payments/{id}/void`
- **refund** → `POST /v1/payments/{id}/refunds` (gövde: `{}`)
- **3DS OTP** → `POST /3ds/acs/{id}` (gövde: `{"otp":"123456"}`)
- **gün sonu** → `npm run gunsonu`, sonra ödemeyi sorgula

| Durum | | capture | void | refund | 3DS OTP | gün sonu |
|---|---|---|---|---|---|---|
| PENDING_3DS | Beklenen | | | | | |
| | Gerçekleşen | | | | | |
| AUTHORIZED | Beklenen | | | | | |
| | Gerçekleşen | | | | | |
| CAPTURED | Beklenen | | | | | |
| | Gerçekleşen | | | | | |
| SETTLED | Beklenen | | | | | |
| | Gerçekleşen | | | | | |
| VOIDED | Beklenen | | | | | |
| | Gerçekleşen | | | | | |
| PARTIALLY_REFUNDED | Beklenen | | | | | |
| | Gerçekleşen | | | | | |
| REFUNDED | Beklenen | | | | | |
| | Gerçekleşen | | | | | |
| FAILED | Beklenen | | | | | |
| | Gerçekleşen | | | | | |

## C. Bulgular

| # | Hücre | Beklenen | Gerçekleşen | Bug raporu |
|---|---|---|---|---|
| 1 | | | | BUG-101 |

## D. Notlar

Test sırasında dikkatini çeken, dokümanda belirsiz bulduğun veya sormak istediğin şeyler:

-
