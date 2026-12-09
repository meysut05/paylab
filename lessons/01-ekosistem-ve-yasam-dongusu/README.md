# Ders 1 — Ödeme Ekosistemi ve İşlem Yaşam Döngüsü

**Süre:** ~3 saat (1 saat konu + 2 saat lab ve ödev) · **Release:** 1

```powershell
npm run release -- 1
```

## Hedefler

Bu dersin sonunda:

1. Bir kart ödemesinde kimin ne yaptığını ve paranın ne zaman, nasıl hareket ettiğini anlatabileceksin.
2. Satış, provizyon, kapama, iptal ve iade arasındaki farkı **neden** var olduklarıyla birlikte açıklayabileceksin.
3. PayLab'ın durum makinesini çıkaracak ve **her durum × her işlem** kombinasyonunu test edeceksin.
4. Release 1'deki gizli bug'ları bulup raporlayacaksın.

---

## 1. Ekosistem: Kim kimdir?

```mermaid
flowchart LR
    KS[Kart sahibi] -->|kart bilgisi| IY[İşyeri<br/>Demo Market]
    IY -->|API| PK[Ödeme kuruluşu<br/>PayLab]
    PK --> AC[Üye işyeri bankası<br/>Acquirer]
    AC --> SW[Kart şeması / Switch<br/>Visa · Mastercard · BKM/Troy]
    SW --> IS[Kartı veren banka<br/>Issuer]
    IS -.->|onay / red| SW -.-> AC -.-> PK -.-> IY
```

| Aktör | Rolü | PayLab sandbox'ında |
|---|---|---|
| **Kart sahibi** | Ödemeyi yapan kişi | Senin Postman'den gönderdiğin kart bilgisi |
| **İşyeri (merchant)** | Ürünü satan, ödemeyi başlatan | `Demo Market A.Ş.`, `Kitapçı Ltd. Şti.` |
| **Ödeme kuruluşu / PSP** | İşyerini teknik olarak bankalara bağlar, tek API sunar | **PayLab** (test ettiğin sistem) |
| **Acquirer** | İşyerinin anlaşmalı bankası; parayı işyerine öder | Sandbox içinde simüle |
| **Kart şeması / switch** | Mesajı doğru issuer'a yönlendirir, kuralları koyar | Visa, Mastercard, Troy (BKM) |
| **Issuer** | Kartı veren banka; limiti, bakiyeyi, riski kontrol eder, **onay/red kararını verir** | [Test kartları](../../docs/TEST-KARTLARI.md) |
| **ACS** | Issuer'ın 3D Secure şifre sayfası | `/3ds/acs/{id}` |

> **QA notu:** Bir ödeme reddedildiğinde hatanın kimde olduğunu bilmek, doğru ekibe bug açmanı sağlar. `responseCode: 51` bir bug değildir, issuer'ın kararıdır. Ama `51` dönen bir işlem `CAPTURED` görünüyorsa, bu PayLab'ın bug'ıdır.

## 2. İki ayrı akış: Mesaj ve para

Kart ödemesinde iki ayrı akış vardır. Fintech testlerinin yarısı bu ikisinin **tutarlı** olmasını kontrol etmekle ilgilidir.

| | **Yetkilendirme** (authorization) | **Takas ve mutabakat** (clearing & settlement) |
|---|---|---|
| Ne zaman | Anlık, saniyeler içinde | Toplu, genellikle gün sonunda |
| Ne olur | Issuer "bu kartta bu tutar var mı?" sorusuna cevap verir, tutarı **bloke eder** | Para **gerçekten** issuer'dan acquirer'a, oradan işyerine geçer |
| ISO 8583 karşılığı | `0100/0110` (provizyon), `0200/0210` (finansal) | Takas dosyaları |
| PayLab'da | `POST /v1/payments` | `npm run gunsonu` → `data/settlement/*.csv` |

Ödeme sektöründe sık duyulan "gün sonu", "batch" ve "valör" kavramları tam olarak ikinci akışa aittir.

## 3. İşlem tipleri

### Satış (sale): `capture: true`
Yetkilendirme ve çekim tek adımda. E-ticaretin büyük çoğunluğu böyledir.

### Provizyon + kapama (preauth / postauth): `capture: false` → `/capture`
Önce tutar **bloke edilir**, sonra kesinleşen tutar **çekilir**.

