# PayLab Ödeme API — Sözleşme (v1)

> Bu doküman, test ettiğin sistemin **resmi sözleşmesidir**. Bir davranış bu dokümana uymuyorsa, o bir **bug**'dır.
> Doküman ile sistem çeliştiğinde doğru kabul edilen taraf dokümandır.

- **Base URL:** `http://localhost:4000` (port `.env` dosyasındaki `PORT` ile değiştirilebilir; bkz. README)
- **Format:** JSON (`Content-Type: application/json`)
- **Tutarlar:** Her zaman **kuruş cinsinden tam sayı** (minor unit). `15000` = 150,00 TL
- **Zaman damgaları:** ISO 8601, UTC (`2026-11-30T07:15:52.210Z`)

---

## 1. Kimlik doğrulama

Tüm `/v1/*` uç noktaları `X-Api-Key` başlığı ister.

| İşyeri | merchantId | X-Api-Key |
|---|---|---|
| Demo Market A.Ş. | `mrc_demo_market` | `sk_test_demo_market_001` |
| Kitapçı Ltd. Şti. | `mrc_kitapci` | `sk_test_kitapci_002` |

- Başlık yoksa veya anahtar geçersizse → `401 UNAUTHORIZED`
- Bir işyeri, **başka bir işyerinin** ödemesini göremez ve üzerinde işlem yapamaz → `404 PAYMENT_NOT_FOUND`

Yönetim uç noktaları (`/admin/*`) `X-Admin-Key: paylab-admin` başlığı ister.

## 2. Ortak başlıklar

| Başlık | Yön | Açıklama |
|---|---|---|
| `X-Request-Id` | İstek / Yanıt | İsteğe bağlı. Gönderirsen yanıtta aynısı döner; göndermezsen sistem üretir. Loglarda bu kimlikle arama yapılır. |
| `Idempotency-Key` | İstek | İsteğe bağlı, 1-255 karakter. Bkz. Bölüm 8. |
| `Idempotent-Replayed` | Yanıt | Yanıt, daha önce kaydedilmiş bir yanıtın tekrarıysa `true`. |
| `X-PayLab-Version` | Yanıt | Çalışan sürüm (ör. `1.0.0`). |

