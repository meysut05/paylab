# BUG-XXX: <Kısa, net başlık — ne, nerede, hangi koşulda>

| Alan | Değer |
|---|---|
| **Release** | 1.0.0 |
| **Bileşen** | Ödeme API / İptal / Gün sonu / 3DS / ... |
| **Severity** | Critical / Major / Minor / Trivial |
| **Priority** | P1 / P2 / P3 / P4 |
| **Bulunduğu test** | Ör. Durum matrisi, hücre VOIDED × void |
| **Bulan** | Abdullah |
| **Tarih** | YYYY-MM-DD |

## Özet
Bir-iki cümle: ne yanlış ve neden önemli.

## Ön koşullar
- Release, kullanılan işyeri, test kartı, ödemenin başlangıç durumu

## Tekrar üretme adımları
1. `POST /v1/payments` ...
2. ...
3. ...

## Beklenen sonuç
Dokümana referansla (ör. "API.md 5.9: ... → 409 INVALID_STATE").

## Gerçekleşen sonuç
Ne oldu? HTTP kodu, yanıt gövdesinin ilgili kısmı, durum.

## Kanıt
- `X-Request-Id`: `req_...`
- `paymentId`: `pay_...`
- İlgili yanıt / transactions çıktısı / log satırı / gün sonu satırı

```json
{ }
```

## İş etkisi
Bu bug canlıda olsa kim etkilenir, ne kadar para veya itibar riski var?

## Notlar
Tekrarlanma sıklığı (her zaman / ara sıra), workaround, ilgili diğer bug'lar.

---

### Severity ve priority rehberi

| Severity | Anlamı |
|---|---|
| **Critical** | Para kaybı, yanlış para hareketi, güvenlik açığı, veri bütünlüğü bozulması |
| **Major** | Temel bir akış hatalı ama para doğrudan kaybolmuyor; raporlama veya mutabakat bozuluyor |
| **Minor** | Yanlış hata kodu/mesajı, kenar durumda hatalı davranış, kolay workaround var |
| **Trivial** | Yazım, format, kozmetik |

**Priority** ne kadar acil düzeltilmesi gerektiğidir (P1 = hemen). Severity ile aynı şey değildir: nadir tetiklenen kritik bir bug P2 olabilir, sık görülen minör bir bug P1 olabilir.