- **Otel:** Girişte 5.000 TL provizyon alınır, çıkışta minibar dahil 4.200 TL kapanır.
- **Araç kiralama:** Depozito provizyonu alınır, hasar yoksa kapanmadan iptal edilir.
- **Stok kontrolü:** Ödeme alınır, ürün depoda yoksa para hiç çekilmeden serbest bırakılır.

PayLab'da kapama **en fazla provizyon tutarı kadar** ve **bir kez** yapılabilir. Kalan tutar kendiliğinden serbest kalır.

### İptal (void)
İşlem **gün sonundan önce** geri alınır. Henüz takasa girmediği için para hiç hareket etmemiş sayılır. Kart sahibinin ekstresinde çoğunlukla hiç görünmez, komisyon oluşmaz.

### İade (refund)
İşlem **gün sonundan sonra** geri ödenir. Para zaten hareket ettiği için **ters yönde yeni bir finansal işlem** oluşur. Kısmi olabilir, birden fazla kez yapılabilir. Ekstrede satış ve iade ayrı satırlar olarak görünür.

> **Türkiye pratiği:** Çoğu sanal POS'ta "aynı gün = iptal, ertesi gün ve sonrası = iade" kuralı vardır. PayLab bu kuralı **gün sonu** üzerinden uygular: `CAPTURED` ise iptal, `SETTLED` ise iade.

## 4. PayLab durum makinesi

```mermaid
stateDiagram-v2
    [*] --> PENDING_3DS: threeDS=true
    [*] --> CAPTURED: satış onay
    [*] --> AUTHORIZED: provizyon onay
    [*] --> FAILED: banka reddi
    PENDING_3DS --> CAPTURED: 3DS ok + satış
    PENDING_3DS --> AUTHORIZED: 3DS ok + provizyon
    PENDING_3DS --> FAILED: 3DS başarısız / red
    AUTHORIZED --> CAPTURED: capture
    AUTHORIZED --> VOIDED: void
    CAPTURED --> VOIDED: void
    CAPTURED --> SETTLED: gün sonu
    SETTLED --> PARTIALLY_REFUNDED: kısmi iade
    SETTLED --> REFUNDED: tam iade
    PARTIALLY_REFUNDED --> PARTIALLY_REFUNDED: kısmi iade
    PARTIALLY_REFUNDED --> REFUNDED: kalan iade
    VOIDED --> [*]
    REFUNDED --> [*]
    FAILED --> [*]
```