## 3. Hata formatı

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "İstek doğrulanamadı",
    "details": [{ "field": "amount", "message": "100 ile 50000000 arasında olmalı" }],
    "requestId": "req_abc123"
  }
}
```

| HTTP | code | Ne zaman |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Alan formatı / zorunlu alan hatası. Tüm hatalı alanlar `details` içinde **birlikte** listelenir. |
| 400 | `INVALID_JSON` | Gövde geçerli JSON değil |
| 401 | `UNAUTHORIZED` | API anahtarı yok / geçersiz |
| 404 | `PAYMENT_NOT_FOUND` | Ödeme yok veya başka işyerine ait |
| 404 | `NOT_FOUND` | Uç nokta yok |
| 405 | `METHOD_NOT_ALLOWED` | Uç nokta var, HTTP metodu yanlış |
| 409 | `INVALID_STATE` | İşlem, ödemenin mevcut durumunda yapılamaz |
| 409 | `DUPLICATE_ORDER` | Aynı `orderId` ile başarılı / devam eden ödeme var |
| 409 | `IDEMPOTENCY_IN_PROGRESS` | Aynı anahtarla gönderilen istek hâlâ işleniyor |
| 422 | `INSTALLMENT_NOT_ALLOWED` | Taksit kuralı ihlali (Bölüm 5.3) |
| 422 | `CAPTURE_AMOUNT_EXCEEDED` | Kapama tutarı provizyonu aşıyor |
| 422 | `REFUND_AMOUNT_EXCEEDED` | İade tutarı iade edilebilir tutarı aşıyor |
| 422 | `IDEMPOTENCY_KEY_REUSED` | Aynı anahtar farklı bir istekle kullanılmış |
| 500 | `INTERNAL_ERROR` | Beklenmeyen hata |

> **Önemli:** Banka tarafından reddedilen bir ödeme bir **hata değildir**. Ödeme kaydı oluşur, HTTP `201` döner, `status: "FAILED"` ve `responseCode` ile reddin nedeni bildirilir.

## 4. Ödeme durumları (yaşam döngüsü)

| Durum | Anlamı |
|---|---|
| `PENDING_3DS` | 3D Secure doğrulaması bekleniyor |
| `AUTHORIZED` | Provizyon alındı, para karttan bloke edildi ama henüz çekilmedi |
| `CAPTURED` | Para çekildi (satış veya kapama), gün sonu bekleniyor |
| `SETTLED` | Gün sonu yapıldı, işlem mutabakat dosyasına girdi |
| `VOIDED` | İptal edildi (gün sonundan önce) |
| `PARTIALLY_REFUNDED` | Tutarın bir kısmı iade edildi |
| `REFUNDED` | Tutarın tamamı iade edildi |
| `FAILED` | Banka reddetti veya 3DS başarısız oldu |

**İzin verilen geçişler:**

| Mevcut durum | İşlem | Yeni durum |
|---|---|---|
| — | Ödeme (`threeDS: true`) | `PENDING_3DS` |
| — | Ödeme (`capture: true`) | `CAPTURED` veya `FAILED` |
| — | Ödeme (`capture: false`) | `AUTHORIZED` veya `FAILED` |
| `PENDING_3DS` | 3DS başarılı | `capture` değerine göre `CAPTURED` / `AUTHORIZED` (veya banka reddederse `FAILED`) |
| `PENDING_3DS` | 3DS başarısız | `FAILED` |
| `AUTHORIZED` | Kapama (capture) | `CAPTURED` |
| `AUTHORIZED` | İptal (void) | `VOIDED` |
| `CAPTURED` | İptal (void) | `VOIDED` |
| `CAPTURED` | Gün sonu | `SETTLED` |
| `SETTLED` | Kısmi iade | `PARTIALLY_REFUNDED` |
| `SETTLED` / `PARTIALLY_REFUNDED` | Kalan tutarın iadesi | `REFUNDED` |
| `PARTIALLY_REFUNDED` | Kısmi iade (kalan > 0) | `PARTIALLY_REFUNDED` |

**Bu tabloda olmayan her geçiş yasaktır** ve `409 INVALID_STATE` döner. Önemli kurallar:

- `VOIDED`, `REFUNDED` ve `FAILED` **son durumlardır** (terminal). Üzerlerinde hiçbir işlem yapılamaz.
- **Gün sonu sadece `CAPTURED` ödemeleri** `SETTLED` yapar. `AUTHORIZED` (kapanmamış provizyon) ödemeler gün sonundan etkilenmez, `AUTHORIZED` kalır.
- **İptal ile iade farkı:** Gün sonundan **önce** para geri verilecekse **iptal (void)**, gün sonundan **sonra** ise **iade (refund)** kullanılır.

## 5. Uç noktalar

### 5.1 `GET /health`
Kimlik doğrulama gerekmez.
```json
{ "status": "UP", "product": "PayLab Sandbox", "version": "1.0.0", "release": 1, "time": "..." }
```

### 5.2 `POST /v1/payments` — Ödeme oluştur

```json
{
  "orderId": "ORD-1001",
  "amount": 15000,
  "currency": "TRY",
  "installment": 1,
  "capture": true,
  "threeDS": false,
  "returnUrl": null,
  "card": {
    "number": "4155650100416111",
    "expMonth": 12,
    "expYear": 2030,
    "cvv": "123",
    "holder": "Ali Veli"
  }
}
```

| Alan | Tip | Zorunlu | Kural |
|---|---|---|---|
| `orderId` | string | Evet | 1-64 karakter, sadece `A-Z a-z 0-9 - _` |
| `amount` | integer | Evet | **100 ≤ amount ≤ 50.000.000** (1,00 – 500.000,00) |
| `currency` | string | Evet | `TRY`, `USD`, `EUR` |
| `installment` | integer | Hayır (1) | `1, 2, 3, 6, 9, 12` |
| `capture` | boolean | Hayır (true) | `true` = satış, `false` = provizyon |
| `threeDS` | boolean | Hayır (false) | `true` ise 3D Secure akışı başlar |
| `returnUrl` | string | Hayır | http(s) URL. 3DS sonrası tarayıcı buraya yönlendirilir |
| `card.number` | string | Evet | 12-19 hane, sadece rakam, **Luhn** kontrolünden geçmeli |
| `card.expMonth` | integer | Evet | 1-12 |
| `card.expYear` | integer | Evet | 4 haneli yıl. Son kullanma tarihi **geçmemiş** olmalı (içinde bulunulan ay geçerlidir) |
| `card.cvv` | string | Evet | Tam 3 hane |
| `card.holder` | string | Evet | 2-50 karakter (baştaki/sondaki boşluklar sayılmaz) |

**Yanıt `201 Created`:**
```json
{
  "id": "pay_c1glri97czxwynpl",
  "orderId": "ORD-1001",
  "merchantId": "mrc_demo_market",
  "status": "CAPTURED",
  "amount": 15000,
  "currency": "TRY",
  "installment": 1,
  "captureMode": "AUTO",
  "capturedAmount": 15000,
  "refundedAmount": 0,
  "card": { "brand": "VISA", "type": "CREDIT", "country": "TR", "bin": "415565", "last4": "6111", "holder": "Ali Veli" },
  "threeDS": { "enabled": false, "status": null, "acsUrl": null },
  "authCode": "482913",
  "rrn": "530412877120",
  "responseCode": "00",
  "responseMessage": "Onaylandı",
  "failureReason": null,
  "settlementBatch": null,
  "settledAt": null,
  "createdAt": "...",
  "updatedAt": "..."
}
```

- `captureMode`: `AUTO` (satış) veya `MANUAL` (provizyon)
- `capturedAmount`: Karttan fiilen çekilen tutar. Provizyonda kapama yapılana kadar `0`
- `failureReason`: `ISSUER_DECLINED` (banka reddi) veya `3DS_AUTH_FAILED`
- Kart numarası, CVV ve son kullanma tarihi **hiçbir yanıtta dönmez**. Sadece BIN (ilk 6) ve son 4 hane döner.

### 5.3 Taksit kuralları

`installment > 1` ise aşağıdakilerin **hepsi** sağlanmalı, aksi halde `422 INSTALLMENT_NOT_ALLOWED`:

1. `currency` = `TRY`
2. `amount` ≥ 10.000 (100,00 TL)
3. Kart **kredi kartı** olmalı (banka kartına taksit yapılmaz)
4. Kart **yurt içi (TR)** olmalı

### 5.4 Mükerrer sipariş

Aynı işyerinde aynı `orderId` ile `FAILED` dışındaki herhangi bir durumda ödeme varsa → `409 DUPLICATE_ORDER`.
`FAILED` bir ödemenin `orderId`'si ile yeniden deneme yapılabilir.

### 5.5 `GET /v1/payments/{id}` — Ödeme sorgula
Yanıt `200`: Ödeme nesnesi (5.2'deki gibi).

### 5.6 `GET /v1/payments` — Ödemeleri listele

| Query | Açıklama |
|---|---|
| `orderId` | Sipariş numarasına göre filtre |
| `status` | Duruma göre filtre (Bölüm 4'teki değerler) |
| `limit` | 1-100, varsayılan 20 |

Sıralama: en yeni önce. Yanıt: `{ "data": [ ... ], "count": 3 }`

### 5.7 `GET /v1/payments/{id}/transactions` — İşlem kayıtları

Bir ödemenin üzerinde yapılan her işlem (satış, provizyon, kapama, iptal, iade, 3DS) ayrı bir **transaction** kaydı oluşturur.

```json
{
  "paymentId": "pay_...",
  "data": [
    { "id": "txn_...", "type": "AUTH", "amount": 30000, "currency": "TRY", "status": "SUCCESS", "responseCode": "00", "settlementBatch": null, "createdAt": "..." },
    { "id": "txn_...", "type": "CAPTURE", "amount": 25000, "currency": "TRY", "status": "SUCCESS", "responseCode": "00", "settlementBatch": "stl_20261130_01", "createdAt": "..." }
  ]
}
```

| type | Ne zaman oluşur |
|---|---|
| `SALE` | `capture: true` ödeme denemesi (başarılı veya başarısız) |
| `AUTH` | `capture: false` provizyon denemesi |
| `CAPTURE` | Kapama |
| `VOID` | İptal. **Bir ödeme için en fazla bir adet** başarılı `VOID` olabilir |
| `REFUND` | Her iade için bir kayıt |
| `THREEDS` | 3DS doğrulama sonucu (tutar `0`) |

### 5.8 `POST /v1/payments/{id}/capture` — Kapama (postauth)

Gövde isteğe bağlı: `{ "amount": 25000 }`. Gönderilmezse provizyon tutarının tamamı kapanır.

- Sadece `AUTHORIZED` durumunda → aksi halde `409 INVALID_STATE`
- `1 ≤ amount ≤ provizyon tutarı`. Fazlası → `422 CAPTURE_AMOUNT_EXCEEDED`
- Kısmi kapama yapılabilir; **sadece bir kez** kapama yapılır, kalan provizyon serbest kalır.
- Yanıt `200`: Ödeme nesnesi (`status: CAPTURED`, `capturedAmount` = kapanan tutar)

### 5.9 `POST /v1/payments/{id}/void` — İptal

Gövde yok.
- Sadece `AUTHORIZED` veya `CAPTURED` durumunda.
- `SETTLED`, `PARTIALLY_REFUNDED`, `REFUNDED` → `409 INVALID_STATE` ("iade kullanın")
- Diğer tüm durumlar (`VOIDED`, `FAILED`, `PENDING_3DS`) → `409 INVALID_STATE`
- Yanıt `200`: Ödeme nesnesi (`status: VOIDED`)

### 5.10 `POST /v1/payments/{id}/refunds` — İade

Gövde isteğe bağlı: `{ "amount": 5000 }`. Gönderilmezse kalan iade edilebilir tutarın tamamı iade edilir.

- Sadece `SETTLED` veya `PARTIALLY_REFUNDED` durumunda.
- `CAPTURED` → `409 INVALID_STATE` ("iptal kullanın")
- İade edilebilir tutar = `capturedAmount - refundedAmount`. Fazlası → `422 REFUND_AMOUNT_EXCEEDED`
- Yanıt `201`:
```json
{ "refund": { "id": "txn_...", "amount": 5000, "currency": "TRY", "createdAt": "..." }, "payment": { ... } }
```

## 6. 3D Secure akışı

1. `POST /v1/payments` ile `threeDS: true` gönderilir → `201`, `status: PENDING_3DS`, `threeDS.acsUrl` dolu gelir.
2. Kart sahibi `acsUrl`'i tarayıcıda açar (bankanın şifre sayfası) ve SMS şifresini girer.
   - Test ortamında doğru şifre: **`123456`**
   - Yanlış şifrede kalan hak gösterilir. **3. yanlış denemede** ödeme `FAILED` olur (`failureReason: 3DS_AUTH_FAILED`).
3. Doğrulama başarılıysa banka yetkilendirmesi yapılır → `CAPTURED` / `AUTHORIZED` / `FAILED`.
4. `returnUrl` verilmişse tarayıcı `returnUrl?paymentId=...&status=...` adresine yönlendirilir (HTTP 302).

ACS'yi API ile de çağırabilirsin (otomasyon için):

```
POST /3ds/acs/{paymentId}
Content-Type: application/json

