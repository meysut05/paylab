# Ders 1 — Quiz

Her sorunun cevabı altındaki "Cevap" bölümünde gizli. Önce kendi cevabını yaz, sonra aç.

---

**1.** Bir e-ticaret ödemesinde "bu kartta 1.500 TL var mı, onaylıyor musun?" kararını kim verir?

a) Ödeme kuruluşu (PayLab) · b) Acquirer · c) Kart şeması · d) Issuer

<details><summary>Cevap</summary>

**d) Issuer.** Kartı veren banka limit, bakiye ve risk kontrolünü yapıp onay/red kararını verir. Diğerleri mesajı taşır ve kuralları uygular.
</details>

---

**2.** Bir otel, misafir girişinde 5.000 TL provizyon aldı. Çıkışta toplam hesap 4.200 TL. Otel ne yapmalı?

<details><summary>Cevap</summary>

4.200 TL için **kapama (capture)** yapmalı. Kalan 800 TL'lik bloke kendiliğinden serbest kalır. Önce 5.000 TL kapayıp sonra 800 TL iade etmek yanlış olur: müşterinin limiti gereksiz yere kullanılır, fazladan komisyon ve iade işlemi oluşur.
</details>

---

**3.** PayLab'da `CAPTURED` durumdaki bir ödeme için `/refunds` çağrılırsa ne olmalı?

<details><summary>Cevap</summary>

`409 INVALID_STATE`. Gün sonu yapılmamış işlem iade edilemez, **iptal (void)** kullanılmalı.
</details>

---

**4.** İptal ile iadenin kart sahibi açısından en görünür farkı nedir?

<details><summary>Cevap</summary>

İptal edilen işlem takasa girmediği için ekstrede genellikle **hiç görünmez**, bloke hemen kalkar. İade ise ekstrede satıştan **ayrı bir satır** olarak görünür ve paranın karta dönmesi bankaya göre birkaç gün sürebilir.
</details>

---

**5.** Banka tarafından `51` koduyla reddedilen bir ödeme için PayLab hangi HTTP kodunu döner? Neden `4xx` değil?

<details><summary>Cevap</summary>

`201 Created`, `status: FAILED`. İstek **geçerliydi** ve bir ödeme kaydı oluştu. Red, iş akışının olağan bir sonucu, istemci hatası değil. `4xx` istemcinin hatalı istek gönderdiğini anlatır (eksik alan, yetkisiz erişim vb.).
</details>

---

**6.** Hangi durumlar terminaldir (son durum)?

<details><summary>Cevap</summary>

`VOIDED`, `REFUNDED`, `FAILED`. Bunlardan sonra hiçbir işlem yapılamaz.
</details>

---

**7.** 300,00 TL provizyon alındı, 250,00 TL kapandı, gün sonu yapıldı. Gün sonu dosyasındaki `SALE` satırında `amount` ne olmalı? 3 taksitli bir işlem olsaydı komisyon ne olurdu?

<details><summary>Cevap</summary>

`25000` (kuruş). Takasa **çekilen tutar** girer, provizyon tutarı değil. 3 taksitte oran %3,49 → `round(25000 × 0,0349) = round(872,5) = 873` kuruş, net `24127`.
</details>

---

**8.** Bir ödemenin `status` alanı doğru görünüyor. Fintech QA olarak neden yine de `transactions` kayıtlarına bakarsın?

<details><summary>Cevap</summary>

Muhasebe, mutabakat ve denetim **kayıtlara** bakar, anlık duruma değil. Durum doğru olsa bile fazladan bir `VOID` ya da `REFUND` kaydı, mutabakatta para farkı veya mükerrer muhasebe fişi demektir. Durum ile kayıtlar birbirini doğrulamalıdır.
</details>

---

**9.** Aynı `orderId` ile ikinci ödeme isteği geliyor. İlki `FAILED`. Ne olmalı? İlki `CAPTURED` olsaydı?

<details><summary>Cevap</summary>

İlki `FAILED` ise yeni ödeme **kabul edilir** (müşteri başka kartla tekrar deneyebilmeli). İlki `CAPTURED` ise `409 DUPLICATE_ORDER`. Bu kural, aynı sipariş için **çift tahsilatı** önler.
</details>

---

**10.** 3DS'de kullanıcı şifreyi 2 kez yanlış girdi, sayfayı kapattı. Ödemenin durumu ne olur? Bu durum bir test senaryosu olarak neden önemlidir?

<details><summary>Cevap</summary>

`PENDING_3DS` olarak kalır. Önemli, çünkü askıda kalan işlemler stoğu bloke edebilir, sipariş ekranında "beklemede" görünür ve aynı `orderId` ile yeni deneme yapılamaz (`FAILED` olmadığı için). Gerçek sistemlerde bu işlemler zaman aşımıyla kapatılır. Bunu ileriki derslerde test edeceğiz.
</details>