Resmi kurallar: [API.md — Bölüm 4](../../docs/API.md#4-ödeme-durumları-yaşam-döngüsü)

### Neden durum makinesi bu kadar önemli?

Fintech'te en pahalı bug'lar çoğu zaman yanlış durum geçişlerinden çıkar:

| Yanlış geçiş | Gerçek hayattaki sonucu |
|---|---|
| İptal edilmiş işlem gün sonuna giriyor | İşyerine, müşteriden hiç çekilmemiş para ödenir |
| İade, iade edilebilir tutarı aşıyor | Müşteriye fazla para gider |
| Kapanmamış provizyon takasa giriyor | Müşteriden onaylamadığı tutar çekilir |
| Başarısız işlem "iptal edildi" görünüyor | Raporlar ve mutabakat bozulur, çağrı merkezi yanlış bilgi verir |

### Durum + kayıt = iki katmanlı kontrol

Bir işlemi test ederken sadece ödemenin `status` alanına bakma. Her işlem `transactions` tablosuna bir **kayıt** bırakır (`GET /v1/payments/{id}/transactions`). Muhasebe, mutabakat ve denetim bu kayıtlara bakar. Doğru bir sistemde:

- Durum ile kayıtlar birbiriyle **tutarlı** olmalıdır (ör. `VOIDED` bir ödemede **tam bir** başarılı `VOID` kaydı).
- Reddedilen bir işlem **yeni bir finansal kayıt üretmemelidir**.

---

## 5. Lab

Postman'de ortam olarak **PayLab Local** seçili olsun. Her adımda **durumu** ve **transactions** listesini not al.

### Lab 1.1: Satış → İptal
1. `01 - Satış / Satış (tek çekim)` → durum?
2. `01 - Satış / İşlem kayıtları` → kaç kayıt, hangi tipte?
3. `03 - İptal / İptal (void)` → durum?
4. Tekrar `İşlem kayıtları` → ne değişti?

### Lab 1.2: Provizyon → Kısmi kapama → Gün sonu → İade
1. `02 - .../Provizyon (capture=false)` → `status`, `capturedAmount`?
2. `02 - .../Kapama (kısmi)` (25.000) → `capturedAmount`?
3. `04 - .../Gün sonu` → yanıttaki `fileName`'i aç. Bu ödemenin satırında `amount` kaç: 30.000 mi, 25.000 mi? Neden?
4. `04 - .../İade (kısmi)` (5.000) → durum?
5. `04 - .../İade (kalan tutar)` → durum? Kaç TL iade edildi?
6. Tekrar gün sonu çalıştır. Yeni dosyada ne var?

### Lab 1.3: 3D Secure
1. `05 - 3D Secure / 3DS ödeme başlat` → yanıttaki `threeDS.acsUrl`'i **tarayıcıda** aç.
2. Önce `111111` gir. Ne oldu? Sonra `123456` gir.
3. Postman'de ödemeyi sorgula. `threeDS.status`?
4. Yeni bir 3DS ödemesi başlat. Bu sefer 3 kez yanlış şifre gir. Son durum ve `failureReason`?

### Lab 1.4: Reddedilen işlem
1. `01 - .../Satış (reddedilen kart - 51)` → HTTP kodu ne? Durum? `responseCode`?
2. [Test kartlarından](../../docs/TEST-KARTLARI.md) `05`, `43` ve `54` dönen kartları da dene.
3. Reddedilen ödemenin `orderId`'si ile **onaylanan bir kartla** yeniden ödeme yap. Kabul edildi mi? [API.md 5.4](../../docs/API.md#54-mükerrer-sipariş) ile karşılaştır.

---

## 6. Ödev

Çalışmalarını `submissions/ders-01/` klasörüne yaz. Şablonlar orada hazır.

### Ödev 1: Durum × İşlem matrisi (ana ödev)

`submissions/ders-01/durum-gecis-matrisi.md` dosyasındaki 8 durum × 5 işlem = **40 hücrelik** matrisi doldur:

1. **Önce beklenen sonucu yaz.** Sadece [API.md](../../docs/API.md)'yi kullan, sistemi çalıştırmadan. Bu senin **test oracle**'ın.
2. **Sonra her hücreyi sandbox'ta dene** ve gerçekleşen sonucu yaz.
3. Beklenen ≠ gerçekleşen olan her hücre bir bug adayıdır.

> **İpucu:** Bir ödemeyi istediğin duruma getirmek için önce o duruma giden yolu bulman gerekir. Her durum için bir "hazırlık reçetesi" yaz (ör. `SETTLED` = satış + gün sonu). Test hazırlığı (test setup) gerçek işin büyük bölümüdür.

> **İpucu 2:** Sadece HTTP koduna bakma. Durum değişti mi? `transactions` listesine yeni kayıt eklendi mi? Gün sonu dosyasına ne yazıldı?

### Ödev 2: Bug raporları

Bu release'te dokümana aykırı davranan **en az 3 bug** var. Her biri için [bug rapor şablonunu](../../docs/templates/bug-report.md) kullanarak `submissions/ders-01/bugs/BUG-101.md`, `BUG-102.md` ... dosyaları oluştur.

Her raporda olması gerekenler: tekrar üretme adımları, beklenen ve gerçekleşen sonuç, kanıt (yanıt, `requestId`, ilgili transactions), **severity** ve **priority**, ve **iş etkisi** (bu bug canlıda olsa kim, ne kadar zarar görür?).

### Ödev 3: Kısa yazı

`submissions/ders-01/iptal-vs-iade.md`: Bir işyerinin çağrı merkezi çalışanına "Müşteri dün aldığı ürünü iade etmek istiyor, neden iptal butonu çalışmıyor?" sorusunu 5-6 cümleyle, teknik terim kullanmadan açıkla.

---

## 7. Quiz

[quiz.md](quiz.md) — 10 soru. Cevaplar sayfada gizli, önce kendin çöz.

## ✅ Teslim

```powershell
git add submissions/ders-01
git commit -m "Ders 1 teslim"
git push
```

Sonra Claude'a **"Ders 1 teslim"** yaz. Matrisini ve bug raporlarını değerlendirip cevap anahtarını paylaşacak.