{ "otp": "123456" }
```
Yanıt `200`: `{ "result": "SUCCESS" | "WRONG_OTP" | "3DS_FAILED" | "AUTH_FAILED", "remainingAttempts": 2, "payment": { ... } }`
(`remainingAttempts` sadece `WRONG_OTP` sonucunda döner.)

`PENDING_3DS` dışındaki bir ödeme için ACS çağrısı → `409 INVALID_STATE`.

## 7. Gün sonu ve mutabakat

### `POST /admin/settlement` (X-Admin-Key gerekir)

Kısayol: terminalde `npm run gunsonu`

- O ana kadar `CAPTURED` olan **tüm** ödemeler `SETTLED` olur ve dosyaya `SALE` satırı olarak yazılır.
- Daha önce dosyaya yazılmamış tüm başarılı iadeler `REFUND` satırı olarak (negatif tutarla) yazılır.
- Dosya: `data/settlement/stl_YYYYMMDD_NN.csv` (ayraç `;`, tutarlar kuruş)

| Kolon | Açıklama |
|---|---|
| `batch_id` | Gün sonu kimliği |
| `merchant_id`, `payment_id`, `order_id`, `txn_id` | Kimlikler |
| `txn_type` | `SALE` veya `REFUND` |
| `txn_date` | İşlem zamanı |
| `currency`, `installment` | |
| `amount` | Satışta pozitif, iadede negatif |
| `commission_rate` | Yüzde. Tek çekim %2,49 · 2-3 taksit %3,49 · 6 taksit %5,49 · 9 taksit %7,49 · 12 taksit %9,49. İadede 0 |
| `commission_amount` | `round(amount × oran)` — kuruşa yuvarlanır (0,5 yukarı) |
| `net_amount` | `amount - commission_amount` |
| `value_date` | Valör: iş günü + 1 gün |

### `GET /admin/settlement/batches`
Geçmiş gün sonlarını listeler.

### `POST /admin/reset`
Tüm verileri siler (release değişmez).

## 8. Idempotency

`POST /v1/payments`, `/capture`, `/void` ve `/refunds` istekleri `Idempotency-Key` başlığını destekler.

- Aynı işyeri + aynı anahtar + **aynı istek** → işlem tekrar yapılmaz, ilk yanıt aynen döner (`Idempotent-Replayed: true`).
- Aynı anahtar **farklı** bir istekle (farklı gövde veya farklı uç nokta) → `422 IDEMPOTENCY_KEY_REUSED`
- İlk istek hâlâ işlenirken aynı anahtarla gelen istek → `409 IDEMPOTENCY_IN_PROGRESS`
- 4xx hatalar da kaydedilir ve tekrar edilir; 5xx hatalar kaydedilmez (yeniden denenebilir).

## 9. Banka yanıt kodları

| Kod | Anlamı |
|---|---|
| `00` | Onaylandı |
| `05` | İşlem onaylanmadı |
| `14` | Geçersiz kart numarası (test kartı listesinde olmayan, Luhn'u geçerli kart) |
| `43` | Çalıntı kart |
| `51` | Yetersiz bakiye / limit |
| `54` | Kartın son kullanma tarihi geçmiş |
| `82` | CVV hatalı (test ortamında CVV `000` gönderilirse) |
| `91` | Kartı veren banka yanıt vermiyor |

Test kartları için: [`TEST-KARTLARI.md`](TEST-KARTLARI.md)

## 10. Loglar

Her istek `data/logs/paylab.log` dosyasına bir JSON satırı olarak yazılır: `requestId`, `merchantId`, metod, yol, HTTP durumu, süre, maskelenmiş istek ve yanıt.
Kart numarası loglarda **maskelenmiş** (`415565******6111`), CVV ve OTP `***` olarak yer almalıdır.
